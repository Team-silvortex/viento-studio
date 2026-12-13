import { canonicalizeSourcePath, getSourcePath } from './editor-workspace.mjs';

const sourceKeys = ['sourcePath', 'token', 'content', 'sourceRevision', 'baseSourceRevision'];
const sceneKeys = ['objectId', 'sourcePath', 'sourceRevision'];
const pick = (value, keys) => Object.fromEntries(keys.map(key => [key, value?.[key]]));
const matches = (expected, actual) => Object.keys(expected).every(key =>
  typeof expected[key] === 'string' && expected[key] === actual?.[key]);
const compatible = (version, revision) => !version.startsWith('sha256:') || version === revision;

// The behavior form owns its controls. The editor retains only the original
// text, save precondition and caret until that form resumes or is discarded.
export function createEditorSceneScript(host) {
  const { state, session, creation } = host;
  let parked = null, preparing = false;

  function context() {
    const { editable, busy, dirty, creating } = creation.context();
    return { editable, busy, dirty, creating, workspaceId: state.workspace?.id || '', editorSession: String(session.token),
      sourcePath: creating ? creation.path() : canonicalizeSourcePath(state.activeEditSource || getSourcePath(host.doc())),
      content: host.content() };
  }

  function active(path) {
    const doc = host.doc();
    return Boolean(doc && state.workspace?.id && state.isEditing && !state.isCreating && state.editInputMode === 'source'
      && state.activeEditPath === doc.path && canonicalizeSourcePath(state.activeEditSource) === path
      && canonicalizeSourcePath(getSourcePath(doc)) === path && creation.context().editable && !host.busy());
  }

  async function prepare(request, sourceHost, { isCurrent = () => true } = {}) {
    if (parked || preparing || typeof isCurrent !== 'function') return null;
    preparing = true;
    try {
      // Pin both targets before the first read. A reopened file can have the
      // same bytes and path while belonging to a different editing session.
      const source = pick(request?.source, sourceKeys), scene = pick(request?.scene, sceneKeys);
      if (request?.scene?.objectRevision !== undefined) scene.objectRevision = request.scene.objectRevision;
      const backendId = request?.backendId, language = request?.language;
      const doc = host.doc(), workspace = state.workspace, { token, epoch } = session;
      const { content, version } = session.baseline;
      const current = () => isCurrent() === true && session.token === token && session.epoch === epoch
        && state.workspace === workspace && host.doc() === doc && active(source.sourcePath)
        && session.baseline.content === content && session.baseline.version === version
        && host.content() === source.content;
      if (!current() || !compatible(version, source.baseSourceRevision)) return null;
      const before = await sourceHost.getSource();
      if (!current() || !matches(source, before)) return null;
      const directory = await host.inspect({ sceneObjectId: scene.objectId });
      if (!current() || directory?.format !== 'viento-scene-behavior-directory' || directory.schemaVersion !== 1
        || directory.status !== 'ready' || !matches(scene, directory.scene)
        || directory.manifest?.sourcePath !== source.sourcePath
        || directory.manifest.sourceRevision !== undefined && directory.manifest.sourceRevision !== source.baseSourceRevision) return null;
      const origin = { worldId: directory.worldId, documentRoot: directory.documentRoot,
        scene: pick(directory.scene, [...sceneKeys, 'objectRevision']), backendId, language };
      const after = await sourceHost.getSource();
      if (!matches(source, after) || !current()) return null;
      const ticket = Object.freeze({});
      parked = { ticket, workspaceId: workspace.id, sourcePath: source.sourcePath,
        baseSourceRevision: source.baseSourceRevision, baseline: { content, version }, content: source.content, selection: host.selection() };
      host.replace(content);
      return { ticket, origin };
    } finally {
      preparing = false;
    }
  }

  function restore(ticket, { isCurrent = () => true } = {}) {
    const held = parked;
    if (!held || held.ticket !== ticket || typeof isCurrent !== 'function' || isCurrent() !== true || parked !== held
      || held.workspaceId !== state.workspace?.id || !active(held.sourcePath) || state.editHasUnsavedChanges
      || host.content() !== held.baseline.content || session.baseline.content !== held.baseline.content
      || !compatible(session.baseline.version, held.baseSourceRevision)) return false;
    // Returning from a service that now reports a content revision must not
    // silently upgrade an older numeric precondition on the retained draft.
    if (session.baseline.version !== held.baseline.version) host.clean(held.baseline.content, held.baseline.version);
    host.replace(held.content, held.selection);
    return true;
  }

  function release(ticket) {
    if (!parked || parked.ticket !== ticket) return false;
    parked = null;
    return true;
  }

  async function open(sourcePath, request) {
    const held = parked;
    if (!held) return host.open(sourcePath, request);
    const { isCurrent: approved = () => true } = request || {};
    const isCurrent = () => typeof approved === 'function' && approved() === true
      && parked === held && state.workspace?.id === held.workspaceId;
    if (!isCurrent()) return false;
    return host.open(held.sourcePath, { sourceRevision: held.baseSourceRevision, isCurrent });
  }

  // Receipts are observational. A failing optional observer cannot turn a
  // successful ordinary Save into an error or dispatch another write.
  return Object.freeze({
    context, prepare, restore, release, open,
    get dirty() { return Boolean(parked && parked.content !== parked.baseline.content); },
    captureSave() { try { return host.observer()?.captureSave() || null; } catch { return null; } },
    saved(ticket, sourcePath, sourceRevision) {
      try { host.observer()?.saved(ticket, { sourcePath, sourceRevision }); } catch {}
    },
  });
}
