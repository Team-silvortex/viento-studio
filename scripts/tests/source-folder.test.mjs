import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { compareSourceTabs, createDraftSet, rebaseSourceTabs } from '../../engine/source-workspace.mjs';
import { createSourceWorkspace } from '../lib/source-workspace.mjs';
import { createSourceFolderService } from '../lib/source-folder-service.mjs';
import { startSourceFolderServer } from '../lib/source-folder-server.mjs';
import { createSourceControl } from '../lib/leselang-source-control.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { sourceCommand } from '../source-folder.mjs';
import { interruptFolderWrite, linux, query, review, sourceFixture, ticket } from './helpers/source-folder.mjs';

const reject = (promise, errorCode) => assert.rejects(promise, { errorCode });
const search = view => ({ ...review(view), drafts: [], query });
const ids = [1, 2];
async function open(t, options) {
  const f = await sourceFixture(t);
  const app = createSourceFolderService({ folder: f.folder, ...options });
  t.after(() => app.close());
  return { ...f, app };
}

test('one file read survives task admission but retires on refresh, even when the snapshot bytes do not change', async t => {
  const data = { snapshotId: 'revision', files: [{ path: 'start.rs', readable: true }] };
  let blocked = Promise.withResolvers();
  const store = {
    inspect: async () => structuredClone(data), settled: async () => {}, read: () => blocked.promise,
  };
  const session = createSourceWorkspace({ store });
  t.after(() => session.close());
  const first = await session.inspect();
  const read = () => session.source({ snapshotId: data.snapshotId, index: 0 });
  const early = read();
  session.consumeReview(review(first), () => {});
  blocked.resolve('first');
  assert.equal((await early).content, 'first');
  assert.throws(() => session.consumeReview(review(first), () => {}), { errorCode: 'workspace_review_changed' });
  blocked = Promise.withResolvers();
  const late = read();
  await session.inspect({ refresh: true });
  blocked.resolve('old');
  await reject(late, 'workspace_review_changed');
  blocked = Promise.withResolvers();
  const last = read();
  await setImmediate();
  let done = false;
  const drained = session.close().then(() => { done = true; });
  await setImmediate();
  assert.equal(done, false);
  blocked.resolve('past close');
  await assert.rejects(last, { name: 'AbortError' });
  await drained;
  assert.throws(session.status, { errorCode: 'workspace_closed' });
});

test('a source folder has its own index and no engine commands, recent project, generated output or World marker', linux, async t => {
  const { app, folder, write, texts } = await open(t);
  for (const name of ['game/project.godot', 'game/main.rs', 'story/.viento/workspace.json', 'story/text.md']) await write(name, 'SignalLoop');
  const before = await fs.readdir(folder, { recursive: true });
  const view = await app.inspect();
  for (const name of ['run', 'cancel', 'wait', 'readOutput', 'consumeReview', 'currentTask']) assert.equal(app[name], undefined);
  assert.equal(view.project.name, 'North wind');
  assert.equal(view.project.readable, 3);
  assert.equal(Object.hasOwn(view, 'job'), false);
  assert.deepEqual(view.project.files.map(f => f.path), Object.keys(texts));
  assert.deepEqual(view.project.files.map(f => f.kind), ['text', 'code', 'config']);
  assert.ok(!JSON.stringify(view).includes(folder));
  const { hits } = await app.search(search(view));
  assert.equal(hits.length, 3);
  assert.deepEqual((await fs.readdir(folder, { recursive: true })).sort(), before.sort());
  const prior = view.snapshotId;
  await write('target/debug/out.rs', 'changed output');
  assert.equal((await app.inspect({ refresh: true })).snapshotId, prior);
  await write('broken.rs', Buffer.from([0xff]));
  const refreshed = await app.inspect({ refresh: true });
  assert.equal((await app.search(search(refreshed))).skipped, 1);
  await fs.symlink(path.join(folder, 'README.md'), path.join(folder, 'shortcut.md'));
  await reject(app.inspect({ refresh: true }), 'workspace_source_invalid');
});

