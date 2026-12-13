import test from 'node:test';
import assert from 'node:assert/strict';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { deferred } from './editor-harness.mjs';
import { createProjectProblemsSnapshot, filterProjectProblems } from '../../engine/project-problems.mjs';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const messageKey = '场景 JSON 格式有误，请打开原文检查。';
const makeRow = (changes = {}) => ({ code: 'build_scene_json', severity: 'error', messageKey,
  detail: 'Unexpected literal <img src=x onerror=alert(1)> / $&', sourcePath: 'scenes/forest.json',
  propertyPath: '/actors/0/speed', sourceRevision: 'sha256:' + 'a'.repeat(64),
  sourceRange: { encoding: 'utf-16', start: 12, end: 15, exact: true, propertyPath: '/actors/0/speed' }, ...changes });
const noSource = (changes = {}) => {
  const row = makeRow({ sourcePath: '', sourceRevision: '', propertyPath: '', ...changes }); delete row.sourceRange; return row;
};
const snapshot = (changes = {}, diagnostics = [makeRow(), noSource({ severity: 'warning', code: 'tool_warning', detail: '.* literal', messageKey: '任务已取消。' }),
  makeRow({ severity: 'info', code: 'info', detail: 'Ready', messageKey: '任务已结束。' })]) => createProjectProblemsSnapshot({
  task: { id: 'task-a', kind: 'build', status: 'failed', backendId: 'godot4', sceneId: 'scene-a', ...changes }, diagnostics,
});
async function fixture(t, settings = {}) {
  let language = 'zh', changed = () => {}, subscriptions = 0;
  const context = { available: true, token: 'session-1:godot4:task-a' }, calls = [];
  const h = await dialogHarness('app-project-problems', {
    filterProjectProblems,
    t: (key, ...values) => String(({ en, ja }[language]?.[key] || key)).replace(/\{(\d+)\}/g, (_, i) => values[i]),
    onLanguageChange(fn) { changed = fn; subscriptions++; return () => { changed = () => {}; subscriptions--; }; },
  });
  const document = h.document, container = document.createElement('section');
  container.id = 'projectBuildProblems'; container.isConnected = true;
  container.innerHTML = '<h3 id="projectBuildDiagnosticsTitle" data-i18n="构建诊断"></h3><ul id="projectBuildDiagnostics"></ul>';
  if (settings.dialog) {
    const dialog = document.createElement('dialog'); dialog.id = 'projectBuildDialog';
    dialog.append(document.createElement('header'), container); document.body.append(dialog); dialog.showModal();
  } else document.body.append(container);
  const controller = h.runtime.setupProjectProblems({ container, getContext: () => context,
    onOpen: async (row, options) => { calls.push({ row, ...options }); return settings.onOpen ? settings.onOpen(row, options) : true; } });
  t.after(() => controller.dispose());
  const el = suffix => h.element('projectBuildProblems' + suffix), list = h.element('projectBuildDiagnostics');
  const fill = value => { el('Search').value = value; el('Search').dispatch('input'); };
  const sourceRow = path => el('SourceRows').children.find(row => row.dataset.sourcePath === path);
  return { ...h, controller, context, calls, container, el, list, fill,
    fileButton: path => sourceRow(path).querySelector('th').querySelector('button'),
    countButton: (path, change) => sourceRow(path).querySelector('button[data-change="' + change + '"]'),
    set(value = snapshot(), options) { controller.setSnapshot(value, options); },
    change(value) { el('Change').value = value; el('Change').dispatch('change'); },
    key(options = {}, from = el('Search')) { return from.dispatch('keydown', { key: 'F8', bubbles: true, ...options }); },
    severity(value) { el('Severity').value = value; el('Severity').dispatch('change'); },
    source(value) { el('Source').value = value; el('Source').dispatch('change'); },
    sourceOption(value) { return [...el('Source').children].find(option => option.value === value); },
    language(value) { language = value; changed(); }, subscriptions: () => subscriptions,
    rows: () => list.children.filter(row => !row.hidden), buttons: () => list.querySelectorAll('button'),
  };
}

test('current-task problems distinguish no task, no reports and no filter matches without starting work', async t => {
  const h = await fixture(t);
  assert.match(h.el('Empty').textContent, /尚无任务/); assert.equal(h.el('Search').disabled, true);
  h.set(snapshot({}, [])); assert.match(h.el('Empty').textContent, /没有报告问题/); assert.match(h.el('Empty').textContent, /不代表/);
  assert.equal(h.el('Summary').dataset.total, '0'); h.set(); h.fill('nothing');
  assert.match(h.el('Empty').textContent, /筛选条件/); assert.equal(h.el('Summary').dataset.total, '3');
  assert.equal(h.el('Summary').dataset.matched, '0'); assert.equal(h.calls.length, 0);
});

test('all task metadata and complete severity counts are visible independently of filters', async t => {
  const h = await fixture(t); h.set();
  assert.match(h.el('Task').textContent, /构建场景.*失败/s); assert.match(h.el('Task').textContent, /task-a/); assert.match(h.el('Task').textContent, /godot4/); assert.match(h.el('Task').textContent, /scene-a/);
  assert.match(h.el('Summary').textContent, /错误 1.*警告 1.*信息 1/);
  h.severity('warning'); assert.equal(h.rows().length, 1); assert.equal(h.rows()[0].dataset.code, 'tool_warning');
  assert.match(h.el('Summary').textContent, /显示 1 \/ 3.*错误 1.*警告 1.*信息 1/);
  assert.equal(h.el('Search').getAttribute('maxlength'), '512');
});

test('literal case-insensitive search combines with severity over code, detail and source location', async t => {
  const h = await fixture(t); h.set();
  for (const value of ['BUILD_SCENE_JSON', 'FOREST.JSON', '/ACTORS/0/SPEED', '$&']) { h.fill(value); assert.equal(h.rows().length, value === '$&' || value === 'BUILD_SCENE_JSON' ? 1 : 2); }
  h.fill('.*'); assert.equal(h.rows().length, 1); assert.equal(h.rows()[0].dataset.code, 'tool_warning');
  h.severity('error'); assert.equal(h.rows().length, 0); h.fill(''); assert.equal(h.rows().length, 1);
});

test('source choices use exact paths and whole-report counts while F8 keeps the original saved indices', async t => {
  const h = await fixture(t), source = h.el('Source');
  h.set(snapshot({}, [noSource()]));
  assert.equal(source.hidden, true); assert.equal(h.el('SourceLabel').hidden, true);
  const path = 'scenes/forest.json', copy = 'copy/scenes/forest.json', upper = 'scenes/Forest.json';
  const value = snapshot({}, [noSource(), makeRow({ sourcePath: copy }), makeRow(), noSource({ sourcePath: path }),
    makeRow({ sourcePath: upper }), makeRow({ severity: 'warning', detail: 'night' })]);
  h.set(value);
  assert.equal(source.hidden, false); assert.equal(source.disabled, false); assert.equal(source.value, '');
  assert.deepEqual([...source.children].map(option => option.value).sort(), ['', path, copy, upper].sort());
  assert.equal(h.sourceOption(copy).title, copy);
  assert.equal(h.sourceOption(upper).textContent, '1 条 · Forest.json');
  assert.match(h.sourceOption(copy).textContent, /1 条 · forest\.json · copy\/scenes/);
  h.source(path); assert.equal(h.el('ClearFilters').hidden, false);
  assert.deepEqual(h.rows().map(row => row.dataset.index), ['2', '3', '5']);
  assert.equal(h.key({}, source).defaultPrevented, true); await flushDialogs();
  assert.equal(h.key({ shiftKey: true }, source).defaultPrevented, true); await flushDialogs();
  assert.deepEqual(h.calls.map(call => call.row.index), [2, 5]);
  for (const call of h.calls) assert.deepEqual(call.indices, [2, 5]);
  h.severity('warning'); h.fill('night'); h.set(structuredClone(value));
  assert.deepEqual(h.rows().map(row => row.dataset.index), ['5']);
  assert.equal(h.el('Summary').dataset.total, '6');
  for (const locale of ['en', 'ja', 'zh']) {
    h.language(locale); const dictionary = { en, ja }[locale];
    assert.equal(h.el('SourceLabel').textContent, dictionary ? dictionary['源文件'] : '源文件');
    assert.equal(h.sourceOption('').textContent, dictionary ? dictionary['全部文件'] : '全部文件');
    const label = (dictionary ? dictionary['{0} 条 · {1}'] : '{0} 条 · {1}').replace('{0}', '3').replace('{1}', 'forest.json');
    assert.equal(h.sourceOption(path).textContent, label + ' · scenes');
    assert.equal(source.value, path); assert.equal(h.rows().length, 1);
  }
  h.source(copy); assert.equal(h.rows().length, 0);
  h.fill(''); h.severity('all'); assert.deepEqual(h.rows().map(row => row.dataset.index), ['1']);
  h.set(snapshot({ id: 'other' })); assert.equal(source.value, '');
  assert.equal(h.sourceOption(copy), undefined); assert.equal(h.rows().length, 3);
});

