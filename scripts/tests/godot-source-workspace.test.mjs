import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { changedRuns, firstExternalRun, createDraftSet, findSourceOffsets, literalMatches, replaceMatches } from '../../engine/source-workspace.mjs';
import { displaySource } from '../../engine/source-text.mjs';
import { WORKSPACE_LIMITS } from '../../engine/source-contract.mjs';
import { createGodotPreviewService } from '../lib/godot-preview-service.mjs';
import { previewCommand } from '../godot-preview.mjs';
import { nativeProject, linux, config, review } from './helpers/native-godot-project.mjs';

const a = 'scripts/start.gd', b = 'tools/follow.gd';
const first = '\ufeff# cue\r\n😀cue Cue\r甲cue乙\ncue_more\r\nlast';
const second = 'var cue = "cue"\n';
const query = (options = {}) => ({ text: 'cue', matchCase: false, wholeWord: true, path: '', ...options });
const ticket = ({ editId, digest }) => ({ editId, digest });
const read = (f, file) => fs.readFile(path.join(f.folder, file), 'utf8');
const reject = (promise, errorCode) => assert.rejects(promise, { errorCode });
const index = (view, file) => view.project.files.findIndex(entry => entry.path === file);
const batch = view => ({ ...review(view), edits: [{ index: index(view, b), content: 'two' }, { index: index(view, a), content: 'one' }] });
const cli = (f, name, ...args) => previewCommand(['--project', f.project, '--command', name, ...args]);

async function open(t, options = {}, setup = async () => {}) {
  const f = await nativeProject(t);
  await f.write(a, first);
  await f.write(b, second);
  await setup(f);
  const previous = process.env.XDG_STATE_HOME;
  process.env.XDG_STATE_HOME = path.join(f.root, 'state');
  t.after(() => {
    if (previous === undefined) delete process.env.XDG_STATE_HOME;
    else process.env.XDG_STATE_HOME = previous;
  });
  const app = createGodotPreviewService({ project: f.project, ...options });
  t.after(() => app.close());
  return { app, view: await app.inspect(), f };
}

test('literal occurrences preserve code points, UTF-16 ranges, mixed separators, signatures and exact replacements', () => {
  const hits = [...literalMatches(first, query())];
  assert.deepEqual(hits.map(h => [h.text, h.line, h.column, h.offset]), [['cue', 1, 3, 2], ['cue', 2, 2, 2], ['Cue', 2, 6, 6]]);
  assert.equal(replaceMatches(first, [hits[1]], '$&\\'), first.replace('😀cue', () => '😀$&\\'));
  assert.equal(replaceMatches(first, hits, ''), '\ufeff# \r\n😀 \r甲cue乙\ncue_more\r\nlast');
  assert.throws(() => replaceMatches(first, [hits[1], hits[0]], 'x'));
  assert.throws(() => replaceMatches('bad', hits, 'x'));
  assert.equal([...literalMatches(first, query({ matchCase: true, wholeWord: false }))].length, 4);
  assert.equal([...literalMatches('aa aaa', query({ text: 'aa', wholeWord: false }))].length, 2);
  for (const text of ['.$*+?^{}()|[]\\', '月', '😀', 'a:b', 'ß']) {
    const hit = [...literalMatches('x'.repeat(70) + text + 'y'.repeat(100), query({ text, wholeWord: false }))][0];
    assert.equal(hit.text, text);
    assert.equal(hit.prefix, '…' + 'x'.repeat(60));
    assert.equal(hit.suffix, 'y'.repeat(80) + '…');
  }
});

test('in-file find agrees with project occurrences in display coordinates', () => {
  const raw = '\ufeff🌿 Cue CUE cue\r\n  second cue # 🎬\rΩω Kk\n[]\\[]\\ aaa';
  const display = displaySource(raw);
  assert.deepEqual(findSourceOffsets(display, 'cue'), [3, 7, 11, 24]);
  for (const text of ['cue', 'ω', 'K', '🎬', '[]\\', 'aa', 'missing']) {
    const hits = [...literalMatches(raw, { text })];
    assert.deepEqual(findSourceOffsets(display, text), hits.map(hit => displaySource(raw.slice(0, hit.start)).length));
  }
  assert.deepEqual(findSourceOffsets(display, ''), []);
  assert.deepEqual(findSourceOffsets(display, 'a\nb'), []);
});

