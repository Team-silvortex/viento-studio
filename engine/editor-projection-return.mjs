import { canonicalizeSourcePath, getSourcePathKey } from './editor-workspace.mjs';

// Retain a route back to one form, never a write request. A normal editor
// save replaces the catalog even though it keeps the source session alive.
// Only that document's accepted refresh may advance this workspace pin.
export function createProjectionReturn(readEditor) {
  let active;
  const clean = row => !row.dirty && !row.creating && (!row.editing || row.content === row.baseline?.content);
  function matches(pin, row) {
    // The initial insertion requires the text control. Saving the same
    // document afterwards may use another view of the very same draft.
    return row.canEdit && !row.mismatch && row.editing && !row.creating && row.document?.id === pin.sceneId
      && row.editPath === row.document.path && getSourcePathKey(row.document) === pin.sourcePath
      && canonicalizeSourcePath(row.source) === pin.sourcePath && row.loadToken === pin.loadToken;
  }
  const sameIndex = (pin, row) => pin.workspace === row.workspace && pin.generation === row.generation;

  function park({ workspace, sceneId, sourcePath, sourceRevision }) {
    if (active) return null;
    const row = readEditor();
    const pin = { workspace, sceneId, sourcePath, generation: row.generation, loadToken: row.loadToken };
    const version = row.baseline?.version;
    if (!workspace?.id || row.workspace !== workspace || !sceneId || !sourcePath || !version
      || version.startsWith('sha256:') && version !== sourceRevision
      || row.mode !== 'source' || !matches(pin, row) || !clean(row) || row.busy) return null;
    active = pin;
    return Object.freeze({
      status() {
        if (active !== pin || pin.retired) return 'retired';
        const live = readEditor();
        if (!live.canEdit || !pin.refreshing && !sameIndex(pin, live)) pin.retired = true;
        if (pin.retired) return 'retired';
        if (pin.refreshing || live.busy) return 'busy';
        if (!clean(live)) return 'dirty';
        return pin.saved ? 'saved' : 'ready';
      },
      release() { if (active === pin) active = null; },
    });
  }

  async function refresh(doc, rebuild) {
    const pin = active;
    if (!pin || pin.retired || pin.refreshing) return rebuild();
    const before = readEditor();
    if (doc !== before.document || !sameIndex(pin, before) || !matches(pin, before) || !clean(before)) return rebuild();
    pin.refreshing = true;
    pin.saved = false;
    try {
      const accepted = await rebuild();
      const after = readEditor();
      if (accepted && !pin.retired && pin.workspace.id === after.workspace?.id && after.generation === pin.generation + 1
        && matches(pin, after) && before.baseline.version === after.baseline?.version && before.content === after.baseline?.content) {
        pin.workspace = after.workspace;
        pin.generation = after.generation;
        pin.saved = true;
      } else if (!sameIndex(pin, after)) pin.retired = true;
      return accepted;
    } finally {
      pin.refreshing = false;
    }
  }

  return Object.freeze({ park, refresh, get pending() { return Boolean(active); } });
}
