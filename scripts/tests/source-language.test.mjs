import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { languageCoordinates, formatLanguageDocument, languageRegistry, LANGUAGE_LIMITS } from '../../engine/source-language.mjs';
import { descriptor } from './helpers/source-language.mjs';
import { createSourceWorkspace } from '../lib/source-workspace.mjs';
import { folderSourceStore } from '../adapters/node-source-folder.mjs';
import { createSourceFolderService } from '../lib/source-folder-service.mjs';
import { createGodotPreviewService } from '../lib/godot-preview-service.mjs';
import { sourceCommand } from '../source-folder.mjs';
import { previewCommand } from '../godot-preview.mjs';
import { review, sourceFixture, ticket, linux } from './helpers/source-folder.mjs';

const reject = (request, errorCode) => assert.rejects(request, { errorCode });
const invalid = { errorCode: 'workspace_language_invalid' };

test('a provider overrides only its actions and the portable catalogue contains no implementation handles', () => {
  const formats = { gd: 'gdscript' };
  const symbols = { id: 'names', actions: ['symbols', 'definition'], languages: formats, analyze() {} };
  const registry = languageRegistry([symbols, { ...symbols, id: 'scope', actions: ['definition'] }]);
  formats.gd = 'mutated';
  assert.equal(registry.resolve('file.GD', 'symbols').id, 'names');
  assert.equal(registry.resolve('file.gd', 'definition').id, 'scope');
  assert.equal(registry.resolve('file.gd', 'format'), undefined);
  assert.deepEqual(structuredClone(registry.catalog), [
    { extension: 'gd', languageId: 'gdscript', action: 'symbols', provider: 'names' },
    { extension: 'gd', languageId: 'gdscript', action: 'definition', provider: 'scope' },
  ]);
});

test('UTF-16 positions include a second literal signature and never bisect supplementary characters', () => {
  const coordinates = languageCoordinates('\ufeff风🚉\ne\u0301\n');
  for (const offset of [0, 1, 2, 4, 5, 6, 7, 8]) assert.equal(coordinates.offset(coordinates.position(offset)), offset);
  assert.deepEqual(coordinates.position(4), { line: 1, column: 5 });
  assert.throws(() => coordinates.position(3), invalid);
  for (const column of [0, 4, 6, 1.2]) assert.throws(() => coordinates.offset({ line: 1, column }));
  assert.throws(() => coordinates.offset({ line: 4, column: 1 }));
});

test('format splices preserve signature, mixed untouched delimiters, no final LF, order and no-op ranges', () => {
  const source = '\ufeffa\r\n🚉\rb\nc';
  const one = { start: 7, end: 8, text: 'end' };
  assert.equal(formatLanguageDocument(source, [one, { start: 0, end: 1, text: 'x\ny' }]), '\ufeffx\r\ny\r\n🚉\rb\nend');
  assert.equal(formatLanguageDocument(source, []), source);
  assert.equal(formatLanguageDocument(source, [{ start: 0, end: 8, text: 'a\n🚉\nb\nc' }]), source);
  for (const edits of [[one, one], [{ ...one, start: 3 }], [{ ...one, end: 9 }], [{ ...one, end: 6 }],
    [{ ...one, text: '\0' }], [{ ...one, uri: 'another-document' }], [{ ...one, text: '\ud800' }],
    [{ ...one, start: 5 }, { ...one, start: 6 }], Array(LANGUAGE_LIMITS.edits + 1).fill(one)]) {
    assert.throws(() => formatLanguageDocument(source, edits), invalid);
  }
});

test('format splices keep distinct line breaks at both boundaries of a change', () => {
  assert.equal(formatLanguageDocument('\ufeffA\r  \nB\r\n', [
    { start: 2, end: 3, text: '' }, { start: 3, end: 4, text: '' },
  ]), '\ufeffA\r\r\nB\r\n');
  assert.equal(formatLanguageDocument('A\nB\rC', [{ start: 4, end: 4, text: '\n' }]), 'A\nB\r\r\nC');
  assert.equal(formatLanguageDocument('A\rB\nC', [{ start: 2, end: 3, text: 'D\n' }]), 'A\rD\r\r\nC');
});