test('removing adjacent occurrences cannot collapse a blank line or shift later matches', () => {
  const raw = '\ufeffA\rcuecue\nB\r\ncue';
  const hits = [...literalMatches(raw, query({ wholeWord: false }))];
  const changed = replaceMatches(raw, hits.slice(0, 2), '');
  assert.equal(changed, '\ufeffA\r\r\nB\r\ncue');
  assert.equal([...literalMatches(changed, query())][0].line, 4);
  assert.equal(replaceMatches(raw, hits.slice(0, 1), ''), '\ufeffA\rcue\nB\r\ncue');
});

test('review separates distant edits but keeps insertion and encoding changes in one range', () => {
  const diff = { line: 3, removed: 5, added: 5, before: 'a\nb\nc\nd\ne', after: 'A\nb\nC\nD\ne' };
  assert.deepEqual(changedRuns(diff), [
    { line: 3, removed: 1, added: 1, before: 'a', after: 'A' },
    { line: 5, removed: 2, added: 2, before: 'c\nd', after: 'C\nD' },
  ]);
  const runs = changedRuns(diff);
  assert.equal(firstExternalRun(runs, [{ line: 6, added: 1 }]), 1);
  assert.equal(firstExternalRun(runs, [{ line: 4, added: 2 }]), 1);
  assert.equal(firstExternalRun(runs, [{ line: 5, added: 0 }]), 1);
  assert.equal(firstExternalRun(runs), 0);
  for (const item of [{ ...diff, added: 8 }, { ...diff, before: 'a\rb\rc\rd\re' }]) {
    assert.deepEqual(changedRuns(item), [item]);
  }
});

test('tab state distinguishes cursor motion from changes to draft content and source identity', () => {
  const tabs = createDraftSet();
  const clean = { path: a, content: first, text: first };
  tabs.put(clean);
  const revision = tabs.revision;
  tabs.put({ ...clean, selection: [20, 30] });
  assert.equal(tabs.revision, revision);
  tabs.put({ path: b, content: second, text: 'changed' });
  assert.equal(tabs.changes()[0].path, b);
  assert.deepEqual(tabs.get(a).selection, [20, 30]);
  tabs.remove(a);
  assert.equal(tabs.entries().length, 1);
  tabs.clear();
  assert.deepEqual(tabs.changes(), []);
});

test('search overlays drafts and validates the exact selection without creating a ticket or publishing anything', linux, async t => {
  const { app, view, f } = await open(t, {}, async f => {
    await f.write('bad.cfg', Buffer.from([255]));
    await f.write('bad.gd', 'bad\0cue');
    await f.write('poster.png', 'cue');
  });
  const before = await f.fingerprint();
  const content = first.replace('# cue', '# new cue cue');
  const request = { ...review(view), query: query(), drafts: [{ index: index(view, a), content }] };
  const result = await app.search(request);
  assert.deepEqual([result.skipped, result.matched, result.truncated], [2, 2, false]);
  assert.equal(result.hits.length, 6);
  assert.deepEqual(result.hits.map(h => h.draft), [true, true, true, true, false, false]);
  assert.deepEqual((await app.search({ ...request, query: query({ path: 'TOOls/' }) })).hits.map(h => h.path), [b, b]);
  const selected = { ...request, digest: result.digest, selection: [5, 0, 3], replacement: '$1' };
  const answer = await app.replace(selected);
  assert.equal(answer.changed, 3);
  assert.equal(answer.edits[0].original, first);
  assert.equal(answer.edits[0].content, content.replace('cue', '$1').replace('Cue', '$1'));
  assert.equal(answer.edits[1].content, 'var cue = "$1"\n');
  assert.equal(app.status().lastEdit, null);
  await reject(app.replace({ ...selected, drafts: [] }), 'godot_search_expired');
  await reject(app.replace({ ...selected, selection: [7] }), 'godot_search_expired');
  await reject(app.replace({ ...selected, query: query({ wholeWord: false }) }), 'godot_search_expired');
  for (const patch of [{ selection: [] }, { selection: [0, 0] }, { selection: ['0'] }, { path: a }, { replacement: 'x\n' }]) {
    await reject(app.replace({ ...selected, ...patch }), 'godot_request_invalid');
  }
  for (const invalid of [{ text: '' }, { path: 0 }, { text: '\n' }, { text: '\udc00' }, { matchCase: 1 }, { extra: 0 }]) {
    await reject(app.search({ ...request, query: query(invalid) }), 'godot_request_invalid');
  }
  const abort = new AbortController();
  abort.abort();
  await assert.rejects(app.search(request, { signal: abort.signal }), { name: 'AbortError' });
  assert.equal(await f.fingerprint(), before);
  await app.inspect({ refresh: true });
  await reject(app.replace(selected), 'godot_review_changed');
});

