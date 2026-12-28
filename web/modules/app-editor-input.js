import { createFieldEditor } from './app-field-editor.js';

// Surface adapters render values supplied by the editor. Mode changes, field
// request ownership and round-tripping the source belong to the input model.
export function createInputView({ document, elements, labels, changed, refreshSource, assistant, templateRules, t }) {
  const { editEditorEl: source, editFieldEditorEl: fields, editBlockEditorEl: blocks } = elements;
  let controller = null;

  function labelBlock(label, editor) {
    const type = labels.typeLabels[editor.dataset.blockType] || labels.defaultBlockType;
    label.textContent = `${labels.blockTypePrefix} ${Number(editor.dataset.blockIndex) + 1} ${labels.blockTypeSeparator} ${type}`;
    editor.setAttribute('aria-label', label.textContent);
  }

  function renderBlocks(rows) {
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
      item.appendChild(label);
      item.appendChild(editor);
      fragment.appendChild(item);
    });
    blocks.replaceChildren();
    blocks.appendChild(fragment);
  }

  function resize(editor) {
    if (!editor?.scrollHeight) return;
    editor.style.height = 'auto';
    editor.style.height = Math.max(72, editor.scrollHeight + 2) + 'px';
  }

  function relabel() {
    for (const item of blocks?.querySelectorAll('.doc-block-editor-item') || []) {
      labelBlock(item.querySelector('.doc-block-editor-label'), item.querySelector('textarea'));
    }
    controller?.refreshLanguage();
  }

  function clear() {
    controller?.stopRule();
    controller = null;
    fields?.classList.add('is-hidden');
    fields?.replaceChildren();
    blocks?.replaceChildren();
  }

  return {
    clear, renderBlocks, relabel, resize,
    source: () => source?.value || '',
    replace(value) { if (source) source.value = value; refreshSource(); },
    focusSource: () => source?.focus(),
    values: () => Array.from(blocks.querySelectorAll('.doc-block-editor-text'), el => el.value),
    resizeAll: () => blocks?.querySelectorAll('.doc-block-editor-text').forEach(resize),
    fields: () => controller,
    loadFields(content, model) {
      controller ||= createFieldEditor({ document, element: fields, changed, assistant, templateRules, translate: t });
      controller.load(content, model);
    },
    mediaInput(mode, preferred) {
      const field = mode === 'fields';
      const inputs = field ? controller?.textInputs() || [] : mode === 'blocks' ? Array.from(blocks.querySelectorAll('textarea')) : [source];
      const input = inputs.includes(preferred) ? preferred : inputs[0];
      if (!input) return null;
      return { input, field, mediaReference: field && controller?.isMediaReference(input),
        start: input.selectionStart ?? input.value.length, end: input.selectionEnd ?? input.value.length };
    },
    insert(context, text) {
      context.input.setRangeText(text, context.start, context.end, 'end');
      context.input.focus();
      if (context.field) controller?.refreshValues();
      else resize(context.input);
    },
  };
}
