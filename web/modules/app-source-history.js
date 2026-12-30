import { bindTextControl } from './app-keyboard.js';
import { needsHistoryEvent } from './app-native-text.js';
import { historyShortcut, isGtk, keepHistoryStep } from './app-editor-history.js';

// Some desktop webviews keep the native edit history but do not route its
// keyboard shortcuts to textarea. Use that same browser stack for every source
// edit; this controller owns neither document contents nor a second undo stack.
export function setupSourceHistory({ textarea, container, getContext = () => ({}), historyPanel } = {}) {
  if (!textarea || !container) return Object.freeze({ dispose() {} });
  const document = textarea.ownerDocument;
  let disposed = false, compositionToken = null, executing = null;
  let otherEdits = false, sourceCommand = null;
  const otherView = '.doc-block-editor-text, .doc-field-input';
  const sibling = otherView + ', .doc-field-search';
  const draftControl = input => input === textarea || input?.matches?.(otherView + ', #docCreatePathInput');
  // The browser's native stack spans the page. Do not let an unseen
  // control consume a step, or an empty search box undo the author's text.
  // Within one visible draft, history can still cross rows and filename.
  const guard = event => {
    if (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo') return;
    const input = event.target, active = document.activeElement;
    if (input.disabled || input.readOnly || !input.getClientRects().length
      || (draftControl(input) && !draftControl(active)
        && (active?.matches?.('input, textarea') || document.querySelector('dialog[open]')))) keepHistoryStep(document, event);
  };
  // execCommand can skip beforeinput. After editing a sibling view, only
  // invoke it for a known source step. For an uncertain owner the normal
  // keyboard route lets the guard inspect the real target.
  const remember = event => {
    if (event.target === textarea) {
      const undo = executing ? executing === 'undo' : event.inputType === 'historyUndo';
      sourceCommand = undo ? 'redo' : 'undo';
    } else if (event.target.matches?.(sibling)) {
      otherEdits = true;
      sourceCommand = null;
    }
  };
  historyPanel?.addEventListener('beforeinput', guard, true);
  historyPanel?.addEventListener('input', remember, true);
  const context = () => { try { return getContext() || {}; } catch { return {}; } };
  const available = current => !disposed && compositionToken !== current.sourceToken && current.editable === true
    && typeof current.sourceToken === 'string' && current.sourceToken.length > 0
    && textarea.isConnected && container.isConnected && !textarea.readOnly && !textarea.disabled
    && document.activeElement === textarea && !document.querySelector('dialog[open]');
  const keydown = event => {
    if (event.target !== textarea || executing) return;
    const command = historyShortcut(event);
    if (!command || typeof document.execCommand !== 'function') return;
    const current = context();
    if (!available(current) || (otherEdits && command !== sourceCommand && !isGtk(document))
      || needsHistoryEvent(textarea)) return;
    const owner = textarea, token = current.sourceToken, before = owner.value;
    const owns = () => { const now = context(); return owner === textarea && available(now) && now.sourceToken === token; };
    let sawInput = false;
    const observeInput = () => { sawInput = true; };
    // Consume one shortcut once, including a no-op/unsupported command, so the
    // browser cannot apply a second undo after this synchronous native call.
    event.preventDefault(); event.stopPropagation();
    textarea.addEventListener('input', observeInput);
    executing = command;
    try {
      try { document.execCommand(command, false); } catch { /* Never rewrite .value as a fallback. */ }
      // A native input already updates the ordinary draft. Hosts that omit it
      // need one notification, but a synchronous navigation owns its new text.
      if (!sawInput && owns() && textarea.value !== before) {
        const InputEvent = document.defaultView?.Event || Event;
        textarea.dispatchEvent(new InputEvent('input', { bubbles: true }));
      }
    } finally {
      owner.removeEventListener('input', observeInput);
      executing = null;
    }
  };
  const compositionStart = () => { compositionToken = context().sourceToken; };
  const compositionEnd = () => { compositionToken = null; };
  const unbind = bindTextControl(textarea, next => {
    textarea = next; compositionToken = null; sourceCommand = null;
    if (!historyPanel?.querySelector(sibling)) otherEdits = false;
  }, {
    keydown, compositionstart: compositionStart, compositionend: compositionEnd,
  });
  return Object.freeze({ dispose() {
    if (disposed) return;
    disposed = true;
    historyPanel?.removeEventListener('beforeinput', guard, true);
    historyPanel?.removeEventListener('input', remember, true);
    unbind();
  } });
}