test('search caps visible IDs, preserves omitted occurrences and rejects external writes including shadowed files', linux, async t => {
  const text = 'cue '.repeat(WORKSPACE_LIMITS.hits + 4);
  const { app, view, f } = await open(t, {}, f => f.write(a, text));
  const request = { ...review(view), query: query(), drafts: [] };
  const result = await app.search(request);
  assert.equal(result.truncated, true);
  assert.equal(result.hits.length, WORKSPACE_LIMITS.hits);
  const selection = result.hits.map(item => item.id);
  const replacement = { ...request, selection, digest: result.digest, replacement: '' };
  const answer = await app.replace(replacement);
  assert.equal(answer.edits[0].content, ' '.repeat(WORKSPACE_LIMITS.hits) + 'cue '.repeat(4));
  await reject(app.replace({ ...replacement, replacement: 'x'.repeat(4096) }), 'godot_project_limit');
  await f.write(a, 'outside');
  await reject(app.search({ ...request, drafts: [{ index: index(view, a), content: text }] }), 'godot_source_changed');
  await reject(app.replace(replacement), 'godot_source_changed');
});

test('review forecasts a coordinated UID edit, commits once and restores both originals through an ordinary review', linux, async t => {
  const old = 'uid://b1zzfz7aa4jg4', next = 'uid://new123';
  const { app, view, f } = await open(t, {}, f => f.write('project.godot', config(old)));
  const before = await f.fingerprint();
  const scene = await read(f, 'main.tscn');
  const edits = [{ index: index(view, 'project.godot'), content: config(next) },
    { index: index(view, 'main.tscn'), content: scene.replace(old, next) }];
  await reject(app.reviewEdit({ ...review(view), ...edits[0] }), 'godot_entry_missing');
  const plan = await app.reviewBatch({ ...review(view), edits });
  assert.equal(plan.mainScene, 'main.tscn');
  assert.equal(plan.files.length, 2);
  edits[0].content = 'not reviewed';
  plan.files[0].path = 'redirect';
  assert.equal(await f.fingerprint(), before);
  const saved = await app.applyEdit(ticket(plan));
  assert.equal(saved.lastEdit.status, 'saved');
  assert.deepEqual(saved.lastEdit.files.map(f => f.path), ['main.tscn', 'project.godot']);
  assert.equal(saved.snapshotId, plan.nextSnapshotId);
  assert.deepEqual(saved.project, (await app.inspect({ refresh: true })).project);
  assert.equal(await read(f, 'project.godot'), config(next));
  assert.equal((await app.editResult({ editId: plan.editId })).snapshotId, saved.snapshotId);
  await reject(app.applyEdit(ticket(plan)), 'godot_edit_expired');
  const restore = await Promise.all(saved.undo.files.map(async ({ index }) => {
    const old = await app.previousSource({ editId: plan.editId, snapshotId: saved.snapshotId, index });
    return { index, content: old.content };
  }));
  const reverted = await app.reviewBatch({ ...review(app.status()), edits: restore });
  assert.equal((await app.applyEdit(ticket(reverted))).snapshotId, view.snapshotId);
  assert.equal(await f.fingerprint(), before);
});