test('plain folders cannot silently take over another project layout during open or reviewed publication', linux, async t => {
  for (const marker of ['workspace.json', '.viento/workspace.json', 'project.godot']) {
    const { app, write, read, texts } = await open(t);
    const head = await app.inspect();
    const plan = await app.reviewEdit({ ...review(head), index: 0, content: 'new' });
    await write(marker, '{}');
    await reject(app.applyEdit(ticket(plan)), 'workspace_managed_project');
    assert.equal(await read('README.md'), texts['README.md']);
    await reject(app.inspect({ refresh: true }), 'workspace_managed_project');
  }
});

test('disk comparison tracks paths across reindexing, keeps clean tabs and only saves remaining differences', linux, async t => {
  const { app, read, write, texts } = await open(t);
  const view = await app.inspect(), tabs = createDraftSet();
  const [clean, matched, pending] = Object.keys(texts);
  const inspect = () => app.inspect({ refresh: true });
  for (const [index, file] of view.project.files.entries()) {
    const content = texts[file.path];
    tabs.put({ ...review(view), index, path: file.path, content, text: index ? content.replace('SignalLoop', 'StoryLoop') : content });
  }
  const originalTabs = tabs.entries(), reads = [];
  const compare = () => compareSourceTabs(tabs, view.project, matched, inspect, query => {
    reads.push(query.index);
    return app.source(query);
  });
  await write('0-new.md', 'earlier in the index');
  await write(matched, tabs.get(matched).text);
  const external = texts[pending].replace('北風', '外部');
  await write(pending, external);
  const first = await compare();
  assert.deepEqual(reads, [2, 3], 'reuse only the byte-identical clean tab');
  assert.equal(first.active, pending);
  assert.deepEqual([...first.changed.keys()], [pending]);
  assert.deepEqual(first.files.map(file => file.path), [matched, pending]);
  await write(clean, 'new reference');
  const changed = await inspect();
  assert.throws(() => rebaseSourceTabs(tabs, first.comparison, changed), { errorCode: 'workspace_source_changed' });
  assert.deepEqual(tabs.entries(), originalTabs);
  const second = await compare();
  const current = await inspect();
  const snapshot = rebaseSourceTabs(tabs, second.comparison, current);
  assert.deepEqual(snapshot.map(row => [row.index, row.path, row.reviewId, row.snapshotId]), [clean, matched, pending]
    .map((file, index) => [index + 1, file, current.reviewId, current.snapshotId]));
  assert.equal(snapshot[0].content, 'new reference');
  assert.equal(snapshot[0].text, 'new reference');
  assert.equal(snapshot[1].content, snapshot[1].text);
  assert.equal(snapshot[2].content, external);
  assert.equal(snapshot[2].text, tabs.get(pending).text);
  assert.equal(await read(pending), external);
  assert.equal(app.status().lastEdit, null);
  const plan = await app.reviewEdit({ ...review(current), index: snapshot[2].index, content: snapshot[2].text });
  const saved = await app.applyEdit(ticket(plan));
  assert.equal(saved.lastEdit.path, pending);
  assert.equal(await read(pending), tabs.get(pending).text);
  assert.equal((await app.previousSource({ snapshotId: saved.snapshotId, index: 3, editId: plan.editId })).content, external);
});

test('a second external save or a later draft revision invalidates comparison before any draft becomes clean', linux, async t => {
  const { app, write, texts, read } = await open(t);
  const view = await app.inspect(), tabs = createDraftSet(), path = 'README.md';
  const original = { ...review(view), path, index: 0, content: texts[path], text: '手写\r\n' };
  tabs.put(original);
  const inspect = () => app.inspect({ refresh: true });
  const compare = (get = query => app.source(query)) => compareSourceTabs(tabs, view.project, path, inspect, get);
  await write(path, original.text);
  const match = await compare();
  assert.equal(match.changed.size, 0);
  await write(path, 'another save');
  const later = await inspect();
  assert.throws(() => rebaseSourceTabs(tabs, match.comparison, later), { errorCode: 'workspace_source_changed' });
  assert.deepEqual(tabs.changes(), [original]);
  const replacement = { ...original, text: 'new draft' };
  await reject(compare(async query => {
    const response = await app.source(query);
    tabs.put(replacement);
    return response;
  }), 'workspace_source_changed');
  const ready = await compare();
  tabs.put(original);
  const fresh = await inspect();
  assert.throws(() => rebaseSourceTabs(tabs, ready.comparison, fresh), { errorCode: 'workspace_source_changed' });
  assert.deepEqual(tabs.changes(), [original]);
  assert.equal(await read(path), 'another save');
  assert.equal(app.status().lastEdit, null);
});

