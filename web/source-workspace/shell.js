import { t, onLanguageChange } from '/i18n/index.js';
import { setupSettings } from '/i18n/settings.js';
import { setupReader } from './view.js';
import { setupSourceEditor } from './edit.js';
import { setupLanguagePanel } from './language.js';
import { setupProjectSearch } from './search.js';
import { setupSourceControl } from './source-control.js';

const el = id => document.getElementById(id);

const messages = {
  workspace_request_invalid: () => t('请检查查找条件和所选范围。'),
  workspace_batch_limit: () => t('每批最多 32 个文件，原文和草稿各最多 4 MiB。请缩小范围或先保存部分文件。'),
  workspace_tab_limit: () => t('最多同时打开 32 个草稿。请先关闭部分标签。'),
  workspace_language_invalid: () => t('语言服务返回的位置或修改无效，已忽略。'),
  workspace_language_unavailable: () => t('此文件没有可用的语言服务，请检查工具配置。'),
  workspace_language_failed: () => t('语言服务未能完成请求，请检查源码和工具配置。'),
  workspace_language_expired: () => t('源码或结果已变化，请重新分析。'),
  workspace_language_limit: () => t('分析范围过大，请缩小源码目录或文件大小。'),
  workspace_language_timeout: () => t('语言服务超时，请稍后重试。'),
  leselang_language_forbidden: () => t('当前会话禁止此 Lese 源码操作。'),
  leselang_language_changed: () => t('源码或结果已变化，请重新分析。'),
  workspace_search_expired: () => t('匹配范围已变化，请重新查找。'),
  workspace_recovery_required: () => t('上次批量保存未完成。请先检查恢复记录。'),
  workspace_recovery_readonly: () => t('批量保存中断。请在可写窗口检查恢复记录，然后刷新此只读窗口。'),
  workspace_recovery_unknown: () => t('恢复结果待核对。请再次检查恢复记录，系统不会自动重试。'),
  workspace_recovery_changed: () => t('恢复记录已变化，请重新检查。'),
  workspace_recovery_conflict: () => t('恢复已停止。文件或备份已变化，请保留现场并手动核对。'),
  workspace_edit_forbidden: () => t('无法编辑此文件。请检查写入权限、只读模式和硬链接。'),
  workspace_edit_busy: () => t('另一个窗口正在保存此工程，请稍后重新审阅。'),
  workspace_lock_unavailable: () => t('无法锁定工程。请检查系统的 flock 工具。'),
  workspace_edit_unchanged: () => t('内容未变更。'),
  workspace_edit_expired: () => t('这次保存确认已过期，请重新审阅。'),
  workspace_edit_unknown: () => t('保存结果未确认。请核对结果或对比磁盘版本，系统不会自动重试。'),
  workspace_edit_failed: () => t('保存失败，草稿仍在。请检查磁盘和写入权限。'),
  workspace_edit_cleanup: () => t('未能清理保存时的临时文件。请检查工程目录和权限。'),
  workspace_edit_durability: () => t('文件已替换，但目录同步失败。请核对磁盘上的内容。'),
  leselang_source_changed: () => t('Lese 读取的源码已变化，请刷新工程。'),
  leselang_source_forbidden: () => t('当前会话禁止此 Lese 源码操作。'),
  leselang_source_invalid: () => t('Lese 无法生成草稿，请检查替换内容和当前行。'),
  leselang_request_invalid: () => t('请检查 Lese 参数，每项不得超过 4096 字节。'),
  leselang_worker_unavailable: () => t('无法启动 Lese，请检查本机的运行环境。'),
  workspace_source_invalid: () => t('无法读取目录。请检查文件权限，或选择不含符号链接和特殊文件的目录。'),
  workspace_project_limit: () => t('目录超过索引限制。请检查文件数量和大小。'),
  workspace_source_encoding: () => t('此文件不是有效的 UTF-8 文本。'),
  workspace_busy: () => t('已有操作正在进行，请稍后重试。'),
  workspace_source_changed: () => t('工程内容已变更，请刷新并重新核对。'),
  workspace_review_changed: () => t('审查已过期，请刷新工程。'),
  workspace_managed_project: () => t('请从作品库使用对应的作品或引擎入口打开此目录。'),
};

async function fetchJson(url, data, signal) {
  const response = await fetch(url, { cache: 'no-store', signal, ...data !== undefined && {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } });
  const result = response.status === 204 ? null : await response.json();
  if (!response.ok) throw Object.assign(Error(), { code: result?.errorCode });
  return result;
}

