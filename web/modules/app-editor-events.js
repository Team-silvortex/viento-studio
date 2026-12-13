// Dialogs predating the common close guard remain covered until they expose
// the shared marker. Scope the selector to explicit owners of pending work.
const guardedDialog = [
  'dialog[data-viento-close-guard="true"]', '#sceneAudioDialog', '#sceneBehaviorLinksDialog',
  '#sceneMaterializeDialog', '#sceneCompositionCreateDialog', '#scriptCreateDialog',
  '#sceneBehaviorCreateDialog', '#sceneBehaviorsDialog', '#projectSettingsDialog',
  '#worldBrowserDialog', '#sceneCreateDialog', '#sceneLayoutDialog', '#objectProjectionDialog',
].flatMap(name => [name + '[data-dirty="true"]', name + '[aria-busy="true"]']).join(', ');

export function guardEditorUnload(event, document, { dirty, parked, writing }) {
  if (!dirty && !parked && !writing && !document.querySelector(guardedDialog)) return;
  event.preventDefault();
  event.returnValue = '';
}

// The page owns these listeners. Project reloads only replace editor data.
// Handlers resolve the current selection when invoked.
export function bindEditorEvents({ window, document, elements: el }, actions) {
  const click = (button, run) => button?.addEventListener('click', () => run());
  const narrow = window.matchMedia?.('(max-width: 760px)');
  actions.sidebar(Boolean(narrow?.matches));
  narrow?.addEventListener?.('change', event => {
    if (event.matches && actions.inSession()) actions.sidebar(true);
  });
  click(el.sidebarToggleBtnEl, actions.toggleSidebar);
  click(el.sidebarBackdropEl, () => actions.sidebar(true));

  el.searchInput.addEventListener('input', actions.search);
  el.searchInput.addEventListener('compositionstart', actions.beginComposition);
  el.searchInput.addEventListener('compositionend', actions.endComposition);
  click(el.searchClearEl, actions.clearSearch);
  click(el.loadRetryBtnEl, actions.retry);
  click(el.runtimeErrorClearBtnEl, actions.clearErrors);
  el.runtimeErrorListEl?.addEventListener('click', actions.inspectError);

  click(el.editBtnEl, actions.toggleEdit);
  click(el.editCreateBtnEl, actions.create);
  click(el.editCancelBtnEl, actions.cancel);
  click(el.editSaveBtnEl, actions.save);
  click(el.editRebuildBtnEl, actions.rebuild);
  click(el.modeBrowseBtnEl, () => actions.mode('browse'));
  click(el.modeEditBtnEl, () => actions.mode('edit'));
  click(el.editSourceModeBtnEl, () => actions.inputMode('source'));
  click(el.editBlockModeBtnEl, () => actions.inputMode('blocks'));
  click(el.editFieldModeBtnEl, () => actions.inputMode('fields'));
  el.createTypeSelectEl?.addEventListener('change', actions.typeChanged);
  el.createPathInputEl?.addEventListener('input', () => actions.pathChanged(true));
  el.createPathInputEl?.addEventListener('blur', () => actions.pathChanged(false));
  el.createPathInputEl?.addEventListener('keydown', actions.pathKeydown);
  el.editEditorEl?.addEventListener('input', actions.sourceChanged);
  el.editBlockEditorEl?.addEventListener('input', ({ target }) => {
    if (target?.classList?.contains('doc-block-editor-text')) actions.blockChanged(target);
  });
  for (const event of ['pointerdown', 'click', 'keydown']) document.addEventListener(event, actions.interaction, true);

  if (el.saveConflictDialogEl) {
    click(el.saveConflictReloadBtnEl, () => actions.conflict('1'));
    click(el.saveConflictKeepBtnEl, () => actions.conflict('2'));
    click(el.saveConflictForceBtnEl, () => actions.conflict('3'));
    click(el.saveConflictCancelBtnEl, () => actions.conflict('cancel'));
    el.saveConflictDialogEl.addEventListener('click', ({ target }) => {
      if (target === el.saveConflictDialogEl || target.classList?.contains('doc-conflict-backdrop')) actions.conflict('cancel');
    });
  }

  window.addEventListener('resize', actions.resize);
  window.addEventListener('keydown', actions.keydown);
  window.addEventListener('error', event => actions.error(event.error || event.message || event.type));
  window.addEventListener('unhandledrejection', event => actions.rejection(event.reason));
  window.addEventListener('beforeunload', event => guardEditorUnload(event, document, actions.pending()));
}