test('localized message search is recomputed on language changes without resetting query or severity', async t => {
  const h = await fixture(t); h.set(); h.language('en'); h.fill(en[messageKey]);
  assert.equal(h.rows().length, 1); const query = h.el('Search').value;
  h.language('ja'); assert.equal(h.rows().length, 0); assert.equal(h.el('Search').value, query);
  h.fill(ja[messageKey]); assert.equal(h.rows().length, 1); h.severity('warning'); assert.equal(h.rows().length, 0);
  h.language('zh'); assert.equal(h.el('Severity').value, 'warning');
});

test('raw diagnostic content is rendered as text and rows without a source expose no navigation button', async t => {
  const h = await fixture(t); h.set();
  assert.equal(h.buttons().length, 2); assert.equal(h.list.children[1].querySelector('button'), null);
  const raw = h.list.children[0].querySelector('pre'); assert.match(raw.textContent, /<img src=x onerror=alert\(1\)>/);
  assert.equal(h.list.querySelector('img'), null); assert.equal(raw.tabIndex, 0);
  assert.deepEqual(JSON.parse(raw.textContent).sourceRange, makeRow().sourceRange);
});

test('equivalent polls preserve query element, focus, caret and expanded row while status updates preserve same-task filters', async t => {
  const h = await fixture(t); const value = snapshot(); h.set(value); h.fill('forest');
  const search = h.el('Search'), first = h.list.children[0], detail = first.querySelector('details');
  search.focus(); search.selectionStart = 1; search.selectionEnd = 4; detail.open = true;
  h.set(structuredClone(value)); h.controller.refresh();
  assert.equal(h.el('Search'), search); assert.equal(h.document.activeElement, search); assert.deepEqual([search.selectionStart, search.selectionEnd], [1, 4]);
  assert.equal(h.list.children[0], first); assert.equal(first.querySelector('details'), detail); assert.equal(detail.open, true);
  h.set(snapshot({ status: 'succeeded' })); assert.equal(search.value, 'forest'); assert.equal(detail.open, true); assert.match(h.el('Task').textContent, /已完成/);
});

test('hiding a row and changing languages retain its disclosure DOM and input composition state', async t => {
  const h = await fixture(t); h.set();
  const first = h.list.children[0], details = first.querySelector('details'), query = h.el('Search'); details.open = true;
  query.focus(); query.selectionStart = query.selectionEnd = 0; query.dispatch('compositionstart');
  h.severity('warning'); assert.equal(first.hidden, true); h.language('ja');
  assert.equal(h.document.activeElement, query); assert.equal(query.disabled, false); h.severity('all');
  assert.equal(h.list.children[0], first); assert.equal(details.open, true); assert.equal(first.hidden, false);
  assert.equal(first.querySelector('summary').textContent, ja['问题定位详情']);
});

test('new task or backend resets filters and disclosures, while context session reset clears the old task', async t => {
  const h = await fixture(t); h.set(); h.fill('forest'); h.severity('error'); h.list.children[0].querySelector('details').open = true;
  const old = h.buttons()[0]; h.set(snapshot({ id: 'task-b' }));
  assert.equal(h.el('Search').value, ''); assert.equal(h.el('Severity').value, 'all'); assert.notEqual(h.list.children[0].querySelector('details').open, true);
  old.dispatch('click'); assert.equal(h.calls.length, 0); h.fill('forest'); h.set(snapshot({ id: 'task-b', backendId: 'bevy' }));
  assert.equal(h.el('Search').value, ''); h.context.token = 'session-2'; h.controller.refresh();
  assert.match(h.el('Empty').textContent, /尚无任务/); assert.equal(h.list.children.length, 0); assert.equal(h.el('Task').hidden, true);
});

test('source navigation forwards the original diagnostic without edits and prevents double opens', async t => {
  const pending = deferred(), h = await fixture(t, { onOpen: () => pending.promise }); h.set();
  const button = h.buttons()[0]; button.click(); button.dispatch('click');
  assert.equal(h.calls.length, 1); assert.equal(h.calls[0].isCurrent(), true); assert.deepEqual(h.calls[0].row, snapshot().rows[0]);
  assert.equal(button.disabled, true); assert.match(h.el('NavigationStatus').textContent, /正在打开/);
  pending.resolve(true); await flushDialogs(); assert.equal(button.disabled, false); assert.equal(h.el('NavigationStatus').hidden, true);
});

test('unchanged task polling and locale changes keep a pending source navigation valid', async t => {
  const pending = deferred(), h = await fixture(t, { onOpen: () => pending.promise }); const value = snapshot(); h.set(value); h.buttons()[0].click();
  h.set(structuredClone(value)); h.language('en'); h.controller.refresh(); assert.equal(h.calls[0].isCurrent(), true);
  pending.resolve(true); await flushDialogs(); assert.equal(h.el('NavigationStatus').hidden, true);
});

test('display labels remain plain text and can refresh without invalidating task identity or pending navigation', async t => {
  const pending = deferred(), h = await fixture(t, { onOpen: () => pending.promise }); const value = snapshot();
  h.set(value, { backendLabel: 'Godot 4', sceneLabel: 'Harbor' });
  assert.match(h.el('Task').querySelector('p').textContent, /Godot 4.*Harbor/s);
  assert.doesNotMatch(h.el('Task').querySelector('p').textContent, /task-a|scene-a/);
  const details = h.el('Task').querySelector('details'); details.open = true; h.buttons()[0].click();
  h.set(value, { backendLabel: 'Godot 4', sceneLabel: '<img src=x> New harbor' });
  assert.equal(h.calls[0].isCurrent(), true); assert.equal(details.open, true); assert.equal(h.el('Task').querySelector('img'), null);
  assert.match(h.el('Task').querySelector('p').textContent, /<img src=x>/);
  h.set(value, { backendLabel: 'x'.repeat(257), sceneLabel: 'injected\nlabel' });
  assert.equal(h.calls[0].isCurrent(), true); assert.match(h.el('Task').querySelector('p').textContent, /未提供场景名称/);
  pending.resolve(true); await flushDialogs();
});

test('semantic snapshot replacement invalidates pending source navigation even if its row is unchanged', async t => {
  const pending = deferred(), h = await fixture(t, { onOpen: () => pending.promise }); h.set(); h.buttons()[0].click();
  h.set(snapshot({ status: 'succeeded' })); assert.equal(h.calls[0].isCurrent(), false);
  pending.reject(new Error('old failure')); await flushDialogs(); assert.equal(h.el('NavigationStatus').hidden, true); assert.equal(h.buttons()[0].disabled, false);
});

test('filter, session, backend and availability changes invalidate pending navigation and ignore late failures', async t => {
  const cases = [h => h.fill('missing'), h => h.source('scenes/forest.json'), h => { h.context.token = 'new-session'; h.controller.refresh(); },
    h => h.set(snapshot({ backendId: 'bevy' })), h => { h.context.available = false; h.controller.refresh(); h.context.available = true; h.controller.refresh(); }];
  for (const change of cases) {
    const pending = deferred(), h = await fixture(t, { onOpen: () => pending.promise }); h.set(); h.buttons()[0].click(); change(h);
    assert.equal(h.calls[0].isCurrent(), false); pending.reject(new Error('old error')); await flushDialogs(); assert.equal(h.el('NavigationStatus').hidden, true);
  }
});

test('stale, hidden, removed and disconnected navigation controls cannot open a source', async t => {
  const h = await fixture(t); h.set(); const old = h.buttons()[0];
  h.set(snapshot({}, [makeRow({ detail: 'changed' })])); old.dispatch('click'); assert.equal(h.calls.length, 0);
  const button = h.buttons()[0]; h.fill('missing'); button.dispatch('click'); assert.equal(h.calls.length, 0);
  h.fill(''); button.remove(); button.dispatch('click'); assert.equal(h.calls.length, 0);
  h.set(snapshot({}, [makeRow({ detail: 'changed again' })])); h.container.isConnected = false; h.buttons()[0].dispatch('click'); assert.equal(h.calls.length, 0);
});