test('invalid, duplicate, oversized, linked, read-only or stale targets cannot publish a subset', linux, async t => {
  const { app, f, view } = await open(t, {}, async f => {
    for (let i = 0; i < 33; i++) await f.write('more/' + i + '.cfg', 'one');
  });
  const request = batch(view), draft = request.edits[0];
  for (const edits of [[], [{ ...draft, path: a }], [draft, draft]]) {
    await reject(app.reviewBatch({ ...request, edits }), 'godot_request_invalid');
  }
  await reject(app.reviewBatch({ ...request, edits: Array(33).fill(draft) }), 'godot_batch_limit');
  const content = 'a'.repeat(1048576);
  await reject(app.reviewBatch({ ...request, edits: Array.from({ length: 5 }, (_, i) =>
    ({ index: index(view, 'more/' + i + '.cfg'), content })) }), 'godot_batch_limit');
  await reject(app.reviewBatch({ ...request, edits: [draft, { index: index(view, a), content: first }] }), 'godot_edit_unchanged');
  const readOnly = createGodotPreviewService({ project: f.project, readOnly: true });
  t.after(() => readOnly.close());
  const ro = await readOnly.inspect();
  const search = { ...review(ro), query: query(), drafts: [] };
  const { digest } = await readOnly.search(search);
  await reject(readOnly.replace({ ...search, selection: [0], digest, replacement: 'x' }), 'godot_edit_forbidden');
  await reject(readOnly.reviewBatch(batch(ro)), 'godot_edit_forbidden');
  await reject(readOnly.inspectRecovery({}), 'godot_edit_forbidden');
  const plan = await app.reviewBatch(request);
  await fs.rename(path.join(f.folder, b), path.join(f.root, 'old'));
  await f.write(b, second);
  const before = await f.fingerprint();
  await reject(app.applyEdit(ticket(plan)), 'godot_source_changed');
  assert.equal(await f.fingerprint(), before);
  const checked = await app.reviewBatch(request);
  await f.write('new.cfg', 'outside');
  await reject(app.applyEdit(ticket(checked)), 'godot_source_changed');
  assert.equal(await read(f, a), first);
  assert.equal(await read(f, b), second);
  await fs.link(path.join(f.folder, b), path.join(f.root, 'alias'));
  await reject(app.reviewBatch(batch(await app.inspect({ refresh: true }))), 'godot_edit_forbidden');
});

test('second rename failure rolls back the first, preserves permissions, removes staging and permits a new review', linux, async t => {
  const { app, view, f } = await open(t);
  await fs.chmod(path.join(f.folder, a), 0o640);
  const original = await f.fingerprint();
  const plan = await app.reviewBatch(batch(view));
  const rename = fs.rename;
  let sawFirst = false;
  fs.rename = async (src, dest) => {
    if (dest.endsWith('/follow.gd')) {
      sawFirst = (await read(f, a)) === 'one';
      throw Object.assign(Error(), { code: 'EIO' });
    }
    return rename(src, dest);
  };
  try { await reject(app.applyEdit(ticket(plan)), 'godot_edit_failed'); }
  finally { fs.rename = rename; }
  assert.ok(sawFirst);
  assert.equal((await app.editResult({ editId: plan.editId })).lastEdit.status, 'failed');
  assert.equal(await f.fingerprint(), original);
  assert.equal((await fs.stat(path.join(f.folder, a))).mode & 0o777, 0o640);
  assert.deepEqual(await fs.readdir(path.join(f.root, 'state/io.viento.studio/godot-edits')), []);
  const next = await app.reviewBatch(batch(view));
  assert.equal((await app.applyEdit(ticket(next))).snapshotId, next.nextSnapshotId);
});

