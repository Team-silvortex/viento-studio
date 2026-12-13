import { canonicalizeSourcePath, getSourcePath } from './editor-workspace.mjs';

// Both preview consumers need the same verified baseline. Share hashing
// without sharing eligibility or a result from a retired session/catalog.
export function createEditorPreview(session, host) {
  const hashes = new WeakMap();
  let rebuilding = false;

  function digest(baseline) {
    let hash = hashes.get(baseline);
    if (!hash) {
      hash = Promise.resolve(host.revision(baseline.content));
      hashes.set(baseline, hash);
      hash.catch(() => hashes.delete(baseline));
    }
    return hash;
  }

  function token(context = host.context()) {
    return [context.generation, session.token, session.epoch].join(':');
  }

  async function snapshot(path, composition) {
    const sourcePath = canonicalizeSourcePath(path);
    const start = host.context(), owner = token(start);
    const eligible = () => {
      const now = host.context();
      return sourcePath && now.editable && !now.busy && !now.mismatch && owner === token(now)
        && start.workspace === now.workspace && now.source === sourcePath;
    };
    if (!eligible()) return null;
    const draft = session.current();
    if (!draft.editing || draft.creating || draft.path !== sourcePath
      || (composition ? draft.mode !== 'source' : !draft.dirty)) return null;
    const current = () => eligible() && session.current() === draft;
    let baseSourceRevision;
    try {
      baseSourceRevision = await digest(draft.baseline);
    } catch (error) {
      if (!current()) return null;
      throw error;
    }
    const { version } = draft.baseline;
    if (!current() || version.startsWith('sha256:') && version !== baseSourceRevision) return null;
    return { sourcePath, baseSourceRevision, content: draft.content };
  }

  // A completed rebuild is useful only after its catalog has actually won
  // publication. A newer refresh can take ownership even during presentation.
  async function rebuild(doc, options = {}) {
    const source = getSourcePath(doc), start = host.context();
    if (rebuilding || !start.editable || (start.busy && !start.saving) || !source || !host.allowed(source)) return false;
    if (start.mismatch) {
      host.mismatch();
      return false;
    }
    const owner = session.token;
    const owns = () => {
      const now = host.context();
      return owner === session.token && now.workspace === start.workspace && !now.mismatch && now.editable;
    };
    rebuilding = true;
    try {
      host.busy(true, owns);
      if (!owns()) return false;
      await host.rebuild(source);
      if (!owns()) return false;
      const accepted = await host.refresh(options.preferredPath || start.path, {
        preferredSourcePath: options.preferredSourcePath || '',
        allowDuringWrite: true, throwOnError: true,
      });
      if (!accepted || !owns()) return false;
      host.complete();
      return true;
    } catch (error) {
      if (owns()) host.failed(error);
      return false;
    } finally {
      try { host.busy(false); } finally { rebuilding = false; }
    }
  }

  return Object.freeze({ token, rebuild,
    draft: path => snapshot(path, false),
    composition: path => snapshot(path, true),
  });
}
