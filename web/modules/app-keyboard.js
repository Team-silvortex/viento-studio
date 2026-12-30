// A key can lack both IME flags between compositionstart and compositionend.
// Scope this fallback to the actual input, including dynamically added rows.
// A removed draft must never disable shortcuts in its replacement.
const composing = new WeakSet();
export function trackInputComposition(document) {
  document.addEventListener('compositionstart', event => composing.add(event.target), true);
  const end = event => composing.delete(event.target);
  document.addEventListener('compositionend', end, true);
  document.addEventListener('focusout', end, true);
}

// Some input methods end composition before the confirming keydown.
export const isComposingInput = event => Boolean(event.isComposing || event.keyCode === 229 || composing.has(event.target));

// WebKit can replay native edits even after a control has been cleared,
// detached and reinserted. Bind listeners to the current control for the
// life of the tool, without storing the author's text or managing undo.
const bindings = new WeakMap();

export function bindTextControl(control, moved, events = {}) {
  if (!control) return () => {};
  const group = bindings.get(control) || new Set();
  bindings.set(control, group);
  const listen = method => {
    for (const [type, handler] of Object.entries(events)) control[method](type, handler);
  };
  function move(next) {
    listen('removeEventListener');
    control = next;
    moved?.(next);
    listen('addEventListener');
  }
  group.add(move);
  listen('addEventListener');
  return () => { if (group.delete(move)) listen('removeEventListener'); };
}

// A hard boundary installs a new native editing history. Do not call this
// for a save, a repaint or a read-only visit to another input mode.
export function replaceTextDraft(control, text = '') {
  if (!control.parentNode) {
    control.value = text;
    return control;
  }
  const document = control.ownerDocument;
  const focused = document.activeElement === control;
  const next = control.cloneNode(false);
  next.value = text;
  const group = bindings.get(control);
  if (group) {
    bindings.delete(control);
    bindings.set(next, group);
    for (const move of group) move(next);
  }
  control.replaceWith(next);
  if (focused && document.activeElement === document.body) next.focus({ preventScroll: true });
  return next;
}
