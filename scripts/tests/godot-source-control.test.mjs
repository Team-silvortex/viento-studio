import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import { startGodotPreviewServer } from '../lib/godot-preview-server.mjs';
import { createGodotPreviewService } from '../lib/godot-preview-service.mjs';
import { createTaskOutputControl } from '../lib/leselang-output-control.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { replaceSourceLine } from '../../engine/source-text.mjs';
import { godotSourcePage } from '../../engine/leselang-godot-source.mjs';
import { LESELANG_PROFILE } from '../../engine/leselang-control.mjs';
import { linux, nativeProject, brokenScript, validScript, review } from './helpers/native-godot-project.mjs';

const script = 'scripts/start.gd';
const selection = view => ({ ...review(view), index: view.project.files.findIndex(f => f.path === script) });
const ticket = ({ editId, digest }) => ({ editId, digest });
const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const native = { skip: linux.skip || (!worker || !path.isAbsolute(worker)) && 'Requires VIENTO_LESELANG_TEST_WORKER' };
const runtime = () => createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }) });
const request = view => ({ scope: 'godot-source', expectedReviewId: view.reviewId, expectedSnapshotId: view.snapshotId,
  index: selection(view).index, source: 'fn main() = studio.godot.source(offset: 0)', arguments: {} });
const propose = view => ({ ...request(view), allowProposals: true,
  source: 'fn main(original: string, revised: string) = studio.godot.propose_line(line: 3, expected: original, replacement: revised)',
  arguments: { original: '    var broken =', revised: '    get_tree().quit()' } });
async function connect(t, f, options = {}) {
  const server = await startGodotPreviewServer({ project: f.project, ...options });
  t.after(() => server.close());
  const { origin } = new URL(server.url);
  const login = await fetch(server.url, { redirect: 'manual' });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const get = name => fetch(origin + '/api/' + name, { headers: { cookie } });
  const post = (name, value, headers) => fetch(origin + '/api/' + name, { method: 'POST',
    headers: { cookie, origin, 'Content-Type': 'application/json', ...headers },
    body: Buffer.isBuffer(value) ? value : JSON.stringify(value) });
  const view = await (await get('godot/project')).json();
  return { get, post, view };
}

test('HTTP accepts only a confirmed indexed candidate and recovers a dropped save reply without replay', linux, async t => {
  const f = await nativeProject(t);
  const { get, post, view } = await connect(t, f);
  const before = await f.fingerprint();
  const body = { ...selection(view), content: brokenScript };
  const reviewPath = 'godot/edit/review', publish = 'godot/edit/apply';
  assert.equal((await post(reviewPath, body, { cookie: '' })).status, 401);
  assert.equal((await post(reviewPath, body, { origin: 'http://elsewhere.example' })).status, 403);
  assert.equal((await post(reviewPath, { ...body, path: script })).status, 400);
  assert.equal((await post(reviewPath, Buffer.from([0xff]))).status, 400);
  const receipt = await (await post(reviewPath, body)).json();
  assert.equal(receipt.path, script);
  assert.equal(receipt.nextSnapshotId.startsWith('sha256:'), true);
  assert.equal(await f.fingerprint(), before);
  assert.equal((await post(publish, { ...ticket(receipt), content: 'other' })).status, 400);
  const acknowledgements = await Promise.all([post(publish, ticket(receipt)), post(publish, ticket(receipt))]);
  assert.deepEqual(acknowledgements.map(r => r.status).sort(), [200, 409]);
  const after = await (await post('godot/edit/result', { editId: receipt.editId })).json();
  assert.equal(after.lastEdit.status, 'saved');
  assert.equal(after.snapshotId, receipt.nextSnapshotId);
  assert.equal(after.job, null);
  assert.equal(JSON.stringify(after).includes('var broken'), false);
  const old = await (await post('godot/edit/previous', { editId: receipt.editId, index: receipt.index, snapshotId: after.snapshotId })).json();
  assert.equal(old.content, validScript);
  assert.equal(await fs.readFile(path.join(f.folder, script), 'utf8'), brokenScript);
  assert.equal((await post('godot/edit/result', { editId: 'stale' })).status, 409);
  assert.equal((await post('godot/run', review(view))).status, 409);
  assert.equal((await get('godot/status')).status, 200);
  const ro = await connect(t, f, { readOnly: true });
  assert.equal(ro.view.canEdit, false);
  assert.equal((await ro.post(reviewPath, { ...selection(ro.view), content: validScript })).status, 403);
  assert.equal((await ro.post(publish, ticket(receipt))).status, 403);
});