test('failed and cancelled navigation stays in the component, localizes and allows retry', async t => {
  for (const onOpen of [async () => false, async () => { throw new Error('read failed'); }]) {
    const h = await fixture(t, { onOpen }); h.set(); h.buttons()[0].click(); await flushDialogs();
    assert.match(h.el('NavigationStatus').textContent, /无法打开原文/); assert.equal(h.buttons()[0].disabled, false);
    h.language('en'); assert.equal(h.el('NavigationStatus').textContent, en['无法打开原文，请返回编辑器查找该文档。']);
    h.buttons()[0].click(); await flushDialogs(); assert.equal(h.calls.length, 2);
  }
});

test('malformed observations and explicit invalid state reject all navigation without reporting a clean task', async t => {
  const h = await fixture(t); h.set(); const old = h.buttons()[0];
  h.set({ task: snapshot().task, rows: [makeRow({ sourcePath: '../outside' })] });
  assert.equal(h.container.dataset.invalid, 'true'); assert.match(h.el('Empty').textContent, /无法读取/); assert.equal(h.buttons().length, 0);
  old.dispatch('click'); assert.equal(h.calls.length, 0);
  h.set(null, { invalid: true }); assert.match(h.el('Empty').textContent, /无法读取/); assert.equal(h.el('Summary').hidden, true);
  h.set(); assert.equal(h.container.dataset.invalid, 'false'); assert.equal(h.rows().length, 3);
});

test('null snapshots clear task state and cannot revive old controls', async t => {
  const h = await fixture(t); h.set(); h.fill('forest'); const old = h.buttons()[0]; h.set(null);
  assert.equal(h.list.children.length, 0); assert.equal(h.el('Search').value, ''); assert.equal(h.el('Summary').hidden, true);
  old.dispatch('click'); assert.equal(h.calls.length, 0);
});

test('dispose invalidates callbacks, removes listeners and leaves legacy list and title available', async t => {
  const pending = deferred(), h = await fixture(t, { onOpen: () => pending.promise }); h.set(); const button = h.buttons()[0]; button.click();
  h.controller.dispose(); assert.equal(h.calls[0].isCurrent(), false); assert.equal(h.subscriptions(), 0); assert.equal(h.list.children.length, 0);
  button.dispatch('click'); assert.equal(h.calls.length, 1); h.set(); h.controller.refresh(); h.language('ja'); assert.equal(h.list.children.length, 0);
  pending.reject(new Error('late')); await flushDialogs(); assert.equal(h.container.children.length, 2);
  assert.equal(h.container.children[1].id, 'projectBuildDiagnostics');
});

test('all three languages translate controls and task metadata without duplicating style resources', async t => {
  const h = await fixture(t); h.set();
  for (const language of ['en', 'ja', 'zh']) {
    h.language(language); const dictionary = { en, ja }[language];
    assert.equal(h.element('projectBuildDiagnosticsTitle').textContent, dictionary?.['当前任务问题'] || '当前任务问题');
    assert.equal(h.el('SearchLabel').textContent, dictionary?.['筛选当前任务问题'] || '筛选当前任务问题');
    assert.equal(h.list.children[0].querySelector('.project-problem-severity').textContent, dictionary?.['错误'] || '错误');
  }
  assert.equal(h.document.querySelectorAll('#projectProblemsStyle').length, 1);
  assert.equal(h.element('projectProblemsStyle').href, '/web/project-problems.css');
});

function recheckFixture() {
  const current = snapshot({ kind: 'plan' });
  const changes = { previousJobId: 'previous', jobId: current.task.id, backendId: 'godot4', targetId: 'scene-a',
    targetKind: 'scene2d', previousCount: 2, currentCount: 3, resolved: [1], remaining: [0], added: [1, 2],
    previousRows: [current.rows[0], makeRow({ code: 'fixed', sourcePath: 'scenes/<img src=x>.json', propertyPath: '/actors/1' })] };
  return { current, changes };
}

test('a saved recheck focuses the next surviving match once and F8 confirms its original current index', async t => {
  const h = await fixture(t, { dialog: true });
  const current = snapshot({ kind: 'plan' }, [makeRow({ code: 'new' }), makeRow({ code: 'later' }), makeRow({ code: 'next' })]);
  const changes = { ...recheckFixture().changes, previousRows: [makeRow(), current.rows[2], current.rows[1]],
    previousCount: 3, resolved: [0], remaining: [1, 2], added: [0] };
  const options = { changes, filters: { jobId: 'previous' }, repairedIndex: 0, focusRepair: true };
  h.set(current, options);
  assert.deepEqual(h.rows().map(row => row.dataset.continuation), [undefined, undefined, 'remaining']);
  const button = h.buttons()[2];
  assert.ok(h.document.activeElement === button);
  assert.equal(h.calls.length, 0);
  h.language('en');
  assert.match(h.rows()[2].textContent, /Next to review/);
  h.set(current, options);
  assert.ok(h.document.activeElement === button);
  h.key({}, button); await flushDialogs();
  assert.equal(h.calls[0].row.index, 2);
  assert.deepEqual([...h.calls[0].indices], [0, 1, 2]);
  h.el('Search').focus(); h.set(current, options); h.language('ja');
  assert.ok(h.document.activeElement === h.el('Search'));
  h.key(); await flushDialogs();
  assert.equal(h.calls[1].row.index, 0);
  h.fill('later'); h.fill(''); h.set(current, options);
  assert.equal(h.rows().some(row => row.dataset.continuation), false);
});

test('recheck recommendations obey filters, skip unversioned locations and retire on manual scope changes', async t => {
  const { current, changes } = recheckFixture();
  for (const [change, reason, index] of [['remaining', 'unresolved', 0], ['added', 'added', 2]]) {
    const h = await fixture(t);
    const filters = { jobId: 'previous', change, sourcePath: 'scenes/forest.json' };
    h.set(current, { changes, filters, repairedIndex: 0, focusRepair: true });
    assert.equal(h.rows()[0].dataset.continuation, reason);
    assert.equal(h.rows()[0].dataset.index, String(index));
    assert.ok(h.document.activeElement === h.rows()[0].querySelector('button'));
    assert.equal(h.el('Source').value, filters.sourcePath);
    h.el('BySource').open = true;
    h.countButton(filters.sourcePath, 'remaining').click();
    assert.equal(h.rows().some(row => row.dataset.continuation), false);
  }
  const h = await fixture(t);
  const unversioned = snapshot({ kind: 'plan' }, [noSource({ sourcePath: 'scenes/forest.json', propertyPath: '/actors/0/speed' })]);
  const comparison = { ...changes, currentCount: 1, added: [] };
  h.el('Search').focus();
  h.set(unversioned, { changes: comparison, filters: { jobId: 'previous' }, repairedIndex: 0, focusRepair: true });
  assert.equal(h.rows()[0].dataset.continuation, undefined);
  assert.ok(h.document.activeElement === h.el('Search'));
  assert.equal(h.calls.length, 0);
});

test('clearing all problem filters restores focus, cancels a pending open and never starts another one', async t => {
  const pending = deferred(), h = await fixture(t, { onOpen: () => pending.promise });
  const { current, changes } = recheckFixture();
  const clear = h.el('ClearFilters');
  h.set(current, { changes }); assert.equal(clear.hidden, true);
  h.severity('info'); h.fill('forest'); h.change('added'); h.source('scenes/forest.json');
  assert.equal(h.rows().length, 1);
  for (const [locale, label] of [['zh', '清除筛选'], ['en', 'Clear filters'], ['ja', '絞り込みを解除']]) {
    h.language(locale); assert.equal(clear.hidden, false); assert.equal(clear.textContent, label);
  }
  h.el('Next').click();
  assert.equal(h.calls.length, 1); assert.equal(h.calls[0].isCurrent(), true);
  clear.click();
  assert.equal(h.calls[0].isCurrent(), false);
  assert.equal(h.document.activeElement, h.el('Search'));
  assert.deepEqual(['Change', 'Severity', 'Search', 'Source'].map(key => h.el(key).value), ['all', 'all', '', '']);
  assert.equal(clear.hidden, true); assert.equal(h.rows().length, 3);
  pending.resolve(false); await flushDialogs();
  assert.equal(h.el('NavigationStatus').hidden, true); assert.equal(h.calls.length, 1);
});

