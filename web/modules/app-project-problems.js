import { diagnosticContinuation, diagnosticSourceSummary } from '../../engine/build-diagnostic-changes.mjs';
import { filterProjectProblems } from '../../engine/project-problems.mjs';
import { diagnosticShortcut, diagnosticStep, diagnosticSourceCounts, diagnosticSourceNavigation, diagnosticFileSteps, filterDiagnosticRows, navigableDiagnosticIndices } from '../../engine/build-diagnostic-navigation.mjs';
import { t, onLanguageChange } from '../i18n/index.js';

const problemSeverities = { all: '全部级别', error: '错误', warning: '警告', info: '信息' };
const problemChanges = { all: '全部变化', added: '新增', remaining: '仍存在' };
const continuationLabels = { unresolved: '原问题仍在', remaining: '下一条待处理', added: '下一条新问题' };
const problemKinds = { plan: '检查计划', build: '构建场景', run: '运行场景', suite: '批量运行验收' };
const problemStatuses = { running: '进行中', succeeded: '已完成', failed: '失败', cancelled: '已取消', timeout: '超时' };

function matchesCount(filters, path, change) {
  return filters.sourcePath === path && filters.change === change && filters.severity === 'all' && !filters.query;
}

// This view owns filters and disclosure state only. The host supplies a bounded
// immutable snapshot and owns source navigation, including unsaved draft guards.
export function setupProjectProblems({ container, getContext = () => ({}), onOpen = async () => false } = {}) {
  const noop = Object.freeze({ navigationIndices: () => [], fileSteps: () => null, followFile() {}, focusDiagnostic() {}, captureFilters: () => null, setSnapshot() {}, refresh() {}, dispose() {} });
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
  const bySource = createSourceComparison(node, (entry, button, group) => {
    if (!canUse(updateContext()) || !bySource.panel.open || !bySource.panel.contains(button) || !container.contains(button)) return;
    if (group) {
      // Counts describe the whole comparison. Keep a single return point
      // even when the author tries several files before going back.
      const filters = readFilters();
      if (matchesCount(priorFilters?.filters || filters, entry.sourcePath, group)) priorFilters = null;
      else priorFilters ??= { filters, button };
      applyFilters({ sourcePath: entry.sourcePath, change: group });
      invalidateNavigation();
      render();
      summary.focus({ preventScroll: true });
      summary.scrollIntoView({ block: 'center' });
      return;
    }
    sourcePath = entry.sourcePath === sourcePath ? '' : entry.sourcePath;
    if (sourcePath && !entry.remaining && !entry.added) resolved.open = true;
    changed();
  });
  const controls = node('div', 'projectBuildProblemsFilters', 'project-problems-filters');
  controls.innerHTML = '<div><label for="projectBuildProblemsSeverity" id="projectBuildProblemsSeverityLabel"></label>'
    + '<select id="projectBuildProblemsSeverity"><option value="all"></option><option value="error"></option><option value="warning"></option><option value="info"></option></select></div>'
    + '<div><label for="projectBuildProblemsChange" id="projectBuildProblemsChangeLabel"></label>'
    + '<select id="projectBuildProblemsChange"><option value="all"></option><option value="added"></option><option value="remaining"></option></select></div>'
    + '<div class="project-problems-wide"><label for="projectBuildProblemsSource" id="projectBuildProblemsSourceLabel"></label>'
    + '<select id="projectBuildProblemsSource"></select></div>'
    + '<div class="project-problems-wide"><label for="projectBuildProblemsSearch" id="projectBuildProblemsSearchLabel"></label>'
    + '<input id="projectBuildProblemsSearch" type="search" maxlength="512" autocomplete="off" spellcheck="false"></div>';
  const el = suffix => controls.querySelector('#projectBuildProblems' + suffix);
  const search = el('Search'), severity = el('Severity'), changeFilter = el('Change'), source = el('Source');
  const sourceSteps = createSourceSteps(node, (path, button) => {
    if (!canUse(updateContext()) || invalid || !snapshot || container.hidden || !container.contains(button)) return;
    visitFile(path);
    if (button.disabled) source.focus();
  });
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
  const results = node('div', '', 'project-problems-results');
  const summary = node('p', 'projectBuildProblemsSummary', 'project-problems-summary');
  const clearFilters = node('button', 'projectBuildProblemsClearFilters', 'doc-btn doc-btn-ghost');
  const restoreFilters = node('button', 'projectBuildProblemsRestoreFilters', 'doc-btn doc-btn-ghost');
  restoreFilters.type = clearFilters.type = 'button';
  summary.tabIndex = -1;
  results.append(summary, restoreFilters, clearFilters);
  summary.setAttribute('role', 'status'); summary.setAttribute('aria-live', 'polite');
  const empty = node('p', 'projectBuildProblemsEmpty', 'build-hint');
  const navigationStatus = node('p', 'projectBuildProblemsNavigationStatus');
  navigationStatus.setAttribute('role', 'status'); navigationStatus.setAttribute('aria-live', 'polite');
  container.replaceChildren(title, totals, bySource.panel, resolved, task, controls, sourceSteps.panel, results, steps, empty, navigationStatus, list);
  let disposed = false, snapshot = null, changes = null, signature = '', invalid = false, ownerToken;
  let generation = 0, opening = null, navigationMessage = '', wasAvailable = false, backendLabel = '', sceneLabel = '';
  let indices = Object.freeze([]), matchingRows = [], fileStepCache;
  const records = new Map();
  const context = () => { try { return getContext() || {}; } catch { return {}; } };
  const invalidateNavigation = () => { generation++; opening = null; navigationMessage = ''; };
  let sourcePath = '', priorFilters = null, continuation = null;
  const readFilters = () => ({ query: search.value, severity: severity.value, change: changeFilter.value, sourcePath });
  function applyFilters({ query = '', severity: level = 'all', change = 'all', sourcePath: path = '' } = {}) {
    continuation = null;
    search.value = query;
    severity.value = level;
    changeFilter.value = change;
    sourcePath = path;
  }
  const reset = () => {
    invalidateNavigation(); snapshot = null; changes = null; signature = ''; invalid = false;
    bySource.set(null);
    resolved.open = false; resolvedList.replaceChildren();
    indices = Object.freeze([]); matchingRows = [];
    priorFilters = null; applyFilters(); taskDetails.open = false; records.clear(); list.replaceChildren();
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
  function setChanges(next, filters, snapshotChanged = false) {
    const task = snapshot?.task;
    if (next && !next.unavailable && (task?.kind !== 'plan' || !['succeeded', 'failed'].includes(task.status)
      || next.jobId !== task.id || next.backendId !== task.backendId || next.targetId !== task.sceneId
      || next.currentCount !== snapshot.rows?.length)) next = null;
    if (!snapshotChanged && changes?.jobId === next?.jobId && changes?.previousJobId === next?.previousJobId
      && changes?.unavailable === next?.unavailable) return;
    invalidateNavigation();
    priorFilters = null;
    continuation = null;
    changeFilter.value = 'all';
    // Only a fresh, comparable pair can inherit the previous plan's choices.
    // Never reuse resolved rows, source offsets or a list of old indices.
    const transfer = filters && next?.currentCount > 0 && !next.unavailable && next.previousJobId === filters.jobId;
    if (transfer) applyFilters(filters);
    changes = next;
    bySource.set(next && !next.unavailable
      ? diagnosticSourceSummary(next, next.previousRows, snapshot.rows).sources : null, next?.currentCount);
    resolved.open = false;
    resolvedList.replaceChildren(...(next?.resolved || []).map(index => {
      const row = next.previousRows[index];
      const item = node('li'), code = node('code'), location = node('span');
      item.dataset.sourcePath = row.sourcePath;
      code.textContent = row.code;
      location.textContent = [row.sourcePath, row.propertyPath].filter(Boolean).join(' · ');
      item.append(code, location);
      return item;
    }));
    return transfer;
  }
  function visitFile(path) {
    continuation = null;
    // The panel and the source editor share the same count return point.
    sourcePath = path;
    if (priorFilters && matchesCount(priorFilters.filters, path, changeFilter.value)) priorFilters = null;
    invalidateNavigation();
    render();
  }
  function renderSources(view) {
    const counts = diagnosticSourceCounts(view ? snapshot.rows : []);
    // A recheck may have resolved every issue in this file. Keep the zero
    // count until the author explicitly widens the scope or changes files.
    const missingSource = Boolean(view && sourcePath && !counts.has(sourcePath));
    if (missingSource) counts.set(sourcePath, 0);
    source.parentElement.hidden = source.hidden = el('SourceLabel').hidden = !counts.size;
    source.disabled = source.hidden || search.disabled;
    setText(el('SourceLabel'), t('源文件'));
    const nextFile = sourceSteps.refresh(counts, matchingRows, sourcePath, !source.disabled);
    const paths = ['', ...counts.keys()];
    // Preserve the native picker, including focus, across equivalent polls.
    if (source.children.length !== paths.length || paths.some((path, i) => source.children[i].value !== path)) {
      source.replaceChildren(...paths.map(path => {
        const option = node('option');
        option.value = option.title = path;
        return option;
      }));
    }
    // Keep short names readable on a phone. Include the parent directory
    // for collisions, and keep the full path as the value and tooltip.
    const names = new Set(), duplicates = new Set();
    for (const path of paths) {
      const name = path.slice(path.lastIndexOf('/') + 1);
      if (names.has(name)) duplicates.add(name);
      names.add(name);
    }
    for (const option of source.children) {
      const path = option.value, split = path.lastIndexOf('/'), name = path.slice(split + 1);
      setText(option, path ? t('{0} 条 · {1}', counts.get(path), name)
        + (split >= 0 && duplicates.has(name) ? ' · ' + path.slice(0, split) : '') : t('全部文件'));
    }
    if (source.value !== sourcePath) source.value = sourcePath;
    source.title = sourcePath || t('全部文件');
    return { missingSource, nextFile };
  }
  function emptyMessage(view, missingSource, nextFile) {
    if (invalid) return t('无法读取当前任务的问题列表，请刷新任务状态。');
    if (!snapshot) return t('尚无任务问题。请先检查计划、构建或运行。');
    if (!view?.total) return t('当前任务没有报告问题。这不代表已完成全部验证。');
    if (sourcePath && nextFile) return t('“{0}”中没有匹配的问题。选择“下一个文件”可保留当前筛选。', sourcePath);
    if (missingSource) return t('本次未报告“{0}”的问题。清除筛选可查看其他文件。', sourcePath);
    return t('没有符合当前筛选条件的问题。');
  }
  function renderChanges(current) {
    totals.hidden = !changes;
    bySource.refresh(readFilters(), canUse(current));
    // Historical rows can be scoped by file, never by current row number.
    let visible = 0;
    for (const item of resolvedList.children) {
      item.hidden = Boolean(sourcePath && sourcePath !== item.dataset.sourcePath);
      if (!item.hidden) visible++;
    }
    resolved.hidden = !visible;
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
    // F8 confirms a focused recommendation. Moving off it restores the
    // usual first/last entry points without changing the editor's order.
    const focused = continuation && document.activeElement === records.get(continuation.index)?.button;
    const index = direction === 1 && focused ? continuation.index : diagnosticStep(indices, null, direction);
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
    const hint = node('span', 'projectBuildContinuation' + row.index, 'project-problem-continuation');
    const code = node('code'); code.textContent = row.code; heading.append(change, level, code, hint);
    const message = node('p', '', 'project-problem-message'); item.append(heading, message);
    let button = null;
    if (row.sourcePath) {
      button = node('button', '', 'doc-btn doc-btn-ghost project-problem-source'); button.type = 'button'; item.append(button);
      button.setAttribute('aria-describedby', hint.id);
    }
    const details = node('details', '', 'project-problem-details'), disclosure = node('summary'), raw = node('pre');
    raw.tabIndex = 0; raw.textContent = JSON.stringify(row, null, 2); details.append(disclosure, raw); item.append(details);
    const record = { row, key: JSON.stringify(row), item, level, change, hint, message, button, disclosure };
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
  function render(transfer) {
    if (disposed) return;
    fileStepCache = null;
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
        // Decide which files match before narrowing the list to the selected file.
        matchingRows = filterDiagnosticRows(result.rows, { severity: severity.value, change: changeFilter.value, changes });
        const rows = sourcePath ? filterDiagnosticRows(matchingRows, { sourcePath }) : matchingRows;
        const nextIndices = navigableDiagnosticIndices(snapshot.task, rows);
        if (opening && (indices.length !== nextIndices.length || indices.some((value, i) => value !== nextIndices[i]))) invalidateNavigation();
        indices = nextIndices;
        view = { ...result, rows, matched: rows.length };
      } catch { invalid = true; invalidateNavigation(); records.clear(); list.replaceChildren(); }
    }
    container.dataset.invalid = String(invalid);
    if (!view) { indices = Object.freeze([]); matchingRows = []; setChanges(null); }
    const afterSave = view && canUse(current) && Number.isSafeInteger(transfer?.repairedIndex)
      && changes?.previousRows?.[transfer.repairedIndex]?.sourcePath;
    if (afterSave) {
      continuation = diagnosticContinuation(changes.previousRows, snapshot.rows, transfer.repairedIndex, indices);
    } else if (continuation && !indices.includes(continuation.index)) continuation = null;
    const added = renderChanges(current);
    const { missingSource, nextFile } = renderSources(view);
    changeFilter.parentElement.hidden = changeFilter.hidden = el('ChangeLabel').hidden = !added;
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
    results.hidden = summary.hidden = !view || onlyChanges;
    setText(restoreFilters, t('恢复之前的筛选'));
    restoreFilters.hidden = results.hidden || !priorFilters;
    restoreFilters.disabled = search.disabled;
    setText(clearFilters, t('清除筛选'));
    clearFilters.hidden = results.hidden || (!sourcePath && !search.value && severity.value === 'all' && changeFilter.value === 'all');
    clearFilters.disabled = search.disabled;
    setText(summary, view ? t('显示 {0} / {1} 条 · 错误 {2} · 警告 {3} · 信息 {4}', view.matched, view.total,
      view.counts.error, view.counts.warning, view.counts.info) : '');
    summary.dataset.total = String(view?.total || 0); summary.dataset.matched = String(view?.matched || 0);
    empty.hidden = onlyChanges || Boolean(view?.matched);
    setText(empty, emptyMessage(view, missingSource, nextFile));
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
      record.hint.hidden = row.index !== continuation?.index;
      if (record.hint.hidden) {
        delete record.item.dataset.continuation;
        setText(record.hint, '');
      } else {
        record.item.dataset.continuation = continuation.reason;
        setText(record.hint, t(continuationLabels[continuation.reason]));
      }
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
    // One focus handoff per saved recheck. Never open a file, change the
    // filter or take focus again on a poll, locale change or editor return.
    if (!afterSave || !transfer.focusRepair || current.blocked || container.hidden || opening) return;
    const target = continuation && records.get(continuation.index);
    if (target?.button && !target.button.disabled && !target.item.hidden) {
      target.button.focus({ preventScroll: true });
      target.item.scrollIntoView({ block: 'center' });
    } else if (!view.matched && sourcePath && nextFile && !sourceSteps.next.disabled) {
      sourceSteps.next.focus({ preventScroll: true });
      sourceSteps.panel.scrollIntoView({ block: 'center' });
    }
  }
  const changed = () => { continuation = null; priorFilters = null; invalidateNavigation(); render(); };
  restoreFilters.addEventListener('click', () => {
    if (!canUse(updateContext()) || !priorFilters || restoreFilters.hidden || !container.contains(restoreFilters)
      || !bySource.panel.contains(priorFilters.button)) return;
    const { filters, button } = priorFilters;
    applyFilters(filters); changed();
    bySource.panel.open = true;
    button.focus({ preventScroll: true });
    button.scrollIntoView({ block: 'center' });
  });
  clearFilters.addEventListener('click', () => {
    if (!canUse(updateContext()) || !snapshot || invalid || clearFilters.hidden || !container.contains(clearFilters)) return;
    applyFilters(); changed(); search.focus();
  });
  const selectSource = () => { sourcePath = source.value; changed(); };
  source.addEventListener('change', selectSource);
  search.addEventListener('input', changed); severity.addEventListener('change', changed);
  changeFilter.addEventListener('change', changed); shortcutScope.addEventListener('keydown', shortcut);
  const unsubscribe = onLanguageChange(render);
  const ownsReport = jobId => !disposed && !invalid && snapshot && context().token === ownerToken && snapshot.task.id === jobId;
  render();
  return Object.freeze({
    navigationIndices(jobId) {
      return ownsReport(jobId) ? indices : Object.freeze([]);
    },
    fileSteps(jobId, index) {
      if (!ownsReport(jobId) || !indices.includes(index)) return null;
      // The editor refreshes on input and checks ownership throughout a read.
      // Reuse the same immutable destinations until the view or row changes.
      if (fileStepCache?.index !== index) {
        fileStepCache = { index, value: diagnosticFileSteps(snapshot.task, snapshot.rows, matchingRows, index) };
      }
      return fileStepCache.value;
    },
    followFile(jobId, index) {
      // Commit only after the editor has verified and opened the destination.
      // All files keeps the original cross-file F8 order.
      if (!ownsReport(jobId) || !sourcePath) return;
      const row = matchingRows.find(row => row.index === index);
      if (row?.sourcePath && row.sourceRevision && sourcePath !== row.sourcePath) visitFile(row.sourcePath);
    },
    focusDiagnostic(jobId, index) {
      const current = updateContext(), record = records.get(index);
      if (!canUse(current) || invalid || snapshot?.task.id !== jobId) return;
      // A localized search may no longer match after a language change.
      if (!record?.button || record.item.hidden || !list.contains(record.button)) search.focus();
      else {
        record.button.focus({ preventScroll: true });
        record.item.scrollIntoView({ block: 'nearest' });
      }
    },
    captureFilters(jobId) {
      if (disposed || invalid || context().token !== ownerToken || snapshot?.task?.kind !== 'plan' || snapshot.task.id !== jobId
        || !['succeeded', 'failed'].includes(snapshot.task.status) || !snapshot.rows.length) return null;
      return Object.freeze({ jobId, ...readFilters() });
    },
    setSnapshot(value, options = {}) {
      if (disposed) return;
      updateContext();
      const displayLabel = value => typeof value === 'string' && value.length <= 256 && !/[\u0000-\u001f\u007f]/.test(value) ? value.trim() : '';
      backendLabel = displayLabel(options.backendLabel); sceneLabel = displayLabel(options.sceneLabel);
      const nextInvalid = options.invalid === true;
      let nextSignature;
      try { nextSignature = value ? JSON.stringify(value) : ''; } catch { value = null; nextSignature = ''; options = { invalid: true }; }
      const snapshotChanged = nextSignature !== signature || nextInvalid !== invalid || options.invalid === true;
      if (snapshotChanged) {
        const oldTask = snapshot ? JSON.stringify(snapshot.task && { id: snapshot.task.id, kind: snapshot.task.kind,
          backendId: snapshot.task.backendId, sceneId: snapshot.task.sceneId }) : '';
        const newTask = value ? JSON.stringify(value.task && { id: value.task.id, kind: value.task.kind,
          backendId: value.task.backendId, sceneId: value.task.sceneId }) : '';
        if (oldTask !== newTask) reset(); else invalidateNavigation();
        snapshot = value; signature = nextSignature; invalid = options.invalid === true;
      }
      const transfer = setChanges(snapshot && !invalid ? options.changes : null, options.filters, snapshotChanged);
      render(transfer ? options : undefined);
    },
    refresh: render,
    dispose() {
      if (disposed) return;
      disposed = true; priorFilters = null; invalidateNavigation(); records.clear();
      source.removeEventListener('change', selectSource);
      search.removeEventListener('input', changed); severity.removeEventListener('change', changed);
      changeFilter.removeEventListener('change', changed); shortcutScope.removeEventListener('keydown', shortcut);
      if (typeof unsubscribe === 'function') unsubscribe();
      title.hidden = list.hidden = false;
      container.replaceChildren(title, list); list.replaceChildren(); container.classList.remove('project-problems');
    },
  });
}

