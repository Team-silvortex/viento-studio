import { isComposingInput } from './app-keyboard.js';

// Keep browser key consumption here. A shortcut can only request the same
// save, validation or conflict choice as the corresponding visible control.
export function createEditorShortcuts(document, elements, actions) {
  const {
    editBlockEditorEl: blocks, editFieldEditorEl: fields, saveConflictDialogEl: conflict,
  } = elements;
  const conflictOpen = () => conflict && !conflict.classList.contains('is-hidden');

  function save(event) {
    if (event.defaultPrevented || isComposingInput(event) || event.altKey || !(event.ctrlKey || event.metaKey)
      || !actions.inSession()) return;
    const key = event.key.toLowerCase();
    if (document.querySelector?.('dialog[open]') || conflictOpen()) {
      if (key === 's') event.preventDefault();
      return;
    }
    const target = event.target;
    const inEditor = target === elements.editEditorEl || blocks?.contains?.(target)
      || (fields?.contains?.(target) && target.classList?.contains('doc-field-input'));
    if (key !== 's' && !(key === 'enter' && inEditor)) return;
    event.preventDefault();
    if (!event.repeat) void actions.save();
  }

  function path(event) {
    if (!actions.creating() || event.defaultPrevented || isComposingInput(event) || event.key !== 'Enter') return;
    event.preventDefault();
    if (!event.repeat && actions.validPath()) void actions.save();
  }

  function keydown(event) {
    if (event.defaultPrevented || isComposingInput(event)) return;
    save(event);
    if (event.defaultPrevented || event.repeat || !conflictOpen() || document.querySelector?.('dialog[open]:not(#docSaveConflictDialog)')
      || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (['1', '2', '3'].includes(event.key)) {
      if (conflict.classList.contains('doc-conflict-force') && event.key !== '3') return;
      event.preventDefault();
      actions.resolve(event.key);
    } else if (event.key === 'Escape' && actions.pending()) {
      event.preventDefault();
      actions.resolve('cancel');
    }
  }

  return { save, path, keydown };
}