test('a filter handoff carries only the previous completed plan’s choices and recomputes the current order', async t => {
  const h = await fixture(t), { current, changes } = recheckFixture();
  h.set(current, { changes });
  h.severity('info'); h.change('added'); h.fill('forest'); h.source('scenes/forest.json');
  const filters = h.controller.captureFilters(current.task.id);
  assert.equal(Object.isFrozen(filters), true);
  assert.deepEqual({ ...filters }, { jobId: 'task-a', severity: 'info', change: 'added', query: 'forest', sourcePath: 'scenes/forest.json' });
  assert.equal(h.controller.captureFilters('replaced'), null);
  h.context.token = 'new-session';
  assert.equal(h.controller.captureFilters(current.task.id), null);
  const next = snapshot({ kind: 'plan', id: 'task-b' }, [makeRow({ severity: 'info' }), makeRow()]);
  const comparison = { ...changes, jobId: 'task-b', previousJobId: current.task.id, previousRows: current.rows,
    previousCount: 3, currentCount: 2, remaining: [1], added: [0], resolved: [1, 2] };
  h.set(next, { changes: comparison, filters });
  assert.equal(h.el('Source').value, filters.sourcePath);
  assert.deepEqual(h.rows().map(row => row.dataset.index), ['0']);
  h.key(); await flushDialogs();
  assert.deepEqual(h.calls[0].indices, [0]); assert.equal(h.calls[0].row.index, 0);
  h.el('ClearFilters').click();
  h.set(structuredClone(next), { changes: structuredClone(comparison), filters });
  assert.equal(h.rows().length, 2);
  h.set(current, { changes, filters }); // The supplied comparison has a different predecessor.
  assert.equal(h.rows().length, 3); assert.equal(h.el('ClearFilters').hidden, true);
  for (const task of [{ kind: 'build' }, { kind: 'plan', status: 'running' }, { kind: 'plan', status: 'cancelled' }]) {
    h.set(snapshot(task)); assert.equal(h.controller.captureFilters(current.task.id), null);
  }
});

test('a recheck with no more issues in the selected file keeps a zero count until filters are cleared', async t => {
  const h = await fixture(t), { current, changes } = recheckFixture();
  const path = 'scenes/forest.json', other = 'maps/forest.json';
  h.set(current, { changes }); h.source(path);
  const filters = h.controller.captureFilters(current.task.id);
  const next = snapshot({ kind: 'plan', id: 'task-b' }, [makeRow({ sourcePath: other })]);
  const comparison = { ...changes, jobId: next.task.id, previousJobId: current.task.id, previousRows: current.rows,
    previousCount: 3, currentCount: 1, remaining: [], added: [0], resolved: [0, 1, 2] };
  h.set(next, { changes: comparison, filters });
  assert.equal(h.el('Source').value, path); assert.match(h.sourceOption(path).textContent, /0 条 · forest\.json/);
  assert.equal(h.rows().length, 0); assert.equal(h.el('Summary').dataset.total, '1');
  assert.equal(h.controller.captureFilters(next.task.id).sourcePath, path);
  for (const language of ['en', 'ja', 'zh']) {
    h.language(language);
    const message = '“{0}”中没有匹配的问题。选择“下一个文件”可保留当前筛选。';
    const expected = language === 'zh' ? message : ({ en, ja })[language][message];
    assert.equal(h.el('Empty').textContent, expected.replace('{0}', path));
  }
  h.fill('absent');
  assert.equal(h.el('Empty').textContent, '本次未报告“' + path + '”的问题。清除筛选可查看其他文件。');
  h.fill('');
  assert.equal(h.el('Next').disabled, true); assert.ok(!h.key().defaultPrevented);
  assert.equal(h.calls.length, 0); assert.equal(h.el('ClearFilters').hidden, false);
  h.el('ClearFilters').click();
  assert.equal(h.el('Source').value, ''); assert.equal(h.sourceOption(path), undefined);
  assert.equal(h.rows().length, 1); assert.equal(h.controller.captureFilters(next.task.id).sourcePath, '');
  h.key(); await flushDialogs();
  assert.equal(h.calls[0].row.sourcePath, other); assert.deepEqual(h.calls[0].indices, [0]);
});

function fileRecheckFixture() {
  const primary = 'scenes/forest.json', secondary = 'maps/forest.json', retired = 'scenes/<img src=x>.json';
  const current = snapshot({ kind: 'plan' }, [makeRow({ sourcePath: secondary }), makeRow(), noSource({ code: 'new_tool' }),
    makeRow({ code: 'new_speed' }), makeRow({ code: 'new_speed' })]);
  const previousRows = [makeRow({ sourcePath: retired, code: 'old_scene' }), current.rows[1], noSource({ code: 'old_tool' }),
    makeRow({ code: 'old_speed' }), current.rows[0], makeRow({ sourcePath: retired, code: 'old_actor' }),
    makeRow({ sourcePath: 'audio/wind.json', code: 'old_sound' })];
  const changes = { ...recheckFixture().changes, previousRows, previousCount: previousRows.length, currentCount: current.rows.length,
    resolved: [0, 2, 3, 5, 6], remaining: [0, 1], added: [2, 3, 4] };
  return { current, changes, primary, secondary, retired };
}

test('file steps follow original report order, keeping all other filters and the saved F8 indices', async t => {
  const h = await fixture(t), first = 'z/forest.json', middle = 'maps/forest.json', last = 'a/forest.json';
  const match = { detail: 'drift', severity: 'warning' };
  const current = snapshot({ kind: 'plan' }, [
    makeRow({ sourcePath: first }), makeRow({ ...match, sourcePath: middle }), noSource(match),
    makeRow({ ...match, sourcePath: 'info.json', severity: 'info' }), makeRow({ ...match, sourcePath: 'old.json' }),
    noSource({ ...match, sourcePath: last }), makeRow({ ...match, sourcePath: first }), makeRow({ ...match, sourcePath: first }),
    makeRow({ sourcePath: 'other.json', severity: 'warning' }),
  ]);
  const changes = { ...recheckFixture().changes, previousRows: [current.rows[4]], previousCount: 1, currentCount: current.rows.length,
    resolved: [], remaining: [4], added: [0, 1, 2, 3, 5, 6, 7, 8] };
  h.set(current, { changes }); h.fill('drift'); h.severity('warning'); h.change('added');
  const source = h.el('Source'), next = h.el('NextSource'), previous = h.el('PreviousSource'), position = h.el('SourcePosition');
  assert.equal(h.el('SourceSteps').hidden, false); assert.equal(source.value, '');
  assert.equal(position.textContent, '匹配 3 个文件');
  assert.ok(next.title.endsWith(first)); assert.ok(previous.title.endsWith(last));
  next.click(); assert.equal(h.calls.length, 0);
  assert.deepEqual({ ...h.controller.captureFilters(current.task.id) },
    { jobId: current.task.id, query: 'drift', severity: 'warning', change: 'added', sourcePath: first });
  assert.equal(position.textContent, '匹配文件 1 / 3'); assert.ok(next.title.endsWith(middle));
  assert.equal(h.key({}, next).defaultPrevented, true); await flushDialogs();
  assert.deepEqual(h.calls[0].indices, [6, 7]); assert.equal(h.calls[0].row.index, 6);
  previous.click(); assert.equal(source.value, last);
  assert.deepEqual(h.rows().map(row => row.dataset.index), ['5']);
  assert.equal(h.el('Next').disabled, true); assert.ok(!h.key({}, previous).defaultPrevented);
  previous.click(); assert.equal(source.value, middle); assert.equal(position.textContent, '匹配文件 2 / 3');
  h.source(''); previous.click(); assert.equal(source.value, last);
  next.click(); assert.equal(source.value, first); assert.equal(h.calls.length, 1);
});

