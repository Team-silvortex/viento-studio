import { canonicalizeSourcePath } from './editor-workspace.mjs';

// A lookup temporarily owns the loading indicator, never the current source.
// Retire the previous editor only once the destination has been verified.
export function createEditorNavigationSession({ session, reads, readEditor, editable, loading, activate }) {
  let interaction = 0, pending = null;

  function interrupt() {
    interaction++;
    reads.navigation.cancel();
  }

  function begin(signal) {
    let token = session.token;
    const current = () => !signal.aborted && token === session.token && editable();
    reads.source.cancel();
    if (!current()) return null;

    function finish() {
      signal.removeEventListener('abort', finish);
      if (pending !== finish) return;
      pending = null;
      // A document switch resets its own controls.
      if (token === session.token) loading(false);
    }
    pending = finish;
    signal.addEventListener('abort', finish, { once: true });
    loading(true);
    return {
      current, finish,
      activate(doc, path, info, stepping) {
        if (pending !== finish || !current()) return false;
        token = session.advance();
        activate(doc, path, info, stepping);
        return true;
      },
    };
  }

  function draft(path) {
    const start = readEditor();
    const owns = now => now.canEdit && now.editing && !now.creating && !now.busy
      && now.document === start.document && now.generation === start.generation
      && now.loadToken === start.loadToken && now.draftEpoch === start.draftEpoch
      && canonicalizeSourcePath(now.source) === path;
    if (!owns(start)) return null;
    if (start.mode !== 'source') return { available: false };
    return {
      available: true, content: start.content,
      current() {
        const now = readEditor();
        return owns(now) && now.mode === 'source' && now.contentEpoch === start.contentEpoch && now.content === start.content;
      },
    };
  }

  return Object.freeze({ begin, draft, interrupt, interaction: () => interaction, get pending() { return pending !== null; } });
}