test('a competing host cannot inspect or publish a partial batch and close drains rollback', linux, async t => {
  const { app, view, f } = await open(t);
  const before = await f.fingerprint();
  const other = createGodotPreviewService({ project: f.project });
  t.after(() => other.close());
  const second = await other.inspect();
  const single = await other.reviewEdit({ ...review(second), index: index(second, b), content: 'competing' });
  const plan = await app.reviewBatch(batch(view));
  const rename = fs.rename, reached = Promise.withResolvers(), release = Promise.withResolvers();
  let once = true;
  fs.rename = async (src, dest) => {
    await rename(src, dest);
    if (once) { once = false; reached.resolve(); await release.promise; }
  };
  const saving = app.applyEdit(ticket(plan));
  let closing;
  try {
    await Promise.race([reached.promise, saving]);
    await reject(other.applyEdit(ticket(single)), 'godot_edit_busy');
    await reject(other.inspect({ refresh: true }), 'godot_recovery_required');
    closing = app.close();
  } finally {
    release.resolve();
    fs.rename = rename;
  }
  await assert.rejects(saving, { name: 'AbortError' });
  await closing;
  assert.equal((await other.inspect()).snapshotId, view.snapshotId);
  assert.equal(await f.fingerprint(), before);
});

function interrupt(f, after = 1) {
  const file = new URL('../lib/godot-preview-service.mjs', import.meta.url).href;
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', [
    'import fs from "node:fs/promises";',
    'import { createGodotPreviewService } from ' + JSON.stringify(file) + ';',
    'const app = createGodotPreviewService({ project: process.argv[1] });',
    'const { reviewId, snapshotId, project } = await app.inspect();',
    'const edits = project.files.flatMap((f,index) => f.path.endsWith(".gd") ? [{ index, content: "proposed" }] : []);',
    'const { editId, digest } = await app.reviewBatch({ reviewId, snapshotId, edits });',
    'const rename = fs.rename; let count = 0;',
    'fs.rename = async (...args) => { await rename(...args); if (++count === ' + after + ') process.exit(73); };',
    'await app.applyEdit({ editId, digest });',
  ].join('\n'), f.project], { timeout: 12000, encoding: 'utf8' });
  assert.equal(child.status, 73, child.stderr);
}

test('process exit midway through publication requires explicit recovery and the original bytes survive a second interruption', linux, async t => {
  const { app, f } = await open(t);
  const before = await f.fingerprint();
  interrupt(f, 2);
  await reject(app.inspect({ refresh: true }), 'godot_recovery_required');
  const state = await cli(f, 'inspect-recovery');
  assert.deepEqual(state.files, [{ path: a, restore: true }, { path: b, restore: true }]);
  assert.equal(await read(f, a), 'proposed');
  await reject(app.recoverBatch({ digest: 'sha256:' + '0'.repeat(64) }), 'godot_edit_expired');
  assert.equal(await read(f, a), 'proposed');
  const rename = fs.rename;
  fs.rename = async (...args) => { await rename(...args); throw Error('interrupted again'); };
  try { await reject(app.recoverBatch({ digest: state.digest }), 'godot_recovery_conflict'); }
  finally { fs.rename = rename; }
  const latest = await app.inspectRecovery({});
  assert.deepEqual(latest.files.map(file => file.restore), [true, false]);
  assert.equal((await cli(f, 'recover-batch', '--expected-edit', latest.digest)).recovered, true);
  assert.equal(await f.fingerprint(), before);
  await reject(app.recoverBatch({ digest: state.digest }), 'godot_edit_expired');
});

