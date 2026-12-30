import { createFieldEditor } from './app-field-editor.js';
import { bindTextControl, isComposingInput, replaceTextDraft } from './app-keyboard.js';
import { revealWritingCaret } from './app-source-reveal.js';
import { insertNativeText } from './app-native-text.js';
import { draftBlockType } from '../../engine/source-draft.mjs';

// Surface adapters render values supplied by the editor. Mode changes, field
// request ownership and round-tripping the source belong to the input model.
export function createInputView({ document, elements, labels, changed, refreshSource, assistant, templateRules, t }) {
  const { editFieldEditorEl: fields, editBlockEditorEl: blocks } = elements;
  let source = elements.editEditorEl;
  bindTextControl(source, next => { source = elements.editEditorEl = next; });
  let controller = null, lastBlock = null, filterInput = null;

  blocks?.addEventListener('focusin', ({ target }) => {
    if (target.classList?.contains('doc-block-editor-text')) lastBlock = target;
  });

  function labelBlock(label, editor) {
    const type = labels.typeLabels[editor.dataset.blockType] || labels.defaultBlockType;
    label.textContent = `${labels.blockTypePrefix} ${Number(editor.dataset.blockIndex) + 1} ${labels.blockTypeSeparator} ${type}`;
    editor.setAttribute('aria-label', label.textContent);
  }

  function renderBlocks(rows) {
    lastBlock = null;
    const fragment = document.createDocumentFragment();
    rows.forEach((row, index) => {
      const item = document.createElement('div');
      item.className = 'doc-block-editor-item';
      const label = document.createElement('div');
      label.className = 'doc-block-editor-label';
      const editor = document.createElement('textarea');
      editor.className = 'doc-block-editor-text';
      editor.rows = 2;
      editor.spellcheck = false;
      editor.dataset.blockType = row.type || 'text';
      editor.dataset.blockIndex = String(index);
      editor.value = row.value;
      labelBlock(label, editor);
      // A block can change kind while its original range still owns the
      // line breaks and native undo history. Update only the two labels.
      editor.addEventListener('input', () => {
        const type = draftBlockType(editor.value);
        if (type === editor.dataset.blockType) return;
        editor.dataset.blockType = type;
        labelBlock(label, editor);
      });
      item.appendChild(label);
      item.appendChild(editor);
      fragment.appendChild(item);
    });
    blocks.replaceChildren();
    blocks.appendChild(fragment);
  }

  function resize(editor) {
    if (!blocks?.clientHeight) return;
    // Shrinking to measure can clamp scrollTop. Restore it after all rows
    // have their new size. Only direct edits should immediately follow it.
    const top = blocks.scrollTop;
    const controls = editor ? [editor] : blocks.querySelectorAll('.doc-block-editor-text');
    for (const control of controls) control.style.height = 'auto';
    const heights = Array.from(controls, control => Math.max(72, control.scrollHeight + 2));
    controls.forEach((control, i) => { control.style.height = heights[i] + 'px'; });
    blocks.scrollTop = top;
    if (editor && !isComposingInput({ target: editor })) revealWritingCaret(editor, blocks);
  }

  function relabel() {
    for (const item of blocks?.querySelectorAll('.doc-block-editor-item') || []) {
      labelBlock(item.querySelector('.doc-block-editor-label'), item.querySelector('textarea'));
    }
    controller?.refreshLanguage();
  }

  function clear() {
    lastBlock = null;
    fields?.classList.add('is-hidden');
    if (controller) filterInput = controller.release();
    controller = null;
    fields?.replaceChildren(...(filterInput ? [filterInput] : []));
    blocks?.replaceChildren();
  }

  return {
    clear, renderBlocks, relabel, resize,
    source: () => source?.value || '',
    replace(value) { if (source) replaceTextDraft(source, value); refreshSource(); },
    focusSource: () => source?.focus(),
    focusBlock() {
      if (!lastBlock || !blocks.contains(lastBlock)) return;
      lastBlock.focus({ preventScroll: true });
      revealWritingCaret(lastBlock, blocks);
    },
    values: () => Array.from(blocks.querySelectorAll('.doc-block-editor-text'), el => el.value),
    resizeAll: () => resize(),
    fields: () => controller,
    focusFields() {
      // Field loading can outlive a click into the directory or another
      // tool. Only the mode switch and the outgoing surface yield focus.
      const active = document.activeElement;
      if (active && active !== document.body && active !== elements.editFieldModeBtnEl
        && active !== source && !blocks?.contains(active)) return;
      if (!document.querySelector('dialog[open]')) controller?.focus();
    },
    loadFields(content, model, options) {
      controller ||= createFieldEditor({ document, element: fields, changed, assistant, templateRules, translate: t, filterInput });
      filterInput = null;
      controller.load(content, model, options);
    },
    mediaInput(mode, preferred) {
      const field = mode === 'fields';
      // The document can still be previewed and its assets browsed without
      // picking a different field on the author's behalf.
      if (field && !controller?.acceptsMedia(preferred)) return { field, input: null };
      const inputs = field ? [preferred] : mode === 'blocks' ? Array.from(blocks.querySelectorAll('textarea')) : [source];
      const input = inputs.includes(preferred) ? preferred : inputs[0];
      if (!input) return null;
      return { input, field, mediaReference: field && controller?.isMediaReference(input),
        start: input.selectionStart ?? input.value.length, end: input.selectionEnd ?? input.value.length };
    },
    insert(context, text, checkDraft) {
      const { input, start, end } = context;
      const before = input.value, expected = before.slice(0, start) + text + before.slice(end);
      const readOnly = input.readOnly;
      input.focus();
      checkDraft();
      if (document.activeElement !== input || input.disabled || input.value !== before) {
        throw new Error(t('正在编辑的文档已变化，请重新选择插入位置。'));
      }
      // Use the same native history as typing and replacement. Do not
      // retry a rejected edit with setRangeText, which discards Undo.
      const { selectionStart, selectionEnd, selectionDirection } = input;
      try {
        input.readOnly = false;
        if (expected !== before) {
          input.setSelectionRange(start, end);
          // The reference or structured edit can deliberately select a
          // wider range. Check this range and the same owner after select.
          checkDraft({ start, end });
          if (document.activeElement !== input || input.value !== before || input.selectionStart !== start
            || input.selectionEnd !== end) throw new Error(t('正在编辑的文档已变化，请重新选择插入位置。'));
          try { insertNativeText(document, input, text); } catch { /* Check the actual edit below. */ }
          // A reference field temporarily selects the whole value. A
          // refused edit must leave the original caret valid for retry.
          if (input.value === before && document.activeElement === input
            && input.selectionStart === start && input.selectionEnd === end) {
            input.setSelectionRange(selectionStart, selectionEnd, selectionDirection);
          }
        }
      } finally { input.readOnly = readOnly; }
      if (context.field) controller?.refreshValues();
      else if (input !== source) resize(input);
      if (input.value !== expected) throw new Error(input.value === before
        ? t('当前浏览器无法保留撤销记录，未插入素材。')
        : t('素材引用未能完整插入，请检查草稿或撤销后重试。'));
    },
  };
}