function createSourceSteps(node, onSelect) {
  const panel = node('div', 'projectBuildProblemsSourceSteps', 'project-problems-source-steps');
  panel.setAttribute('role', 'group');
  panel.setAttribute('aria-labelledby', 'projectBuildProblemsSourceLabel');
  const position = node('span', 'projectBuildProblemsSourcePosition');
  position.setAttribute('role', 'status');
  let targets;
  function control(id, direction) {
    const button = node('button', id, 'doc-btn doc-btn-ghost');
    button.type = 'button';
    button.setAttribute('aria-controls', 'projectBuildProblemsSource projectBuildDiagnostics projectBuildProblemsResolved');
    button.addEventListener('click', () => {
      const path = targets?.[direction];
      if (path && !panel.hidden && !button.disabled && panel.contains(button)) onSelect(path, button);
    });
    return button;
  }
  const previous = control('projectBuildProblemsPreviousSource', 'previous');
  const next = control('projectBuildProblemsNextSource', 'next');
  panel.append(previous, position, next);
  function update(button, label, path, enabled) {
    button.disabled = !enabled || !path;
    if (button.textContent !== label) button.textContent = label;
    button.title = path ? label + ' · ' + path : label;
    button.setAttribute('aria-label', button.title);
  }
  function refresh(counts, rows, path, enabled) {
    panel.hidden = counts.size < 2;
    targets = diagnosticSourceNavigation(counts, rows, path);
    update(previous, t('上一个文件'), targets.previous, enabled && !panel.hidden);
    update(next, t('下一个文件'), targets.next, enabled && !panel.hidden);
    const text = targets.position ? t('匹配文件 {0} / {1}', targets.position, targets.total) : t('匹配 {0} 个文件', targets.total);
    if (position.textContent !== text) position.textContent = text;
    return targets.next;
  }
  return { panel, refresh, next };
}

