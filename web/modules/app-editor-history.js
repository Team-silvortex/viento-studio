import { isComposingInput, replaceTextDraft } from './app-keyboard.js';

const tools = '#sourceSearchQuery, #sourceSearchReplacement, #sourcePositionLine, .doc-field-search, #searchInput';
const drafts = '#docSourceEditor, .doc-block-editor-text, .doc-field-input, #docCreatePathInput';
const template = '#projectTypeForm input:not([type]), #projectTypeForm input[type="text"], #projectTypeForm textarea';
const studio = { drafts, tools, template, groupBy: '#docEditPanel, #projectTypeForm', managed: '#docSourceEditor' };

const balancing = new WeakSet();
export function isGtk(document) {
  const navigator = document?.defaultView?.navigator;
  return navigator?.vendor === 'Apple Computer, Inc.' && /Linux.*AppleWebKit\//.test(navigator.userAgent);
}

export function historyShortcut(event) {
  if (event.defaultPrevented || isComposingInput(event) || event.repeat || event.altKey
    || Boolean(event.ctrlKey) === Boolean(event.metaKey)) return null;
  const key = event.key?.toLowerCase();
  return key === 'z' ? (event.shiftKey ? 'redo' : 'undo')
    : key === 'y' && event.ctrlKey && !event.shiftKey ? 'redo' : null;
}

// A hidden input can still identify the target of an old WebKitGTK step.
// A detached one silently consumes it. Keep one empty, listener-free filter
// between tables. Author controls always get a fresh history on replacement.
const entries = new WeakMap();
const branches = new WeakMap();
function restartEntry(input) {
  entries.set(input, { initial: input.value, undo: false });
  branches.delete(input);
}

export function resetHistoryTool(input, value = '', composing = false) {
  if (composing || isComposingInput({ target: input }) || !isGtk(input.ownerDocument)) {
    replaceTextDraft(input, value);
    return;
  }
  input.value = value;
  restartEntry(input);
}

export function releaseHistoryTool(input) {
  if (!isGtk(input.ownerDocument) || isComposingInput({ target: input })) return null;
  resetHistoryTool(input);
  input.hidden = true;
  return input;
}

// WebKitGTK can redo an abandoned edit even after new typing. Each
// confirmed Undo allows a Redo in that control. A new edit invalidates
// the whole draft's Redos. Each search term has its own history.
function recordStep({ target, inputType, isTrusted }, controls, group) {
  if (!target.matches?.(controls)) return;
  const entry = entries.get(target);
  if (entry) entry.undo = inputType !== 'historyUndo' || target.value !== entry.initial;
  const key = group(target);
  const branch = branches.get(key);
  if (isTrusted && inputType === 'historyUndo') {
    const current = branch || { pending: new WeakMap(), count: 0 };
    current.pending.set(target, (current.pending.get(target) || 0) + 1);
    current.count++;
    branches.set(key, current);
  } else if (isTrusted && inputType === 'historyRedo' && branch?.pending.get(target)) {
    branch.pending.set(target, branch.pending.get(target) - 1);
    branch.count--;
    if (!branch.count) branches.delete(key);
  } else branches.delete(key);
}

function staleStep(event, group) {
  if (event.inputType === 'historyUndo') return entries.get(event.target)?.undo === false;
  return event.isTrusted && !branches.get(group(event.target))?.pending.get(event.target);
}

// Some Linux widgets receive keydown but produce no native edit. Route
// one command. Source has its own session and composition checks.
function bindGtkKeys(document, { controls, group, managed, visiting }) {
  document.addEventListener('keydown', event => {
    const target = event.target;
    if (!event.isTrusted || !event.cancelable || target !== document.activeElement
      || !target.matches?.(controls) || target.matches('select, :disabled') || target.readOnly
      || !target.getClientRects().length || typeof document.execCommand !== 'function') return;
    const verb = historyShortcut(event);
    if (!verb || (document.querySelector('dialog[open]') && !target.closest('dialog[open]'))) return;
    if (visiting(target) || (verb === 'redo' && !branches.has(group(target)))) {
      event.preventDefault();
      return;
    }
    if (managed && target.matches(managed)) return;
    event.preventDefault();
    try { document.execCommand(verb, false); }
    catch { /* Never retry or assign text directly. */ }
  }, true);
}

// WebKitGTK moves an entry to the opposite stack before beforeinput.
// Cancelling its edit alone can leave a Redo for text that was never
// undone. Cancel the matching inverse as well, moving only the history
// position back. No text is ever supplied to the inverse command.
export function keepHistoryStep(document, event) {
  if (event.defaultPrevented) return;
  event.preventDefault();
  if (!event.defaultPrevented || !event.isTrusted || !isGtk(document) || balancing.has(document)) return;
  cancelInverse(document, event.inputType);
}

function cancelInverse(document, inputType) {
  balancing.add(document);
  try { document.execCommand(inputType === 'historyUndo' ? 'redo' : 'undo', false); }
  catch { /* No fallback edit or retry. */ }
  finally { balancing.delete(document); }
}