test('comparison tolerates missing or unreadable clean tabs but cannot drop a draft or trust a mismatched source', linux, async t => {
  const { app, folder, write, texts } = await open(t);
  const view = await app.inspect(), tabs = createDraftSet();
  const [missing, invalid, dirty] = Object.keys(texts);
  for (const [index, file] of view.project.files.entries()) {
    const content = texts[file.path];
    tabs.put({ ...review(view), index, path: file.path, content, text: file.path === dirty ? 'draft' : content });
  }
  const inspect = () => app.inspect({ refresh: true });
  const compare = (get = query => app.source(query)) => compareSourceTabs(tabs, view.project, dirty, inspect, get);
  await fs.unlink(path.join(folder, missing));
  await write(invalid, Buffer.from([255]));
  const answer = await compare();
  const current = await inspect();
  assert.deepEqual(rebaseSourceTabs(tabs, answer.comparison, current).map(row => row.path), [dirty]);
  for (const change of [{ index: 7 }, { path: 'other' }, { snapshotId: 'retired' }]) {
    await reject(compare(async query => ({ ...await app.source(query), ...change })), 'workspace_source_changed');
  }
  await write(dirty, Buffer.from([255]));
  await assert.rejects(compare(), { errorCode: 'workspace_source_encoding', unavailablePath: dirty });
  await write(dirty, 'a\0b');
  await reject(compare(), 'workspace_source_encoding');
  await fs.unlink(path.join(folder, dirty));
  await assert.rejects(compare(), { errorCode: 'workspace_source_changed', unavailablePath: dirty });
  assert.equal(tabs.entries().length, 3);
  assert.equal(tabs.get(dirty).text, 'draft');
});

test('search reads drafts, confirms one reviewed selection, preserves the rest, and restores the original bytes', linux, async t => {
  const { app, folder, read, texts } = await open(t);
  const view = await app.inspect();
  const request = { ...search(view), drafts: [{ index: 1, content: '// 待確認\n' + texts['core/dispatch.rs'] }] };
  const { hits, digest } = await app.search(request);
  assert.equal(hits[1].draft, true);
  assert.equal(hits[1].line, 2);
  const replace = { ...request, digest, selection: [...ids], replacement: 'StoryLoop' };
  const dispatched = app.replace(replace);
  replace.selection.length = 0;
  request.drafts[0].content = 'late change';
  const { edits } = await dispatched;
  const change = { ...review(view), edits: edits.map(({ index, content }) => ({ index, content })) };
  const pending = app.reviewBatch(change);
  change.edits[0].content = 'late change';
  const plan = await pending;
  assert.ok(!Object.hasOwn(plan, 'mainScene'));
  assert.deepEqual(await read('core/dispatch.rs'), texts['core/dispatch.rs']);
  await reject(app.applyEdit({ editId: plan.editId, digest }), 'workspace_edit_expired');
  const applied = await app.applyEdit(ticket(plan));
  assert.deepEqual(await app.editResult({ editId: plan.editId }), applied);
  await reject(app.applyEdit(ticket(plan)), 'workspace_edit_expired');
  assert.equal(await read('README.md'), texts['README.md']);
  assert.equal(await read('settings/app.toml'), texts['settings/app.toml'].replace('SignalLoop', 'StoryLoop'));
  assert.equal(await read('core/dispatch.rs'), '// 待確認\n' + texts['core/dispatch.rs'].replace('SignalLoop', 'StoryLoop'));
  const undo = [];
  for (const index of ids) {
    const old = await app.previousSource({ snapshotId: applied.snapshotId, editId: plan.editId, index });
    undo.push({ index, content: old.content });
  }
  const restore = await app.reviewBatch({ ...review(applied), edits: undo });
  assert.equal((await app.applyEdit(ticket(restore))).snapshotId, view.snapshotId);
  const fresh = await sourceCommand(['--command', 'inspect', '--folder', folder]);
  assert.equal(fresh.snapshotId, view.snapshotId);
  assert.equal(fresh.files, 3);
});