test('the source editor skips files without a saved revision and keeps the count return point while switching', async t => {
  const h = await fixture(t), a = 'a.json', b = 'b.json', c = 'c.json';
  const current = snapshot({ kind: 'plan' }, [
    makeRow({ sourcePath: a }), noSource({ sourcePath: b }), makeRow({ sourcePath: c }), makeRow({ sourcePath: c }),
  ]);
  const changes = { ...recheckFixture().changes, currentCount: 4, previousCount: 0, previousRows: [],
    resolved: [], remaining: [], added: [0, 1, 2, 3] };
  h.set(current, { changes }); h.el('BySource').open = true;
  h.fill('missing'); h.severity('warning');
  const { id } = current.task, before = h.controller.captureFilters(id);
  h.countButton(a, 'added').click();
  h.context.available = false; h.controller.refresh();
  const destinations = h.controller.fileSteps(id, 0);
  assert.equal(destinations.next.index, 2);
  assert.equal(h.controller.fileSteps(id, 0), destinations);
  assert.equal(h.controller.fileSteps(id, 0).total, 2);
  assert.equal(h.controller.fileSteps(id, 2), null, 'current source must still be visible');
  for (const index of [1, 99]) h.controller.followFile(id, index);
  h.controller.followFile('expired', 2);
  assert.equal(h.el('Source').value, a);
  h.controller.followFile(id, 2);
  assert.equal(h.el('Source').value, c);
  assert.deepEqual([...h.controller.navigationIndices(id)], [2, 3]);
  assert.equal(h.controller.fileSteps(id, 3).previous.index, 0);
  h.context.available = true; h.controller.refresh();
  h.el('RestoreFilters').click();
  assert.deepEqual(h.controller.captureFilters(id), before);
  assert.equal(h.controller.fileSteps(id, 0), null);
  h.controller.followFile(id, 2); assert.deepEqual(h.controller.captureFilters(id), before);
});

test('file controls localize the matching position and target, and distinguish unmatched from sole matches', async t => {
  const h = await fixture(t), { current, changes, primary, secondary } = fileRecheckFixture();
  const steps = h.el('SourceSteps'), position = h.el('SourcePosition'), prev = h.el('PreviousSource'), next = h.el('NextSource');
  assert.equal(steps.hidden, true); h.set(); assert.equal(steps.hidden, true);
  h.set(current, { changes });
  for (const locale of ['en', 'ja', 'zh']) {
    h.language(locale); const dictionary = { en, ja }[locale];
    const label = key => dictionary ? dictionary[key] : key;
    h.source('');
    assert.equal(position.textContent, label('匹配 {0} 个文件').replace('{0}', '2'));
    for (const [control, key, path] of [[prev, '上一个文件', primary], [next, '下一个文件', secondary]]) {
      assert.equal(control.textContent, label(key));
      assert.equal(control.title, label(key) + ' · ' + path);
      assert.equal(control.getAttribute('aria-label'), control.title);
    }
    next.click();
    assert.equal(position.textContent, label('匹配文件 {0} / {1}').replace('{0}', '1').replace('{1}', '2'));
  }
  h.change('added');
  assert.equal(h.rows().length, 0); assert.equal(position.textContent, '匹配 1 个文件');
  for (const button of [prev, next]) { assert.equal(button.disabled, false); assert.ok(button.title.endsWith(primary)); }
  prev.click(); assert.equal(h.el('Source').value, primary); assert.equal(position.textContent, '匹配文件 1 / 1');
  assert.equal(next.disabled, true); assert.equal(prev.disabled, true);
  h.source(''); h.fill('new_tool'); // The matching diagnostic has no file.
  assert.equal(h.rows().length, 1); assert.equal(position.textContent, '匹配 0 个文件');
  assert.equal(steps.hidden, false); assert.equal(next.disabled, true); assert.equal(prev.disabled, true);
  next.dispatch('click'); assert.equal(h.el('Source').value, ''); assert.equal(h.calls.length, 0);
});

test('file steps preserve the original count return point until all four filters match again', async t => {
  const h = await fixture(t), { current, changes, primary, secondary } = fileRecheckFixture();
  h.set(current, { changes }); h.el('BySource').open = true;
  const origin = h.countButton(secondary, 'remaining'), restore = h.el('RestoreFilters');
  h.source(primary); h.change('remaining'); h.fill('forest'); h.severity('error');
  const before = h.controller.captureFilters(current.task.id);
  origin.click(); h.el('NextSource').click();
  assert.equal(h.el('Source').value, primary); assert.equal(restore.hidden, false);
  assert.equal(h.countButton(primary, 'remaining').getAttribute('aria-pressed'), 'true');
  h.set(structuredClone(current), { changes: structuredClone(changes) }); h.language('ja');
  restore.click(); assert.deepEqual(h.controller.captureFilters(current.task.id), before);
  assert.equal(h.document.activeElement, origin);
  h.fill(''); h.severity('all');
  origin.click(); assert.equal(restore.hidden, false);
  h.el('PreviousSource').click(); assert.equal(h.el('Source').value, primary); assert.equal(restore.hidden, true);
  h.fill('forest'); origin.click(); h.el('NextSource').click(); assert.equal(restore.hidden, false);
  h.source(secondary); assert.equal(restore.hidden, true); assert.equal(h.calls.length, 0);
});

test('changing files retires pending opens and stale file controls cannot act on an unavailable session', async t => {
  const pending = deferred(), h = await fixture(t, { onOpen: () => pending.promise });
  const { current, changes, primary, secondary } = fileRecheckFixture();
  h.set(current, { changes }); h.source(secondary); h.key();
  const next = h.el('NextSource');
  assert.equal(h.calls[0].isCurrent(), true); next.click();
  assert.equal(h.el('Source').value, primary); assert.equal(h.calls[0].isCurrent(), false);
  pending.reject(new Error('old file')); await flushDialogs();
  assert.equal(h.el('NavigationStatus').hidden, true);
  h.context.available = false; h.controller.refresh();
  assert.equal(next.disabled, true); next.dispatch('click'); assert.equal(h.el('Source').value, primary);
  h.context.available = true; h.context.token = 'new-session'; h.controller.refresh();
  next.dispatch('click'); assert.equal(h.el('SourceSteps').hidden, true);
  assert.equal(h.el('Source').value, ''); assert.equal(h.calls.length, 1);
});

test('leaving a resolved file for the sole current source hides the steps and returns focus to the picker', async t => {
  const h = await fixture(t), { current, changes } = recheckFixture();
  h.set(current, { changes }); h.el('BySource').open = true;
  const fixed = changes.previousRows[1].sourcePath, source = h.el('Source'), next = h.el('NextSource');
  assert.equal(h.el('SourceSteps').hidden, true);
  h.fileButton(fixed).click();
  assert.equal(h.el('SourceSteps').hidden, false); assert.equal(h.el('SourcePosition').textContent, '匹配 1 个文件');
  assert.ok(next.title.endsWith(current.rows[0].sourcePath)); next.focus(); next.click();
  assert.equal(source.value, current.rows[0].sourcePath); assert.equal(h.sourceOption(fixed), undefined);
  assert.equal(h.el('SourceSteps').hidden, true); assert.equal(h.document.activeElement, source);
  assert.equal(h.el('Resolved').hidden, true); assert.equal(h.calls.length, 0);
});