test('encoded JSON overhead cannot shrink or bypass the 1 MiB source limit', linux, async t => {
  const f = await nativeProject(t);
  const { post, view } = await connect(t, f);
  const content = '"'.repeat(1024 * 1024);
  const send = content => post('godot/edit/review', { ...selection(view), content });
  assert.equal((await send(content)).status, 200);
  assert.equal((await (await send(content + 'x')).json()).errorCode, 'godot_project_limit');
  assert.equal(await fs.readFile(path.join(f.folder, script), 'utf8'), validScript);
});

test('typed source pages advance on Unicode boundaries without losing escapes, BOM or CRLF', () => {
  const content = '\ufeff' + 'a'.repeat(510) + '🌙\r\n' + '\x01'.repeat(700);
  let joined = '', offset = 0;
  do {
    const text = godotSourcePage(content, BigInt(offset));
    assert.ok(Buffer.byteLength(text) <= 4096);
    const page = JSON.parse(text);
    assert.equal(page.from, offset);
    joined += page.text;
    offset = page.next;
  } while (offset !== null);
  assert.equal(joined, content);
  for (const invalid of [-1n, 512n, 50000n, 0]) assert.throws(() => godotSourcePage(content, invalid));
});

test('Rust VM source reads and explicit one-line proposals never apply, execute or cross review and grant boundaries', native, async t => {
  const f = await nativeProject(t);
  const raw = '\ufeff' + brokenScript.replaceAll('\n', '\r\n');
  await f.write(script, raw);
  const before = await f.fingerprint();
  const app = createGodotPreviewService({ project: f.project });
  t.after(() => app.close());
  let reads = true, proposals = true;
  const control = createTaskOutputControl(app, { runtime: runtime(), canReadSource: () => reads, canProposeSource: () => proposals });
  t.after(() => control.close());
  const view = await app.inspect();
  const catalog = await control.catalog('godot-source');
  assert.equal(catalog.canPropose, true);
  assert.equal(catalog.control.proposals.programApply, false);
  assert.equal(catalog.snapshotId, view.snapshotId);
  assert.deepEqual(catalog.operations.map(x => x.name), ['studio.godot.source_info', 'studio.godot.source', 'studio.godot.propose_line']);
  assert.deepEqual(catalog.control.operations.map(x => x.effect), ['read', 'read', 'propose']);
  assert.equal(JSON.parse((await control.run(request(view))).report.result.value).text, raw);
  const reply = await control.run(propose(view));
  assert.equal(reply.status, 'verified');
  const [change] = reply.proposals;
  assert.equal(change.path, script);
  assert.equal(change.snapshotId, view.snapshotId);
  assert.equal(change.line, 3);
  const candidate = replaceSourceLine(raw, change.line, change.expected, change.replacement);
  assert.equal(candidate, raw.replace('var broken =', 'get_tree().quit()'));
  assert.equal(await f.fingerprint(), before);
  assert.equal(app.status().lastEdit, null);
  assert.equal(app.status().job, null);
  const bad = propose(view);
  bad.arguments.original = 'not the same text';
  await assert.rejects(control.run(bad));
  await assert.rejects(control.run({ ...propose(view), allowProposals: false }));
  await assert.rejects(control.run({ ...request(view), path: script }));
  await assert.rejects(control.run({ ...request(view), source: 'fn main() = studio.godot.apply()' }));
  proposals = false;
  await assert.rejects(control.run(propose(view)), { errorCode: 'leselang_godot_forbidden' });
  assert.equal((await control.catalog('godot-source')).canPropose, false);
  reads = false;
  await assert.rejects(control.run(request(view)), { errorCode: 'leselang_godot_forbidden' });
  reads = true; proposals = true;
  const next = await app.inspect({ refresh: true });
  await assert.rejects(control.run(propose(view)), { errorCode: 'leselang_godot_changed' });
  assert.equal(await f.fingerprint(), before);
  const plan = await app.reviewEdit({ ...selection(next), content: candidate });
  const saved = await app.applyEdit(ticket(plan));
  await assert.rejects(control.run(request(next)), { errorCode: 'leselang_godot_changed' });
  assert.equal(JSON.parse((await control.run(request(saved))).report.result.value).text, candidate);
  await f.write(script, 'someone else');
  await assert.rejects(control.run(request(saved)), { errorCode: 'leselang_godot_changed' });
});

