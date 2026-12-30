import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorDiagnostics } from '../../engine/editor-diagnostics.mjs';
import { catalogUrls } from '../../web/modules/app-index-load.js';
import { applyLanguage, getLanguage, t as translate } from '../../web/i18n/index.js';
import { editorHarness, deferred } from './editor-harness.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

test('request interpretation and diagnostic aggregation have no view or transport dependencies', async () => {
  for (const name of ['editor-request-errors', 'editor-diagnostics']) {
    await exclude('engine/' + name + '.mjs', /^(?!engine\/)/);
  }
  for (const name of ['app-editor-diagnostics', 'app-index-load', 'app-editor-labels']) {
    await exclude('web/modules/' + name + '.js', /^web\/modules\/app-(runtime|state|services|doc-service)\.js$/);
  }
});

test('recurring codes keep a short history and the latest complete request instead of mixing metadata', () => {
  let clock = 0;
  const log = createEditorDiagnostics({ now: () => 'time-' + ++clock });
  const code = 'offline';
  log.record('Load', { code, requestId: 'old', status: 503, message: 'old response' });
  for (const context of ['Search', 'Save', 'Refresh']) log.record(context, { code, message: 'repeated' });
  const error = { code, message: 'new response', payload: { message: 'detail', content: 'unrelated contents' } };
  log.record('Save', error);
  error.message = 'changed after dispatch';
  error.payload.message = 'later detail';
  const { count, rows, groups } = log.snapshot();
  assert.equal(count, 5);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].count, count);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].contexts, ['Save', 'Refresh', 'Search']);
  assert.deepEqual(rows[0].recent, ['time-5', 'time-4', 'time-3']);
  assert.equal(rows[0].firstAt, 'time-1');
  assert.equal(rows[0].lastAt, 'time-5');
  assert.equal(rows[0].error.message, 'new response');
  assert.equal(rows[0].error.payload.message, 'detail');
  assert.equal(rows[0].status, '');
  assert.equal(rows[0].requestId, '');
  assert.doesNotMatch(JSON.stringify(rows), /old response|unrelated contents|later detail/);
  rows[0].error.payload.message = 'view change';
  rows[0].contexts.length = 0;
  assert.equal(log.snapshot().rows[0].error.payload.message, 'detail');
  assert.equal(log.snapshot().rows[0].contexts.length, 3);
});

test('codes, HTTP groups and untagged messages keep distinct filters until their last entry retires', () => {
  const log = createEditorDiagnostics();
  log.record('first', { status: 503, message: 'one' });
  log.record('second', { status: 503, message: 'two' });
  log.record('third', { code: 'HTTP 503', message: 'three' });
  log.record('fourth', 'No code');
  assert.equal(log.snapshot().groups.length, 3);
  const key = log.snapshot().groups.find(group => group.status === '503').key;
  log.toggle(key);
  assert.deepEqual(log.snapshot().rows.map(row => row.error.message), ['two', 'one']);
  for (let i = 0; i < 9; i++) log.record('Load', 'failure-' + i);
  assert.equal(log.snapshot().filter, key);
  assert.equal(log.snapshot().rows.length, 1);
  log.record('Load', 'failure-9');
  assert.equal(log.snapshot().filter, '');
  assert.equal(log.snapshot().rows.length, 12);
  log.toggle(key);
  assert.equal(log.snapshot().filter, '');
  log.clear();
  assert.deepEqual(log.snapshot(), { filter: '', count: 0, rows: [], groups: [] });
});

test('the selected untagged group survives relabeling and cannot collide with a literal code', async t => {
  const language = getLanguage();
  t.after(() => applyLanguage(language));
  applyLanguage('zh-CN');
  const h = await editorHarness(), list = h.element('runtimeErrorList');
  h.runtime.logRuntimeErrorOrMessage('Load', new Error('literal detail'));
  h.runtime.logRuntimeErrorOrMessage('Load', { code: '未标记', message: 'distinct' });
  const button = list.querySelectorAll('.runtime-error-code-summary-item').find(el => el.dataset.runtimeErrorFilter === 'untagged');
  h.runtime.diagnostics.inspect({ target: { closest: () => button } });
  assert.equal(list.querySelectorAll('.runtime-error-item').length, 1);
  for (const value of ['en', 'ja', 'zh-CN']) {
    applyLanguage(value);
    h.runtime.diagnostics.render();
    assert.equal(list.querySelectorAll('.runtime-error-item').length, 1);
    assert.match(list.querySelector('.runtime-error-item').textContent, /literal detail/);
    assert.doesNotMatch(list.querySelector('.runtime-error-item').textContent, /distinct/);
    if (value === 'en') assert.match(list.querySelector('.runtime-error-code-summary-clear').textContent, /Unmarked/);
  }
});

