import { setupProjectProgressRecovery } from './app-project-progress-recovery.js';
import { setupProjectProgressTransfer } from './app-project-progress-transfer.js';
import { t } from '../i18n/index.js';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { setupProgressProfileSource } from './app-progress-profile.js';
import { validatePreviewReview } from '../../engine/project-progress-preview.mjs';
import { capturePreviewProgressTask } from '../../engine/project-progress-task.mjs';

const blocked = {
  busy: '槽位正在使用或等待确认。请稍后重新审查。',
  interrupted: '发现未能核实来源的存档文件。已保留原文件，请先检查该槽位。',
  corrupt: '存档内容损坏，无法开始试玩。',
  foreign: '此存档属于其他游戏、组装工程或槽位。',
  incompatible: '存档版本或字段与配置不兼容。',
};
const messages = {
  invalid: '请选择有效的 UTF-8 存档配置文件，大小不超过 64 KiB。',
  mismatch: '请选择与此游戏及组装工程匹配的配置文件。',
  changed: '配置已变化，请重新选择并审查。',
  stale: '请重新审查所选构建和试玩存档。',
  location: '试玩存档必须使用独立目录。请检查本机数据目录，避开作品、素材、构建缓存和符号链接。',
  failed: '无法完成存档审查。请刷新构建状态后重试。',
};

function failureCode(error) {
  return error?.payload?.errorCode || error?.payload?.data?.errorCode || error?.errorCode;
}
function failureMessage(code) {
  if (code === 'game_progress_runtime_location') return 'location';
  if (code === 'game_progress_runtime_identity') return 'mismatch';
  if (code === 'game_progress_review_stale') return 'stale';
  return null;
}

function describe(result) {
  if (result.recovery) return t('检测到中断的保存。请核对恢复建议。');
  if (result.status === 'missing') return t('空槽位。首次保存时才会创建存档。');
  if (result.status === 'ready') return t('第 {0} 版 · 已保存 {1} 个字段 · {2}', result.generation, result.keyCount, result.revision.slice(7, 19));
  return t(blocked[result.status]);
}

function receipt(context) {
  const { job, build, invalidated } = context;
  if (invalidated || job?.mode !== 'progress' || job.buildId !== build.id || job.snapshotId !== build.snapshotId
    || job.backendId !== build.backendId || job.sceneId !== build.sceneId || job.targetId !== build.sceneId) return '';
  try {
    const result = capturePreviewProgressTask(job);
    if (!result) return '';
    const slot = t('试玩槽位 {0}', result.identity.slotId);
    if (!result.opened) return slot + ' · ' + t(result.status === 'running' ? '正在打开存档…' : '未打开存档');
    const detail = t('已保存 {0} 次 · 已拒绝 {1} 次 · 结果未知 {2} 次', result.saved, result.rejected, result.unknown);
    return [slot, detail, result.unknown ? t('请先核对存档，不要重复保存。') : '',
      result.lastSavedRevision?.slice(7, 19)].filter(Boolean).join(' · ');
  } catch { return t('无法核实保存结果，请重新审查此槽位。'); }
}

