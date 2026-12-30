import { bindTextControl, replaceTextDraft } from './app-keyboard.js';

const preference = 'doc-site-create-type';

// The host owns controls and preferences. Displaying a path never decides
// whether a file can be created or publishes a write.
export function createDocumentForm({ document, elements, storage, paths, labels }) {
  const { createTypeSelectEl: select, createTypeNameEl: typeName, editPathEl: caption,
    contentEl: reader, editSaveBtnEl: save } = elements;
  let input = elements.createPathInputEl;
  bindTextControl(input, next => { input = elements.createPathInputEl = next; });

  function showType(type) {
    if (select) select.value = type;
    // The closed native select can clip the only distinguishing suffix.
    // Show the accepted type, including when a pending choice is cancelled.
    if (typeName) typeName.textContent = paths.getCreateTypeLabel(type);
  }

  function showCaption(type, value) {
    if (!caption) return;
    caption.textContent = labels.sourcePrefix + paths.getCreateTypeLabel(type) + labels.sourceTypeSuffix + value;
    caption.title = value;
  }

  function options(type) {
    if (!select) return;
    select.replaceChildren();
    for (const id of paths.getCreateTypeDisplayList()) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = paths.getCreateTypeLabel(id);
      select.appendChild(option);
    }
    showType(type);
  }

  function path(type, { value, isValid }, { preserveInput = false, newDraft = false } = {}) {
    if (input) {
      if (newDraft) replaceTextDraft(input, value);
      else if (!preserveInput && input.value !== value) input.value = value;
      input.classList.toggle('is-invalid', !isValid);
      input.setAttribute('aria-invalid', String(!isValid));
    }
    showCaption(type, value);
  }

  return {
    options, path, showType,
    selected: () => select?.value || '',
    value: () => input?.value || '',
    remember(type) {
      try { storage()?.setItem(preference, type); } catch { /* Preferences are optional. */ }
    },
    stored() {
      try { return storage()?.getItem(preference) || ''; } catch { return ''; }
    },
    relabel(type, creating) {
      for (const option of select?.querySelectorAll('option') || []) option.textContent = paths.getCreateTypeLabel(option.value);
      if (creating) {
        showType(type);
        showCaption(type, input?.value || '');
      }
    },
    saveEnabled(enabled) { if (save) save.disabled = !enabled; },
    reset(type) {
      if (input) {
        replaceTextDraft(input);
        input.classList.remove('is-invalid');
        input.removeAttribute('aria-invalid');
      }
      showType(type);
    },
    open() {
      if (!reader) return;
      reader.classList.add('is-hidden');
      reader.hidden = true;
      reader.classList.remove('is-empty');
    },
    start() {
      const source = elements.editEditorEl;
      if (!source) return;
      source.setSelectionRange?.(0, 0);
      source.scrollTop = 0;
    },
    focus() {
      const source = elements.editEditorEl;
      if (!source || document.querySelector?.('dialog[open]')) return false;
      source.focus({ preventScroll: true });
      return true;
    },
  };
}
