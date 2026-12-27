// Author bytes and the revision they were read from travel together. The
// presentation layer can replace a baseline, but cannot rebase one field.
import { normalizeDocumentVersion } from './document-contract.mjs';
import { canonicalizeSourcePath, recoveryTarget } from './editor-workspace.mjs';

export function editorBaseline(content = '', version = '', path = '') {
  return Object.freeze({ content, version: normalizeDocumentVersion(version), path });
}

// A host can ignore only its own lock when checking for other writers.
// Build and World jointly own the World flag. Reads always remain visible.
export function editorActivity(state, rendering, automation, owner = null) {
  const writing = Boolean(state.isSaving || state.isRebuilding || state.isImportingMedia
    || state.isExporting || state.isConfiguringProject
    || (owner !== 'world' && state.isMutatingWorld)
    || (owner !== 'film' && rendering) || (owner !== 'control' && automation));
  return { writing, busy: writing || Boolean(state.isLoadingSource || state.isLoadingTemplate || state.isLoadingFields) };
}

// A repaint with the same values keeps the current observation. Undoing a
// change after an intervening observation still invalidates older previews.
export function observeEditorDraft(previous, { editing, creating, path, documentType, mode, content, baseline }) {
  const active = editing || creating;
  if (previous && previous.editing === editing && previous.creating === creating
    && previous.path === path && previous.documentType === documentType && previous.mode === mode
    && previous.content === content && previous.baseline.content === baseline.content
    && previous.baseline.path === baseline.path && previous.baseline.version === baseline.version) return previous;
  return Object.freeze({
    editing, creating, path, documentType, mode, content, baseline,
    dirty: active && (content !== baseline.content || creating && path !== baseline.path),
    epoch: (previous?.epoch ?? 0) + 1,
  });
}

// Keep the native draft v1 wire format. Even an untouched create template
// needs recovery. Clean saved documents have no pending author draft.
export function editorRecoveryDraft({ editing, creating, dirty, path, documentType, content, baseline }) {
  if (!creating && !(editing && dirty)) return null;
  return { format: 'viento-editor-draft', version: 1, creating, path, documentType, content,
    baselineContent: baseline.content, baselinePath: baseline.path, expectedVersion: baseline.version };
}

export function readEditorRecovery(value) {
  if (!value || value.format !== 'viento-editor-draft' || value.version !== 1 || typeof value.creating !== 'boolean'
    || !['path', 'content', 'baselineContent', 'baselinePath', 'expectedVersion'].every(key => typeof value[key] === 'string')) return null;
  // Snapshot before any asynchronous source or template read.
  return Object.freeze({ creating: value.creating, path: value.path, content: value.content,
    documentType: value.documentType, baseline: editorBaseline(value.baselineContent, value.expectedVersion, value.baselinePath) });
}

// The revision used for the next conditional write can predate the last
// verified read, for example when restoring a draft from another launch.
// A catalog refresh needs the latter, while the draft keeps its original lock.
export function createDocumentSession({ read, present }) {
  let baseline = editorBaseline(), saved = baseline, token = 0;
  let observation = null, observer = null, restoring = false;
  const summaries = new WeakMap();

  function current() {
    return observeEditorDraft(observation, { ...read(), baseline });
  }

  function publish() {
    const draft = current();
    const changed = draft !== observation;
    observation = draft;
    // Repaints reuse the metric counts and never send author text to a view.
    if (!summaries.has(draft)) {
      const { editing, creating, dirty, content } = draft;
      const characters = Array.from(content.replace(/\s/g, '')).length;
      const lines = content ? content.split(/\r\n|\r|\n/).length : 0;
      summaries.set(draft, Object.freeze({ editing, creating, dirty, characters, lines }));
    }
    present(summaries.get(draft));
    if (changed && !restoring && draft === observation) observer?.(editorRecoveryDraft(draft));
    return draft;
  }

  function accept(content, version, path) {
    saved = baseline = editorBaseline(content, version, path);
    return baseline;
  }

  async function restore(value, host) {
    const draft = readEditorRecovery(value);
    if (!draft || restoring || !host.ready(draft)) return false;
    const target = recoveryTarget(host.index(), draft);
    if (!target) return false;
    const workspace = host.workspace();
    const owns = opened => opened === token && workspace === host.workspace() && host.available();
    let restored = false;
    restoring = true;
    try {
      host.edit();
      if (target.action !== 'create') {
        const opened = await host.open(target.path);
        if (!owns(opened)) return false;
        const active = current();
        if (!active.editing || active.creating || active.dirty || active.path !== canonicalizeSourcePath(draft.path)) return false;
        if (target.action === 'check-creation') {
          // A native create may have committed before its reply was lost.
          if (active.content === draft.content) {
            restored = true;
            return true;
          }
          host.close();
        }
      }
      if (draft.creating) {
        if (!host.hasType(draft.documentType)) return false;
        const opened = await host.create();
        if (!owns(opened)) return false;
        const template = current();
        if (!template.creating || template.dirty) return false;
        const type = await host.chooseType(draft.documentType);
        if (!type || !owns(opened)) return false;
        const active = current();
        if (!active.creating || active.documentType !== draft.documentType
          || active.content !== active.baseline.content) return false;
      }
      baseline = draft.baseline;
      host.apply(draft);
      restored = true;
      return true;
    } finally {
      restoring = false;
      // A second session may have published a real edit during a slow
      // recovery. Never lose that notification or clear storage on failure.
      if (observer) {
        const active = current();
        if (restored || active.dirty) observer(editorRecoveryDraft(active));
      }
    }
  }

  return Object.freeze({
    accept, current, publish, restore,
    observe(callback) { observer = callback; },
    capture: () => editorRecoveryDraft(current()),
    advance: () => ++token,
    get token() { return token; },
    get epoch() { return observation?.epoch ?? 0; },
    get baseline() { return baseline; },
    get saved() { return saved; },
  });
}
