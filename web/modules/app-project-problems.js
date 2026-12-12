import { filterProjectProblems } from '../../engine/project-problems.mjs';
import { diagnosticShortcut, diagnosticStep, filterDiagnosticRows, navigableDiagnosticIndices } from '../../engine/build-diagnostic-navigation.mjs';
import { t, onLanguageChange } from '../i18n/index.js';

const problemSeverities = { all: '全部级别', error: '错误', warning: '警告', info: '信息' };
const problemChanges = { all: '全部变化', added: '新增', remaining: '仍存在' };
const problemKinds = { plan: '检查计划', build: '构建场景', run: '运行场景', suite: '批量运行验收' };
const problemStatuses = { running: '进行中', succeeded: '已完成', failed: '失败', cancelled: '已取消', timeout: '超时' };

// This view owns filters and disclosure state only. The host supplies a bounded
// immutable snapshot and owns source navigation, including unsaved draft guards.
export function setupProjectProblems({ container, getContext = () => ({}), onOpen = async () => false } = {}) {
  const noop = Object.freeze({ setSnapshot() {}, refresh() {}, dispose() {} });
  if (!container) return noop;
  const document = container.ownerDocument;
  const dialog = document.getElementById('projectBuildDialog');
  const shortcutScope = dialog?.contains(container) ? dialog : container;
  const title = container.querySelector('#projectBuildDiagnosticsTitle');
  const list = container.querySelector('#projectBuildDiagnostics');
  if (!title || !list) return noop;
  if (!document.getElementById('projectProblemsStyle')) {
    const style = document.createElement('link');
    style.id = 'projectProblemsStyle'; style.rel = 'stylesheet'; style.href = '/web/project-problems.css';
    (document.head || document.body).append(style);
  }
  container.classList.add('project-problems');
  title.setAttribute('data-i18n', '当前任务问题');
  const node = (tag, id, className = '') => {
    const result = document.createElement(tag);
    if (id) result.id = id;
    if (className) result.className = className;
    return result;
  };
  const totals = node('p', 'projectBuildProblemChanges', 'project-problems-changes');
  totals.setAttribute('role', 'status'); totals.setAttribute('aria-live', 'polite');
  const resolved = node('details', 'projectBuildProblemsResolved', 'project-problem-details project-problems-resolved');
  const resolvedLabel = node('summary'), resolvedList = node('ul');
  resolved.append(resolvedLabel, resolvedList);
  const controls = node('div', 'projectBuildProblemsFilters', 'project-problems-filters');
  controls.innerHTML = '<label for="projectBuildProblemsSeverity" id="projectBuildProblemsSeverityLabel"></label>'
    + '<select id="projectBuildProblemsSeverity"><option value="all"></option><option value="error"></option><option value="warning"></option><option value="info"></option></select>'
    + '<label for="projectBuildProblemsChange" id="projectBuildProblemsChangeLabel"></label>'
    + '<select id="projectBuildProblemsChange"><option value="all"></option><option value="added"></option><option value="remaining"></option></select>'
    + '<label for="projectBuildProblemsSearch" id="projectBuildProblemsSearchLabel"></label>'
    + '<input id="projectBuildProblemsSearch" type="search" maxlength="512" autocomplete="off" spellcheck="false">';
  const el = suffix => controls.querySelector('#projectBuildProblems' + suffix);
  const search = el('Search'), severity = el('Severity'), changeFilter = el('Change');
  const steps = node('div', 'projectBuildProblemsSteps', 'project-problems-steps');
  function stepButton(id, keys, direction) {
    const button = node('button', id, 'doc-btn doc-btn-ghost');
    button.type = 'button'; button.setAttribute('aria-keyshortcuts', keys);
    const label = node('span'), hint = node('kbd');
    hint.textContent = keys; button.append(label, hint);
    button.addEventListener('click', () => { if (steps.contains(button)) step(direction); });
    steps.append(button);
    return { button, label };
  }
  const previous = stepButton('projectBuildProblemsPrevious', 'Shift+F8', -1);
  const nextProblem = stepButton('projectBuildProblemsNext', 'F8', 1);
  const task = node('div', 'projectBuildProblemsTask', 'project-problems-task');
  const taskLabel = node('p'), taskDetails = node('details', '', 'project-problem-details');
  const taskDisclosure = node('summary'), taskRaw = node('pre'); taskRaw.tabIndex = 0;
  taskDetails.append(taskDisclosure, taskRaw); task.append(taskLabel, taskDetails);
  const summary = node('p', 'projectBuildProblemsSummary', 'project-problems-summary');
  summary.setAttribute('role', 'status'); summary.setAttribute('aria-live', 'polite');
  const empty = node('p', 'projectBuildProblemsEmpty', 'build-hint');
  const navigationStatus = node('p', 'projectBuildProblemsNavigationStatus');
  navigationStatus.setAttribute('role', 'status'); navigationStatus.setAttribute('aria-live', 'polite');
  container.replaceChildren(title, totals, resolved, task, controls, summary, steps, empty, navigationStatus, list);
  let disposed = false, snapshot = null, changes = null, signature = '', invalid = false, ownerToken;
  let generation = 0, opening = null, navigationMessage = '', wasAvailable = false, backendLabel = '', sceneLabel = '';
  let indices = Object.freeze([]);
  const records = new Map();
  const context = () => { try { return getContext() || {}; } catch { return {}; } };
  const invalidateNavigation = () => { generation++; opening = null; navigationMessage = ''; };
  const reset = () => {
    invalidateNavigation(); snapshot = null; changes = null; signature = ''; invalid = false;
    resolved.open = false; resolvedList.replaceChildren();
    indices = Object.freeze([]);
    search.value = ''; severity.value = changeFilter.value = 'all'; taskDetails.open = false; records.clear(); list.replaceChildren();
  };
  const updateContext = () => {
    const current = context();
    if (current.token !== ownerToken) { ownerToken = current.token; reset(); }
    if (wasAvailable && !current.available) invalidateNavigation();
    wasAvailable = Boolean(current.available);
    return current;
  };
  const canUse = current => !disposed && current.available === true && typeof current.token === 'string'
    && current.token.length > 0 && container.isConnected !== false;
  const setText = (element, text) => { if (element.textContent !== text) element.textContent = text; };
  // Only current rows can open source. Previous locations are a read-only
  // record and their offsets may no longer match the saved document.
  function setChanges(next) {
    const task = snapshot?.task;
    if (next && !next.unavailable && (task?.kind !== 'plan' || !['succeeded', 'failed'].includes(task.status)
      || next.jobId !== task.id || next.backendId !== task.backendId || next.targetId !== task.sceneId
      || next.currentCount !== snapshot.rows?.length)) next = null;
    if (changes?.jobId === next?.jobId && changes?.previousJobId === next?.previousJobId
      && changes?.unavailable === next?.unavailable) return;
    invalidateNavigation();
    changeFilter.value = 'all';
    changes = next;
    resolved.open = false;
    resolvedList.replaceChildren(...(next?.resolved || []).map(index => {
      const row = next.previousRows[index];
      const item = node('li'), code = node('code'), location = node('span');
      code.textContent = row.code;
      location.textContent = [row.sourcePath, row.propertyPath].filter(Boolean).join(' · ');
      item.append(code, location);
      return item;
    }));
  }
  function renderChanges() {
    totals.hidden = !changes;
    resolved.hidden = !changes?.resolved?.length;
    setText(resolvedLabel, resolved.hidden ? '' : t('查看本次未再报告的问题'));
    if (!changes || changes.unavailable) {
      delete totals.dataset.resolved; delete totals.dataset.remaining; delete totals.dataset.added;
      setText(totals, changes ? t('无法与上次审查比较。') : '');
      return null;
    }
    const { resolved: cleared, remaining, added } = changes;
    totals.dataset.resolved = String(cleared.length);
    totals.dataset.remaining = String(remaining.length);
    totals.dataset.added = String(added.length);
    setText(totals, t('已解决 {0} · 仍存在 {1} · 新增 {2}', cleared.length, remaining.length, added.length));
    return new Set(added);
  }
  // Use the same guarded row action for keyboard and button navigation.
  // The source editor takes over this filtered order after the dialog closes.
  function step(direction, event) {
    const current = updateContext();
    if (!canUse(current) || current.blocked || opening || !snapshot || container.hidden || steps.hidden
      || shortcutScope === dialog && !dialog.open || !shortcutScope.contains(container) || !container.contains(steps)) return;
    const index = diagnosticStep(indices, null, direction);
    const record = records.get(index);
    if (!record?.button || record.button.disabled || record.item.hidden || !list.contains(record.button)) return;
    event?.preventDefault();
    record.button.click();
  }
  function shortcut(event) {
    const direction = diagnosticShortcut(event);
    if (!direction) return;
    // A nested dialog owns its own shortcuts.
    for (let node = event.target; node && node !== shortcutScope; node = node.parentElement) {
      if (node.tagName === 'DIALOG') return;
    }
    step(direction, event);
  }
  function createRow(row) {
    const item = node('li', '', 'build-diagnostic project-problem');
    item.dataset.index = String(row.index); item.dataset.code = row.code; item.dataset.severity = row.severity;
    const heading = node('p', '', 'project-problem-heading');
    const level = node('span', '', 'project-problem-severity');
    const change = node('span', '', 'project-problem-change');
    const code = node('code'); code.textContent = row.code; heading.append(change, level, code);
    const message = node('p', '', 'project-problem-message'); item.append(heading, message);
    let button = null;
    if (row.sourcePath) {
      button = node('button', '', 'doc-btn doc-btn-ghost project-problem-source'); button.type = 'button'; item.append(button);
    }
    const details = node('details', '', 'project-problem-details'), disclosure = node('summary'), raw = node('pre');
    raw.tabIndex = 0; raw.textContent = JSON.stringify(row, null, 2); details.append(disclosure, raw); item.append(details);
    const record = { row, key: JSON.stringify(row), item, level, change, message, button, disclosure };
    if (button) button.addEventListener('click', async () => {
      const current = updateContext();
      if (!canUse(current) || opening || !snapshot || records.get(row.index) !== record || item.hidden || !list.contains(button)) return;
      const ticket = { generation, token: ownerToken, record };
      const isCurrent = () => {
        const latest = context();
        return canUse(latest) && latest.token === ticket.token && generation === ticket.generation
          && opening === ticket && records.get(row.index) === record && !item.hidden && list.contains(button);
      };
      opening = ticket; navigationMessage = ''; render();
      try {
        const result = await onOpen(row, { isCurrent, indices });
        if (isCurrent() && result === false) navigationMessage = '无法打开原文，请返回编辑器查找该文档。';
      } catch {
        if (isCurrent()) navigationMessage = '无法打开原文，请返回编辑器查找该文档。';
      } finally {
        if (opening === ticket) { opening = null; render(); }
      }
    });
    return record;
  }
  function render() {
    if (disposed) return;
    const current = updateContext();
    setText(title, t('当前任务问题'));
    setText(el('SeverityLabel'), t('问题级别')); setText(el('SearchLabel'), t('筛选当前任务问题'));
    setText(el('ChangeLabel'), t('问题变化'));
    setText(previous.label, t('上一个问题')); setText(nextProblem.label, t('下一个问题'));
    for (const option of changeFilter.children) setText(option, t(problemChanges[option.value]));
    for (const option of severity.children) setText(option, t(problemSeverities[option.value]));
    search.setAttribute('placeholder', t('按说明、错误码或原文位置查找'));
    search.disabled = severity.disabled = !canUse(current) || !snapshot || invalid;
    let view = null;
    if (snapshot && !invalid) {
      try {
        const result = filterProjectProblems(snapshot, { query: search.value, messages: snapshot.rows.map(row => t(row.messageKey)) });
        const rows = filterDiagnosticRows(result.rows, { severity: severity.value, change: changeFilter.value, changes });
        const nextIndices = navigableDiagnosticIndices(snapshot.task, rows);
        if (opening && (indices.length !== nextIndices.length || indices.some((value, i) => value !== nextIndices[i]))) invalidateNavigation();
        indices = nextIndices;
        view = { ...result, rows, matched: rows.length };
      } catch { invalid = true; invalidateNavigation(); records.clear(); list.replaceChildren(); }
    }
    container.dataset.invalid = String(invalid);
    if (!view) { indices = Object.freeze([]); setChanges(null); }
    const added = renderChanges();
    changeFilter.hidden = el('ChangeLabel').hidden = !added;
    controls.classList.toggle('has-changes', Boolean(added));
    changeFilter.disabled = !added || search.disabled;
    steps.hidden = !view?.total || !['plan', 'build'].includes(snapshot.task.kind)
      || !['failed', 'succeeded'].includes(snapshot.task.status);
    previous.button.disabled = nextProblem.button.disabled = steps.hidden || !indices.length || !canUse(current)
      || Boolean(current.blocked || opening);
    const onlyChanges = Boolean(changes && view.total === 0);
    title.hidden = controls.hidden = list.hidden = onlyChanges;
    task.hidden = !snapshot || invalid || onlyChanges;
    if (snapshot && !invalid) {
      const value = snapshot.task;
      setText(taskLabel, t('当前任务：{0} · {1}\n后端：{2}\n场景：{3}',
        t(problemKinds[value.kind] || value.kind), t(problemStatuses[value.status] || value.status), backendLabel || value.backendId,
        sceneLabel || t(value.sceneId ? '未提供场景名称' : '未关联场景')));
      setText(taskDisclosure, t('任务身份详情')); setText(taskRaw, JSON.stringify(value, null, 2));
    } else { setText(taskLabel, ''); setText(taskRaw, ''); }
    summary.hidden = !view || onlyChanges;
    setText(summary, view ? t('显示 {0} / {1} 条 · 错误 {2} · 警告 {3} · 信息 {4}', view.matched, view.total,
      view.counts.error, view.counts.warning, view.counts.info) : '');
    summary.dataset.total = String(view?.total || 0); summary.dataset.matched = String(view?.matched || 0);
    empty.hidden = onlyChanges || Boolean(view?.matched);
    setText(empty, t(invalid ? '无法读取当前任务的问题列表，请刷新任务状态。' : !snapshot
      ? '尚无任务问题。请先检查计划、构建或运行。' : !view?.total
        ? '当前任务没有报告问题。这不代表已完成全部验证。' : '没有符合当前筛选条件的问题。'));
    setText(navigationStatus, opening ? t('正在打开问题原文…') : navigationMessage ? t(navigationMessage) : '');
    navigationStatus.hidden = !opening && !navigationMessage;
    if (!view) { search.disabled = severity.disabled = true; return; }
    const active = new Set(view.rows.map(row => row.index));
    const next = [];
    for (const row of snapshot.rows) {
      let record = records.get(row.index);
      const key = JSON.stringify(row);
      if (!record || record.key !== key) { record = createRow(row); records.set(row.index, record); }
      record.item.hidden = !active.has(row.index);
      record.change.hidden = !added;
      if (added) {
        const isNew = added.has(row.index);
        record.item.dataset.change = isNew ? 'added' : 'remaining';
        setText(record.change, t(isNew ? '新增' : '仍存在'));
      } else {
        delete record.item.dataset.change; setText(record.change, '');
      }
      setText(record.level, t(problemSeverities[row.severity])); setText(record.message, t(row.messageKey));
      setText(record.disclosure, t('问题定位详情'));
      if (record.button) {
        setText(record.button, `${t('打开原文')} · ${row.sourcePath}${row.propertyPath || ''}`);
        record.button.disabled = !canUse(current) || Boolean(opening);
      }
      next.push(record.item);
    }
    for (const index of records.keys()) if (!snapshot.rows.some(row => row.index === index)) records.delete(index);
    if (next.length !== list.children.length || next.some((item, index) => item !== list.children[index])) list.replaceChildren(...next);
  }
  const changed = () => { invalidateNavigation(); render(); };
  search.addEventListener('input', changed); severity.addEventListener('change', changed);
  changeFilter.addEventListener('change', changed); shortcutScope.addEventListener('keydown', shortcut);
  const unsubscribe = onLanguageChange(render);
  render();
  return Object.freeze({
    setSnapshot(value, options = {}) {
      if (disposed) return;
      updateContext();
      const displayLabel = value => typeof value === 'string' && value.length <= 256 && !/[\u0000-\u001f\u007f]/.test(value) ? value.trim() : '';
      backendLabel = displayLabel(options.backendLabel); sceneLabel = displayLabel(options.sceneLabel);
      const nextInvalid = options.invalid === true;
      let nextSignature;
      try { nextSignature = value ? JSON.stringify(value) : ''; } catch { value = null; nextSignature = ''; options = { invalid: true }; }
      if (nextSignature !== signature || nextInvalid !== invalid || options.invalid === true) {
        const oldTask = snapshot ? JSON.stringify(snapshot.task && { id: snapshot.task.id, kind: snapshot.task.kind,
          backendId: snapshot.task.backendId, sceneId: snapshot.task.sceneId }) : '';
        const newTask = value ? JSON.stringify(value.task && { id: value.task.id, kind: value.task.kind,
          backendId: value.task.backendId, sceneId: value.task.sceneId }) : '';
        if (oldTask !== newTask) reset(); else invalidateNavigation();
        snapshot = value; signature = nextSignature; invalid = options.invalid === true;
      }
      setChanges(snapshot && !invalid ? options.changes : null);
      render();
    },
    refresh: render,
    dispose() {
      if (disposed) return;
      disposed = true; invalidateNavigation(); records.clear();
      search.removeEventListener('input', changed); severity.removeEventListener('change', changed);
      changeFilter.removeEventListener('change', changed); shortcutScope.removeEventListener('keydown', shortcut);
      if (typeof unsubscribe === 'function') unsubscribe();
      title.hidden = list.hidden = false;
      container.replaceChildren(title, list); list.replaceChildren(); container.classList.remove('project-problems');
    },
  });
}