test('changes by file count the full comparison in report order across filters, polls and languages', async t => {
  const h = await fixture(t), { current, changes, primary, secondary, retired } = fileRecheckFixture();
  const panel = h.el('BySource'), rows = h.el('SourceRows');
  assert.equal(panel.hidden, true);
  h.set(current, { changes });
  assert.equal(panel.hidden, false); assert.equal(panel.open, false);
  const counts = () => rows.querySelectorAll('tr').map(({ dataset }) =>
    [dataset.sourcePath, dataset.resolved, dataset.remaining, dataset.added]);
  const expected = [[secondary, '0', '1', '0'], [primary, '1', '1', '2'], ['', '1', '0', '1'],
    [retired, '2', '0', '0'], ['audio/wind.json', '1', '0', '0']];
  assert.deepEqual(counts(), expected);
  assert.equal(rows.querySelector('img'), null);
  assert.equal(rows.children[2].querySelector('button,a'), null);
  for (const row of rows.children) {
    const cells = row.querySelectorAll('td');
    for (const [index, key] of ['resolved', 'remaining', 'added'].entries()) {
      const button = cells[index].querySelector('button');
      if (!row.dataset.sourcePath || key === 'resolved' || row.dataset[key] === '0') assert.equal(button, null);
      else {
        assert.equal(button.dataset.change, key); assert.equal(button.textContent, row.dataset[key]);
        assert.equal(button.getAttribute('aria-pressed'), 'false');
      }
    }
  }
  panel.open = true;
  h.fill('new_speed'); h.severity('error'); h.change('added');
  const button = h.fileButton(primary);
  assert.equal(button.getAttribute('aria-pressed'), 'false');
  button.click();
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  assert.deepEqual({ ...h.controller.captureFilters(current.task.id) },
    { jobId: current.task.id, query: 'new_speed', severity: 'error', change: 'added', sourcePath: primary });
  assert.deepEqual(h.rows().map(row => row.dataset.index), ['3', '4']);
  h.set(structuredClone(current), { changes: structuredClone(changes) });
  for (const locale of ['en', 'ja', 'zh']) {
    h.language(locale); const dictionary = { en, ja }[locale];
    assert.equal(panel.querySelector('summary').textContent, dictionary ? dictionary['按文件查看变化'] : '按文件查看变化');
    assert.ok(rows.children[2].textContent.includes(dictionary ? dictionary['未关联文件'] : '未关联文件'));
    assert.deepEqual(panel.querySelector('thead').querySelectorAll('th').map(cell => cell.textContent),
      ['源文件', '已解决', '仍存在', '新增'].map(key => dictionary ? dictionary[key] : key));
    for (const [change, key, count] of [['remaining', '仍存在', '1'], ['added', '新增', '2']]) {
      const number = h.countButton(primary, change);
      for (const label of [number.title, number.getAttribute('aria-label')]) {
        assert.ok(label.includes(primary) && label.includes(count));
        assert.ok(label.toLowerCase().includes((dictionary ? dictionary[key] : key).toLowerCase()));
      }
    }
    assert.equal(panel.open, true); assert.deepEqual(counts(), expected);
    assert.equal(h.fileButton(primary), button);
    assert.equal(button.getAttribute('aria-pressed'), 'true');
  }
  button.click();
  assert.equal(button.getAttribute('aria-pressed'), 'false'); assert.equal(h.el('Source').value, '');
  assert.deepEqual(['Search', 'Severity', 'Change'].map(key => h.el(key).value), ['new_speed', 'error', 'added']);
  assert.equal(h.calls.length, 0);
});

test('file counts focus the exact group and restore the first filter selection and button across polls and languages', async t => {
  const h = await fixture(t), { current, changes, primary, secondary } = fileRecheckFixture();
  h.set(current, { changes }); h.el('BySource').open = true;
  const restore = h.el('RestoreFilters'), summary = h.el('Summary');
  const first = h.countButton(secondary, 'remaining'), added = h.countButton(primary, 'added');
  h.source(secondary); h.change('remaining'); h.severity('error'); h.fill('forest');
  const before = h.controller.captureFilters(current.task.id);
  assert.equal(restore.hidden, true); assert.equal(first.getAttribute('aria-pressed'), 'false');
  first.click();
  assert.deepEqual({ ...h.controller.captureFilters(current.task.id) },
    { jobId: current.task.id, query: '', severity: 'all', change: 'remaining', sourcePath: secondary });
  assert.equal(first.getAttribute('aria-pressed'), 'true'); assert.equal(h.document.activeElement, summary);
  assert.deepEqual(h.rows().map(row => row.dataset.index), ['0']); assert.equal(h.calls.length, 0);
  added.click();
  assert.equal(first.getAttribute('aria-pressed'), 'false'); assert.equal(added.getAttribute('aria-pressed'), 'true');
  assert.equal(h.document.activeElement, summary); assert.deepEqual(h.rows().map(row => row.dataset.index), ['3', '4']);
  assert.equal(h.key({}, summary).defaultPrevented, true); await flushDialogs();
  assert.equal(h.calls[0].row.index, 3); assert.deepEqual(h.calls[0].indices, [3, 4]);
  h.set(structuredClone(current), { changes: structuredClone(changes) });
  for (const locale of ['en', 'ja', 'zh']) {
    h.language(locale); const dictionary = { en, ja }[locale];
    assert.equal(restore.hidden, false);
    assert.equal(restore.textContent, dictionary ? dictionary['恢复之前的筛选'] : '恢复之前的筛选');
    assert.equal(h.countButton(secondary, 'remaining'), first); assert.equal(h.countButton(primary, 'added'), added);
    assert.equal(added.getAttribute('aria-pressed'), 'true');
  }
  restore.click();
  assert.deepEqual(h.controller.captureFilters(current.task.id), before);
  assert.equal(restore.hidden, true); assert.equal(h.document.activeElement, first);
  assert.equal(added.getAttribute('aria-pressed'), 'false'); assert.equal(h.calls.length, 1);
});

test('only a different count selection offers restore and manual filters dismiss it', async t => {
  const h = await fixture(t), { current, changes, primary, secondary } = fileRecheckFixture();
  h.set(current, { changes }); h.el('BySource').open = true;
  const added = h.countButton(primary, 'added'), restore = h.el('RestoreFilters');
  h.source(primary); h.change('added');
  assert.equal(added.getAttribute('aria-pressed'), 'true');
  added.click(); assert.equal(restore.hidden, true);
  h.countButton(primary, 'remaining').click(); assert.equal(restore.hidden, false);
  added.click(); assert.equal(restore.hidden, true);
  h.severity('error'); assert.equal(added.getAttribute('aria-pressed'), 'false');
  h.severity('all'); h.fill('new_speed'); assert.equal(added.getAttribute('aria-pressed'), 'false');
  for (const edit of [() => h.fill('missing'), () => h.severity('warning'), () => h.change('remaining'),
    () => h.source(secondary), () => h.fileButton(primary).click(), () => h.el('ClearFilters').click()]) {
    h.el('ClearFilters').click(); added.click(); assert.equal(restore.hidden, false);
    edit(); assert.equal(restore.hidden, true);
    const after = h.controller.captureFilters(current.task.id);
    restore.dispatch('click'); assert.deepEqual(h.controller.captureFilters(current.task.id), after);
  }
  assert.equal(h.calls.length, 0);
});

test('counts include unversioned locations but F8 skips them and pending opens expire on selection and restore', async t => {
  const pending = deferred(), h = await fixture(t, { onOpen: () => pending.promise });
  const path = 'scenes/forest.json', legacy = noSource({ sourcePath: path });
  const current = snapshot({ kind: 'plan' }, [legacy, legacy, makeRow()]);
  const changes = { ...recheckFixture().changes, previousRows: [legacy], previousCount: 1, resolved: [] };
  h.set(current, { changes }); h.el('BySource').open = true;
  const added = h.countButton(path, 'added'), remaining = h.countButton(path, 'remaining');
  added.click(); assert.deepEqual(h.rows().map(row => row.dataset.index), ['1', '2']);
  h.key(); assert.deepEqual(h.calls[0].indices, [2]); assert.equal(h.calls[0].row.index, 2);
  remaining.click(); assert.equal(h.calls[0].isCurrent(), false);
  assert.deepEqual(h.rows().map(row => row.dataset.index), ['0']);
  assert.equal(h.el('Next').disabled, true); assert.ok(!h.key().defaultPrevented);
  added.click(); h.key(); assert.equal(h.calls[1].isCurrent(), true);
  h.el('RestoreFilters').click(); assert.equal(h.calls[1].isCurrent(), false);
  pending.reject(new Error('stale source')); await flushDialogs();
  assert.equal(h.el('NavigationStatus').hidden, true); assert.equal(h.calls.length, 2);
  assert.equal(h.rows().length, 3); assert.equal(h.document.activeElement, added);
});

test('a changed snapshot with the same task IDs replaces the counts and retires the prior filters', async t => {
  const h = await fixture(t), { current, changes } = recheckFixture();
  h.set(current, { changes }); h.el('BySource').open = true;
  const path = current.rows[0].sourcePath, old = h.countButton(path, 'added');
  h.fill('forest'); old.click();
  assert.equal(h.el('RestoreFilters').hidden, false);
  const revised = structuredClone(current), other = 'scenes/river.json';
  revised.rows[2].sourcePath = other;
  h.set(revised, { changes });
  assert.equal(h.el('RestoreFilters').hidden, true);
  h.el('BySource').open = true;
  assert.equal(h.countButton(path, 'added'), null);
  assert.equal(h.countButton(other, 'added').textContent, '1');
  h.countButton(other, 'added').click();
  old.dispatch('click');
  assert.equal(h.el('Source').value, other);
  assert.deepEqual(h.rows().map(row => row.dataset.index), ['2']);
});