// A profile selection never submits anything. Review and launch have separate
// user gestures. A changed selection abandons late reads and all approvals.
export function setupProjectProgressPreview(el, { context, review, run }) {
  const panel = el('projectBuildProgress');
  const fields = el('projectBuildProgressFields'), count = el('projectBuildProgressFieldCount'), keys = el('projectBuildProgressKeys');
  const inspect = el('projectBuildProgressReview'), start = el('projectBuildProgressRun');
  const message = el('projectBuildProgressMessage'), scope = el('projectBuildProgressScope'), output = el('projectBuildProgressResult');
  let owner = '', jobId = '', selection = null, error = '', reading = false, epoch = 0;
  const identity = value => value ? [value.session, value.build.backendId, value.build.id,
    value.build.sceneId, value.build.progressGameId, value.build.snapshotId].join('/') : '';
  let notice = '';
  const port = {
    getReview: () => {
      const value = context();
      return !reading && value?.canStart && identity(value) === owner && (value.job?.id || '') === jobId ? selection : null;
    },
    checkProfile: async reviewed => {
      const source = profiles.selected();
      try {
        const profile = await profiles.read(source);
        return profiles.matches(source) && canonicalJson(profile) === canonicalJson(reviewed.profile);
      } catch { return false; }
    },
    request: review, refresh: render,
    reject: (cause, fallback) => {
      const code = failureCode(cause), known = failureMessage(code);
      port.finish(known ? messages[known] : fallback(code));
    },
    finish: (...details) => { abandon(); notice = details; render(); },
    back: () => { abandon(); void apply(false); },
  };
  const transfer = setupProjectProgressTransfer(el, port);
  const tools = [transfer, setupProjectProgressRecovery(el, port)];
  const busy = () => tools.some(tool => tool.busy());
  const writing = () => tools.some(tool => tool.writing());
  const resetTools = () => tools.forEach(tool => tool.reset());
  const abandon = () => { epoch++; resetTools(); selection = null; notice = error = ''; reading = false; };
  const profiles = setupProgressProfileSource(el, {
    context, locked: writing, changed: () => { abandon(); render(); },
  });
  function reset() {
    abandon(); profiles.reset(); owner = ''; jobId = '';
    panel.open = fields.open = false;
    keys.textContent = count.textContent = '';
    panel.hidden = output.hidden = true;
    scope.textContent = message.textContent = output.textContent = '';
    inspect.disabled = start.disabled = true;
  }
  function render() {
    const current = context(), next = identity(current);
    if (owner !== next) { reset(); owner = next; }
    panel.hidden = !current;
    if (!current) { output.hidden = true; return; }
    const task = current.job?.id || '';
    if (task !== jobId) { abandon(); jobId = task; }
    if (!current.canStart && selection) abandon();
    const available = current.canStart && !reading;
    const enabled = available && !busy();
    for (const tool of tools) tool.render(selection, available);
    profiles.render(current);
    inspect.disabled = !enabled || !profiles.selected();
    start.disabled = !enabled || !selection?.reviewId || transfer.selected();
    scope.textContent = selection ? [
      t('试玩槽位 {0}', selection.profile.slotId),
      t('内容版本 {0}', selection.profile.contentVersion),
    ].join(' · ') : '';
    fields.hidden = !selection;
    count.textContent = selection ? t('可保存的字段（{0}）', selection.profile.keys.length) : '';
    keys.textContent = selection ? selection.profile.keys.join('\n') : '';
    message.textContent = reading ? t('正在核对存档配置…') : error ? t(messages[error]) : selection ? describe(selection) : notice ? t(...notice) : '';
    message.hidden = !message.textContent;
    scope.hidden = !scope.textContent;
    const text = receipt(current);
    if (output.textContent !== text) output.textContent = text;
    output.hidden = !text;
  }

  async function apply(launch) {
    render();
    const current = context(), source = profiles.selected(), reviewed = selection;
    if (!current?.canStart || reading || busy() || !source || launch && (!reviewed?.reviewId || transfer.selected())) return;
    // Autofill can alter a control without dispatching an input event.
    // Renew the draft only. The previous review cannot be reused.
    if (!profiles.matches(source)) {
      abandon();
      profiles.refreshDraft();
      error = 'changed';
      render();
      return;
    }
    resetTools(); notice = '';
    const token = ++epoch, build = current.build;
    const valid = () => {
      const value = context();
      return token === epoch && value?.canStart && identity(value) === owner
        && (value.job?.id || '') === jobId && profiles.matches(source);
    };
    reading = true; error = ''; selection = null; render();
    let body;
    try {
      let profile;
      try { profile = await profiles.read(source); }
      catch { if (valid()) error = launch ? 'changed' : 'invalid'; return; }
      if (!valid()) return;
      if (profile.assemblyId !== build.sceneId || build.progressGameId && profile.gameId !== build.progressGameId) {
        error = 'mismatch'; return;
      }
      if (launch) {
        if (canonicalJson(profile) !== canonicalJson(reviewed.profile)) { error = 'changed'; return; }
        body = { action: 'run', mode: 'progress', buildId: build.id, progressReviewId: reviewed.reviewId };
      } else {
        const response = await review({ action: 'progress-review', buildId: build.id, expectedSnapshotId: build.snapshotId, profile });
        if (!valid()) return;
        const result = validatePreviewReview(response);
        if (result.buildId !== build.id || result.snapshotId !== build.snapshotId
          || canonicalJson(result.profile) !== canonicalJson(profile)) { error = 'stale'; return; }
        selection = result;
      }
    } catch (cause) {
      if (!valid()) return;
      error = failureMessage(failureCode(cause)) || 'failed';
    } finally {
      if (token === epoch) { reading = false; render(); }
    }
    if (body && valid()) await run(body);
  }
  inspect.addEventListener('click', () => void apply(false));
  start.addEventListener('click', () => void apply(true));
  return { reset, render };
}


