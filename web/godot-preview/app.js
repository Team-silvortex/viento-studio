import { GODOT_SOURCE_LANGUAGE } from '../../engine/godot-project-preview.mjs';
import { t } from '/i18n/index.js';
import { openSourceWorkspace } from '../source-workspace/shell.js';
import { setupProblems } from './problems.js';

const errors = {
  workspace_project_format: () => t('请选择 Godot 4 的 project.godot 文件。'),
  workspace_entry_missing: () => t('未找到入口场景。请在 Godot 中设置主场景，再刷新工程。'),
  workspace_tool_required: () => t('无法运行。请重新打开工程并选择工程目录外的 Godot 4 程序。'),
  workspace_process_unavailable: () => t('无法启动 Godot，请检查所选程序和执行权限。'),
  workspace_process_failed: () => t('Godot 异常退出，请检查输出和问题列表。'),
  workspace_tool_version: () => t('无法识别 Godot 4 版本。请重新选择程序。'),
  workspace_process_timeout: () => t('操作超时，预览已停止。'),
  workspace_process_output_limit: () => t('输出过多，预览已停止。'),
  workspace_cleanup_failed: () => t('清理临时副本失败，请检查磁盘和权限。'),
  workspace_temporary_unavailable: () => t('无法创建临时副本，请检查临时目录和可用空间。'),
  workspace_job_missing: () => t('当前任务已更换，请重新读取。'),
  workspace_import_errors: () => t('导入时发现错误，请查看问题列表。'),
  workspace_window_errors: () => t('运行时发现错误，请查看问题列表。'),
};
const labels = {
  snapshot: () => t('核对并复制工程…'), tool: () => t('检查 Godot 版本…'),
  import: () => t('正在导入资源…'), window: () => t('预览运行中'), cleanup: () => t('正在清理…'),
  cancelling: () => t('正在停止…'), succeeded: () => t('预览已结束'), cancelled: () => t('预览已停止'),
  failed: () => t('预览失败'), timeout: () => t('预览超时'),
};