test('a diagnostic retains its UI source across long sessions and language changes without translating author text', async t => {
  const language = getLanguage();
  t.after(() => applyLanguage(language));
  const h = await editorHarness(), list = h.element('runtimeErrorList');
  const source = () => list.querySelector('.runtime-error-item-context').textContent;
  const body = () => list.querySelector('.runtime-error-item-summary').textContent;
  for (const initial of ['zh-CN', 'ja', 'en']) {
    applyLanguage(initial);
    h.runtime.logRuntimeErrorOrMessage(translate('加载文档索引'), { code: 'catalog_busy', message: '保存' });
    for (let i = 0; i < 2100; i++) translate`首次：${i}；最近：${i}`;
    applyLanguage('en');
    h.runtime.diagnostics.render();
    assert.equal(source(), 'Source: Document index loading');
    assert.match(body(), /保存/);
    applyLanguage('ja');
    h.runtime.diagnostics.render();
    assert.match(source(), /ドキュメントのインデックスの読み込み/);
    assert.match(body(), /保存/);
  }
});

test('same-project refresh keeps recent failures and a project switch clears them', async () => {
  const h = await editorHarness();
  h.state.workspace = { id: 'original' };
  h.runtime.logRuntimeErrorOrMessage('Load', new Error('remember this'));
  const panel = h.element('runtimeErrorPanel');
  const load = async id => {
    h.runtime.loadDocIndexPayload = async () => ({ payload: { workspace: { id }, docs: [{ ...h.doc }] } });
    assert.equal(await h.runtime.loadData(), true);
  };
  await load('original');
  assert.equal(panel.hidden, false);
  await load('replacement');
  assert.equal(panel.hidden, true);
  assert.equal(h.element('runtimeErrorList').textContent, '');
});

test('only an explicit force retry bypasses the cache, and a pending retry cannot duplicate the read', async () => {
  const h = await editorHarness(), calls = [];
  const button = h.element('docLoadRetryBtn');
  h.runtime.loadDocIndexPayload = async options => {
    calls.push(options.forceCacheBust);
    throw new Error('index unavailable');
  };
  await h.runtime.loadData();
  assert.equal(button.dataset.retryMode, 'normal');
  await h.runtime.retryLoadData();
  assert.equal(button.dataset.retryMode, 'force');
  // The action follows the accepted failure, even if a view changes its labels.
  button.dataset.retryMode = 'normal';
  const result = deferred();
  h.runtime.loadDocIndexPayload = options => { calls.push(options.forceCacheBust); return result.promise; };
  const retry = h.runtime.retryLoadData();
  assert.equal(button.hidden, true);
  assert.equal(await h.runtime.retryLoadData(), false);
  result.resolve({ payload: { docs: [h.doc] } });
  assert.equal(await retry, true);
  assert.equal(button.hidden, true);
  assert.equal(button.dataset.retryMode, 'normal');
  assert.deepEqual(calls, [false, false, true]);
});

test('primary and fallback index locations are unique and ordered', () => {
  const primary = 'https://example.test/web/data/index.json', fallback = 'https://example.test/data/index.json';
  assert.deepEqual(catalogUrls(primary, 'https://example.test/web/'), [primary, fallback]);
  assert.deepEqual(catalogUrls(fallback, 'https://example.test/'), [fallback, primary]);
  assert.deepEqual(catalogUrls('app://local/nested/index.json', 'app://local/web/'),
    ['app://local/nested/index.json', 'app://local/web/data/index.json', 'app://local/data/index.json']);
});
