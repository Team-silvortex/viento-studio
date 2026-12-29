import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createSourceControl } from '../lib/leselang-source-control.mjs';
import { createTaskOutputControl } from '../lib/leselang-output-control.mjs';
import { createSourceFolderService } from '../lib/source-folder-service.mjs';
import { createSourceWorkspace } from '../lib/source-workspace.mjs';
import { folderSourceStore } from '../adapters/node-source-folder.mjs';
import { replaceSourceLine } from '../../engine/source-text.mjs';
import { createGodotPreviewService } from '../lib/godot-preview-service.mjs';
import { sourceGrants } from '../lib/source-server.mjs';
import { descriptor } from './helpers/source-language.mjs';
import { review, sourceFixture, ticket, linux } from './helpers/source-folder.mjs';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const native = { skip: linux.skip || (!worker || !path.isAbsolute(worker)) && 'Set VIENTO_LESELANG_TEST_WORKER' };
const reject = (request, errorCode) => assert.rejects(request, { errorCode });
const command = (view, path, action, operation, line, column) => ({
  scope: 'source-language', expectedReviewId: view.reviewId, expectedSnapshotId: view.snapshotId,
  query: descriptor(view, path, action, line, column).query, arguments: {},
  source: 'fn main() = studio.language.' + operation, allowProposals: action === 'format',
});

async function setup(t, text = '\ufeff{"value":12}\r\n', provider) {
  const f = await sourceFixture(t);
  await f.write('sample.json', text);
  const app = provider ? createSourceWorkspace({ store: folderSourceStore(f.folder), languages: [provider] })
    : createSourceFolderService(f);
  t.after(() => app.close());
  const view = await app.inspect();
  const options = { runtime: createNodeLeselangRuntime({ resolveTool: async () =>
    ({ available: true, executable: worker, protocolVersion: 4 }) }) };
  function bind(ports, grants) {
    const control = createSourceControl(ports, { ...options, ...grants });
    t.after(() => control.close());
    return control;
  }
  return { ...f, app, options, view, bind, text };
}

test('file and search grants do not authorize language observations or drafts, invalid inputs fail before a tool call', async t => {
  const { app, view, bind } = await setup(t);
  let calls = 0;
  const ports = { ...app, language() { calls++; throw Error(); } };
  const read = command(view, 'sample.json', 'diagnostics', 'info()');
  const format = command(view, 'sample.json', 'format', 'propose_format()');
  const denied = bind(ports, { ...sourceGrants(false), canReadLanguage: () => false });
  const readOnly = bind(ports, sourceGrants(true));
  await reject(denied.run(read), 'leselang_language_forbidden');
  await reject(readOnly.run(format), 'leselang_language_forbidden');
  await reject(readOnly.run({ ...format, allowProposals: false }), 'leselang_request_invalid');
  await reject(readOnly.run({ ...read, allowProposals: true }), 'leselang_request_invalid');
  await reject(readOnly.run({ ...read, drafts: [] }), 'leselang_request_invalid');
  await reject(readOnly.run({ ...read, query: { ...read.query, args: [] } }), 'leselang_request_invalid');
  await reject(readOnly.run({ ...read, query: { ...read.query, action: 'launch' } }), 'leselang_request_invalid');
  await reject(readOnly.run({ ...read, expectedSnapshotId: 'sha256:' + 'f'.repeat(64) }), 'leselang_language_changed');
  assert.equal(calls, 0);
});

test('a missing VM does not dispatch a language tool or retire the manual formatting preview', async t => {
  const { app, view } = await setup(t);
  const { query, ...base } = descriptor(view, 'sample.json', 'format');
  const { resultId } = await app.language({ ...base, query });
  const runtime = createNodeLeselangRuntime({ resolveTool: async () => ({ available: false }) });
  const control = createSourceControl(app, { ...sourceGrants(false), runtime });
  t.after(() => control.close());
  await reject(control.run(command(view, 'sample.json', 'format', 'propose_format()')), 'leselang_worker_unavailable');
  assert.deepEqual(await app.checkLanguage({ ...base, resultId }), { resultId });
});