export const progressMarkup = `    <details id="projectBuildProgress" class="build-control-editor build-progress" hidden>
      <summary data-i18n="带存档试玩"></summary>
      <p id="projectBuildProgressHint" class="build-hint" data-i18n="使用独立的 Studio 试玩槽位。游戏保存、你确认导入或确认恢复时，槽位才会更新。普通预览和持续试玩不使用此存档。"></p>
      <div class="build-actions build-progress-picker">
        <input id="projectBuildProgressProfile" type="file" accept=".json,application/json" hidden>
        <button id="projectBuildProgressChoose" type="button" class="doc-btn doc-btn-ghost" aria-describedby="projectBuildProgressHint projectBuildProgressName" data-i18n="选择存档配置（JSON）"></button>
        <button id="projectBuildProgressDraft" type="button" class="doc-btn doc-btn-ghost" data-i18n="在此配置" aria-controls="projectBuildProgressForm" aria-expanded="false" hidden></button>
        <bdi id="projectBuildProgressName"></bdi>
        <button id="projectBuildProgressClear" type="button" class="doc-btn doc-btn-ghost" data-i18n="清除选择" hidden></button>
      </div>
      <div id="projectBuildProgressForm" class="build-progress-form" hidden>
        <div class="build-progress-pair">
          <label><span data-i18n="槽位名"></span><input id="projectBuildProgressDraftSlot" type="text" autocapitalize="off" autocomplete="off" spellcheck="false" dir="ltr"></label>
          <label><span data-i18n="内容版本"></span><input id="projectBuildProgressDraftVersion" type="text" inputmode="numeric" autocomplete="off" dir="ltr"></label>
        </div>
        <label><span data-i18n="存档字段"></span><textarea id="projectBuildProgressDraftKeys" rows="3" autocapitalize="off" autocomplete="off" spellcheck="false" dir="ltr" aria-describedby="projectBuildProgressDraftHint projectBuildProgressDraftIssue"></textarea></label>
        <p id="projectBuildProgressDraftHint" class="build-hint" data-i18n="用英文逗号或换行分隔，例如 health, score。字段名须与游戏脚本一致，区分大小写。"></p>
        <p id="projectBuildProgressDraftIssue" role="status" hidden></p>
        <details id="projectBuildProgressDraftDetails" hidden>
          <summary data-i18n="查看配置 JSON"></summary>
          <label><span data-i18n="已填入本次构建的游戏和组装工程编号。关闭窗口后不会保留草稿。"></span>
            <textarea id="projectBuildProgressDraftJson" rows="8" spellcheck="false" dir="ltr" readonly></textarea>
          </label>
          <button id="projectBuildProgressDraftSelect" type="button" class="doc-btn doc-btn-ghost" data-i18n="全选 JSON"></button>
        </details>
      </div>
      <div id="projectBuildProgressScope"></div>
      <details id="projectBuildProgressFields" hidden>
        <summary id="projectBuildProgressFieldCount"></summary>
        <code id="projectBuildProgressKeys"></code>
      </details>
      <p id="projectBuildProgressMessage" role="status"></p>
      <div class="build-actions">
        <button id="projectBuildProgressReview" type="button" class="doc-btn doc-btn-ghost" data-i18n="审查试玩存档" disabled></button>
        <button id="projectBuildProgressRun" type="button" class="doc-btn" data-i18n="使用此槽位试玩" disabled></button>
      </div>
      <section id="projectBuildProgressRecovery" aria-labelledby="projectBuildProgressRecoveryDetail" hidden>
        <strong id="projectBuildProgressRecoveryDetail"></strong>
        <p id="projectBuildProgressRecoveryAction"></p>
        <details id="projectBuildProgressRecoveryInfo">
          <summary data-i18n="核对保存编号和摘要"></summary>
          <div id="projectBuildProgressRecoveryCommit"></div>
          <div id="projectBuildProgressRecoveryRevision"></div>
          <div id="projectBuildProgressRecoveryEvidence"></div>
        </details>
        <label>
          <input id="projectBuildProgressRecoveryCheck" type="checkbox" autocomplete="off" disabled>
          <span id="projectBuildProgressRecoveryConsent"></span>
        </label>
        <div class="build-actions">
          <button id="projectBuildProgressRecoveryApply" type="button" class="doc-btn" disabled></button>
          <button id="projectBuildProgressRecoveryCancel" type="button" class="doc-btn doc-btn-ghost" data-i18n="暂不恢复" disabled></button>
        </div>
      </section>
      <details id="projectBuildProgressTransfer" hidden>
        <summary data-i18n="迁移试玩存档"></summary>
        <p id="projectBuildProgressTransferHint" class="build-hint" data-i18n="迁移文件含有存档数据。仅在同一游戏、组装工程和槽位间使用，导入前会先列出字段变化。"></p>
        <div class="build-actions build-progress-picker">
          <button id="projectBuildProgressExport" type="button" class="doc-btn doc-btn-ghost" data-i18n="导出存档" disabled></button>
          <input id="projectBuildProgressFile" type="file" accept=".json,application/json" hidden>
          <button id="projectBuildProgressSelect" type="button" class="doc-btn doc-btn-ghost" aria-describedby="projectBuildProgressTransferHint projectBuildProgressFilename" data-i18n="选择迁移文件" disabled></button>
          <bdi id="projectBuildProgressFilename"></bdi>
        </div>
        <p id="projectBuildProgressTransferMessage" role="status" hidden></p>
        <details id="projectBuildProgressDigest" hidden>
          <summary data-i18n="迁移文件的 SHA-256"></summary>
          <code id="projectBuildProgressHash"></code>
        </details>
        <div id="projectBuildProgressDiff" hidden>
          <strong id="projectBuildProgressDecision"></strong>
          <div id="projectBuildProgressSource"></div>
          <div id="projectBuildProgressDestination"></div>
          <div id="projectBuildProgressChanges"></div>
          <label id="projectBuildProgressConfirmation" hidden>
            <input id="projectBuildProgressConfirm" type="checkbox" autocomplete="off">
            <span data-i18n="我已核对版本，同意用导入内容替换当前试玩存档。"></span>
          </label>
        </div>
        <div class="build-actions">
          <button id="projectBuildProgressInspect" type="button" class="doc-btn doc-btn-ghost" data-i18n="审查导入" hidden disabled></button>
          <button id="projectBuildProgressApply" type="button" class="doc-btn" hidden disabled></button>
          <button id="projectBuildProgressBack" type="button" class="doc-btn doc-btn-ghost" data-i18n="返回并复查槽位" hidden></button>
        </div>
      </details>
    </details>
    <section id="projectBuildProgressResult" class="build-playtest" role="status" hidden></section>`;
