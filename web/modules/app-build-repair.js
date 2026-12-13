import { t, onLanguageChange } from '../i18n/index.js';
import { WORLD_API_PATH } from '../../engine/world-query.mjs';
import { captureObjectActions } from '../../engine/object-actions.mjs';
import { BUILD_DIAGNOSTIC_LIMIT } from '../../engine/build-diagnostic.mjs';
import { diagnosticShortcut, diagnosticStep } from '../../engine/build-diagnostic-navigation.mjs';
import { resolveBuildRepairTarget } from '../../engine/build-repair.mjs';
import { fetchJsonApiRequest } from './app-services.js';

// A transient return to a diagnostic's original build target. The editor owns
// source and Save, the Build panel owns the plan and cancellation.
export function setupBuildRepair({ container, textarea, getContext, openReview, clearDiagnostic }) {
  if (!container || !textarea) return null;
  const document = container.ownerDocument;
  const panel = document.createElement('section');
  panel.id = 'sourceReviewPanel'; panel.hidden = true;
  panel.innerHTML = '<div><strong id="sourceReviewTarget"></strong><p id="sourceReviewStatus" role="status" aria-live="polite"></p></div>'
    + '<button class="doc-btn doc-btn-ghost" id="sourceReviewBack" type="button" hidden></button>'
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
  let available = false, owner = null;
  const matches = (item, ctx) => item && item === owner && available && ctx.editing && item.workspaceId === ctx.workspaceId
    && item.session === ctx.session && item.diagnostic.sourcePath === ctx.path;
  const ready = (item, ctx) => matches(item, ctx) && !ctx.dirty && !ctx.busy && !ctx.saving && ctx.sourceMode && ctx.version === item.savedRevision;
  const modal = () => document.querySelector('dialog[open]');
  // A file can have only one matching problem. F8 follows the problem
  // order exclusively, while the file controls use the report's own order.
  function problemOrder(item) {
    const indices = item.navigation?.indices;
    return indices?.length > 1 && indices.includes(item.diagnostic.index) ? indices : null;
  }
  function fileOrder(item) {
    return typeof item.navigation?.moveFile === 'function' ? item.navigation.files : null;
  }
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
  function clear() {
    const retired = owner;
    owner = null; retired?.pending?.abort(); panel.hidden = reviewSteps.hidden = steps.hidden = backButton.hidden = true;
    renderFileSteps(null, true);
    el('sourceProblemPosition').textContent = '';
    el('sourceReviewTarget').textContent = ''; el('sourceReviewStatus').textContent = '';
  }
  function refresh() {
    if (!owner) return;
    const ctx = getContext();
    if (!matches(owner, ctx) || !ctx.saving && ctx.version !== owner.savedRevision) { clear(); return; }
    if (owner.pending && (owner.epoch !== ctx.epoch || !ready(owner, ctx))) {
      owner.pending.abort(); owner.pending = null;
    }
    panel.hidden = !ctx.sourceMode;
    panel.setAttribute('aria-busy', String(Boolean(owner.pending)));
    el('sourceReviewTarget').textContent = t('原构建目标：{0}', owner.title);
    el('sourceReviewTarget').title = owner.targetPath;
    const order = problemOrder(owner);
    steps.hidden = !order;
    const blocked = Boolean(owner.pending) || !ready(owner, ctx);
    previous.disabled = next.disabled = steps.hidden || blocked;
    renderFileSteps(fileOrder(owner), blocked);
    reviewSteps.hidden = steps.hidden && fileSteps.hidden;
    backButton.hidden = !owner.back;
    backButton.disabled = backButton.hidden || blocked;
    backButton.textContent = t('返回问题列表');
    previous.textContent = t('上一个问题'); previous.title = previous.textContent + ' (Shift+F8)';
    next.textContent = t('下一个问题'); next.title = next.textContent + ' (F8)';
    el('sourceProblemPosition').textContent = order ? t('问题 {0} / {1}', order.indexOf(owner.diagnostic.index) + 1, order.length) : '';
    el('sourceReviewStatus').textContent = owner.pending ? t(owner.pendingLabel)
      : ctx.saving ? t('正在保存…') : ctx.dirty ? t('保存修改后可重新审查原目标。')
      : owner.error ? t(owner.error)
      : owner.reported > 0 ? t('已重新审查，计划报告了 {0} 个问题。', owner.reported)
      : owner.reported === 0 && owner.diagnostic.kind === 'build' ? t('计划未报告问题。请重新生成工程以核对构建结果。')
      : owner.reported === 0 ? t('已重新审查，未报告问题。')
      : owner.back ? t('返回问题列表不会重新审查。')
      : owner.saved ? t('修改已保存，尚未重新审查。') : t('将用已保存的原文重新检查计划。');
    launch.textContent = t('重新审查原目标'); launch.disabled = blocked;
    dismiss.textContent = t('放弃返回');
  }
  function begin({ diagnostic, title, targetPath, navigation, back }) {
    clear();
    const ctx = getContext();
    if (!available || !ctx.editing || !ctx.sourceMode || !ctx.workspaceId || !ctx.version
      || ctx.dirty || ctx.path !== diagnostic.sourcePath || !diagnostic.sourceRevision) return;
    const unchanged = ctx.version === diagnostic.sourceRevision;
    // A later save must never make an already stale location eligible.
    const { index, count = BUILD_DIAGNOSTIC_LIMIT } = diagnostic;
    const canLocateRepair = unchanged && diagnostic.kind === 'plan' && typeof diagnostic.jobId === 'string' && diagnostic.jobId.length > 0
      && Number.isSafeInteger(index) && index >= 0 && Number.isSafeInteger(count) && index < count && count <= BUILD_DIAGNOSTIC_LIMIT;
    owner = { diagnostic, title, targetPath, previousJobId: diagnostic.jobId, session: ctx.session, canLocateRepair,
      workspaceId: ctx.workspaceId, savedRevision: ctx.version, navigation: unchanged ? navigation : null,
      back: unchanged && typeof back === 'function' ? back : null };
    refresh();
  }
  async function step(direction, { file = false, event } = {}) {
    const item = owner, ctx = { ...getContext() };
    if (!item?.navigation || item.pending || modal() || !ready(item, ctx)) return;
    const order = file ? null : problemOrder(item);
    const index = order ? diagnosticStep(order, item.diagnostic.index, direction) : null;
    if (file ? !fileOrder(item) : index === null) return;
    event?.preventDefault();
    const request = new AbortController();
    item.pending = request; item.epoch = ctx.epoch; item.pendingLabel = '正在打开问题原文…'; item.error = '';
    const current = () => {
      const now = getContext();
      return !request.signal.aborted && item.pending === request && ready(item, now)
        && !modal() && now.epoch === ctx.epoch && now.interaction === ctx.interaction;
    };
    refresh();
    try {
      const context = { signal: request.signal, isCurrent: current };
      const opened = await (file ? item.navigation.moveFile(direction, context) : item.navigation.move(index, context));
      if (!opened && current()) {
        item.navigation = null;
        item.error = '问题列表已变化，请重新审查。';
      }
    } catch {
      if (current()) { item.navigation = null; item.error = '无法定位问题，请重新审查。'; }
    } finally {
      if (owner === item && item.pending === request) { item.pending = null; refresh(); }
    }
  }
  function shortcut(event) {
    const direction = diagnosticShortcut(event);
    if (direction) void step(direction, { event });
  }
  textarea.addEventListener('keydown', shortcut);
  panel.addEventListener('keydown', shortcut);
  previous.addEventListener('click', () => void step(-1));
  next.addEventListener('click', () => void step(1));
  previousFile.addEventListener('click', () => void step(-1, { file: true }));
  nextFile.addEventListener('click', () => void step(1, { file: true }));
  async function returnToProblems() {
    const item = owner, ctx = { ...getContext() };
    if (!item?.back || item.pending || modal() || !ready(item, ctx)) return;
    const request = new AbortController();
    item.pending = request; item.epoch = ctx.epoch; item.pendingLabel = '正在核对原文和问题列表…'; item.error = '';
    // User input supersedes the read. Once open, the dialog owns its own
    // interactions but must still belong to the same saved source session.
    let opened = false;
    const current = () => {
      const now = getContext();
      return !request.signal.aborted && ready(item, now) && now.epoch === ctx.epoch && Boolean(item.back)
        && (opened || item.pending === request && now.interaction === ctx.interaction);
    };
    const expired = () => {
      item.back = null; item.navigation = null;
      item.error = '原文或问题列表已变化，请重新审查。';
    };
    refresh();
    try {
      const restored = await item.back(item.diagnostic.index, {
        signal: request.signal, isCurrent: current,
        focus(navigation) {
          if (!current()) return;
          item.navigation = navigation ?? null;
          refresh(); backButton.focus();
        },
        leave() { if (owner === item) clear(); return true; },
      });
      if (!current()) return;
      opened = restored === true;
      if (!opened && !modal()) expired();
    } catch (error) {
      if (!current() || modal()) return;
      if ([404, 409].includes(error?.status ?? error?.statusCode)) expired();
      else item.error = '无法核对问题列表，请稍后重试。';
    } finally {
      if (owner === item && item.pending === request) { item.pending = null; refresh(); }
    }
  }
  backButton.addEventListener('click', () => void returnToProblems());
  async function recheck() {
    const item = owner, ctx = { ...getContext() };
    if (!ready(item, ctx) || item.pending || modal()) return;
    const request = new AbortController();
    item.pending = request; item.epoch = ctx.epoch; item.pendingLabel = '正在核对保存版本和构建目标…'; item.error = ''; item.reported = null;
    const current = () => {
      const now = getContext();
      return !request.signal.aborted && ready(item, now) && ctx.epoch === now.epoch;
    };
    const read = async query => (await fetchJsonApiRequest(WORLD_API_PATH + '?' + new URLSearchParams(query),
      { signal: request.signal, cache: 'no-store' }, 45000, t('读取世界'))).payload;
    refresh();
    try {
      const directory = await read({ command: 'object.list' });
      if (!current() || modal()) return;
      const expected = resolveBuildRepairTarget(item, directory);
      const actions = await read({ command: 'object.actions', objectId: expected.objectId, expectedRevision: expected.revision });
      if (!current() || modal()) return;
      const receipt = captureObjectActions(actions, expected);
      if (receipt.targetKind !== item.diagnostic.targetKind
        || !receipt.actions.some(row => row.id === 'build.plan' && row.status === 'available')) {
        item.navigation = null; item.back = null;
        item.error = '原构建目标已不可用。请从世界与对象重新选择。'; return;
      }
      // The original row is a local hint for the first accepted recheck.
      // Keep it available if the panel is busy or the request never starts.
      const repaired = item.saved && item.canLocateRepair && item.previousJobId === item.diagnostic.jobId;
      if (!openReview({ receipt, title: item.title, path: item.targetPath, isCurrent: current, fromSource: true,
        backendId: item.diagnostic.backendId, previousJobId: item.previousJobId,
        ...(repaired ? { repaired: item.diagnostic } : {}),
        onReviewed(jobId, count) {
          if (!current()) return;
          item.previousJobId = jobId; item.navigation = null; item.back = null;
          if (count === undefined) item.error = '审查未完整结束，请重新检查。';
          else {
            item.reported = count;
            clearDiagnostic?.();
          }
          refresh();
        },
        focus() { if (owner === item) launch.focus(); },
        leave() { if (owner === item) clear(); return true; } })) item.error = '构建面板正忙，请稍后重试。';
      else { item.back = null; item.navigation = null; item.canLocateRepair = false; }
    } catch (error) {
      if (!current()) return;
      if ([404, 409].includes(error?.status ?? error?.statusCode) || error?.errorCode === 'object_actions_invalid') {
        item.back = null; item.navigation = null;
        item.error = '原目标或修复文件已变化。请核对原文并从世界与对象重新选择。';
      } else item.error = '无法核对原构建目标。请检查工程后重试。';
    } finally {
      if (owner === item && item.pending === request) { item.pending = null; refresh(); }
    }
  }
  launch.addEventListener('click', () => void recheck());
  dismiss.addEventListener('click', () => { clear(); textarea.focus({ preventScroll: true }); });
  onLanguageChange(refresh);
  return Object.freeze({ begin, refresh, clear,
    revealSteps() {
      if (panel.hidden || reviewSteps.hidden) return;
      const height = container.closest?.('.content-frame')?.clientHeight;
      if (height >= panel.offsetHeight + textarea.offsetHeight) panel.scrollIntoView?.({ block: 'nearest' });
    },
    setAvailable(value) { available = value === true; refresh(); },
    captureSave() {
      if (!owner) return null;
      const ctx = getContext();
      if (!matches(owner, ctx)) return null;
      const ticket = Object.freeze({}); owner.ticket = ticket;
      return ticket;
    },
    saved(ticket, path, revision) {
      if (!ticket || owner?.ticket !== ticket || path !== owner.diagnostic.sourcePath || !matches(owner, getContext())) return;
      owner.ticket = null;
      if (!/^sha256:[0-9a-f]{64}$/.test(revision)) { clear(); return; }
      owner.navigation = null; owner.back = null; owner.savedRevision = revision; owner.saved = true; owner.reported = null; owner.error = '';
    },
  });
}