test('real Rust VM line, search and formatting proposals agree on a blank row before review and save', native, async t => {
  const text = '\ufeff{\r  \n"count":1\r\n}';
  const expected = '\ufeff{\r\r\n"count":1\r\n}';
  const { app, view, bind, read } = await setup(t, text, {
    id: 'trim', languages: { json: 'json' }, actions: ['format'],
    analyze: () => ({ edits: [{ start: 2, end: 4, text: '' }] }),
  });
  const control = bind(app, sourceGrants(false));
  const format = command(view, 'sample.json', 'format', 'propose_format()');
  const { index } = format.query;
  const base = { expectedReviewId: view.reviewId, expectedSnapshotId: view.snapshotId, arguments: {}, allowProposals: true };
  const [line] = (await control.run({ ...base, scope: 'source-file', index,
    source: 'fn main() = studio.source.propose_line(line: 2, expected: "  ", replacement: "")' })).proposals;
  const query = { text: '  ', path: 'sample.json', matchCase: true, wholeWord: false };
  const search = { ...review(view), drafts: [], query };
  const { digest } = await app.search(search);
  const [batch] = (await control.run({ ...base, scope: 'source-search', query, expectedDigest: digest, selection: [0],
    source: 'fn main() = studio.source.propose_replace(replacement: "")' })).proposals;
  const replacement = await app.replace({ ...search, digest, selection: batch.selection, replacement: batch.replacement });
  const [proposal] = (await control.run(format)).proposals;
  const { content } = proposal.edits[0];
  assert.deepEqual([replaceSourceLine(text, line.line, line.expected, line.replacement), replacement.edits[0].content, content],
    [expected, expected, expected]);
  const plan = await app.reviewEdit({ ...review(view), index, content });
  assert.deepEqual([plan.line, plan.removed, plan.added], [2, 1, 1]);
  assert.equal(await read('sample.json'), text);
  const saved = await app.applyEdit(ticket(plan));
  assert.equal(await read('sample.json'), expected);
  const previous = await app.previousSource({ editId: plan.editId, snapshotId: saved.snapshotId, index });
  assert.equal(previous.content, text);
});

test('real Rust VM binds one saved result, selects a symbol and proposes only the exact host formatter output', native, async t => {
  const { app, view, bind, text, read } = await setup(t);
  const control = bind(app, sourceGrants(false));
  const catalog = await control.catalog('source-language');
  assert.equal(catalog.control.proposals.programApply, false);
  assert.deepEqual(catalog.operations.map(s => [s.name, s.capability]), [
    ['studio.language.info', 'studio.language.read'], ['studio.language.item', 'studio.language.read'],
    ['studio.language.propose_format', 'studio.language.propose'],
  ]);
  const call = command(view, 'core/dispatch.rs', 'symbols', 'info()');
  const observation = await control.run(call);
  assert.equal(observation.status, 'verified');
  assert.equal(observation.source.path, 'core/dispatch.rs');
  assert.equal(JSON.parse(observation.report.result.value).count, 1);
  const answer = await control.run(command(view, 'core/dispatch.rs', 'symbols', 'item(id: 0)'));
  const symbol = JSON.parse(answer.report.result.value);
  assert.equal(symbol.path, 'core/dispatch.rs');
  assert.deepEqual(symbol.range.start, { line: 1, column: 12 });
  assert.equal(symbol.label, 'struct SignalLoop');
  await assert.rejects(control.run(command(view, 'core/dispatch.rs', 'symbols', 'item(id: 1)')));
  await assert.rejects(control.run({ ...call, source: 'fn main() = studio.source.info()' }));
  await assert.rejects(control.run({ ...call, source: 'fn main() = studio.language.propose_format()' }));
  const request = command(view, 'sample.json', 'format', 'propose_format()');
  const pending = control.run(request);
  request.query.index = 999;
  const result = await pending;
  assert.equal(result.proposals.length, 1);
  const [proposal] = result.proposals;
  assert.equal(proposal.path, 'sample.json');
  assert.equal(proposal.version, result.source.version);
  assert.equal(proposal.resultId, result.source.resultId);
  assert.equal(proposal.edits[0].original, text);
  assert.equal(proposal.edits[0].content, '\ufeff{\r\n  "value": 12\r\n}\r\n');
  assert.equal(await read('sample.json'), text);
  assert.equal(app.status().lastEdit, null);
});