test('recovery checks every target first and never overwrites an outside edit', linux, async t => {
  const { app, f } = await open(t);
  interrupt(f);
  const state = await app.inspectRecovery({});
  assert.deepEqual(state.files.map(file => file.restore), [true, false]);
  await f.write(b, 'third party');
  const external = await f.fingerprint();
  await reject(app.recoverBatch({ digest: state.digest }), 'godot_recovery_conflict');
  assert.equal(await f.fingerprint(), external);
  assert.equal(await read(f, a), 'proposed');
  assert.equal(await read(f, b), 'third party');
  const receipt = await app.inspectRecovery({});
  assert.equal(receipt.files[1].blocked, true);
  assert.ok(receipt.files[1].backup.startsWith('tools/.viento-'));
  assert.equal(receipt.files[1].originalHash.length, 64);
  await f.write(b, second);
  const resolved = await app.inspectRecovery({});
  assert.equal(resolved.files[1].restore, false);
  await app.recoverBatch({ digest: resolved.digest });
  assert.equal(await read(f, b), second);
  assert.equal(await read(f, a), first);
});

test('CLI search, selected fixes and arbitrary manifests require review of the exact content and baseline', linux, async t => {
  const { f, view } = await open(t);
  const input = path.join(f.root, 'batch.json'), base = ['--expected-snapshot', view.snapshotId];
  const result = await cli(f, 'search', ...base, '--query', 'cue', '--whole-word', '--match-case', '--in-path', '.gd');
  assert.equal(result.hits.length, 4);
  const manifest = { query: result.query, digest: result.digest, selection: [0, 3], replacement: 'track' };
  await fs.writeFile(input, JSON.stringify(manifest));
  const args = [...base, '--input', input];
  const plan = await cli(f, 'review-batch', ...args);
  assert.deepEqual(plan.changes.map(item => item.path), [a, b]);
  assert.equal(plan.changes[0].after, '# track');
  await fs.writeFile(input, JSON.stringify({ ...manifest, selection: [0, 1] }));
  await reject(cli(f, 'apply-batch', ...args, '--expected-edit', plan.digest), 'godot_edit_expired');
  await fs.writeFile(input, JSON.stringify([{ path: '../other', content: 'bad' }]));
  await reject(cli(f, 'review-batch', ...args), 'godot_source_unavailable');
  await fs.writeFile(input, JSON.stringify([{ path: a, content: first.replace('cue', 'track') },
    { path: b, content: second.replace('"cue"', '"track"') }]));
  const direct = await cli(f, 'review-batch', ...args);
  assert.equal(direct.digest, plan.digest);
  const saved = await cli(f, 'apply-batch', ...args, '--expected-edit', plan.digest);
  assert.equal(saved.snapshotId, plan.nextSnapshotId);
  await reject(cli(f, 'apply-batch', ...args, '--expected-edit', plan.digest), 'godot_source_changed');
  assert.equal(await read(f, a), first.replace('cue', 'track'));
  assert.equal(await read(f, b), second.replace('"cue"', '"track"'));
});

test('closing an active search drains the bounded read window before releasing its owner', linux, async t => {
  const { view, app } = await open(t, {}, async f => {
    for (let i = 0; i < 10; i++) await f.write('bulk/' + i + '.gd', '# cue');
  });
  const reached = Promise.withResolvers(), ready = Promise.withResolvers();
  const openFile = fs.open;
  let count = 0, closed = 0, drained = false;
  fs.open = async (...args) => {
    const handle = await openFile(...args);
    if (!String(args[0]).includes('/bulk/')) return handle;
    const read = handle.read.bind(handle), close = handle.close.bind(handle);
    handle.read = async (...args) => {
      count++;
      if (count === 4) reached.resolve();
      await ready.promise;
      return read(...args);
    };
    handle.close = async () => { await close(); closed++; };
    return handle;
  };
  try {
    const search = app.search({ ...review(view), query: query(), drafts: [] });
    const rejected = assert.rejects(search, { name: 'AbortError' });
    await Promise.race([reached.promise, search]);
    const closing = app.close().then(() => { drained = true; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(drained, false);
    assert.equal(count, 4);
    ready.resolve();
    await Promise.all([closing, rejected]);
    assert.equal(count, 4);
    assert.equal(closed, 4);
  } finally { ready.resolve(); fs.open = openFile; }
});
