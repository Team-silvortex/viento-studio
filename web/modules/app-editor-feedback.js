import { normalizeDocumentVersion } from '../../engine/document-contract.mjs';

// Prompts retain their payload across a language change. Neither the dialog
// nor the progress indicator owns the save decision or a source revision.
export function createEditorFeedback(elements, { messages, labels, t, language, translate, status }) {
  const {
    editMetricsEl, editDirtyIndicatorEl, editSaveBtnEl, editRebuildBtnEl,
    saveConflictDialogEl: dialog, saveConflictDialogTitleEl: title, saveConflictDialogMessageEl: message,
    saveConflictDialogWarningEl: warning, saveConflictReloadBtnEl: reload, saveConflictKeepBtnEl: keep,
    saveConflictForceBtnEl: overwrite,
  } = elements;
  let pending = null, timer = null, started = 0, progressText = '';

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
    title.classList.toggle('doc-conflict-dialog-title-danger', force);
    warning?.classList.toggle('is-hidden', !force);
    if (warning && force) warning.textContent = confirm.forceWarning;
  }

  function resolve(action) {
    const previous = pending;
    pending = null;
    dialog?.classList.add('is-hidden');
    previous?.resolve(action);
  }

  function ask(payload, { mode } = {}) {
    if (!dialog || !title || !message) return Promise.resolve('cancel');
    if (pending) resolve('cancel');
    return new Promise(done => {
      pending = { payload, force: mode === 'force', resolve: done };
      refreshConflict();
      dialog.classList.remove('is-hidden');
    });
  }

  function draft({ editing, creating, dirty, characters, lines }) {
    const active = editing || creating;
    if (editDirtyIndicatorEl) {
      editDirtyIndicatorEl.classList.toggle('is-hidden', !active);
      editDirtyIndicatorEl.classList.toggle('is-unsaved', dirty);
      editDirtyIndicatorEl.textContent = dirty ? t('未保存') : creating ? t('新草稿') : t('与文件一致');
    }
    editSaveBtnEl?.classList.toggle('doc-btn-unsaved', dirty);
    if (editMetricsEl) {
      editMetricsEl.textContent = active ? t`${characters.toLocaleString(language())} 字 · ${lines} 行` : '';
    }
  }

  function elapsed() {
    return `${(Math.max(0, Date.now() - started) / 1000).toFixed(1)}s`;
  }

  function progress(active, owns) {
    clearInterval(timer);
    timer = null;
    const button = editRebuildBtnEl;
    button?.classList.toggle('is-loading', active);
    if (!active) {
      if (progressText && elements.editStatusEl?.textContent === progressText) status('');
      progressText = '';
      if (button) button.textContent = translate(button.dataset.rebuildText || labels.rebuildIndex);
      return;
    }
    started = Date.now();
    if (button) button.dataset.rebuildText = button.textContent || labels.rebuildIndex;
    function tick() {
      if (!owns() || progressText && elements.editStatusEl?.textContent !== progressText) return;
      const time = elapsed();
      if (button && !button.hidden) button.textContent = messages.rebuildInProgress + ' ' + time;
      progressText = messages.rebuildStarting + ' ' + time;
      status(progressText);
    }
    tick();
    timer = setInterval(tick, 300);
  }

  return { ask, resolve, refreshConflict, draft, progress, elapsed, get pending() { return Boolean(pending); } };
}
