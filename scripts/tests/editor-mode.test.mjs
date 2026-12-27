import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorMode, initialEditorMode } from '../../engine/editor-mode.mjs';
import { readEditorMode, reflectEditorMode } from '../../web/modules/app-editor-mode.js';
import { editorHarness, deferred } from './editor-harness.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

function fixture(options = {}) {
  const state = { mode: 'browse', available: false, writing: false, inSession: false };
  const commits = [], signals = [];
  const choices = createEditorMode({
    read: () => ({ ...state }),
    detect: async () => true,
    confirmExit: () => true,
    refresh: () => signals.push('refresh'),
    unavailable: () => signals.push('unavailable'),
    commit(change) { state.mode = change.mode; commits.push(change); },
    ...options,
  });
  return { choices, state, commits, signals };
}

test('mode decisions do not import widgets, persistence or task services', async () => {
  await exclude('engine/editor-mode.mjs', /./);
});

test('explicit mode wins without reading storage and invalid preferences fall back to browse', () => {
  assert.equal(initialEditorMode(' EDIT ', () => assert.fail()), 'edit');
  assert.equal(initialEditorMode('unknown', () => ' bRowse '), 'browse');
  assert.equal(initialEditorMode('', () => 'other'), 'browse');
  assert.equal(initialEditorMode(undefined, () => 'edit'), 'edit');
});

test('a mode preference preserves unrelated route state and writes only on explicit choice', () => {
  const location = new URL('https://studio.invalid/editor?project=one&mode=other#doc');
  const values = new Map([['doc-site-mode', 'edit']]);
  const window = { localStorage: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) } };
  const calls = [], history = { state: { marker: 7 }, replaceState(...args) { calls.push(args); } };
  const page = { window, location, history };
  assert.equal(readEditorMode(page), 'edit');
  reflectEditorMode(page, { mode: 'browse', persist: false });
  assert.equal(values.get('doc-site-mode'), 'edit');
  assert.deepEqual(calls, [[history.state, '', 'https://studio.invalid/editor?project=one&mode=browse#doc']]);
  location.href = calls[0][2];
  reflectEditorMode(page, { mode: 'browse', persist: true });
  assert.equal(values.get('doc-site-mode'), 'browse');
  assert.equal(calls.length, 1);
});

test('blocked preference and history access cannot abort a mode change', () => {
  const blocked = () => { throw new Error('read only'); };
  const page = { window: { get localStorage() { return blocked(); } },
    history: { replaceState: blocked }, location: new URL('https://studio.invalid/editor') };
  assert.equal(readEditorMode(page), 'browse');
  reflectEditorMode(page, { mode: 'edit', persist: true });
  page.location.search = '?mode=edit';
  assert.equal(readEditorMode(page), 'edit');
});

test('a manual choice during startup survives the late probe and avoids reading a stale preference', async () => {
  const slow = deferred();
  const { choices, state, commits } = fixture({ detect: () => slow.promise });
  const boot = choices.start(() => assert.fail());
  assert.equal(await choices.select('browse'), true);
  state.available = true;
  slow.resolve(true);
  assert.equal(await boot, false);
  assert.equal(state.mode, 'browse');
  assert.deepEqual(commits, [{ mode: 'browse', changed: false, leaving: false, unavailable: false, persist: true }]);
});

test('startup and programmatic choices cannot store a preference or enter an unavailable editor', async () => {
  const { choices, state, commits, signals } = fixture();
  assert.equal(await choices.start(() => 'edit'), true);
  assert.equal(commits[0].unavailable, true);
  assert.equal(await choices.select('edit'), false);
  assert.deepEqual(signals, ['unavailable', 'refresh', 'unavailable']);
  state.available = true;
  assert.equal(choices.set('edit'), true);
  assert.deepEqual(commits.map(row => [row.mode, row.persist]), [['browse', false], ['edit', false]]);
});