function attachPreview({ el, editor, reader, sourceControl, beforeNavigate, state, haltReads, update,
  post, request, receive, load, invalidate }) {
  let job, issue, toolConfigured, pending, timer, generation = 0;
  let reading, consent, follow, afterStop, logCursor = 0;
  const tools = el('previewTools').content;
  el('files').after(tools.querySelector('.entry'));
  el('findButton').before(tools.getElementById('openConfig'));
  el('reviewMode').after(tools.getElementById('reviewTrust'));
  el('confirmSave').after(tools.getElementById('confirmRerun'));
  el('mainScene').onclick = () => reader.reveal(state().project.mainScene);
  el('openConfig').onclick = () => reader.reveal('project.godot');
  const running = () => job?.status === 'running';
  const clean = text => text.replace(/\x1b\[[0-9;]*m/g, '');

  function tab(name) {
    for (const button of el('tabs').children) {
      const shown = button.dataset.tab === name;
      button.setAttribute('aria-pressed', String(shown));
      el(button.dataset.tab).hidden = !shown;
    }
    if (name === 'console') el('console').scrollTop = el('console').scrollHeight;
  }

  const problems = setupProblems({
    beforeNavigate, reveal: reader.reveal,
    activate() {
      haltReads();
      el('taskResult').textContent = '';
      tab('problems');
    },
  });

  function render({ needsRecovery, reviewId, project }) {
    el('mainScene').disabled = el('openConfig').disabled = !project;
    el('openConfig').hidden = editor.active;
    el('entryPath').textContent = el('entryPath').title = project?.mainScene || '';
    el('run').querySelector('span').textContent = editor.dirty ? t('审阅并运行') : t('运行工程');
    el('run').hidden = Boolean(running());
    el('run').disabled = Boolean(needsRecovery || pending || editor.busy || editor.unresolved || !reviewId || !project || !toolConfigured || job?.errorCode === 'godot_source_changed');
    el('stop').hidden = !running();
    el('stop').disabled = Boolean(pending || ['cancelling', 'cleanup'].includes(job?.phase));
    el('taskPreview').disabled = el('problemIndex').disabled = el('taskSummary').disabled = el('taskLogs').disabled = Boolean(!job || reading || pending || editor.busy || sourceControl.busy);
    el('engine').textContent = job?.version ? 'Godot ' + job.version : 'Godot 4';
    const phase = running() ? job.phase : job?.status;
    el('duration').textContent = job ? Math.max(0, Math.floor(((job.finishedAt ?? Date.now()) - job.startedAt) / 1000)) + ' s' : '';
    const meta = job?.retention.logs;
    el('retention').textContent = meta?.dropped ? t('保留最近 {0} / {1} 字符', meta.retained, meta.total) : '';
    el('hint').hidden = Boolean(job);
    problems.render(job);
    return { status: job?.status, label: labels[phase]?.(),
      error: issue || job?.errorCode || (project && !toolConfigured ? 'godot_tool_required' : '') };
  }
  function clearTask() {
    haltReads();
    el('taskResult').textContent = el('logs').textContent = '';
    logCursor = 0;
    tab('console');
  }


  async function accept(result) {
    const serial = generation;
    toolConfigured = result.toolConfigured;
    if (result.project && result.job?.status === 'running') timer = setTimeout(() => sync('status'), 500);
    if (result.job?.jobId !== job?.jobId) clearTask();
    job = result.job;
    update();
    if (follow) {
      // A script error need not close the game window. Follow the first
      // actionable location once, unless the author already navigated away.
      const next = job?.diagnostics.find(item => item.sourcePath);
      const current = follow === job?.jobId;
      if (!current || !running() || next) {
        follow = null;
        if (current && !editor.active && job.status !== 'cancelled' && job.diagnostics.length) {
          if (next) problems.open(job.diagnostics.indexOf(next), true);
          else tab('problems');
        }
      }
    }
    if (!job || logCursor === job.retention.logs.total) return;
    const { logs } = await post('output', { jobId: job.jobId, logAfter: 0, eventAfter: 0, eventLimit: 0 });
    if (serial !== generation) return;
    const pane = el('console');
    const following = logCursor === 0 || pane.scrollHeight - pane.scrollTop <= pane.clientHeight + 24;
    el('logs').textContent = clean(logs.text);
    logCursor = logs.next;
    if (following) pane.scrollTop = pane.scrollHeight;
  }


  // Polling is owned by the preview extension. Uncertain command outcomes
  // are reconciled by observation only, including after a lost launch reply.
  async function sync(action, body, followErrors = false) {
    clearTimeout(timer);
    const serial = ++generation;
    const poll = action === 'status';
    pending = poll ? null : action;
    if (!poll) issue = null;
    update();
    let reconcile = false;
    try {
      const result = await post(action, body);
      if (serial !== generation) return;
      if (poll) issue = null;
      if (followErrors) follow = result.job?.jobId;
      if (result.snapshotId !== state().snapshotId) {
        if (!editor.dirty && !editor.busy && !editor.unresolved) await load();
        else issue = 'workspace_review_changed';
        return;
      }
      await receive(result);
    } catch (error) {
      if (serial !== generation) return;
      issue = error.code || 'workspace_host_failed';
      reconcile = !poll || !error.code;
      if (action === 'run') invalidate();
    } finally {
      if (serial === generation) {
        pending = null;
        update();
        if (afterStop && (issue || !running() || job?.jobId !== afterStop.jobId)) {
          const target = afterStop, file = reader.selection();
          afterStop = null;
          if (!issue && job?.jobId === target.jobId && job.phase === 'completed' && state().reviewId === target.reviewId
            && file?.snapshotId === target.snapshotId && file.index === target.index && file.line === target.line) editor.begin();
        }
        if (running() || reconcile) timer = setTimeout(() => sync('status'), issue ? 1500 : 500);
      }
    }
  }
  function stopAndEdit() {
    const file = reader.selection();
    if (!file || !running() || pending || afterStop) return;
    haltReads();
    follow = null;
    afterStop = { jobId: job.jobId, reviewId: state().reviewId, snapshotId: file.snapshotId, index: file.index, line: file.line };
    void sync('cancel', { jobId: job.jobId });
  }


  async function inspectTask(kind) {
    if (reading || sourceControl.busy || !job) return;
    const controller = reading = new AbortController();
    const id = job.jobId;
    const offset = Math.max(0, job.retention.logs.total - 256);
    const operations = {
      summary: 'summary(job_id: job)',
      logs: 'logs(job_id: job, offset: ' + offset + ')',
      preview: 'preview_result(job_id: job, index: ' + Number(el('problemIndex').value) + ')',
    };
    el('taskResult').textContent = t('正在读取…');
    update();
    try {
      const result = await request('/api/leselang/run', { scope: 'host-task', expectedJobId: id, arguments: { job: id },
        source: 'fn main(job: string) = studio.task.' + operations[kind] }, controller.signal);
      if (reading !== controller) return;
      if (result.status !== 'verified') throw Error();
      const value = JSON.parse(result.report.result.value);
      el('taskResult').textContent = kind === 'logs' ? clean(value.logs.text) || t('暂无日志') : JSON.stringify(value, null, 2);
      el('taskResult').scrollTop = kind === 'logs' ? el('taskResult').scrollHeight : 0;
    } catch (error) {
      if (reading === controller) el('taskResult').textContent = t('无法读取任务，请检查 Lese 运行环境和当前任务。') + (error.code ? ' (' + error.code + ')' : '');
    } finally {
      if (reading === controller) { reading = null; update(); }
    }
  }


  for (const button of el('tabs').children) button.onclick = () => { follow = null; tab(button.dataset.tab); };
  el('expand').onclick = () => {
    const expanded = document.querySelector('main').classList.toggle('expanded');
    el('expand').setAttribute('aria-pressed', String(expanded));
  };
  el('taskSummary').onclick = () => inspectTask('summary');
  el('taskLogs').onclick = () => inspectTask('logs');
  el('taskPreview').onclick = () => inspectTask('preview');
  el('stop').onclick = () => sync('cancel', { jobId: job.jobId });
  el('run').onclick = () => {
    if (editor.dirty) return void editor.prepare();
    if (editor.guard(() => {})) return;
    const { reviewId, project } = state();
    consent = { reviewId, snapshotId: project.snapshotId };
    el('confirmProject').textContent = project.name + ' · ' + project.mainScene + ' · ' + project.snapshotId.slice(7, 19);
    el('trust').showModal();
  };
  // A dialog's close event is queued. A rapid reopen must never consume
  // the new confirmation when the previous dismissal finally arrives.
  el('trust').oncancel = () => { consent = null; };
  el('trust').querySelector('form').onsubmit = event => {
    event.preventDefault();
    const reviewed = consent;
    consent = null;
    el('trust').close();
    if (event.submitter === el('confirmRun') && reviewed) void sync('run', reviewed, true);
  };

  return {
    render, receive: accept, stopAndEdit, translate: problems.translate,
    reviewAction(plan) {
      const show = Boolean(plan && toolConfigured);
      el('reviewTrust').hidden = el('confirmRerun').hidden = !show;
      el('reviewEntry').textContent = show ? plan.name + ' · ' + plan.mainScene + ' · ' + plan.nextSnapshotId.slice(7, 19) : '';
      return show ? el('confirmRerun') : null;
    },
    state: () => ({ running: running(), reading: Boolean(reading), busy: Boolean(pending),
      stopping: ['cancelling', 'cleanup'].includes(job?.phase) }),
    navigate() { follow = afterStop = null; },
    cancelRead() { reading?.abort(); reading = null; },
    retire() { clearTimeout(timer); generation++; follow = afterStop = pending = issue = null; },
    clear() { job = null; clearTask(); },
    runReviewed() {
      const { reviewId, snapshotId } = state();
      if (!running()) return sync('run', { reviewId, snapshotId }, true);
    },
  };
}

await openSourceWorkspace({
  api: '/api/godot/', ...GODOT_SOURCE_LANGUAGE,
  normalize: code => code?.replace(/^godot_/, 'workspace_').replace(/^leselang_godot_/, 'leselang_source_'),
  fallback: () => 'project.godot', errors, groupByKind: true,
  kinds: {
    project: { icon: '⚙' }, scene: { icon: '◇', label: () => t('场景') },
    script: { icon: '{}', label: () => t('脚本') }, resource: { icon: '·', label: () => t('资源') },
  },
  counts: project => t('{0} 个场景 · {1} 个脚本', project.scenes, project.scripts),
  initial: project => project.mainScene,
  references: (file, project) => ['res://' + file.path, ...(file.path === project.mainScene ? [project.entry] : [])],
  tokens: /#.*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b(?:func|var|const|class|class_name|extends|signal|static|return|for|in|if|else|elif|match|enum|pass|while|break|continue|await|true|false|null|preload|load|as|is|and|or|not)\b|\b\d+(?:\.\d+)?\b/g,
}, attachPreview);
