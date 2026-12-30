import { canonicalizeSourcePath, getSourcePath } from '../../engine/editor-workspace.mjs';
import { editorSourcePreview } from '../../engine/editor-source-cache.mjs';

// The selected document can have a display-only preview. Entering Edit
// always installs the verified source and baseline before showing the input.
export function createEditorSourceView(host) {
  const { state, replace, elements, labels, t } = host;
  const { editPathEl: pathLabel } = elements;

  function label(doc) {
    if (!pathLabel) return;
    const path = canonicalizeSourcePath(getSourcePath(doc));
    pathLabel.textContent = path ? t`源文件：${path}` : labels.sourcePrefix + labels.sourceMissing;
    pathLabel.setAttribute('title', path);
  }

  function preview(doc) {
    label(doc);
    if (elements.editEditorEl) replace(editorSourcePreview(doc));
  }

  function open(doc, focus, current) {
    label(doc);
    const editor = elements.editEditorEl;
    if (editor) {
      editor.setSelectionRange?.(0, 0);
      editor.scrollTop = 0;
    }
    // Publishing the draft can synchronously change the selection.
    host.edit(doc, true, { focus: false });
    if (focus && current()) editor?.focus();
  }

  function update(doc) {
    const enabled = host.editable();
    host.panel(enabled);
    if (state.isCreating || state.isEditing && state.activeEditPath === doc.path) {
      host.refresh();
      return;
    }
    // The preview owns its progress until the new list is on screen.
    if (!state.isRebuilding) host.status('');
    const canEdit = enabled && host.canEdit(doc);
    if (canEdit) preview(doc);
    else {
      if (pathLabel) {
        pathLabel.textContent = enabled ? labels.nonEditableDoc : labels.browseMode;
        pathLabel.removeAttribute('title');
      }
      if (elements.editEditorEl) replace('');
    }
    host.controls({ isEditing: false, isCreating: false, canEdit });
    if (enabled) host.permissions();
  }

  return Object.freeze({ open, label, preview, update });
}
