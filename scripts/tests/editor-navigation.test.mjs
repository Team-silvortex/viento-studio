import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadSlot, createEditorReads } from '../../engine/editor-reads.mjs';
import { sourceTarget, sourceFocus, createSourceNavigator } from '../../engine/editor-navigation.mjs';
import { createEditorNavigationSession } from '../../engine/editor-navigation-session.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

test('source coordination has no transport, editing, build or scene dependency', async () => {
  await exclude('web/modules/app-editor-navigation.js', /app-(runtime|state|doc-service|project-build|studio-system)\.js/);
  for (const file of ['editor-reads', 'editor-navigation', 'editor-navigation-session', 'source-location']) {
    await exclude('engine/' + file + '.mjs', /^(?!engine\/(editor-workspace|source-location)\.mjs$)/);
  }
});

test('cancelling editor reads cannot cancel the catalog or a different editor', () => {
  const a = createEditorReads(), b = createEditorReads();
  const index = a.catalog.begin(), other = b.navigation.begin();
  const requests = ['source', 'navigation', 'fields', 'template'].map(key => a[key].begin());
  a.cancelSession();
  for (const read of requests) {
    assert.ok(read.signal.aborted);
    assert.equal(read.current(), false);
    assert.equal(read.finish(), false);
  }
  for (const read of [index, other]) {
    assert.ok(read.current());
    assert.ok(read.finish());
    assert.equal(read.finish(), false);
  }
  a.catalog.cancel();
  assert.equal(index.signal.aborted, false);
});

test('an abort listener may replace the new request before begin returns', () => {
  const slot = createReadSlot(), first = slot.begin();
  let last;
  first.signal.addEventListener('abort', () => { last = slot.begin(); });
  const middle = slot.begin();
  assert.equal(middle.signal.aborted, true);
  assert.equal(middle.finish(), false);
  assert.equal(first.finish(), false);
  assert.equal(last.current(), true);
  assert.equal(last.finish(), true);
});

test('a cancelled lookup cannot release a later indicator, advance its editor or activate a destination', () => {
  const reads = createEditorReads(), changes = [];
  const session = { token: 2, advance() { return ++this.token; } };
  const owner = createEditorNavigationSession({
    session, reads, editable: () => true, loading: value => changes.push(value),
    activate: path => changes.push(path),
  });
  const old = owner.begin(reads.navigation.begin().signal);
  owner.interrupt();
  const current = owner.begin(reads.navigation.begin().signal);
  old.finish();
  assert.equal(owner.pending, true);
  assert.equal(old.activate('old'), false);
  assert.equal(session.token, 2);
  assert.equal(current.activate('new'), true);
  current.finish();
  assert.equal(owner.pending, false);
  assert.equal(session.token, 3);
  assert.deepEqual(changes, [true, false, true, 'new', false]);
});

test('the request stores only the original range and bounded diagnostic data', () => {
  const location = { sourcePath: 'docs-standard/documents/a.json', propertyPath: '/a',
    sourceRange: { propertyPath: '/a', start: 3, end: 4, exact: true, encoding: 'utf-16', unrelated: [] } };
  const diagnostic = { code: 'required', detail: 'x'.repeat(9000), transient: true };
  const target = sourceTarget('/documents/a.json', { location, diagnostic });
  location.sourceRange.start = 21;
  diagnostic.code = 'changed';
  assert.equal(target.matches, true);
  assert.equal(target.sourceRange.start, 3);
  assert.equal(target.diagnostic.code, 'required');
  assert.equal(target.diagnostic.detail.length, 8192);
  assert.equal('unrelated' in target.sourceRange || 'transient' in target.diagnostic, false);
  for (const item of [target, target.sourceRange, target.diagnostic]) assert.ok(Object.isFrozen(item));
});

test('replacing the document in a focus handler consumes focus but cannot change the caret', () => {
  let current = true, blocked = true, calls = 0;
  const focus = sourceFocus({ current: () => current, blocked: () => blocked,
    focus() { calls++; current = false; }, reveal() { assert.fail('stale selection'); } });
  assert.equal(focus(), false);
  blocked = false;
  assert.equal(focus(), false);
  current = true;
  assert.equal(focus(), false);
  assert.equal(calls, 1);
});

test('a non-browser host steps across documents in one read and commits only a verified revision', async () => {
  const path = 'documents/main.json', doc = { sourcePath: path, path: 'row' };
  const revision = 'sha256:' + 'a'.repeat(64), calls = [];
  const location = { sourcePath: path, sourceRevision: revision, propertyPath: '/value',
    sourceRange: { start: 11, end: 12, propertyPath: '/value', encoding: 'utf-16', exact: true } };
  const reads = createReadSlot();
  let saved = revision, selected = false;
  const navigator = createSourceNavigator({
    interaction: () => 1, reads, bySource: key => key === path ? doc : null, byPath: key => key === doc.path ? doc : null,
    ready: () => true, dirty: () => false, active: row => selected && row === doc, editing: () => true,
    read: async key => { calls.push(key); return { content: '{\r\n"value": 2}' }; },
    revision: async () => saved,
    select(row, defer) { assert.equal(row, doc); assert.equal(defer, true); selected = true; reads.cancel(); },
    loading: () => ({ current: () => true, finish: () => calls.push('finished'),
      activate() { calls.push('activate'); return true; } }),
    present: (_target, range) => range,
  });
  const step = () => navigator.open(path, { location, stepCurrent: () => !selected });
  saved = 'sha256:' + 'b'.repeat(64);
  assert.equal(await step(), false);
  assert.equal(selected, false);
  assert.deepEqual(calls, [path]);
  saved = revision;
  assert.deepEqual(await step(), { status: 'exact', start: 10, end: 11 });
  assert.deepEqual(calls, [path, path, 'activate', 'finished']);
});