// Rebuild only for a new comparison. Polls, filters and translations keep
// the disclosure state, row buttons and keyboard focus intact.
function createSourceComparison(node, onSelect) {
  const panel = node('details', 'projectBuildProblemsBySource', 'project-problem-details project-problems-by-source');
  const summary = node('summary', 'projectBuildProblemsBySourceLabel');
  const scroll = node('div'), table = node('table'), header = node('thead'), heading = node('tr');
  const body = node('tbody', 'projectBuildProblemsSourceRows');
  table.setAttribute('aria-labelledby', summary.id);
  const labels = ['源文件', '已解决', '仍存在', '新增'];
  for (const key of labels) {
    const cell = node('th'); cell.scope = 'col'; cell.textContent = t(key); heading.append(cell);
  }
  header.append(heading); table.append(header, body); scroll.append(table); panel.append(summary, scroll);
  let items = [];
  function set(sources, currentCount) {
    panel.open = false;
    panel.hidden = !sources?.length;
    items = (sources || []).map(entry => {
      const row = node('tr'), file = node('th');
      file.scope = 'row';
      const path = entry.sourcePath, split = path.lastIndexOf('/');
      row.dataset.sourcePath = path;
      // A file button only narrows the list. A clean plan has no list to
      // narrow, and diagnostics without a path have no file identity.
      const button = path && currentCount ? node('button') : null;
      if (button) {
        button.type = 'button';
        button.setAttribute('aria-controls', 'projectBuildProblemsSource projectBuildDiagnostics projectBuildProblemsResolved');
        button.addEventListener('click', () => onSelect(entry, button));
        file.append(button);
      }
      if (path) {
        const label = button || file;
        label.title = path;
        const name = node('span'); name.textContent = path.slice(split + 1); label.append(name);
        if (split >= 0) {
          const folder = node('small'); folder.textContent = path.slice(0, split); label.append(folder);
        }
      }
      row.append(file);
      const counts = [];
      for (const key of ['resolved', 'remaining', 'added']) {
        const cell = node('td');
        row.dataset[key] = String(entry[key]);
        if (button && key !== 'resolved' && entry[key]) {
          const count = node('button');
          count.type = 'button';
          count.dataset.change = key;
          count.textContent = row.dataset[key];
          count.setAttribute('aria-controls', 'projectBuildProblemsFilters projectBuildProblemsSummary projectBuildDiagnostics');
          count.addEventListener('click', () => onSelect(entry, count, key));
          cell.append(count);
          counts.push(count);
        } else {
          cell.textContent = row.dataset[key];
          if (!entry[key]) cell.className = 'is-zero';
        }
        row.append(cell);
      }
      return { path, row, file, button, counts };
    });
    body.replaceChildren(...items.map(item => item.row));
  }
  function refresh(filters, enabled) {
    panel.hidden = !items.length;
    if (panel.hidden) return;
    summary.textContent = t('按文件查看变化');
    labels.forEach((key, i) => { heading.children[i].textContent = t(key); });
    for (const item of items) {
      if (!item.path) item.file.textContent = t('未关联文件');
      if (!item.button) continue;
      const selected = filters.sourcePath === item.path;
      item.row.classList.toggle('is-selected', selected);
      item.button.setAttribute('aria-pressed', String(selected));
      item.button.disabled = !enabled;
      for (const count of item.counts) {
        const group = count.dataset.change;
        count.title = t('查看{0}的{1}问题（{2}）', item.path, t(problemChanges[group]), count.textContent);
        count.setAttribute('aria-label', count.title);
        count.setAttribute('aria-pressed', String(matchesCount(filters, item.path, group)));
        count.disabled = !enabled;
      }
    }
  }
  return { panel, set, refresh };
}