test('the local index resolves a draft-only declaration, captures input immediately and rejects changed drafts and review ABA', async t => {
  const f = await sourceFixture(t);
  await f.write('call.gd', 'func go():\n    run_train()\n');
  await f.write('脚本/#1 %?.gd', '\ufeffclass_name Routes\r\n');
  const app = createSourceFolderService(f);
  t.after(() => app.close());
  const view = await app.inspect();
  const request = descriptor(view, 'call.gd', 'definition', 2, 7);
  const index = view.project.files.findIndex(f => f.path === '脚本/#1 %?.gd');
  request.drafts.push({ index, content: '\ufeffclass_name Routes\r\nstatic func run_train():\r\n    pass\r\n' });
  const verified = structuredClone(request);
  const promise = app.language(request);
  request.drafts[0].content = '';
  request.query.column = 1;
  const result = await promise;
  assert.equal(result.provider, 'declarations');
  assert.equal(result.documents, 2);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].path, '脚本/#1 %?.gd');
  assert.equal(result.items[0].uri, 'viento-source://' + view.reviewId + '/%E8%84%9A%E6%9C%AC/%231%20%25%3F.gd');
  assert.deepEqual(result.items[0].range, { start: { line: 2, column: 13 }, end: { line: 2, column: 22 } });
  assert.notEqual(result.items[0].version, 'sha256:' + view.project.files[index].sha256);
  const { query, ...base } = verified;
  const check = { ...base, resultId: result.resultId };
  assert.deepEqual(await app.checkLanguage(check), { resultId: result.resultId });
  await reject(app.checkLanguage({ ...check, revision: 2 }), 'workspace_language_expired');
  await reject(app.checkLanguage({ ...check, drafts: [] }), 'workspace_language_expired');
  await app.language(verified);
  await reject(app.checkLanguage(check), 'workspace_language_expired');
  const next = await app.inspect({ refresh: true });
  assert.equal(next.snapshotId, view.snapshotId);
  await reject(app.language(verified), 'workspace_review_changed');
  await reject(app.checkLanguage(check), 'workspace_review_changed');
  assert.equal(await f.read('脚本/#1 %?.gd'), '\ufeffclass_name Routes\r\n');
});

test('JSON reports a location and formats lexemes into a single reviewable candidate without writing', linux, async t => {
  const f = await sourceFixture(t);
  const text = '\ufeff{"a":9007199254740993,"a":1.00e+10,"escape":"\\u0000 \\" 🚉"}\r\n';
  await f.write('data.json', text);
  const app = createSourceFolderService(f);
  t.after(() => app.close());
  const view = await app.inspect();
  const request = descriptor(view, 'data.json', 'diagnostics');
  const index = request.query.index;
  assert.deepEqual((await app.language(request)).items, []);
  const bad = await app.language({ ...request, drafts: [{ index, content: '{\r\n "key":1,\r\n}' }] });
  assert.deepEqual(bad.items[0].range.start, { line: 3, column: 1 });
  const proposal = await app.language(descriptor(view, 'data.json', 'format'));
  const content = '\ufeff{\r\n  "a": 9007199254740993,\r\n  "a": 1.00e+10,\r\n  "escape": "\\u0000 \\" 🚉"\r\n}\r\n';
  assert.equal(proposal.edits[0].content, content);
  assert.equal(proposal.edits[0].original, text);
  assert.equal(await f.read('data.json'), text);
  await reject(app.applyEdit({ editId: proposal.resultId, digest: proposal.document.version }), 'workspace_edit_expired');
  const plan = await app.reviewEdit({ ...review(view), index, content });
  const saved = await app.applyEdit(ticket(plan));
  assert.equal(await f.read('data.json'), content);
  assert.deepEqual((await app.language(descriptor(saved, 'data.json', 'format'))).edits, []);
  await reject(app.language(request), 'workspace_review_changed');
});