test('a verified VM proposal cannot outlive a changed file or a revoked grant during the final read', native, async t => {
  const f = await nativeProject(t);
  await f.write(script, brokenScript);
  const app = createGodotPreviewService({ project: f.project });
  t.after(() => app.close());
  const view = await app.inspect();
  for (const mutation of ['grant', 'source']) {
    let reads = 0, allowed = true;
    const control = createTaskOutputControl({ ...app, async source(...args) {
      if (++reads === 2) {
        if (mutation === 'grant') allowed = false;
        else await f.write(script, validScript);
      }
      return app.source(...args);
    } }, { runtime: runtime(), canReadSource: () => true, canProposeSource: () => allowed });
    try {
      await assert.rejects(control.run(propose(view)), {
        errorCode: mutation === 'grant' ? 'leselang_godot_forbidden' : 'leselang_godot_changed',
      });
      assert.equal(reads, 2);
      assert.equal(app.status().lastEdit, null);
      assert.equal(app.status().job, null);
    } finally { await control.close(); }
  }
});

test('a missing Lese worker rejects a Godot observation before reading source', linux, async t => {
  const f = await nativeProject(t);
  const app = createGodotPreviewService({ project: f.project });
  t.after(() => app.close());
  const view = await app.inspect();
  const source = t.mock.fn(app.source);
  const control = createTaskOutputControl({ ...app, source }, {
    canReadSource: () => true,
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: false, reason: 'not_installed' }) }),
  });
  t.after(() => control.close());
  await assert.rejects(control.run(request(view)), { errorCode: 'leselang_worker_unavailable' });
  assert.equal(source.mock.callCount(), 0);
});

test('in-flight source observations respect abort and drain before owner reuse', linux, async t => {
  const f = await nativeProject(t);
  const app = createGodotPreviewService({ project: f.project });
  t.after(() => app.close());
  const view = await app.inspect();
  const entered = Promise.withResolvers(), release = Promise.withResolvers();
  // Cancellation happens after admission but before the VM starts. Keep
  // this path independent of the user's tool cache and the optional Rust VM.
  const createHost = t.mock.fn();
  const control = createTaskOutputControl({ ...app, async source(...args) {
    entered.resolve(); await release.promise; return app.source(...args);
  } }, { canReadSource: () => true, runtime: {
    describe: async () => ({ id: 'test-source', profile: LESELANG_PROFILE, available: true }),
    createHost,
  } });
  t.after(() => control.close());
  const cancel = new AbortController();
  const pending = control.run(request(view), { signal: cancel.signal });
  try {
    await Promise.race([entered.promise, pending]);
    cancel.abort();
    await assert.rejects(control.run(request(view)), { errorCode: 'leselang_busy' });
  } finally { release.resolve(); }
  await assert.rejects(pending, { errorCode: 'leselang_cancelled' });
  assert.equal(createHost.mock.callCount(), 0);
  await control.close();
  await assert.rejects(control.run(request(view)), { errorCode: 'leselang_closed' });
});

