import { normalizeDocumentVersion } from '../../engine/document-contract.mjs';
import { revealWritingCaret } from './app-source-reveal.js';

// Prompts retain their payload across a language change. Neither the dialog
// nor the progress indicator owns the save decision or a source revision.
export function createEditorFeedback(elements, { messages, labels, t, language, translate, draftWarning }) {
  const {
    editMetricsEl, editDirtyIndicatorEl, editSaveBtnEl, editRebuildBtnEl, editStatusEl,
    saveConflictDialogEl: dialog, saveConflictDialogTitleEl: title, saveConflictDialogMessageEl: message,
    saveConflictDialogWarningEl: warning, saveConflictReloadBtnEl: reload, saveConflictKeepBtnEl: keep,
    saveConflictForceBtnEl: overwrite, saveConflictCancelBtnEl: cancel,
  } = elements;
  let pending = null, returnedInput = null, timer = null, started = 0, indexReport = null;
  // Keep the owner of a temporary notice independent of its translated
  // text. A newer diagnostic takes priority, even with identical wording.
  let notice = null, currentDraft = null;

  function display(message) {
    const text = String(message ?? '').trim();
    if (!editStatusEl || editStatusEl.textContent === text) return;
    editStatusEl.textContent = text;
    editStatusEl.className = text ? 'doc-edit-status is-visible' : 'doc-edit-status';
  }

  function status(message) {
    // A progress message or field visit may cover a draft warning. Resolve
    // it against the current filename and template when the overlay ends.
    const warning = !message && draftWarning();
    if (warning) return localizedStatus(warning);
    notice = null;
    display(message);
  }

  function relabelStatus() {
    if (notice) display(notice.render());
    else if (editStatusEl) display(translate(editStatusEl.textContent));
  }

  function localizedStatus(render) {
    notice = { render, retire: () => false };
    relabelStatus();
  }

  function pathStatus(renderError, changed) {
    if (renderError) {
      notice = { render: renderError, retire: () => false, pathError: true };
      relabelStatus();
    } else if (changed || notice?.pathError) status('');
  }

  function invalidFields(corrected) {
    notice = { render: () => t('请先修正标记的字段，再保存。'), retire: corrected };
    relabelStatus();
  }

  // An interrupted conflict read can end without a replacement notice.
  // The final draft publication retires only this save's progress.
  function saving(active) {
    notice = { render: () => messages.savingSource, retire: () => !active() };
    relabelStatus();
  }

  function atDraft(message) {
    const owner = currentDraft;
    notice = { render: () => translate(message), retire: () => currentDraft !== owner };
    relabelStatus();
  }

  function refreshConflict() {
    if (!pending) return;
    const { payload, force } = pending;
    const version = normalizeDocumentVersion(payload?.currentVersion).replace(/^sha256:/, '').slice(0, 8) || '—';
    const modified = typeof payload?.lastModified === 'string' ? payload.lastModified : '';
    const latest = modified ? `${version}（${modified}）` : version;
    const confirm = messages.forceSaveConfirmMessages, options = messages.saveConflictOptions;
    title.textContent = force ? messages.forceSaveConfirmTitle : messages.saveConflictTitle;
    message.textContent = (force
      ? [confirm.confirmTitle, confirm.versionLabelPrefix + latest, confirm.overwriteWarn, confirm.finalConfirm]
      : [messages.saveConflictHeader(latest), options.loadLatest, options.keepDraft, options.forceSave]).join('\n');
    reload?.classList.toggle('is-hidden', force);
    keep?.classList.toggle('is-hidden', force);
    if (overwrite) overwrite.textContent = force ? confirm.forceButton : messages.forceSaveActionButton;
    dialog.classList.toggle('doc-conflict-force', force);
    dialog.setAttribute('aria-describedby', force
      ? 'docSaveConflictDialogMessage docSaveConflictDialogWarning' : 'docSaveConflictDialogMessage');
    title.classList.toggle('doc-conflict-dialog-title-danger', force);
    warning?.classList.toggle('is-hidden', !force);
    if (warning && force) warning.textContent = confirm.forceWarning;
  }

  // A native modal can return focus to the right control while collapsing
  // its range to the beginning. Let the browser choose the focus owner.
  function rememberSelection() {
    const input = dialog.ownerDocument?.activeElement;
    if (!input || !elements.editPanelEl?.contains(input) || input.selectionEnd == null) return;
    const { value, selectionStart, selectionEnd, selectionDirection, scrollTop, scrollLeft } = input;
    return () => {
      if (dialog.ownerDocument.activeElement !== input || input.value !== value) return;
      if (selectionEnd > 0 && input.selectionStart === 0 && input.selectionEnd === 0) {
        input.setSelectionRange(selectionStart, selectionEnd, selectionDirection);
        input.scrollTop = scrollTop;
        input.scrollLeft = scrollLeft;
      }
      if (input.selectionStart === selectionStart && input.selectionEnd === selectionEnd) return input;
    };
  }

  // The toolbar and footer can wrap onto extra rows when a save finishes
  // or labels change. Reveal the existing focus without calling focus().
  function revealActiveInput() {
    const panel = elements.editPanelEl, input = panel?.ownerDocument?.activeElement;
    if (input?.selectionStart != null && panel.contains(input)) {
      input.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      if (input.clientHeight && input.matches?.('textarea')) {
        revealWritingCaret(input, input.closest('.doc-block-editor') || input, editStatusEl?.closest('.doc-edit-footer'));
      }
    }
  }

  function finishSave() {
    const reveal = returnedInput && dialog.ownerDocument.activeElement === returnedInput;
    returnedInput = null;
    if (reveal) revealActiveInput();
  }

  function resolve(action) {
    const previous = pending;
    pending = null;
    if (dialog?.open) dialog.close();
    dialog?.classList.add('is-hidden');
    previous?.resolve(action);
    returnedInput = previous?.restore?.();
  }

  function ask(payload, { mode } = {}) {
    if (!dialog || !title || !message) return Promise.resolve('cancel');
    if (pending) resolve('cancel');
    return new Promise(done => {
      pending = { payload, force: mode === 'force', resolve: done, restore: rememberSelection() };
      refreshConflict();
      // A second Enter must not confirm an overwrite. Let the modal own
      // focus and return it to the initiating editor on dismissal.
      const safe = pending.force ? cancel : keep;
      if (keep) keep.autofocus = keep === safe;
      if (cancel) cancel.autofocus = cancel === safe;
      dialog.classList.remove('is-hidden');
      try { dialog.showModal?.(); } catch { resolve('cancel'); return; }
      if (message.parentElement) message.parentElement.scrollTop = 0;
      safe?.focus({ preventScroll: true });
    });
  }

  function draft(summary, review) {
    currentDraft = summary;
    const { editing, creating, dirty, characters, lines } = summary;
    const active = editing || creating;
    if (notice?.retire(dirty)) status('');
    if (editDirtyIndicatorEl) {
      editDirtyIndicatorEl.classList.toggle('is-hidden', !active);
      editDirtyIndicatorEl.classList.toggle('is-unsaved', dirty || Boolean(review));
      const label = dirty ? t('未保存') : creating ? t('新草稿') : t('与文件一致');
      const warning = review === 'conflict' ? t('文件已在外部更改') : review === 'missing' ? t('找不到原文件') : '';
      editDirtyIndicatorEl.textContent = review === 'unconfirmed' ? t('保存结果待核对')
        : warning ? [dirty && label, warning].filter(Boolean).join(' · ') : label;
    }
    editSaveBtnEl?.classList.toggle('doc-btn-unsaved', dirty);
    if (editMetricsEl) {
      editMetricsEl.textContent = active ? t`${characters.toLocaleString(language())} 字 · ${lines} 行` : '';
    }
  }

  function elapsed() {
    return `${(Math.max(0, Date.now() - started) / 1000).toFixed(1)}s`;
  }

  function refreshing() {
    return messages.rebuildStarting + ' ' + elapsed();
  }

  function complete() {
    if (notice?.render !== refreshing) return;
    const time = elapsed();
    notice.render = () => messages.rebuildSuccess + messages.rebuildElapsedTemplate(time);
    relabelStatus();
  }

  // The catalog reader can report an error before the same refresh rejects.
  // Keep that identity only until this progress interval ends.
  function indexReported(error) { indexReport = { error }; }
  function wasIndexReported(error) { return indexReport !== null && indexReport.error === error; }

  function progress(active, owns) {
    indexReport = null;
    clearInterval(timer);
    timer = null;
    const button = editRebuildBtnEl;
    button?.classList.toggle('is-loading', active);
    if (!active) {
      if (notice?.render === refreshing) status('');
      if (button) button.textContent = translate(button.dataset.rebuildText || labels.rebuildIndex);
      return;
    }
    started = Date.now();
    notice = { render: refreshing, retire: dirty => dirty };
    if (button) button.dataset.rebuildText = button.textContent || labels.rebuildIndex;
    function tick() {
      if (!owns() || notice?.render !== refreshing) return;
      if (button && !button.hidden) button.textContent = messages.rebuildInProgress + ' ' + elapsed();
      relabelStatus();
    }
    tick();
    timer = setInterval(tick, 300);
  }

  return { ask, resolve, finishSave, refreshConflict, draft, status, relabelStatus, revealActiveInput, localizedStatus, pathStatus, invalidFields, saving, atDraft, progress, complete,
    indexReported, wasIndexReported, get pending() { return Boolean(pending); } };
}