test('only closed queries are accepted and read-only authoring never offers a formatting draft', async t => {
  const f = await sourceFixture(t);
  await f.write('levels.json', '{}');
  const app = createSourceFolderService({ folder: f.folder, readOnly: true });
  t.after(() => app.close());
  const view = await app.inspect();
  assert.ok(view.languages.every(c => c.action !== 'format'));
  const request = descriptor(view, 'levels.json', 'diagnostics');
  assert.deepEqual((await app.language(request)).items, []);
  for (const change of [{ column: 5 }, { line: 0 }, { line: -1 }, { action: 'run' }, { uri: 'file:///ignored' },
    { executable: 'tool' }, { provider: 'json' }, { index: 1.1 }]) {
    await reject(app.language({ ...request, query: { ...request.query, ...change } }), 'workspace_request_invalid');
  }
  await reject(app.language({ ...request, revision: -1 }), 'workspace_request_invalid');
  await reject(app.language(descriptor(view, 'levels.json', 'format')), 'workspace_edit_forbidden');
  await reject(app.language(descriptor(view, 'README.md', 'symbols')), 'workspace_language_unavailable');
  assert.equal(await f.read('levels.json'), '{}');
});

async function fixture(t, analyze, options = {}) {
  const f = await sourceFixture(t);
  const app = createSourceWorkspace({ store: folderSourceStore(f.folder),
    languages: [{ id: 'test', languages: { rs: 'rust' }, actions: ['symbols'], analyze }], ...options });
  const view = await app.inspect();
  t.after(() => app.close());
  return { ...f, app, view, request: descriptor(view, 'core/dispatch.rs', 'symbols') };
}

test('the provider sees immutable copies and cannot publish malformed positions, unknown files or workspace edits', async t => {
  let response;
  const { app, request } = await fixture(t, payload => {
    assert.ok(Object.isFrozen(payload.document) && Object.isFrozen(payload.documents));
    assert.deepEqual(Object.keys(payload).sort(), ['action', 'document', 'documents', 'offset', 'signal']);
    return response;
  });
  const entry = { index: request.query.index, start: 0, end: 1, label: 'row' };
  for (response of [{ edits: [] }, { items: [], commands: [] }, { items: [null] }, { items: [{ ...entry, index: 1000 }] },
    { items: [{ ...entry, start: 6 }] }, { items: [{ ...entry, end: 500 }] }, { items: [{ ...entry, label: '' }] }]) {
    await reject(app.language(request), 'workspace_language_invalid');
  }
  response = { items: Array(LANGUAGE_LIMITS.items + 1).fill(entry) };
  const answer = await app.language(request);
  assert.equal(answer.items.length, LANGUAGE_LIMITS.items);
  assert.equal(answer.truncated, true);
});

test('timed-out requests return promptly but retain their slot and block close until a late provider drains', async t => {
  const gate = Promise.withResolvers(), started = Promise.withResolvers();
  const { app, request } = await fixture(t, ({ signal }) => {
    started.resolve(signal);
    return gate.promise;
  }, { languageTimeoutMs: 150 });
  try {
    const result = app.language(request);
    const signal = await started.promise;
    await reject(result, 'workspace_language_timeout');
    assert.ok(signal.aborted);
    await reject(app.language(request), 'workspace_busy');
    let closed = false;
    const done = app.close().then(() => { closed = true; });
    await setImmediate();
    assert.equal(closed, false);
    gate.resolve({ items: [] });
    await done;
    assert.equal(closed, true);
  } finally { gate.resolve({ items: [] }); }
});

test('refresh, caller cancellation, task admission and closure retire a provider even when the source bytes stay identical', async t => {
  for (const operation of ['refresh', 'cancel', 'admit', 'close']) {
    const gate = Promise.withResolvers(), started = Promise.withResolvers();
    const { app, request, view } = await fixture(t, ({ signal }) => {
      started.resolve(signal);
      return gate.promise;
    });
    const controller = new AbortController();
    const run = app.language(request, { signal: controller.signal });
    const signal = await started.promise;
    const rejected = assert.rejects(run, operation === 'refresh' || operation === 'admit'
      ? { errorCode: 'workspace_language_expired' } : { name: 'AbortError' });
    if (operation === 'refresh') await app.inspect({ refresh: true });
    else if (operation === 'cancel') controller.abort();
    else if (operation === 'admit') app.consumeReview(review(view), () => {});
    else void app.close();
    assert.ok(signal.aborted);
    await rejected;
    gate.resolve({ items: [] });
    await app.close();
  }
});