const crossQuery = { text: 'READY', matchCase: true, path: 'scripts/', wholeWord: false };
const searchRequest = view => ({ scope: 'godot-search', expectedReviewId: view.reviewId, expectedSnapshotId: view.snapshotId,
  query: crossQuery, source: 'fn main() = studio.godot.search_info()', arguments: {} });
const batchRequest = (view, digest) => ({ ...searchRequest(view), allowProposals: true, expectedDigest: digest, selection: [1, 0],
  source: 'fn main(value: string) = studio.godot.propose_replace(replacement: value)', arguments: { value: '着いた' } });
const searchBody = view => ({ ...review(view), query: crossQuery, drafts: [] });

test('HTTP search, replace-to-drafts, digest review and apply share an indexed scope and one-time save receipt', linux, async t => {
  const f = await nativeProject(t);
  const other = 'scripts/b.gd';
  await f.write(other, '\ufeff# READY\r\n');
  const { get, post, view } = await connect(t, f);
  const before = await f.fingerprint();
  const scope = searchBody(view);
  assert.equal((await post('godot/search', scope, { cookie: '' })).status, 401);
  assert.equal((await post('godot/search', scope, { origin: 'https://elsewhere.example' })).status, 403);
  assert.equal((await post('godot/search', { ...scope, path: other })).status, 400);
  const { hits, digest } = await (await post('godot/search', scope)).json();
  assert.deepEqual(hits.map(hit => hit.path), [other, script]);
  const select = { ...scope, selection: [0, 1], digest, replacement: '駅' };
  assert.equal((await post('godot/replace', { ...select, digest: 'bad' })).status, 409);
  const { edits } = await (await post('godot/replace', select)).json();
  assert.equal(edits[0].content, '\ufeff# 駅\r\n');
  const proposed = { ...review(view), edits: edits.map(({ index, content }) => ({ index, content })) };
  assert.equal((await post('godot/edit/batch', { ...proposed, files: [] })).status, 400);
  const plan = await (await post('godot/edit/batch', proposed)).json();
  assert.equal(plan.files.length, 2);
  assert.equal(await f.fingerprint(), before);
  const replies = await Promise.all([post('godot/edit/apply', ticket(plan)), post('godot/edit/apply', ticket(plan))]);
  assert.deepEqual(replies.map(r => r.status).sort(), [200, 409]);
  const saved = await (await post('godot/edit/result', { editId: plan.editId })).json();
  assert.equal(saved.lastEdit.status, 'saved');
  assert.equal(saved.snapshotId, plan.nextSnapshotId);
  assert.equal(saved.undo.files.length, 2);
  assert.equal(JSON.stringify(saved).includes('STATION_READY'), false);
  assert.equal((await post('godot/search', scope)).status, 409);
  assert.equal((await get('godot/status')).status, 200);
  const ro = await connect(t, f, { readOnly: true });
  assert.equal((await ro.post('godot/search', searchBody(ro.view))).status, 200);
  assert.equal((await ro.post('godot/replace', { ...select, ...review(ro.view) })).status, 403);
  assert.equal((await ro.post('godot/edit/batch', { ...proposed, ...review(ro.view) })).status, 403);
  assert.equal((await ro.post('godot/edit/recovery', {})).status, 403);
});