test('a write starting during detection or a refused discard prevents the entire transition', async () => {
  const slow = deferred();
  const { choices, state, commits } = fixture({ detect: () => slow.promise, confirmExit: () => false });
  const edit = choices.select('edit');
  state.writing = state.available = true;
  slow.resolve(true);
  assert.equal(await edit, false);
  assert.equal(choices.set('edit'), false);
  state.writing = false;
  state.mode = 'edit';
  state.inSession = true;
  assert.equal(await choices.select('browse'), false);
  assert.equal(state.mode, 'edit');
  assert.deepEqual(commits, []);
});

test('late detection errors stay with their intent while an active failure is observable', async () => {
  const stale = deferred();
  const a = fixture({ detect: () => stale.promise }), b = fixture({ detect: () => stale.promise });
  const abandoned = a.choices.select('edit'), active = b.choices.select('edit');
  a.choices.set('browse');
  stale.reject(new Error('probe failed'));
  assert.equal(await abandoned, false);
  await assert.rejects(active, /probe failed/);
  assert.equal(b.commits.length, 0);
});

test('a later Browse click wins in the bound editor even when Edit obtains a valid grant', async () => {
  let controls;
  const pending = deferred(), stored = [];
  const h = await editorHarness({ detectEditBackendAvailability: () => pending.promise });
  h.runtime.window.localStorage = { setItem: (...args) => stored.push(args) };
  h.bindPage({ bindEditorEvents: (_, actions) => { controls = actions; } });
  h.state.mode = 'browse';
  h.state.editBackendAvailable = false;
  const edit = controls.mode('edit');
  await controls.mode('browse');
  pending.resolve({ available: true });
  await edit;
  assert.equal(h.state.editBackendAvailable, true);
  assert.equal(h.state.mode, 'browse');
  assert.deepEqual(stored, [['doc-site-mode', 'browse']]);
  assert.equal(await controls.mode('edit'), true);
  assert.equal(h.state.mode, 'edit');
  assert.deepEqual(stored.at(-1), ['doc-site-mode', 'edit']);
});

test('a superseded startup probe cannot select a mode even before the next choice arrives', async () => {
  const { choices, commits } = fixture({ detect: async () => false });
  assert.equal(await choices.start(() => assert.fail()), false);
  assert.deepEqual(commits, []);
});

test('isolated editor instances keep independent drafts, writes, callbacks and preference changes', async () => {
  const writes = [], pending = deferred();
  const [a, b] = await Promise.all([
    editorHarness({ writeDoc: async payload => { writes.push(payload); return pending.promise; } }),
    editorHarness({ writeDoc: async () => assert.fail('cross-editor write') }),
  ]);
  a.runtime.rebuildIndexForDoc = async () => {};
  assert.notEqual(a.state, b.state);
  assert.notEqual(a.source, b.source);
  a.begin();
  b.begin();
  a.source.value += 'alpha';
  b.source.value += 'beta';
  a.runtime.refreshEditSessionDirtyState();
  b.runtime.refreshEditSessionDirtyState();
  const draft = b.runtime.captureEditorDraft();
  const saved = a.runtime.saveCurrentDoc();
  assert.equal(a.state.isSaving, true);
  assert.equal(b.state.isSaving, false);
  assert.equal(writes.length, 1);
  assert.ok(writes[0].content.endsWith('alpha'));
  b.runtime.setMode('browse');
  assert.equal(b.state.mode, 'edit');
  assert.deepEqual(b.runtime.captureEditorDraft(), draft);
  pending.resolve({ version: '2' });
  await saved;
  assert.equal(a.state.editHasUnsavedChanges, false);
  assert.equal(b.state.editHasUnsavedChanges, true);
  assert.deepEqual(b.runtime.captureEditorDraft(), draft);
  b.runtime.window.confirm = () => true;
  b.runtime.setMode('browse');
  assert.equal(b.state.mode, 'browse');
  assert.equal(a.state.mode, 'edit');
});
