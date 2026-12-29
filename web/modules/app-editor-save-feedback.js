import { API_ERRORS } from '../../engine/document-contract.mjs';

// Translate outcomes when displayed, using the current language. A notice
// never reads a draft, submits a write or retries a completed operation.
export function createEditorSaveFeedback({ t, labels, messages, statusText, report, friendly }) {
  function mismatch() {
    return t('目录不属于当前作品。已保留草稿，请重新加载原作品目录后再保存。');
  }

  function notice(kind, detail) {
    const notices = {
      mismatch,
      keep: () => messages.conflictKeepDraftMessage,
      reload: () => messages.conflictReloadMessage,
      'reload-error': () => `${messages.readLatestSourceFailure}：${detail}`,
      'missing-version': () => messages.lockVersionMissing,
      saving: () => messages.savingSource,
      cancelled: () => messages.saveConflictCancelled,
      unconfirmed: () => t('无法确认这次保存的结果。已保留草稿，请先核对文件内容再决定是否重试。'),
    };
    statusText(notices[kind]());
  }

  function failure({ error, code, status, reviewed }, creating) {
    if (creating && code === API_ERRORS.alreadyExists) return statusText(messages.createPathExists);
    if (status === 400 && code === API_ERRORS.missingContent) return statusText(messages.saveMissingContent);
    if (!creating && status === 404 && code === API_ERRORS.docNotFound) return statusText(messages.saveDocMissing);
    if (!creating && status === 409 && code === API_ERRORS.missingExpectedVersion) return statusText(messages.lockVersionMissing);
    if (reviewed && status === 409 && code === API_ERRORS.conflict) {
      return statusText(t('确认期间文件再次更改。未覆盖文件，草稿已保留。请再次保存以核对最新版本。'));
    }
    const message = friendly(error);
    if (!creating && status === 409) return statusText(`${messages.saveConflict}：${message}`);
    const label = creating ? labels.createDoc : labels.saveDoc;
    const detail = creating && (code === API_ERRORS.badPath || status === 400)
      ? message : report(label, error) || message;
    statusText(t`${label}失败：${detail}`);
  }

  function refreshFailed(error) {
    const detail = report(labels.rebuildIndex, error) || friendly(error);
    statusText(t`${labels.rebuildIndex}失败：${detail}`);
  }

  return { mismatch, notice, failure, refreshFailed };
}