// Search and filter controls share the browser's edit stack with the
// draft. Keep their text, selection and scroll when returning to writing.
export function bindEditorHistory(document, { drafts, tools, template, groupBy, managed } = studio) {
  const controls = [tools, drafts, template].filter(Boolean).join(', ');
  const group = input => !groupBy || input.matches(tools) ? input : input.closest?.(groupBy) || input;
  const gtk = isGtk(document);
  const edited = new WeakSet();
  let crossing = 0, deferred;
  if (gtk) bindGtkKeys(document, { controls, group, managed, visiting: target => deferred?.visitor === target });
  // While visiting another view, the author may immediately request the
  // opposite direction. Pair those two cancellations, otherwise a spare
  // Redo could consume a detached control from an earlier document.
  // A lone step is balanced only on a verified exit from that same visit,
  // with no active editor. Never carry it past another edit or composition.
  if (gtk) document.addEventListener('compositionstart', () => { deferred = null; }, true);
  if (gtk) document.addEventListener('focusout', event => {
    const step = deferred;
    deferred = null;
    if (step && event.isTrusted && step.visitor === event.target && step.visitor.isConnected
      && step.target.isConnected && !document.hidden && !step.visitor.disabled && !step.visitor.readOnly
      && !step.target.getClientRects().length && document.activeElement === document.body
      && !document.querySelector('dialog[open]')) cancelInverse(document, step.direction);
  }, true);
  document.addEventListener('input', event => {
    deferred = null;
    if (gtk) recordStep(event, controls, group);
    if (event.target.matches?.(tools)) edited.add(event.target);
  }, true);
  document.addEventListener('beforeinput', event => {
    if (balancing.has(document)) { event.preventDefault(); return; }
    const step = deferred;
    deferred = null;
    if (event.inputType !== 'historyUndo' && event.inputType !== 'historyRedo') return;
    if (event.defaultPrevented) return;
    const owner = document.activeElement;
    const input = event.target;
    if (gtk && event.isTrusted && event.cancelable && !event.isComposing && input !== owner
      && input.matches?.(drafts) && !isComposingInput({ target: owner })
      && owner?.matches?.(drafts) && !input.getClientRects().length && owner.getClientRects().length
      && !owner.disabled && !owner.readOnly && group(input) === group(owner)
      && !document.querySelector('dialog[open]')) {
      event.preventDefault();
      if (!event.defaultPrevented) return;
      if (step?.visitor === owner) {
        // Repeated native menu requests can pop two distinct edits.
        // Balance each repeat immediately, keeping at most one pending.
        if (step.direction === event.inputType) {
          deferred = step;
          cancelInverse(document, event.inputType);
        }
      } else deferred = { visitor: owner, target: input, direction: event.inputType };
      return;
    }
    // An empty Find or path filter has no edit of its own. A page-wide
    // Undo can target the last draft even with a different input focused.
    if (input.matches?.(drafts) && (owner?.matches?.(tools) || input.readOnly || input.disabled)) {
      keepHistoryStep(document, event);
      return;
    }
    if (!input.matches?.(tools) || input === owner) {
      if (crossing && !input.matches?.(drafts)) event.preventDefault();
      else if (gtk && input.matches?.(controls) && staleStep(event, group)) keepHistoryStep(document, event);
      return;
    }
    if (!owner?.matches?.(drafts)) { keepHistoryStep(document, event); return; }
    event.preventDefault();
    // WebKitGTK keeps silent steps for detached inputs. Leave its tools
    // mounted. It pops the step *before* a cancellable beforeinput, so
    // we can skip a positively identified tool edit within this gesture.
    // Never continue after a real draft event or an unknown result.
    if (!gtk || !event.isTrusted || !event.defaultPrevented || !edited.has(event.target)) return;
    restartEntry(event.target);
    if (owner.disabled || owner.readOnly || !owner.getClientRects().length
      || isComposingInput({ target: owner }) || document.querySelector('dialog[open]') || crossing >= 16) return;
    crossing++;
    try { document.execCommand(event.inputType === 'historyUndo' ? 'undo' : 'redo', false); }
    catch { /* The cancelled tool edit stays cancelled. */ }
    finally { crossing--; }
  }, true);
  if (gtk) return;
  document.addEventListener('focusin', ({ target }) => {
    if (!target.matches?.(drafts)) return;
    for (const tool of document.querySelectorAll(tools)) {
      if (tool === document.activeElement || !edited.delete(tool)) continue;
      const { selectionStart, selectionEnd, selectionDirection, scrollTop, scrollLeft } = tool;
      const next = replaceTextDraft(tool, tool.value);
      if (selectionStart != null) next.setSelectionRange(selectionStart, selectionEnd, selectionDirection);
      next.scrollTop = scrollTop; next.scrollLeft = scrollLeft;
    }
  }, true);
}