test('replacement comparisons, tasks and disposal retire count buttons and their restore action', async t => {
  const h = await fixture(t), { current, changes } = recheckFixture();
  const path = current.rows[0].sourcePath, restore = h.el('RestoreFilters');
  h.set(current, { changes });
  const replacement = snapshot({ kind: 'plan', id: 'replacement' });
  for (const replace of [() => h.set(current, { changes: { ...changes, previousJobId: 'other' } }),
    () => h.set(replacement, { changes: { ...changes, jobId: replacement.task.id } })]) {
    h.el('BySource').open = true;
    const button = h.countButton(path, 'added');
    h.fill('before'); button.click(); assert.equal(restore.hidden, false);
    replace(); assert.equal(restore.hidden, true);
    h.el('BySource').open = true;
    button.dispatch('click', { bubbles: true }); restore.dispatch('click');
    assert.equal(h.el('Change').value, 'all'); assert.equal(h.el('Search').value, '');
    assert.equal(restore.hidden, true);
  }
  const button = h.countButton(path, 'added');
  h.fill('before'); button.click(); assert.equal(restore.hidden, false);
  const search = h.el('Search'), summary = h.el('Summary');
  h.controller.dispose(); restore.dispatch('click'); button.dispatch('click');
  assert.equal(search.value, ''); assert.equal(h.document.activeElement, summary);
  assert.equal(h.calls.length, 0);
});

test('file selection scopes resolved history and opens retired files as read-only, never as live shortcuts', async t => {
  const h = await fixture(t), { current, changes, primary, secondary, retired } = fileRecheckFixture();
  h.set(current, { changes }); h.el('BySource').open = true;
  const history = h.el('Resolved');
  const visibleCodes = () => history.querySelectorAll('li').filter(item => !item.hidden).map(item => item.querySelector('code').textContent);
  const button = h.fileButton;
  h.source(primary);
  assert.equal(button(primary).getAttribute('aria-pressed'), 'true');
  assert.deepEqual(visibleCodes(), ['old_speed']);
  button(secondary).click();
  assert.equal(h.el('Source').value, secondary); assert.equal(history.hidden, true);
  assert.deepEqual(h.rows().map(row => row.dataset.index), ['0']);
  history.open = false; button(retired).click();
  assert.equal(h.el('Source').value, retired); assert.match(h.sourceOption(retired).textContent, /0 条/);
  assert.equal(history.hidden, false); assert.equal(history.open, true);
  assert.deepEqual(visibleCodes(), ['old_scene', 'old_actor']);
  assert.equal(history.querySelector('img,button,a'), null);
  assert.equal(h.rows().length, 0); assert.equal(h.el('Next').disabled, true);
  assert.ok(!h.key().defaultPrevented); assert.equal(h.calls.length, 0);
  history.open = false; h.controller.refresh();
  assert.equal(history.open, false);
  h.el('ClearFilters').click();
  assert.equal(button(retired).getAttribute('aria-pressed'), 'false');
  assert.deepEqual(visibleCodes(), ['old_scene', 'old_tool', 'old_speed', 'old_actor', 'old_sound']);
  assert.equal(h.rows().length, 5); assert.equal(h.sourceOption(retired), undefined);
});

test('file buttons retire pending source opens and cannot change a replacement report', async t => {
  const pending = deferred(), h = await fixture(t, { onOpen: () => pending.promise });
  const { current, changes } = recheckFixture();
  h.set(current, { changes }); h.el('BySource').open = true;
  const button = h.fileButton(current.rows[0].sourcePath);
  h.key(); assert.equal(h.calls[0].isCurrent(), true);
  button.click(); assert.equal(h.calls[0].isCurrent(), false);
  assert.equal(h.el('Source').value, current.rows[0].sourcePath);
  const next = snapshot({ kind: 'plan', id: 'replacement' });
  h.set(next, { changes: { ...changes, jobId: next.task.id } });
  assert.equal(h.el('BySource').open, false);
  h.el('BySource').open = true;
  button.dispatch('click', { bubbles: true });
  pending.reject(new Error('obsolete navigation')); await flushDialogs();
  assert.equal(h.el('NavigationStatus').hidden, true); assert.equal(h.el('Source').value, '');
  assert.equal(h.rows().length, 3); assert.equal(h.calls.length, 1);
});

test('comparison totals span all rows and historical locations never offer source navigation', async t => {
  const h = await fixture(t), { current, changes } = recheckFixture();
  const totals = h.element('projectBuildProblemChanges'), resolved = h.el('Resolved');
  assert.equal(totals.hidden, true);
  h.set(current, { changes });
  assert.equal(totals.hidden, false);
  assert.deepEqual([totals.dataset.resolved, totals.dataset.remaining, totals.dataset.added], ['1', '1', '2']);
  assert.deepEqual(h.rows().map(row => row.dataset.change), ['remaining', 'added', 'added']);
  assert.equal(resolved.hidden, false);
  assert.equal(resolved.querySelectorAll('li').length, 1);
  assert.match(resolved.textContent, /fixed.*scenes\/<img src=x>\.json · \/actors\/1/s);
  assert.equal(resolved.querySelector('img,button,a'), null);
  const oldRow = resolved.querySelector('li'); resolved.open = true;
  h.fill('ready'); h.severity('info'); h.set(structuredClone(current), { changes: structuredClone(changes) });
  assert.equal(resolved.open, true); assert.equal(resolved.querySelector('li'), oldRow);
  assert.equal(h.rows().length, 1); assert.equal(h.rows()[0].dataset.change, 'added');
  for (const [language, total, remaining, added] of [
    ['en', 'Resolved 1 · Remaining 1 · New 2', 'Remaining', 'New'],
    ['ja', '解決 1 件 · 継続 1 件 · 新規 2 件', '継続', '新規'],
    ['zh', '已解决 1 · 仍存在 1 · 新增 2', '仍存在', '新增'],
  ]) {
    h.language(language);
    assert.equal(totals.textContent, total);
    assert.equal(h.rows()[0].querySelector('.project-problem-change').textContent, added);
    assert.equal(h.list.children[0].querySelector('.project-problem-change').textContent, remaining);
    assert.equal(resolved.open, true);
  }
  h.rows()[0].querySelector('button').click();
  assert.equal(h.calls.length, 1); assert.deepEqual(h.calls[0].row, current.rows[2]);
});

test('a clean recheck keeps the previous problems visible without showing empty current filters', async t => {
  const h = await fixture(t), { changes } = recheckFixture();
  const current = snapshot({ kind: 'plan', status: 'succeeded' }, []);
  h.set(current, { changes: { ...changes, currentCount: 0, remaining: [], added: [], resolved: [0, 1] } });
  assert.match(h.element('projectBuildProblemChanges').textContent, /已解决 2.*仍存在 0.*新增 0/);
  assert.equal(h.el('Resolved').querySelectorAll('li').length, 2);
  assert.equal(h.el('BySource').hidden, false); assert.equal(h.el('SourceRows').querySelector('button,a'), null);
  assert.deepEqual(h.el('SourceRows').querySelectorAll('tr').map(row => row.dataset.sourcePath),
    changes.previousRows.map(row => row.sourcePath));
  for (const section of ['Task', 'Filters', 'Summary', 'Empty']) assert.equal(h.el(section).hidden, true);
  assert.equal(h.list.hidden, true);
  h.set(current);
  assert.equal(h.element('projectBuildProblemChanges').hidden, true); assert.equal(h.el('Resolved').hidden, true);
  assert.equal(h.el('Empty').hidden, false); assert.equal(h.el('Filters').hidden, false); assert.equal(h.list.hidden, false);
});

