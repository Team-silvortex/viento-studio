import { bindTextControl, isComposingInput, trackInputComposition } from './app-keyboard.js';
import { protectTextHistory } from './app-native-text.js';
import { bindEditorHistory } from './app-editor-history.js';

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
  trackInputComposition(document);
  bindEditorHistory(document);
  protectTextHistory(document, '#docEditPanel textarea, #projectTypeForm textarea, #docFieldEditor .doc-field-input[type="text"]', {
    rows: '#docFieldEditor, #docBlockEditor',
    filter: '.doc-field-modified-filter input',
  });
  el.editPanelEl?.addEventListener('viento-edit-incomplete', event => actions.textIncomplete(event.detail));
  const click = (button, run) => button?.addEventListener('click', () => run());
  const narrow = window.matchMedia?.('(max-width: 760px)');
  let wideCollapsed = false;
  actions.sidebar(Boolean(narrow?.matches));
  narrow?.addEventListener?.('change', event => {
    // Narrow windows use an overlay. Opening or dismissing it should not
    // replace the author's side-by-side layout when the window widens.
    if (!event.matches) return actions.sidebar(wideCollapsed);
    wideCollapsed = el.sidebarToggleBtnEl?.getAttribute('aria-expanded') === 'false';
    if (actions.inSession()) actions.sidebar(true);
  });
  click(el.sidebarToggleBtnEl, actions.toggleSidebar);
  click(el.sidebarBackdropEl, () => actions.sidebar(true));

  bindTextControl(el.searchInput, next => { el.searchInput = next; }, {
    input: actions.search, compositionstart: actions.beginComposition, compositionend: actions.endComposition,
  });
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
  bindTextControl(el.createPathInputEl, null, {
    input: () => actions.pathChanged(true), blur: () => actions.pathChanged(false), keydown: actions.pathKeydown,
  });
  bindTextControl(el.editEditorEl, null, { input: actions.sourceChanged });
  el.editBlockEditorEl?.addEventListener('input', ({ target }) => {
    if (target?.classList?.contains('doc-block-editor-text')) actions.blockChanged(target);
  });
  for (const event of ['pointerdown', 'click', 'keydown']) document.addEventListener(event, actions.interaction, true);

  // Find, Go to and other commands can return focus while Enter is still
  // down. Its repeat must not replace the selection the author just found.
  let enterOrigin;
  document.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    const target = event.target;
    if (!event.repeat) { enterOrigin = target; return; }
    if (!enterOrigin || target === enterOrigin || isComposingInput(event)) return;
    if (target === el.editEditorEl || (target?.tagName === 'TEXTAREA'
      && (el.editBlockEditorEl?.contains(target) || el.editFieldEditorEl?.contains(target)))) event.preventDefault();
  }, true);
  document.addEventListener('keyup', event => { if (event.key === 'Enter') enterOrigin = null; }, true);

  if (el.saveConflictDialogEl) {
    click(el.saveConflictReloadBtnEl, () => actions.conflict('1'));
    click(el.saveConflictKeepBtnEl, () => actions.conflict('2'));
    click(el.saveConflictForceBtnEl, () => actions.conflict('3'));
    click(el.saveConflictCancelBtnEl, () => actions.conflict('cancel'));
    el.saveConflictDialogEl.addEventListener('cancel', event => {
      event.preventDefault();
      actions.conflict('cancel');
    });
    el.saveConflictDialogEl.addEventListener('close', () => {
      // The first close event may arrive after the second prompt has opened.
      if (!el.saveConflictDialogEl.open && !el.saveConflictDialogEl.classList.contains('is-hidden')) actions.conflict('cancel');
    });
    el.saveConflictDialogEl.addEventListener('click', ({ target }) => {
      if (target === el.saveConflictDialogEl || target.classList?.contains('doc-conflict-backdrop')) actions.conflict('cancel');
    });
  }

  followWritingSelection(window, document, el, actions);
  window.addEventListener('keydown', actions.keydown);
  window.addEventListener('error', event => actions.error(event.error || event.message || event.type));
  window.addEventListener('unhandledrejection', event => actions.rejection(event.reason));
  window.addEventListener('beforeunload', event => guardEditorUnload(event, document, actions.pending()));
}

// The directory may change width again in the media-query callback after
// resize. Follow an active edit once the layout settles, unless the author
// scrolled away to read. A delayed callback must never follow a new owner.
function followWritingSelection(window, document, el, { resize, revealInput }) {
  const panel = el.editPanelEl;
  if (!panel || !revealInput) return window.addEventListener('resize', resize);
  let reading = false, queued = false;
  for (const event of ['wheel', 'touchmove']) {
    panel.addEventListener(event, () => { reading = true; }, { passive: true });
  }
  for (const event of ['focusin', 'pointerdown', 'keydown', 'input']) {
    panel.addEventListener(event, () => { reading = false; });
  }
  function follow() {
    const input = document.activeElement;
    if (reading || queued || input?.tagName !== 'TEXTAREA'
      || (input !== el.editEditorEl && !el.editBlockEditorEl?.contains(input)
        && !el.editFieldEditorEl?.contains(input))) return;
    queued = true;
    window.requestAnimationFrame(() => {
      queued = false;
      if (!reading && document.activeElement === input && !isComposingInput({ target: input })) revealInput();
    });
  }
  if (!window.ResizeObserver) return window.addEventListener('resize', () => { resize(); follow(); });
  // An image preview can change the writing width without a window event.
  // Reflow the block list even while reading, but don't force it to scroll.
  const observer = new window.ResizeObserver(entries => {
    if (entries.some(entry => entry.target === el.editBlockEditorEl)) resize();
    follow();
  });
  for (const pane of [el.docEditorWrapEl, el.editBlockEditorEl, el.editFieldEditorEl, panel.closest('.content-frame')]) {
    if (pane) observer.observe(pane);
  }
}