test('CLI batch review and apply keep a cleared row between CR and LF in each selected file', linux, async t => {
  const { folder, root, read, write } = await sourceFixture(t);
  const before = '\ufeffNorth\rClearRow\nSouth\r\n';
  const files = ['notes/a.txt', 'notes/b.txt'];
  for (const file of files) await write(file, before);
  const call = (action, ...args) => sourceCommand(['--folder', folder, '--command', action, ...args]);
  const { snapshotId } = await call('inspect');
  const base = ['--expected-snapshot', snapshotId];
  const { query, hits, digest } = await call('search', ...base, '--query', 'ClearRow');
  assert.deepEqual(hits.map(row => row.path), files);
  const input = path.join(root, 'clear.json');
  await fs.writeFile(input, JSON.stringify({ query, digest, selection: hits.map(row => row.id), replacement: '' }));
  const args = [...base, '--input', input];
  const plan = await call('review-batch', ...args);
  assert.deepEqual(plan.changes.map(row => [row.line, row.removed, row.added, row.after]), files.map(() => [2, 1, 1, '']));
  assert.deepEqual(plan.changes.map(row => row.lineEndings), files.map(() => ({ count: 1, line: 2, before: 'LF', after: 'CRLF' })));
  for (const file of files) assert.equal(await read(file), before);
  const apply = () => call('apply-batch', ...args, '--expected-edit', plan.digest);
  assert.equal((await apply()).snapshotId, plan.nextSnapshotId);
  await reject(apply(), 'workspace_source_changed');
  for (const file of files) assert.equal(await read(file), '\ufeffNorth\r\r\nSouth\r\n');
});

test('the CLI resolves selected hits, requires the reviewed digest, and exposes no execution switch', linux, async t => {
  const { folder, root, read, texts } = await sourceFixture(t);
  const call = (action, ...args) => sourceCommand(['--folder', folder, '--command', action, ...args]);
  await reject(call('run'), 'workspace_request_invalid');
  const { snapshotId } = await call('inspect');
  const base = ['--expected-snapshot', snapshotId];
  const found = await call('search', ...base, '--query', 'SignalLoop', '--whole-word', '--match-case');
  assert.equal(found.hits.length, 3);
  const input = path.join(root, 'batch.json');
  const manifest = { query, digest: found.digest, selection: ids, replacement: 'StoryLoop' };
  await fs.writeFile(input, JSON.stringify(manifest));
  const args = [...base, '--input', input];
  const plan = await call('review-batch', ...args);
  assert.equal(plan.files.length, 2);
  assert.ok(!Object.hasOwn(plan, 'mainScene'));
  assert.ok(!JSON.stringify(plan).includes(folder));
  await reject(call('apply-batch', ...args, '--expected-edit', found.digest), 'workspace_edit_expired');
  await fs.writeFile(input, JSON.stringify({ ...manifest, selection: [0] }));
  await reject(call('apply-batch', ...args, '--expected-edit', plan.digest), 'workspace_edit_expired');
  assert.equal((await call('inspect')).snapshotId, snapshotId);
  await fs.writeFile(input, JSON.stringify(manifest));
  const result = await call('apply-batch', ...args, '--expected-edit', plan.digest);
  assert.equal(result.snapshotId, plan.nextSnapshotId);
  assert.equal((await call('inspect')).snapshotId, result.snapshotId);
  assert.equal(await read('README.md'), texts['README.md']);
  assert.equal(await read('settings/app.toml'), texts['settings/app.toml'].replace('SignalLoop', 'StoryLoop'));
  await reject(call('apply-batch', ...args, '--expected-edit', plan.digest), 'workspace_source_changed');
});

