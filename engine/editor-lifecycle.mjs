import { createReadSlot } from './editor-reads.mjs';
import { getSourcePathKey, prepareWorkspaceRefresh, sameEditorWorkspace } from './editor-workspace.mjs';
import { retainSourceDisplay } from './editor-source-cache.mjs';

// The service may include metadata as well as optional capabilities. Only
// explicit boolean grants on an available backend enable an editor tool.
export function editorCapabilities(detection) {
  const flags = new Set();
  if (detection?.available === true) {
    for (const [key, value] of Object.entries(detection.payload || {})) {
      if (value === true) flags.add(key);
    }
  }
  return key => flags.has(key);
}

// One lifecycle per editor host. Modules and listeners live for that host's
// lifetime. A project refresh can be retried without repeating registration.
export function createProjectLifecycle(host) {
  let boot, grants = editorCapabilities(), generation = 0, mismatch = false;
  const probe = createReadSlot();

  function start(options = {}) {
    // Publish the promise before calling user code, including synchronous
    // setup hooks. A partial mount must not silently mount a second time.
    if (!boot) {
      const config = { ...options, features: { ...options.features } };
      boot = Promise.resolve().then(() => host.mount(config));
    }
    return boot;
  }

  async function detect() {
    const request = probe.begin();
    try {
      if (!request.current()) return false;
      const detection = await host.detect(request.signal);
      if (!request.current()) return false;
      grants = editorCapabilities(detection);
      host.capabilities(detection);
      return request.current();
    } catch (error) {
      if (!request.current()) return false;
      throw error;
    } finally {
      request.finish();
    }
  }

  async function refresh(options = {}) {
    const request = host.reads.catalog.begin();
    try {
      if (!request.current()) return false;
      host.loading();
      if (!request.current()) return false;
      const payload = await host.read(options, request.signal);
      if (!request.current()) return false;
      const rows = payload?.docs ?? payload?.state?.docs;
      if (!Array.isArray(rows)) throw host.error('invalid-index');
      const workspace = payload.workspace || null;
      const current = host.observe();
      const switched = current.workspace !== undefined && current.workspace?.id !== workspace?.id;
      if (current.protected && !sameEditorWorkspace(current.workspace, workspace)) {
        mismatch = true;
        generation++;
        host.invalidate(true);
        throw host.error('workspace-mismatch');
      }

      const types = workspace?.documentTypes;
      if (workspace && (typeof workspace !== 'object' || Array.isArray(workspace))
        || types != null && (!Array.isArray(types) || types.some(type => typeof type?.id !== 'string' || !type.id))) {
        throw host.error('invalid-index');
      }
      if (current.creatingType && current.workspace?.documentTypes?.some(type => type.id === current.creatingType)
        && !types?.some(type => type.id === current.creatingType)) throw host.error('missing-type');
      const docs = rows.map(row => host.normalize(row)).filter(Boolean);
      const next = prepareWorkspaceRefresh(docs, current);
      if (!next) throw host.error('missing-source');
      // A manual preview can change the title, the catalog ID and whether
      // the row matches the filter. Rebind the reader by its actual file,
      // without installing a draft or a save baseline for it.
      let readingPath;
      if (!switched && !current.editingSource && options.allowDuringWrite && current.rebuildingSource) {
        const { index } = next, source = current.rebuildingSource;
        const row = index.byPath(current.activePath);
        const match = getSourcePathKey(row) === source ? row : index.bySourcePath(source);
        if (!match || index.byPath(match.path) !== match) throw host.error('missing-preview');
        readingPath = match.path;
      }
      if (workspace?.id && workspace.id === current.workspace?.id && !mismatch && current.index) {
        for (const doc of docs) {
          const source = getSourcePathKey(doc);
          if (source && source !== current.rebuildingSource) retainSourceDisplay(doc, current.index.bySourcePath(source));
        }
      }
      if (next.editingDoc) {
        // Never use the display index or a live draft as the saved bytes.
        host.restoreBaseline(next.editingDoc, current.baseline);
      }
      if (!request.current()) return false;
      // Cancellation can run an abort listener synchronously. A newer load
      // owns the catalog from then on, even if the old read already finished.
      host.invalidate(switched && !current.protected);
      if (!request.current()) return false;
      mismatch = false;
      generation++;
      const changedProject = switched && !current.protected;
      host.commit({ workspace, docs, index: next.index, selection: next.selection, readingPath,
        generatedAt: payload.generatedAt, switched: changedProject });
      if (request.current()) host.present(options, request.current, changedProject);
      return request.current();
    } catch (error) {
      if (!request.current()) return false;
      host.failed(error, options);
      if (options.throwOnError) throw error;
      return false;
    } finally {
      request.finish();
    }
  }

  return Object.freeze({
    start, detect, refresh,
    has: key => !mismatch && grants(key),
    get generation() { return generation; },
    get mismatch() { return mismatch; },
  });
}