export async function openSourceWorkspace(profile, attach) {
  let project, reviewId, canEdit, undo, issue, pending, needsRecovery = false;
  let runtime, generation = 0, languages = [];
  const normalize = code => profile.normalize?.(code) ?? code;
  function errorText(code) {
    const key = normalize(code)?.replace(/^leselang_language_(?!(?:forbidden|changed)$)/, 'workspace_language_');
    const message = Object.hasOwn(messages, key) ? messages[key] : profile.errors?.[key];
    return typeof message === 'function' ? message() : t('操作失败，请检查输出并重试。') + (code ? ' (' + code + ')' : '');
  }
  async function request(url, data, signal) {
    const owner = generation;
    try {
      const reply = await fetchJson(url, data, signal);
      // A reconciled save can report a failure inside a successful reply.
      if (reply?.lastEdit?.errorCode) reply.lastEdit.errorCode = normalize(reply.lastEdit.errorCode);
      return reply;
    } catch (error) {
      if (error.code && typeof error.code === 'string') error.code = normalize(error.code);
      if (error.code === 'workspace_recovery_required') {
        // A pending journal can block the very first index, or appear
        // while another window is reading a file. Status needs no index.
        const writable = canEdit ?? (await fetchJson(profile.api + 'status', undefined, signal).catch(() => null))?.canEdit;
        if (writable === false) error.code = 'workspace_recovery_readonly';
        else if (writable && owner === generation && !signal?.aborted) recoveryRequired();
      }
      throw error;
    }
  }
  const post = (action, body, signal) => request(profile.api + action, body, signal);
  const state = () => {
    const extra = runtime?.state();
    return { ...extra, reviewId, languages, project, snapshotId: project?.snapshotId, canEdit, undo,
      recovering: pending === 'recovery', needsRecovery, busy: Boolean(pending || extra?.busy) };
  };
  function beforeNavigate() {
    runtime?.navigate();
    return editor.leave();
  }
  const reader = setupReader(data => post('source', data), errorText, {
    profile, beforeNavigate,
    onSelection(index) { sourceControl.cancel(); language.navigate(index); update(); },
    onEdit: () => editor.begin(), editor: () => editor,
  });
  function recoveryRequired() { needsRecovery = true; update(); }
  const editor = setupSourceEditor({ profile, reader, state, post, errorText, update, accept: acceptEdit, haltReads,
    stopAndEdit: () => runtime?.stopAndEdit(), reviewAction: plan => runtime?.reviewAction(plan), recoveryRequired });
  const sourceControl = setupSourceControl({ profile, reader, state, editor, request, update, errorText });
  function showPane(panel, replace) {
    reader.cancelHit();
    for (const [button, name] of [['showFiles', 'explorer'], ['showSearch', 'projectSearch'], ['showLanguage', 'languagePanel']]) {
      el(name).hidden = panel !== name;
      el(button).setAttribute('aria-pressed', String(panel === name));
    }
    search.show(panel === 'projectSearch', replace);
    language.show(panel === 'languagePanel');
  }
  const search = setupProjectSearch({ profile, reader, state, editor, post, request, errorText, haltReads, showPane });
  const language = setupLanguagePanel({ reader, state, editor, post, request, errorText, showPane });
  el('showFiles').onclick = () => showPane('explorer');
  el('showSearch').onclick = () => showPane('projectSearch');
  el('showLanguage').onclick = () => showPane('languagePanel');
  function haltReads() {
    language.cancel();
    search.cancel();
    runtime?.cancelRead();
    sourceControl.cancel();
  }
  function update() {
    const current = state();
    const locked = current.busy || current.running || editor.busy;
    el('recover').hidden = !needsRecovery;
    el('recover').disabled = Boolean(locked);
    el('refresh').disabled = Boolean(locked || editor.unresolved);
    el('cancelRead').hidden = !current.reading && !sourceControl.busy;
    el('title').textContent = project?.name || profile.fallback();
    el('revision').title = project?.snapshotId || '';
    el('revision').textContent = project?.snapshotId.slice(7, 19) || '';
    const output = runtime?.render(current);
    const code = issue || output?.error;
    el('error').hidden = !code;
    el('error').textContent = code ? errorText(code) : '';
    el('status').dataset.state = output?.status || '';
    el('status').textContent = pending === 'review' ? t('正在读取工程…') :
      output?.label || (project ? t('就绪') : t('未载入工程'));
    editor.render();
    sourceControl.render();
    search.render();
    language.render();
  }

  // A reviewed response replaces all identities together. Task status
  // replies are never allowed to switch the file set under a dirty editor.
  async function receive(result, focus) {
    canEdit = result.canEdit;
    undo = result.undo;
    reviewId = result.reviewId;
    if (result.project) {
      needsRecovery = false;
      languages = result.languages ?? [];
      project = result.project;
      el('library').hidden = !result.desktop;
      reader.load(project, focus);
    }
    await runtime?.receive(result);
    update();
  }
  async function load(refresh = false) {
    const serial = ++generation;
    haltReads();
    runtime?.retire();
    issue = null;
    pending = 'review';
    update();
    try {
      const next = await post(refresh ? 'review' : 'project', refresh ? {} : undefined);
      if (serial === generation) await receive(next);
    } catch (error) {
      if (serial !== generation) return;
      issue = error.code || 'workspace_host_failed';
      if (issue === 'workspace_recovery_readonly') needsRecovery = false;
      project = reviewId = canEdit = undo = null;
      reader.load(null);
      runtime?.clear();
    } finally {
      if (serial === generation) { pending = null; update(); }
    }
  }
  async function acceptEdit(result, focus, run) {
    const serial = ++generation;
    haltReads();
    runtime?.retire();
    issue = pending = null;
    await receive(result, focus);
    if (serial === generation && run && runtime && !window.__vientoCloseGuard) await runtime.runReviewed();
  }

  runtime = attach?.({ el, editor, sourceControl, reader, state, request, post, beforeNavigate, haltReads, update,
    receive, load, invalidate: () => { reviewId = null; }, notify: value => { issue = value; update(); } });
  el('library').hidden = new URL(location.href).searchParams.get('desktop') !== '1';
  await setupSettings();
  onLanguageChange(() => { runtime?.translate(); reader.translate(); editor.translate(); search.translate(); language.translate(); update(); });
  el('cancelRead').onclick = () => { haltReads(); el('taskResult').textContent = ''; update(); };
  el('library').onclick = async () => {
    try { await request('/__desktop/library', {}); }
    catch (error) { issue = error.code || 'workspace_host_failed'; update(); }
  };
  const recovery = el('recoveryDialog');
  let record;
  async function resumeAfterRecovery() {
    record = pending = issue = null;
    needsRecovery = false;
    if (editor.dirty) await editor.compareAfterRecovery();
    else {
      const refresh = () => load(true);
      if (!editor.guard(refresh)) await refresh();
    }
  }
  async function handleRecovery(apply) {
    if (state().busy || state().running || editor.busy || window.__vientoCloseGuard) return;
    haltReads();
    pending = 'recovery'; update();
    try {
      if (!apply) {
        record = await post('edit/recovery', {});
        const rows = record.files.map(file => {
          const row = document.createElement('li');
          row.textContent = file.path + ' · ' + (file.blocked ? t('需要手动核对') : file.restore ? t('待还原') : t('已是原文'));
          if (file.blocked) {
            const info = document.createElement('code');
            info.textContent = t('原文 SHA-256 {0}，备份位置 {1}', file.originalHash, file.backup);
            row.append(info);
          }
          return row;
        });
        el('recoveryFiles').replaceChildren(...rows);
        const blocked = record.files.some(file => file.blocked);
        el('recoveryConflict').hidden = !blocked;
        el('confirmRecovery').disabled = blocked;
        recovery.showModal();
      } else {
        const answer = await post('edit/recover', { digest: record.digest });
        if (answer?.recovered !== true) throw Error();
        await resumeAfterRecovery();
        if (!issue && answer.warning) issue = answer.warning;
      }
    } catch (error) {
      record = null;
      // A missing record on inspection can follow a lost response or
      // recovery elsewhere. Re-read the folder without replaying a write.
      if (!apply && error.code === 'workspace_edit_expired') await resumeAfterRecovery();
      else if (apply && error.code === 'workspace_edit_expired') issue = 'workspace_recovery_changed';
      else issue = error.code || (apply ? 'workspace_recovery_unknown' : 'workspace_host_failed');
    } finally { pending = null; update(); }
  }
  el('recover').onclick = () => handleRecovery(false);
  recovery.oncancel = () => { record = null; };
  recovery.querySelector('form').onsubmit = event => {
    event.preventDefault();
    recovery.close();
    if (record && !record.files.some(file => file.blocked) && event.submitter === el('confirmRecovery')) void handleRecovery(true);
    else record = null;
  };
  el('refresh').onclick = () => {
    const refresh = () => load(true);
    if (!editor.guard(refresh)) void refresh();
  };
  await load();
}
