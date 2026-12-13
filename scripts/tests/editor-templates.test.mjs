import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadSlot } from '../../engine/editor-reads.mjs';
import { createEditorTemplates } from '../../engine/editor-templates.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

function setup(overrides = {}) {
  const slot = createReadSlot(), calls = [], drafts = [], errors = [];
  let loading = false;
  const templates = createEditorTemplates({
    slot, current: () => true, source: type => ({ path: '/templates/' + type + '.md' }),
    read: (path, signal) => new Promise((resolve, reject) => calls.push({ path, signal, resolve, reject })),
    busy: value => { loading = value; },
    apply: (type, content, error) => drafts.push({ type, content, error }),
    failed: error => errors.push(error),
    ...overrides,
  });
  return { ...templates, slot, calls, drafts, errors, get loading() { return loading; } };
}

test('template selection and cancellation have no browser or storage dependencies', async () => {
  await exclude('engine/editor-templates.mjs', /^(?!engine\/)/);
});

test('inline templates keep exact text and the next index invalidates a shared path', async () => {
  const content = '\uFEFF# Original\r\n\r\n  text  \r\n';
  const h = setup({ source: type => type === 'inline' ? { content } : { path: '/templates/shared.md' } });
  assert.ok(await h.apply('inline'));
  assert.equal(h.calls.length, 0);
  assert.equal(h.drafts[0].content, content);
  const first = h.load('a');
  h.calls[0].resolve(content);
  assert.equal(await first, content);
  assert.ok(await h.apply('b'));
  assert.equal(h.drafts[1].content, content);
  assert.equal(h.calls.length, 1);
  h.reset();
  const next = h.apply('a');
  assert.equal(h.calls[1].path, '/templates/shared.md');
  h.calls[1].resolve('project B');
  assert.ok(await next);
  assert.equal(h.drafts[2].content, 'project B');
});

test('an empty success is reusable, while an unavailable template can be retried', async () => {
  const h = setup(), reason = new Error('offline');
  const first = h.apply('character');
  h.calls[0].reject(reason);
  assert.ok(await first);
  assert.deepEqual(h.drafts[0], { type: 'character', content: '', error: reason });
  assert.deepEqual(h.errors, []);
  const retry = h.apply('character');
  h.calls[1].resolve('');
  assert.ok(await retry);
  assert.ok(await h.apply('character'));
  assert.equal(h.calls.length, 2);
  assert.equal(h.drafts[2].error, undefined);
  const lookup = h.load('another');
  h.calls[2].reject(reason);
  assert.equal(await lookup, '');
  assert.deepEqual(h.errors, [reason]);
  assert.equal(h.drafts.length, 3);
});

test('reset and external cancellation retire the view before a late response arrives', async () => {
  const h = setup();
  const first = h.apply('one');
  assert.equal(h.loading, true);
  h.reset();
  assert.equal(h.loading, false);
  assert.ok(h.calls[0].signal.aborted);
  const second = h.apply('one');
  h.calls[0].resolve('stale');
  assert.equal(await first, false);
  assert.equal(h.loading, true);
  h.slot.cancel();
  assert.equal(h.loading, false);
  const last = h.apply('one');
  h.calls[2].resolve('fresh');
  assert.ok(await last);
  h.calls[1].reject(new Error('abandoned'));
  assert.equal(await second, false);
  assert.equal(await h.load('one'), 'fresh');
  assert.equal(h.calls.length, 3);
  assert.deepEqual(h.errors, []);
  assert.deepEqual(h.drafts.map(draft => draft.content), ['fresh']);
});

test('an obsolete type cannot publish or prime the cache even if its read was not aborted', async () => {
  let active = 'a';
  const h = setup({ current: type => type === active });
  const old = h.apply('a');
  active = 'b';
  h.calls[0].resolve('obsolete');
  assert.equal(await old, false);
  assert.equal(await h.apply('a'), false);
  assert.equal(h.loading, false);
  assert.deepEqual(h.drafts, []);
  const fresh = h.load('a');
  h.calls[1].resolve('latest');
  assert.equal(await fresh, 'latest');
});

test('a synchronous abort listener can replace a new request before it starts reading', async () => {
  const h = setup();
  const first = h.apply('first');
  let third;
  h.calls[0].signal.addEventListener('abort', () => { third = h.apply('third'); });
  assert.equal(await h.apply('second'), false);
  assert.deepEqual(h.calls.map(call => call.path), ['/templates/first.md', '/templates/third.md']);
  h.calls[0].reject(new Error('aborted'));
  assert.equal(await first, false);
  assert.equal(h.loading, true);
  h.calls[1].resolve('chosen');
  assert.ok(await third);
  assert.deepEqual(h.drafts.map(draft => draft.type), ['third']);
  assert.equal(h.loading, false);
});

test('synchronous reentry while publishing invalidates the prior completion receipt', async () => {
  let latest;
  const h = setup({ apply(type) { if (type === 'first') latest = h.apply('last'); } });
  const first = h.apply('first');
  h.calls[0].resolve('one');
  assert.equal(await first, false);
  assert.equal(h.loading, true);
  h.calls[1].resolve('two');
  assert.ok(await latest);
  assert.equal(h.loading, false);
});