test('an interrupted folder write restores exactly its own admitted sources, after checking outside changes', linux, async t => {
  const { app, root, folder, write, read, texts } = await open(t);
  const prior = process.env.XDG_STATE_HOME;
  t.after(() => {
    if (prior === undefined) delete process.env.XDG_STATE_HOME;
    else process.env.XDG_STATE_HOME = prior;
  });
  process.env.XDG_STATE_HOME = path.join(root, 'local');
  const { snapshotId } = await app.inspect();
  interruptFolderWrite(folder);
  await reject(app.inspect({ refresh: true }), 'workspace_recovery_required');
  const pending = await app.inspectRecovery({});
  assert.deepEqual(pending.files.map(file => file.restore), [true, false]);
  await write('settings/app.toml', 'outside');
  await reject(app.recoverBatch({ digest: pending.digest }), 'workspace_recovery_conflict');
  assert.equal(await read('core/dispatch.rs'), 'during');
  assert.equal(await read('settings/app.toml'), 'outside');
  await write('settings/app.toml', texts['settings/app.toml']);
  await app.recoverBatch({ digest: pending.digest });
  assert.equal((await app.inspect()).snapshotId, snapshotId);
  assert.deepEqual(await fs.readdir(path.join(root, 'local/io.viento.studio/source-edits')), []);
  assert.ok(!(await fs.readdir(folder, { recursive: true })).some(name => name.includes('.viento-')));
});

