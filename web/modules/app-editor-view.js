// Only this adapter knows the shell's DOM structure and translated labels.
// Rendering a new snapshot never replaces input nodes or their contents.
export function createEditorView(elements, labels, t) {
  const {
    workspaceShellEl, sidebarToggleBtnEl, sidebarToggleLabelEl, sidebarBackdropEl,
    modeBrowseBtnEl, modeEditBtnEl, modeStateEl, editPanelEl, editPathEl,
    editCreateBtnEl, editBtnEl, editSaveBtnEl, editCancelBtnEl, editRebuildBtnEl,
    createPathWrapEl, createTypeWrapEl, createTypeSelectEl,
    editModeBarEl, editSourceModeBtnEl, editBlockModeBtnEl, editFieldModeBtnEl,
    docEditorWrapEl, editBlockEditorEl, editFieldEditorEl,
  } = elements;

  function layout({ editMode, session, creating, collapsed }) {
    workspaceShellEl?.classList.toggle('is-editor-mode', editMode);
    workspaceShellEl?.classList.toggle('is-writing', session);
    workspaceShellEl?.classList.toggle('is-creating', creating);
    workspaceShellEl?.classList.toggle('is-sidebar-collapsed', collapsed);
    if (sidebarToggleBtnEl) {
      sidebarToggleBtnEl.hidden = !editMode;
      sidebarToggleBtnEl.setAttribute('aria-expanded', String(!collapsed));
      sidebarToggleBtnEl.setAttribute('aria-label', collapsed ? t('显示文档目录') : t('收起文档目录'));
      sidebarToggleBtnEl.setAttribute('title', collapsed ? t('显示文档目录') : t('收起目录，专注编辑'));
    }
    if (sidebarToggleLabelEl) sidebarToggleLabelEl.textContent = collapsed ? t('显示目录') : t('收起目录');
    if (sidebarBackdropEl) sidebarBackdropEl.hidden = !editMode || collapsed;
  }

  function toggle(button, active, enabled, className) {
    if (!button) return;
    button.classList.toggle(className, active);
    button.setAttribute('aria-pressed', String(active));
    button.disabled = !enabled;
    button.setAttribute('aria-disabled', String(!enabled));
  }

  function modeButtons(view) {
    toggle(modeBrowseBtnEl, !view.editMode, view.browseEnabled, 'mode-btn-active');
    toggle(modeEditBtnEl, view.editMode, view.editModeEnabled, 'mode-btn-active');
  }

  function mode(view, unavailableText) {
    layout(view);
    modeButtons(view);
    const unavailable = view.modeStatus === 'unavailable';
    const message = unavailable ? unavailableText() : labels.modeState[view.modeStatus];
    if (modeStateEl) modeStateEl.textContent = message;
    if (unavailable) modeEditBtnEl?.setAttribute('title', message);
    else modeEditBtnEl?.removeAttribute('title');
  }

  function inputs(view) {
    editModeBarEl?.classList.toggle('is-hidden', !view.session);
    toggle(editSourceModeBtnEl, view.input === 'source', view.sourceEnabled, 'doc-btn-active');
    toggle(editBlockModeBtnEl, view.input === 'blocks', view.blocksEnabled, 'doc-btn-active');
    toggle(editFieldModeBtnEl, view.input === 'fields', view.fieldsEnabled, 'doc-btn-active');
    if (docEditorWrapEl) docEditorWrapEl.hidden = view.input !== 'source';
    const { editEditorEl } = elements;
    if (editEditorEl) {
      editEditorEl.disabled = view.input !== 'source';
      editEditorEl.readOnly = view.busy;
    }
    editBlockEditorEl?.classList.toggle('is-hidden', view.input !== 'blocks');
    editBlockEditorEl?.querySelectorAll('textarea').forEach(editor => { editor.readOnly = view.busy; });
    editFieldEditorEl?.classList.toggle('is-hidden', view.input !== 'fields');
  }

  function action(button, state) {
    if (!button) return;
    button.hidden = !state.visible;
    button.disabled = !state.enabled;
  }

  function saveLabel(view) {
    switch (view.progress) {
      case 'export': return t('正在导出…');
      case 'media': return t('正在插入素材…');
      case 'rebuild': return t('更新预览中…');
      case 'save': return t('保存中…');
      default: return view.creating ? t('创建文档') : labels.pageShell.saveButtonText;
    }
  }

  function controls(view) {
    layout(view);
    modeButtons(view);
    inputs(view);
    editPanelEl?.setAttribute('aria-busy', String(view.writing));
    action(editCreateBtnEl, view.create);
    action(editBtnEl, view.edit);
    action(editSaveBtnEl, view.save);
    action(editCancelBtnEl, view.cancel);
    action(editRebuildBtnEl, view.rebuild);
    if (editBtnEl) {
      editBtnEl.textContent = view.editing ? labels.editButtons.returnText : labels.editButtons.editText;
      editBtnEl.classList.toggle('doc-btn-ghost', view.editing);
    }
    if (editSaveBtnEl) {
      const label = saveLabel(view);
      editSaveBtnEl.textContent = label;
      editSaveBtnEl.setAttribute('title', view.progress ? label : `${label}（Ctrl / ⌘ + S）`);
      editSaveBtnEl.classList.toggle('doc-btn-success', view.save.visible);
    }
    createPathWrapEl?.classList.toggle('is-hidden', !view.creating);
    createTypeWrapEl?.classList.toggle('is-hidden', !view.creating);
    if (elements.createPathInputEl) elements.createPathInputEl.disabled = !view.pathEnabled;
    if (createTypeSelectEl) createTypeSelectEl.disabled = !view.typeEnabled;
    if (!view.editMode && editPathEl) editPathEl.textContent = labels.editPath.noBackend;
  }

  return { layout, modeButtons, mode, inputs, controls };
}
