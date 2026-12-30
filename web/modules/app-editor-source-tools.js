import { setupSourceSearch } from './app-source-search.js';
import { setupSourceHistory } from './app-source-history.js';
import { setupSourceDiagnostic } from './app-source-diagnostic.js';
import { setupSourcePosition } from './app-source-position.js';
import { setupSourceIndentation } from './app-source-indentation.js';

// Text tools share a live surface, never a save or scene-command port.
export function mountSourceTools({ textarea, container, getContext, visible, historyPanel }) {
  const source = { textarea, container, getContext };
  setupSourceHistory({ ...source, historyPanel });
  const indentation = setupSourceIndentation(source);
  const position = setupSourcePosition(source);
  const search = setupSourceSearch(source);
  const diagnostic = setupSourceDiagnostic({
    ...source, getContext: () => ({ ...getContext(), visible: visible() }),
  });
  return {
    refresh() {
      indentation?.refresh();
      position?.refresh();
      diagnostic?.refresh();
      search?.refresh();
    },
    showDiagnostic: value => diagnostic?.show(value),
    clearDiagnostic: () => diagnostic?.clear(),
    refreshPosition: () => position?.refresh(),
  };
}