test('Rust VM reads exact saved matches and proposes only a selected batch with independent grants and no save authority', native, async t => {
  const f = await nativeProject(t);
  const other = 'scripts/b.gd';
  await f.write(other, '\ufeff# READY\r\n');
  const before = await f.fingerprint();
  const app = createGodotPreviewService({ project: f.project });
  t.after(() => app.close());
  const view = await app.inspect();
  let allowed = true, writes = true;
  const control = createTaskOutputControl(app, { runtime: runtime(), canReadSearch: () => allowed, canProposeSearch: () => writes });
  t.after(() => control.close());
  const catalog = await control.catalog('godot-search');
  assert.equal(catalog.canPropose, true);
  assert.equal(catalog.control.proposals.programApply, false);
  assert.deepEqual(catalog.operations.map(x => x.name), ['studio.godot.search_info', 'studio.godot.match', 'studio.godot.propose_replace']);
  assert.deepEqual(catalog.control.operations.map(x => x.effect), ['read', 'read', 'propose']);
  const result = await control.run(searchRequest(view));
  const info = JSON.parse(result.report.result.value);
  assert.equal(info.count, 2);
  assert.equal(info.digest, (await app.search(searchBody(view))).digest);
  const one = await control.run({ ...searchRequest(view), source: 'fn main() = studio.godot.match(id: 0)' });
  assert.deepEqual(JSON.parse(one.report.result.value), { id: 0, index: view.project.files.findIndex(f => f.path === other),
    path: other, line: 1, column: 3, text: 'READY', selected: false });
  const request = batchRequest(view, info.digest);
  const reply = await control.run(request);
  assert.equal(reply.status, 'verified');
  assert.deepEqual(reply.proposals[0].selection, [0, 1]);
  assert.equal(reply.proposals[0].replacement, '着いた');
  assert.equal(reply.proposals[0].changed, 2);
  assert.deepEqual(reply.proposals[0].files.map(item => item.path), [other, script]);
  assert.equal(Object.hasOwn(reply.proposals[0], 'editId'), false);
  assert.equal(JSON.stringify(reply).includes('STATION_READY'), false);
  assert.equal(app.status().lastEdit, null);
  await assert.rejects(control.run({ ...request, expectedDigest: 'sha256:' + '0'.repeat(64) }), { errorCode: 'leselang_godot_changed' });
  await assert.rejects(control.run({ ...request, selection: [0, 0] }), { errorCode: 'leselang_request_invalid' });
  await assert.rejects(control.run({ ...request, drafts: [] }), { errorCode: 'leselang_request_invalid' });
  await assert.rejects(control.run({ ...searchRequest(view), source: request.source, arguments: request.arguments }));
  await assert.rejects(control.run({ ...searchRequest(view), source: 'fn main() = studio.godot.source(offset: 0)' }));
  await assert.rejects(control.run({ ...request, source: 'fn main() = studio.godot.apply()' }));
  writes = false;
  await assert.rejects(control.run(request), { errorCode: 'leselang_godot_forbidden' });
  assert.equal((await control.catalog('godot-search')).canPropose, false);
  allowed = false;
  await assert.rejects(control.run(searchRequest(view)), { errorCode: 'leselang_godot_forbidden' });
  allowed = writes = true;
  await app.inspect({ refresh: true });
  await assert.rejects(control.run(request), { errorCode: 'leselang_godot_changed' });
  assert.equal(await f.fingerprint(), before);
});

test('Rust VM cross-file verification discards cancelled, revoked and externally changed proposals after execution', native, async t => {
  for (const action of ['abort', 'revoke', 'write']) {
    const f = await nativeProject(t);
    await f.write('scripts/extra.gd', '# READY');
    const app = createGodotPreviewService({ project: f.project });
    t.after(() => app.close());
    const view = await app.inspect(), controller = new AbortController();
    const { digest } = await app.search(searchBody(view));
    let allowed = true, verified = 0;
    const control = createTaskOutputControl({ ...app, async replace(...args) {
      verified++;
      if (action === 'write') await f.write('scripts/extra.gd', '# STALE');
      const result = await app.replace(...args);
      if (action === 'abort') controller.abort();
      if (action === 'revoke') allowed = false;
      return result;
    } }, { runtime: runtime(), canReadSearch: () => true, canProposeSearch: () => allowed });
    try {
      await assert.rejects(control.run(batchRequest(view, digest), { signal: controller.signal }),
        { errorCode: { write: 'leselang_godot_changed', abort: 'leselang_cancelled', revoke: 'leselang_godot_forbidden' }[action] });
      assert.equal(verified, 1);
      assert.equal(app.status().lastEdit, null);
      assert.equal(await fs.readFile(path.join(f.folder, script), 'utf8'), validScript);
    } finally { await control.close(); }
  }
});