test('a single successor waits for cancellation cleanup, captures its input before waiting and never overlaps', async t => {
  const first = Promise.withResolvers(), entered = Promise.withResolvers();
  let calls = 0;
  const { app, request } = await fixture(t, ({ document }) => {
    calls++;
    if (calls === 1) { entered.resolve(); return first.promise; }
    assert.equal(document.text, 'pub struct Next;');
    return { items: [] };
  });
  const stop = new AbortController();
  const initial = app.language(request, { signal: stop.signal });
  await entered.promise;
  const copy = { ...request, drafts: [{ index: request.query.index, content: 'pub struct Next;' }] };
  const next = app.language(copy);
  copy.drafts[0].content = '';
  try {
    await reject(app.language(request), 'workspace_busy');
    assert.equal(calls, 1);
    stop.abort();
    await assert.rejects(initial, { name: 'AbortError' });
    assert.equal(calls, 1);
  } finally { first.resolve({ items: [] }); }
  assert.deepEqual((await next).items, []);
  assert.equal(calls, 2);
});

test('refresh also retires a queued language action without dispatching it', async t => {
  const first = Promise.withResolvers(), entered = Promise.withResolvers();
  let calls = 0;
  const { app, request } = await fixture(t, () => { calls++; entered.resolve(); return first.promise; });
  const active = app.language(request);
  await entered.promise;
  const next = app.language(request);
  const settled = Promise.all([active, next].map(task => reject(task, 'workspace_language_expired')));
  try {
    await app.inspect({ refresh: true });
    await settled;
  } finally { first.resolve({ items: [] }); }
  assert.equal(calls, 1);
});

test('a changed file outside the provider set invalidates both an in-flight result and a previously returned row', async t => {
  const gate = Promise.withResolvers(), started = Promise.withResolvers();
  const { app, request, write, texts } = await fixture(t, () => {
    started.resolve();
    return gate.promise;
  });
  const run = app.language(request);
  await started.promise;
  await write('README.md', 'external change');
  gate.resolve({ items: [] });
  await reject(run, 'workspace_source_changed');
  await write('README.md', texts['README.md']);
  const { resultId } = await app.language(request);
  await write('README.md', 'another change');
  const { query, ...base } = request;
  await reject(app.checkLanguage({ ...base, resultId }), 'workspace_source_changed');
});

test('both CLIs share fixed reviewed actions, one-based locations and no implicit build or write', async t => {
  const f = await sourceFixture(t);
  const code = 'func launch():\n    pass\n';
  await f.write('demo/menu.gd', code);
  await f.write('demo/project.godot', 'config_version=5\n[application]\nconfig/name="Station"\nrun/main_scene="res://main.tscn"\n');
  await f.write('demo/main.tscn', '[gd_scene format=3]\n[node name="Station" type="Node"]');
  const project = f.folder + '/demo/project.godot';
  for (const [command, root, file, label] of [
    [sourceCommand, ['--folder', f.folder], 'core/dispatch.rs', 'SignalLoop'],
    [previewCommand, ['--project', project], 'menu.gd', 'launch'],
  ]) {
    const { snapshotId } = await command([...root, '--command', 'inspect']);
    const args = [...root, '--command', 'language', '--expected-snapshot', snapshotId, '--file', file, '--action', 'symbols'];
    const result = await command(args);
    assert.ok(result.items.some(i => i.label.includes(label)));
    assert.equal(result.document.path, file);
    await assert.rejects(command([...args, '--column', '0']), { statusCode: 400 });
    await assert.rejects(command([...args, '--expected-snapshot', 'old']), { statusCode: 409 });
    await assert.rejects(command([...root, '--command', 'inspect', '--line', '1']), { statusCode: 400 });
  }
  const game = createGodotPreviewService({ project });
  t.after(() => game.close());
  const view = await game.inspect();
  await reject(game.language(descriptor(view, 'menu.gd', 'format')), 'godot_language_unavailable');
  assert.equal(game.status().job, null);
  assert.equal(await f.read('demo/menu.gd'), code);
});
