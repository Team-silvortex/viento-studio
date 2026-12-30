import { t, onLanguageChange } from '../i18n/index.js';
import { WORLD_API_PATH } from '../../engine/world-query.mjs';
import { diagnosticShortcut } from '../../engine/build-diagnostic-navigation.mjs';
import { createBuildRepairSession } from '../../engine/build-repair-session.mjs';
import { fetchJsonApiRequest } from './app-services.js';
import { bindTextControl } from './app-keyboard.js';

// A transient return to a diagnostic's original build target. The editor owns
// source and Save, the Build panel owns the plan and cancellation.
export function setupBuildRepair({ container, textarea, getContext, openReview, clearDiagnostic, inputRepair }) {
  if (!container || !textarea) return null;
  const document = container.ownerDocument;
  const panel = document.createElement('section');
  panel.id = 'sourceReviewPanel'; panel.hidden = true;
  panel.innerHTML = '<div><strong id="sourceReviewTarget"></strong><p id="sourceReviewStatus" role="status" aria-live="polite"></p></div>'
    + '<button class="doc-btn doc-btn-ghost" id="sourceReviewBack" type="button" hidden></button>'
    + '<button class="doc-btn" id="sourceReviewAddInput" type="button" hidden></button>'
    + '<button class="doc-btn" id="sourceReviewFreeInput" type="button" hidden></button>'
    + '<button class="doc-btn" id="sourceReviewReturn" type="button"></button><button class="doc-btn doc-btn-ghost" id="sourceReviewDismiss" type="button"></button>'
    + '<span id="sourceReviewSteps" hidden>'
    + '<span id="sourceProblemSteps" hidden><button type="button" class="doc-btn doc-btn-ghost" id="sourceProblemPrevious" aria-keyshortcuts="Shift+F8"></button>'
    + '<span id="sourceProblemPosition" role="status" aria-live="polite"></span>'
    + '<button type="button" class="doc-btn doc-btn-ghost" id="sourceProblemNext" aria-keyshortcuts="F8"></button></span>'
    + '<span id="sourceFileSteps" hidden><button type="button" class="doc-btn doc-btn-ghost" id="sourceFilePrevious"></button>'
    + '<span id="sourceFilePosition" role="status" aria-live="polite"></span>'
    + '<button type="button" class="doc-btn doc-btn-ghost" id="sourceFileNext"></button></span></span>';
  container.append(panel);
  const el = id => panel.querySelector('#' + id);
  const backButton = el('sourceReviewBack'), launch = el('sourceReviewReturn'), dismiss = el('sourceReviewDismiss');
  const steps = el('sourceProblemSteps'), previous = el('sourceProblemPrevious'), next = el('sourceProblemNext');
  const reviewSteps = el('sourceReviewSteps'), fileSteps = el('sourceFileSteps');
  const previousFile = el('sourceFilePrevious'), nextFile = el('sourceFileNext');
  const messages = {
    step: '正在打开问题原文…', back: '正在核对原文和问题列表…', review: '正在核对保存版本和构建目标…',
    changed: '问题列表已变化，请重新审查。', unlocated: '无法定位问题，请重新审查。',
    expired: '原文或问题列表已变化，请重新审查。', reportFailed: '无法核对问题列表，请稍后重试。',
    unavailable: '原构建目标已不可用。请从世界与对象重新选择。', incomplete: '审查未完整结束，请重新检查。',
    busy: '构建面板正忙，请稍后重试。', conflict: '原目标或修复文件已变化。请核对原文并从世界与对象重新选择。',
    memberConflict: '组装或场景已变化。请核对原文并从世界与对象重新选择组装。',
    reviewFailed: '无法核对原构建目标。请检查工程后重试。',
  };
  function renderFileSteps(files, blocked) {
    fileSteps.hidden = !files;
    el('sourceFilePosition').textContent = files ? t('匹配文件 {0} / {1}', files.position, files.total) : '';
    for (const [button, label, target] of [[previousFile, t('上一个文件'), files?.previous], [nextFile, t('下一个文件'), files?.next]]) {
      button.textContent = label;
      button.disabled = !target || blocked;
      button.title = target ? label + ' · ' + target.sourcePath : '';
      button.setAttribute('aria-label', button.title || label);
    }
  }
  const addInput = el('sourceReviewAddInput'), freeInput = el('sourceReviewFreeInput');
  let suggested = null;
  function present(view) {
    const issue = view?.sourceIssue;
    suggested = issue && (inputRepair?.suggest?.(issue)
      || inputRepair?.openRemoval && inputRepair.suggestRemoval?.(issue)) || null;
    addInput.hidden = !suggested || Boolean(suggested.checkpointAction);
    freeInput.hidden = !suggested?.checkpointAction;
    addInput.textContent = addInput.hidden ? '' : t('添加动作 {0}（{1}）', suggested.actionName, suggested.key);
    freeInput.textContent = freeInput.hidden ? '' : t('从 {0} 移除副键 {1}', suggested.actionName, suggested.key);
    panel.hidden = !view?.visible;
    panel.setAttribute('aria-busy', String(Boolean(view?.pending)));
    if (!view) {
      reviewSteps.hidden = steps.hidden = backButton.hidden = true;
      renderFileSteps(null, true);
      el('sourceProblemPosition').textContent = '';
      el('sourceReviewTarget').title = el('sourceReviewTarget').textContent = el('sourceReviewStatus').textContent = '';
      return;
    }
    const { blocked } = view;
    el('sourceReviewTarget').textContent = t('原构建目标：{0}', view.title);
    el('sourceReviewTarget').title = view.targetPath;
    steps.hidden = !view.position;
    previous.disabled = next.disabled = steps.hidden || blocked;
    renderFileSteps(view.files, blocked);
    reviewSteps.hidden = steps.hidden && fileSteps.hidden;
    backButton.hidden = !view.back;
    backButton.disabled = backButton.hidden || blocked;
    backButton.textContent = t('返回问题列表');
    previous.textContent = t('上一个问题'); previous.title = previous.textContent + ' (Shift+F8)';
    next.textContent = t('下一个问题'); next.title = next.textContent + ' (F8)';
    el('sourceProblemPosition').textContent = view.position ? t('问题 {0} / {1}', view.position, view.total) : '';
    el('sourceReviewStatus').textContent = view.pending ? t(messages[view.pending])
      : view.saving ? t('正在保存…') : view.dirty ? t('保存修改后可重新审查原目标。')
      : view.error ? t(messages[view.error])
      : view.reported > 0 ? t('已重新审查，计划报告了 {0} 个问题。', view.reported)
      : view.reported === 0 && view.kind === 'build' ? t('计划未报告问题。请重新生成工程以核对构建结果。')
      : view.reported === 0 ? t('已重新审查，未报告问题。')
      : view.back ? t('返回问题列表不会重新审查。')
      : view.saved ? t('修改已保存，尚未重新审查。') : t('将用已保存的原文重新检查计划。');
    launch.textContent = t('重新审查原目标'); launch.disabled = blocked;
    dismiss.textContent = t('放弃返回');
  }

  const session = createBuildRepairSession({
    getContext, openReview, clearDiagnostic, present,
    modal: () => Boolean(document.querySelector('dialog[open]')),
    focus(kind) { (kind === 'back' ? backButton : launch).focus(); },
    read: async (query, signal) => (await fetchJsonApiRequest(WORLD_API_PATH + '?' + new URLSearchParams(query),
      { signal, cache: 'no-store' }, 45000, t('读取世界'))).payload,
  });
  function shortcut(event) {
    const direction = diagnosticShortcut(event);
    if (direction && session.step(direction)) event.preventDefault();
  }
  bindTextControl(textarea, next => { textarea = next; }, { keydown: shortcut });
  panel.addEventListener('keydown', shortcut);
  previous.addEventListener('click', () => session.step(-1));
  next.addEventListener('click', () => session.step(1));
  previousFile.addEventListener('click', () => session.step(-1, true));
  nextFile.addEventListener('click', () => session.step(1, true));
  backButton.addEventListener('click', () => void session.returnToProblems());
  function openInputRepair(removing) {
    const expected = suggested;
    if (!expected || removing !== Boolean(expected.checkpointAction)) return;
    session.refresh();
    if (!suggested || expected.token !== suggested.token || expected.path !== suggested.path
      || expected.actionName !== suggested.actionName || expected.key !== suggested.key
      || expected.checkpointAction !== suggested.checkpointAction) return;
    if (removing) inputRepair.openRemoval(suggested);
    else inputRepair.open(suggested);
  }
  addInput.addEventListener('click', () => openInputRepair(false));
  freeInput.addEventListener('click', () => openInputRepair(true));
  launch.addEventListener('click', () => void session.recheck());
  dismiss.addEventListener('click', () => { session.clear(); textarea.focus({ preventScroll: true }); });
  onLanguageChange(session.refresh);
  const { begin, refresh, clear, setAvailable, captureSave, saved } = session;
  return Object.freeze({ begin, refresh, clear, setAvailable, captureSave, saved,
    abandonSave: session.abandonSave,
    revealSteps() {
      if (panel.hidden || reviewSteps.hidden) return;
      const height = container.closest?.('.content-frame')?.clientHeight;
      if (height >= panel.offsetHeight + textarea.offsetHeight) panel.scrollIntoView?.({ block: 'nearest' });
    },
  });
}
