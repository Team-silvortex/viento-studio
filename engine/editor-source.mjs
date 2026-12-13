import { getSourcePath } from './editor-workspace.mjs';
import { cacheEditorSource, readSourceReply } from './editor-source-cache.mjs';

// One channel for previews, explicit Edit and conflict reloads. Navigation
// verifies source ranges on its own channel using the same reply decoder.
export function createEditorSource({ session, slot, inputs, state, ...host }) {
  let pendingEdit = null;

  async function read(path, signal) {
    try {
      const payload = await host.request(path, signal);
      return readSourceReply(payload, path) || { error: host.invalid() };
    } catch (error) {
      return { error };
    }
  }

  function owner(doc) {
    const path = getSourcePath(doc), token = session.token, generation = host.generation();
    return () => token === session.token && generation === host.generation()
      && host.document() === doc && getSourcePath(doc) === path && host.allowed(path);
  }

  function activate(doc, path, info, { focus = true, stepping = false, render = false } = {}) {
    if (host.document() !== doc || getSourcePath(doc) !== path || !host.allowed(path)) return;
    cacheEditorSource(doc, info, { render });
    // A step between diagnostics in an unchanged source keeps undo and selection.
    if (stepping && state.activeEditPath === doc.path && state.editInputMode === 'source'
      && inputs.content() === info.content && session.baseline.version === info.version) return;
    const current = owner(doc);
    state.activeEditPath = doc.path;
    state.activeEditSource = path;
    inputs.reset();
    state.activeEditSourceVersion = session.accept(info.content, info.version).version;
    inputs.replace(info.content);
    host.open(doc, focus, current);
  }

  async function load(doc, intent, approved = () => true) {
    const path = getSourcePath(doc);
    const editing = intent === 'edit', conflict = intent === 'reload';
    if (!path || !host.allowed(path) || host.document() !== doc || !approved()) return null;
    if ((!conflict && host.inSession()) || (editing && host.busy())) return null;

    const token = editing ? session.advance() : session.token;
    const owns = owner(doc);
    const request = slot.begin();
    const current = () => approved() && request.current() && owns() && (conflict || !host.inSession());
    // A transport can outlive its UI. An old finally must never unlock a
    // second Edit, even on the same row with the same bytes.
    function release() {
      if (pendingEdit !== request) return;
      pendingEdit = null;
      host.loading(false);
    }

    try {
      if (!current()) return null;
      request.signal.addEventListener('abort', release, { once: true });
      if (editing) {
        pendingEdit = request;
        host.loading(true);
        if (!current()) return null;
      }
      const info = await request.wait(() => read(path, request.signal));
      if (!info || !current()) return null;
      if (editing) {
        release();
        if (!current()) return null;
      }
      if ('error' in info || conflict && !info.version) {
        const error = 'error' in info ? host.describe(info.error) : host.invalid();
        if (!current()) return null;
        if (!conflict) host.status(error);
        return { error };
      }

      // The save coordinator rechecks the draft after awaiting a reload.
      // No cache or input change is allowed until it accepts the reply.
      if (conflict) return info;
      if (editing) {
        activate(doc, path, info);
        return token;
      }
      cacheEditorSource(doc, info);
      try {
        host.preview(doc);
      } catch (error) {
        if (current()) host.status(host.describe(error));
        return null;
      }
      return info;
    } finally {
      request.signal.removeEventListener('abort', release);
      request.finish();
      release();
    }
  }

  function preview(doc) {
    if (typeof doc._sourceCachedText !== 'string') return load(doc, 'preview');
  }

  function enter() {
    return load(host.document(), 'edit');
  }

  function conflict(doc, isCurrent) {
    const owns = owner(doc), draft = session.current();
    const current = () => isCurrent() && owns() && session.current() === draft;
    return {
      isCurrent: current,
      reload: () => load(doc, 'reload', current),
      replace(info) {
        // The catalog can predate an external edit even on the first save.
        activate(doc, getSourcePath(doc), info, { render: true });
      },
    };
  }

  return Object.freeze({ read, preview, enter, conflict, activate });
}