test('real Rust VM rejects changed disk, a newer result and revoked grants at the final observation boundary', native, async t => {
  const { app, view, bind, write } = await setup(t);
  const request = command(view, 'sample.json', 'format', 'propose_format()');
  let canPropose = true;
  let intercept;
  const control = bind({ ...app, async checkLanguage(...args) {
    await intercept();
    return app.checkLanguage(...args);
  } }, { ...sourceGrants(false), canProposeLanguage: () => canPropose });
  intercept = () => { canPropose = false; };
  await reject(control.run(request), 'leselang_language_forbidden');
  canPropose = true;
  intercept = () => app.language(descriptor(view, 'sample.json', 'diagnostics'));
  await reject(control.run(request), 'leselang_language_changed');
  intercept = () => write('README.md', 'changed');
  await reject(control.run(request), 'leselang_language_changed');
  assert.equal(app.status().lastEdit, null);
});

test('a verified formatting proposal is not a save ticket and a later external edit wins over its reviewed draft', native, async t => {
  const { app, view, bind, text, read, write } = await setup(t);
  const control = bind(app, sourceGrants(false));
  const request = command(view, 'sample.json', 'format', 'propose_format()');
  const [proposal] = (await control.run(request)).proposals;
  const draft = proposal.edits[0];
  assert.equal(draft.original, text);
  await reject(app.applyEdit({ editId: proposal.resultId, digest: proposal.version }), 'workspace_edit_expired');
  assert.equal(await read('sample.json'), text);
  const plan = await app.reviewEdit({ ...review(view), index: request.query.index, content: draft.content });
  const external = '\ufeff{"value":42}\r\n';
  await write('sample.json', external);
  await reject(app.applyEdit(ticket(plan)), 'workspace_source_changed');
  assert.equal(await read('sample.json'), external);
  const receipt = app.status().lastEdit;
  assert.equal(receipt.editId, plan.editId);
  assert.equal(receipt.status, 'failed');
  assert.equal(receipt.errorCode, 'workspace_source_changed');
  assert.equal(draft.content, '\ufeff{\r\n  "value": 12\r\n}\r\n');
});

test('real Rust VM cancellation during verification returns no proposal and a second scope cannot overlap', native, async t => {
  const { app, view, bind, read, text } = await setup(t);
  const entered = Promise.withResolvers();
  const control = bind({ ...app, checkLanguage(_, { signal }) {
    entered.resolve();
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  } }, sourceGrants(false));
  const controller = new AbortController();
  const request = command(view, 'sample.json', 'format', 'propose_format()');
  const call = control.run(request, { signal: controller.signal });
  try {
    await Promise.race([entered.promise, call]);
    await reject(control.run({ scope: 'source-file', expectedSnapshotId: view.snapshotId, expectedReviewId: view.reviewId,
      index: request.query.index, arguments: {}, source: 'fn main() = studio.source.info()' }), 'leselang_busy');
  } finally { controller.abort(); }
  await reject(call, 'leselang_cancelled');
  assert.equal(await read('sample.json'), text);
});

test('real Rust VM sees the same declaration service in the Godot profile with no launch or save', native, async t => {
  const { write, folder, options } = await setup(t);
  await write('native/project.godot', 'config_version=5\n[application]\nrun/main_scene="res://main.tscn"\n');
  await write('native/main.tscn', '[gd_scene format=3]\n[node name="Station" type="Node"]');
  await write('native/menu.gd', 'func next_stop():\n    pass\n');
  await write('native/main.gd', 'func depart():\n    next_stop()\n');
  const app = createGodotPreviewService({ project: path.join(folder, 'native/project.godot'), readOnly: true });
  t.after(() => app.close());
  const view = await app.inspect();
  const control = createTaskOutputControl(app, { ...options, ...sourceGrants(true) });
  t.after(() => control.close());
  const result = await control.run(command(view, 'main.gd', 'definition', 'item(id: 0)', 2, 6));
  assert.equal(JSON.parse(result.report.result.value).path, 'menu.gd');
  assert.equal((await control.catalog('source-language')).canPropose, false);
  assert.equal(app.status().job, null);
  assert.equal(app.status().lastEdit, null);
});