test('unavailable comparisons and replaced owners clear stale counts, disclosures and row badges', async t => {
  const h = await fixture(t), { current, changes } = recheckFixture();
  const totals = h.element('projectBuildProblemChanges'), resolved = h.el('Resolved');
  const panel = h.el('BySource'), rows = h.el('SourceRows');
  h.set(current, { changes }); resolved.open = panel.open = true;
  h.set(current, { changes: { unavailable: true } });
  assert.equal(panel.hidden, true); assert.equal(panel.open, false); assert.equal(rows.children.length, 0);
  assert.equal(totals.hidden, false); assert.match(totals.textContent, /无法.*比较/);
  assert.equal(totals.dataset.resolved, undefined);
  assert.equal(resolved.open, false); assert.equal(resolved.querySelector('li'), null);
  assert.ok(h.rows().every(row => !row.dataset.change && row.querySelector('.project-problem-change').hidden));
  h.language('ja'); assert.match(totals.textContent, /比較できません/);
  for (const update of [
    () => h.set(current),
    () => h.set(snapshot({ kind: 'plan', id: 'other' }), { changes }),
    () => h.set(snapshot({ kind: 'plan', backendId: 'bevy' }), { changes }),
    () => h.set(snapshot({ kind: 'plan', sceneId: 'other' }), { changes }),
    () => h.set(snapshot({ kind: 'plan', status: 'cancelled' }), { changes }),
    () => h.set(snapshot({ kind: 'run' }), { changes }),
    () => h.set(null, { invalid: true }),
    () => { h.context.token = 'new-session'; h.controller.refresh(); },
  ]) {
    h.set(current, { changes }); assert.equal(totals.hidden, false);
    assert.equal(panel.hidden, false); panel.open = true; update();
    assert.equal(panel.hidden, true); assert.equal(panel.open, false); assert.equal(rows.children.length, 0);
    assert.equal(totals.hidden, true); assert.equal(totals.textContent, '');
    assert.equal(resolved.hidden, true); assert.equal(resolved.querySelector('li'), null);
    assert.ok(h.rows().every(row => !row.dataset.change));
  }
});

test('change, source, severity and text filters compose while totals and original row indices remain stable', async t => {
  const h = await fixture(t), { current, changes } = recheckFixture();
  h.set(); assert.equal(h.el('Change').hidden, true); assert.equal(h.el('Change').disabled, true);
  h.set(current, { changes }); assert.equal(h.el('Change').hidden, false);
  h.change('added'); assert.deepEqual(h.rows().map(x => x.dataset.index), ['1', '2']);
  assert.equal(h.el('Summary').dataset.matched, '2');
  h.source('scenes/forest.json'); assert.deepEqual(h.rows().map(x => x.dataset.index), ['2']);
  assert.match(h.sourceOption('scenes/forest.json').textContent, /2 条 · forest\.json/);
  h.fill('forest'); h.severity('error'); assert.equal(h.rows().length, 0);
  for (const id of ['Previous', 'Next']) assert.equal(h.el(id).disabled, true);
  h.key(); assert.equal(h.calls.length, 0);
  h.severity('info'); h.set(structuredClone(current), { changes: structuredClone(changes) });
  assert.equal(h.el('Change').value, 'added'); assert.deepEqual(h.rows().map(x => x.dataset.index), ['2']);
  assert.equal(h.element('projectBuildProblemChanges').dataset.remaining, '1');
  h.el('Next').click(); await flushDialogs();
  assert.equal(h.calls[0].row.index, 2); assert.deepEqual(h.calls[0].indices, [2]);
  h.change('remaining'); h.severity('all');
  assert.deepEqual(h.rows().map(x => x.dataset.index), ['0']);
  h.buttons()[0].click(); await flushDialogs();
  assert.deepEqual(h.calls[1].indices, [0]); assert.equal(Object.isFrozen(h.calls[1].indices), true);
  h.change('all'); h.fill(''); h.severity('warning'); assert.equal(h.rows().length, 0);
  h.source(''); assert.equal(h.rows().length, 1);
  assert.equal(h.el('Next').disabled, true); assert.equal(h.el('Previous').disabled, true);
  h.change('remaining'); h.set(current, { changes: { unavailable: true } });
  assert.equal(h.el('Change').hidden, true); assert.equal(h.el('Change').value, 'all');
  assert.equal(h.el('Severity').value, 'warning'); assert.equal(h.rows().length, 1);
  h.set(current, { changes }); h.change('added'); h.set(snapshot({ id: 'replacement' }));
  assert.equal(h.el('Change').value, 'all'); assert.equal(h.el('Change').hidden, true);
});

test('F8 and Shift+F8 use first and last saved locations and never turn old or unversioned rows into shortcuts', async t => {
  const h = await fixture(t, { dialog: true }), dialog = h.element('projectBuildDialog');
  const legacy = noSource({ sourcePath: 'scenes/legacy.json' });
  h.set(snapshot({}, [legacy, makeRow(), noSource(), makeRow(), legacy]));
  assert.equal(h.el('Next').getAttribute('aria-keyshortcuts'), 'F8');
  assert.equal(h.el('Previous').getAttribute('aria-keyshortcuts'), 'Shift+F8');
  h.el('Search').focus(); assert.equal(h.key().defaultPrevented, true); await flushDialogs();
  assert.equal(h.key({ shiftKey: true }, dialog.querySelector('header')).defaultPrevented, true);
  await flushDialogs(); h.el('Previous').click(); await flushDialogs(); h.el('Next').click(); await flushDialogs();
  assert.deepEqual(h.calls.map(x => x.row.index), [1, 3, 3, 1]);
  for (const call of h.calls) assert.deepEqual(call.indices, [1, 3]);
  h.set(snapshot({}, [legacy]));
  assert.equal(h.el('Next').disabled, true); assert.equal(h.el('Previous').disabled, true);
  assert.ok(!h.key().defaultPrevented); h.buttons()[0].click();
  assert.equal(h.calls.length, 5); assert.deepEqual(h.calls[4].indices, []);
});

test('the shortcut belongs to one active Build dialog and respects modifiers, IME, nested dialogs and dirty drafts', async t => {
  const h = await fixture(t, { dialog: true }), dialog = h.element('projectBuildDialog');
  h.set();
  for (const modifiers of [{ key: 'F7' }, { isComposing: true }, { keyCode: 229 }, { repeat: true },
    { metaKey: true }, { ctrlKey: true }, { altKey: true }, { defaultPrevented: true }]) h.key(modifiers);
  const nested = h.document.createElement('dialog'); dialog.append(nested); nested.showModal();
  assert.ok(!h.key({}, nested).defaultPrevented); nested.close();
  h.context.blocked = true; h.controller.refresh();
  assert.equal(h.el('Next').disabled, true); assert.ok(!h.key().defaultPrevented);
  h.context.blocked = false; h.context.available = false; h.controller.refresh();
  h.el('Previous').dispatch('click'); assert.ok(!h.key().defaultPrevented);
  h.context.available = true; h.controller.refresh();
  h.container.hidden = true; h.key(); h.container.hidden = false;
  dialog.close(); h.key(); dialog.showModal();
  const old = h.el('Next'); old.remove(); old.dispatch('click');
  h.container.isConnected = false; h.key(); h.container.isConnected = true;
  assert.equal(h.calls.length, 0);
  h.controller.dispose(); assert.ok(!h.key({}, dialog).defaultPrevented);
});

test('pending steps reject duplicates and changing the filter retires the old navigation ticket', async t => {
  const pending = deferred(), h = await fixture(t, { onOpen: () => pending.promise });
  const { current, changes } = recheckFixture(); h.set(current, { changes });
  h.key(); assert.equal(h.calls[0].isCurrent(), true);
  assert.equal(h.el('Next').disabled, true); assert.equal(h.el('Previous').disabled, true);
  h.key(); h.el('Previous').dispatch('click'); assert.equal(h.calls.length, 1);
  h.change('added'); assert.equal(h.calls[0].isCurrent(), false);
  pending.reject(new Error('old request')); await flushDialogs();
  assert.equal(h.el('NavigationStatus').hidden, true); assert.equal(h.el('Next').disabled, false);
});

test('change filter and shortcuts stay localized and preserve the selected group', async t => {
  const h = await fixture(t), { current, changes } = recheckFixture();
  h.set(current, { changes }); h.change('remaining');
  for (const locale of ['ja', 'en', 'zh']) {
    h.language(locale); const dictionary = { en, ja }[locale];
    assert.equal(h.el('ChangeLabel').textContent, dictionary?.['问题变化'] || '问题变化');
    assert.equal(h.el('Change').children[0].textContent, dictionary?.['全部变化'] || '全部变化');
    assert.equal(h.el('Previous').querySelector('span').textContent, dictionary?.['上一个问题'] || '上一个问题');
    assert.equal(h.el('Next').querySelector('span').textContent, dictionary?.['下一个问题'] || '下一个问题');
    assert.equal(h.el('Change').value, 'remaining'); assert.equal(h.rows()[0].dataset.index, '0');
  }
  for (const changes of [{ kind: 'run' }, { status: 'running' }, { status: 'timeout' }, { status: 'cancelled' }]) {
    h.set(snapshot(changes)); assert.equal(h.el('Steps').hidden, true); assert.ok(!h.key().defaultPrevented);
  }
  assert.equal(h.calls.length, 0);
});