test('folder HTTP keeps paths private and exposes only the declared source and Lese routes', linux, async t => {
  const { folder, write } = await sourceFixture(t);
  await write('index.html', '<script>should never load</script>');
  const app = await startSourceFolderServer({ folder, readOnly: true });
  t.after(() => app.close());
  const origin = new URL(app.url).origin;
  const session = await fetch(app.url, { redirect: 'manual' });
  const cookie = session.headers.get('set-cookie').split(';')[0];
  const get = route => fetch(origin + route, { headers: { cookie } });
  const post = (route, body) => fetch(origin + route, {
    method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.equal((await fetch(origin + '/api/workspace/project')).status, 401);
  const html = await (await get('/')).text();
  assert.match(html, /id="sourceEditor"/);
  assert.doesNotMatch(html, /should never load|id="run"|id="confirmRun"|godot-preview|id="taskLogs"|id="confirmRerun"|id="mainScene"|id="openConfig"|id="reviewTrust"/);
  for (const path of ['/index.html', '/README.md', '/api/godot/project', '/api/documents', '/godot-preview/app.js']) {
    assert.equal((await get(path)).status, 404, path);
  }
  for (const path of ['/api/workspace/run', '/api/workspace/cancel', '/api/workspace/output', '/api/leselang/apply']) {
    assert.equal((await post(path, {})).status, 404, path);
  }
  const view = await (await get('/api/workspace/project')).json();
  assert.equal(view.canEdit, false);
  assert.equal((await post('/api/workspace/source', { snapshotId: view.snapshotId, index: 1, path: 'go' })).status, 400);
  assert.equal((await post('/api/workspace/edit/review', { ...review(view), index: 1, content: 'over' })).status, 403);
  const hits = await (await post('/api/workspace/search', search(view))).json();
  assert.equal(hits.hits.length, 3);
  assert.equal((await post('/api/workspace/replace', { ...search(view), digest: hits.digest, selection: [0], replacement: 'x' })).status, 403);
  for (const scope of ['host-task', 'godot-search', 'godot-source']) {
    assert.equal((await post('/api/leselang/run', { scope })).status, 403);
  }
  const language = { ...review(view), revision: 0, drafts: [], query: {
    index: view.project.files.findIndex(file => file.path.endsWith('dispatch.rs')), action: 'symbols', line: 1, column: 1,
  } };
  const languageUrl = '/api/workspace/language';
  assert.equal((await fetch(origin + languageUrl, { method: 'POST' })).status, 401);
  assert.equal((await post(languageUrl, { ...language, command: 'run' })).status, 400);
  const observation = await (await post(languageUrl, language)).json();
  assert.ok(observation.items.some(item => item.label.includes('SignalLoop')));
  assert.ok(!JSON.stringify(observation).includes(folder));
  const check = { ...review(view), revision: 0, drafts: [], resultId: observation.resultId };
  assert.equal((await post(languageUrl + '/check', check)).status, 200);
  assert.equal((await post(languageUrl + '/check', { ...check, revision: 4 })).status, 409);
  assert.equal((await post(languageUrl, { ...language, query: { ...language.query, action: 'format' } })).status, 403);
  assert.equal((await post(languageUrl + '/apply', check)).status, 404);
  assert.equal((await get('/scripts/adapters/stdio-language.mjs')).status, 404);
  const service = await (await get('/api/leselang?scope=source-language')).json();
  assert.equal(service.canPropose, false);
  assert.equal(service.control.proposals.programApply, false);
  const response = await get('/api/leselang?scope=source-file');
  assert.equal(response.status, 200);
  const catalog = await response.json();
  assert.equal(catalog.canPropose, false);
  assert.equal(catalog.control.proposals.programApply, false);
  assert.deepEqual(catalog.operations.map(item => item.capability), ['studio.source.read', 'studio.source.read', 'studio.source.propose']);
});

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const native = { skip: linux.skip || (!worker || !path.isAbsolute(worker)) && 'Requires VIENTO_LESELANG_TEST_WORKER' };
test('real Rust VM inspects one folder source and proposes a checked selection, with no task or publication authority', native, async t => {
  const { app, read, texts, write } = await open(t);
  const runtime = createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }) });
  let allow = true;
  const control = createSourceControl(app, { runtime, canReadSource: () => true, canProposeSource: () => true,
    canReadSearch: () => true, canProposeSearch: () => allow });
  t.after(() => control.close());
  const view = await app.inspect();
  const { digest } = await app.search(search(view));
  const base = { expectedReviewId: view.reviewId, expectedSnapshotId: view.snapshotId, arguments: {} };
  const file = { ...base, scope: 'source-file', index: 2 };
  const info = await control.run({ ...file, source: 'fn main() = studio.source.info()' });
  assert.deepEqual(JSON.parse(info.report.result.value), { ...review(view), index: 2, path: 'settings/app.toml',
    codeUnits: texts['settings/app.toml'].length, canPropose: true });
  const page = await control.run({ ...file, source: 'fn main() = studio.source.page(offset: 0)' });
  assert.equal(JSON.parse(page.report.result.value).text, texts['settings/app.toml']);
  const line = await control.run({ ...file, allowProposals: true,
    source: 'fn main(old: string) = studio.source.propose_line(line: 3, expected: old, replacement: "key = 1")',
    arguments: { old: 'channel = "SignalLoop"' } });
  assert.equal(line.proposals[0].line, 3);
  const catalog = await control.catalog('source-search');
  assert.deepEqual(catalog.operations.map(item => item.name), ['studio.source.search_info', 'studio.source.match', 'studio.source.propose_replace']);
  const inspect = { ...base, scope: 'source-search', query, source: 'fn main() = studio.source.match(id: 1)' };
  const summary = await control.run({ ...inspect, source: 'fn main() = studio.source.search_info()' });
  assert.deepEqual(JSON.parse(summary.report.result.value), { ...review(view), digest,
    scanned: 3, skipped: 0, matched: 3, truncated: false, count: 3, selected: 0 });
  const hit = JSON.parse((await control.run(inspect)).report.result.value);
  assert.equal(hit.path, 'core/dispatch.rs');
  const request = { ...inspect, expectedDigest: digest, selection: [...ids], allowProposals: true,
    source: 'fn main(value: string) = studio.source.propose_replace(replacement: value)', arguments: { value: 'StoryLoop' } };
  const run = control.run(request);
  request.selection[0] = 0;
  const proposal = (await run).proposals[0];
  assert.deepEqual(proposal.selection, ids);
  assert.deepEqual(proposal.files.map(f => f.path), ['core/dispatch.rs', 'settings/app.toml']);
  assert.equal((await app.status()).lastEdit, null);
  assert.equal(await read('settings/app.toml'), texts['settings/app.toml']);
  await assert.rejects(control.run({ ...inspect, source: 'fn main() = studio.godot.match(id: 1)' }));
  await assert.rejects(control.run({ ...inspect, source: 'fn main() = studio.source.apply()' }));
  const aborted = new AbortController();
  aborted.abort();
  await reject(control.run(request, { signal: aborted.signal }), 'leselang_cancelled');
  allow = false;
  await reject(control.run(request), 'leselang_source_forbidden');
  allow = true;
  await write('settings/app.toml', 'outside');
  await reject(control.run(request), 'leselang_source_changed');
});
