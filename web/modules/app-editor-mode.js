import { initialEditorMode } from '../../engine/editor-mode.mjs';

const preference = 'doc-site-mode';

// Private windows, embedded editors and custom URL schemes can deny storage
// or history writes. Neither of these optional effects owns editor state.
export function readEditorMode({ location, window }) {
  return initialEditorMode(new URL(location.href).searchParams.get('mode'), () => {
    try { return window.localStorage?.getItem(preference); }
    catch { return null; }
  });
}

export function reflectEditorMode({ location, window, history }, { mode, persist }) {
  if (persist) {
    try { window.localStorage?.setItem(preference, mode); }
    catch { /* Continue with the active session. */ }
  }
  const url = new URL(location.href);
  url.searchParams.set('mode', mode);
  if (location.search !== url.search) {
    try { history?.replaceState?.(history.state ?? {}, '', url.toString()); }
    catch { /* Some hosts expose a read-only location. */ }
  }
}
