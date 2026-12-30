import { API_ERRORS } from '../../engine/document-contract.mjs';
import { snapshotRequestError } from '../../engine/editor-request-errors.mjs';

// Translate outcomes when displayed, using the current language. A notice
// never reads a draft, submits a write or retries a completed operation.
export function createEditorSaveFeedback({ t, labels, messages, translate, localizedStatus, report, friendly }) {
  function mismatch() {
    return t('目录不属于当前作品。已保留草稿，请重新加载原作品目录后再保存。');
  }

  // A read can fail before editing starts or while resolving a conflict.
  // Record it once. Host errors are mutable, and a missing revision can
  // also arrive as a plain UI message with no request metadata.
  function readDiagnostic(error) {
    const diagnostic = snapshotRequestError(error);
    report(labels.readSource, error);
    return diagnostic || messages.requestInvalidResponse;
  }

  function readDetail(diagnostic) {
    return typeof diagnostic === 'string' ? translate(diagnostic) : friendly(diagnostic);
  }

  function readFailed(diagnostic) {
    localizedStatus(() => readDetail(diagnostic));
  }

  function messageFor(kind, detail) {
    const notices = {
      mismatch,
      keep: () => messages.conflictKeepDraftMessage,
      reload: () => messages.conflictReloadMessage,
      'reload-error': () => t`${messages.readLatestSourceFailure}：${readDetail(detail)}`,
      'missing-version': () => messages.lockVersionMissing,
      exists: () => messages.createPathExists,
      cancelled: () => messages.saveConflictCancelled,
      unconfirmed: () => detail
        ? t`无法确认这次保存的结果（${detail}）。已保留草稿，请先核对文件内容再决定是否重试。`
        : t('无法确认这次保存的结果。已保留草稿，请先核对文件内容再决定是否重试。'),
    };
    return notices[kind];
  }

  function notice(kind, detail) {
    localizedStatus(messageFor(kind, detail));
  }

  function failure({ error, code, status, reviewed, review }, creating) {
    const label = () => creating ? labels.createDoc : labels.saveDoc;
    if (review === 'unconfirmed') {
      // Preserve the full diagnostic separately. Generic HTTP errors suggest
      // retrying, which is premature until the author has checked the file.
      report(label(), error);
      const detail = status >= 400 && error?.payload !== undefined ? 'HTTP ' + status : error?.message;
      return notice('unconfirmed', detail);
    }
    if (creating && code === API_ERRORS.alreadyExists) return notice('exists');
    if (status === 400 && code === API_ERRORS.missingContent) return localizedStatus(() => messages.saveMissingContent);
    if (!creating && status === 404 && code === API_ERRORS.docNotFound) return localizedStatus(() => messages.saveDocMissing);
    if (!creating && status === 409 && code === API_ERRORS.missingExpectedVersion) return notice('missing-version');
    if (reviewed && status === 409 && code === API_ERRORS.conflict) {
      return localizedStatus(() => t('确认期间文件再次更改。未覆盖文件，草稿已保留。请再次保存以核对最新版本。'));
    }
    const diagnostic = snapshotRequestError(error);
    if (!creating && status === 409) return localizedStatus(() => t`${messages.saveConflict}：${friendly(diagnostic)}`);
    if (!(creating && (code === API_ERRORS.badPath || status === 400))) report(label(), error);
    localizedStatus(() => t`${label()}失败：${friendly(diagnostic)}`);
  }

  function refreshFailed(error, reported = false) {
    // Record the failure once. Redraw only its translated label and summary
    // from the original request details, even if the host reuses the error.
    const diagnostic = snapshotRequestError(error);
    if (!reported) report(labels.rebuildIndex, error);
    localizedStatus(() => t`${labels.rebuildIndex}失败：${friendly(diagnostic)}`);
  }

  return { mismatch, messageFor, notice, readDiagnostic, readFailed, failure, refreshFailed };
}
