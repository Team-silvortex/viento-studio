import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { displaySource, sourceFromInput, sourceFormat, sourceReviewFormat, changeRegion, replaceSourceLine } from '../../engine/source-text.mjs';
import { createGodotPreviewService } from '../lib/godot-preview-service.mjs';
import { previewCommand } from '../godot-preview.mjs';
import { nativeProject, linux, validScript, brokenScript, config, review, simulatedEditor } from './helpers/native-godot-project.mjs';

const script = 'scripts/start.gd';
const ticket = ({ editId, digest }) => ({ editId, digest });
const fileIndex = (view, name = script) => view.project.files.findIndex(f => f.path === name);
const reject = (promise, errorCode) => assert.rejects(promise, { errorCode });
async function open(t, f, options) {
  const app = createGodotPreviewService({ project: f.project, ...options });
  t.after(() => app.close());
  return { app, view: await app.inspect() };
}
const draft = (view, content, file) => ({ ...review(view), index: fileIndex(view, file), content });
const read = (f, name = script) => fs.readFile(path.join(f.folder, name), 'utf8');

test('textarea edits and line proposals retain the UTF-8 signature, literal line endings and absent final newline', () => {
  for (const raw of ['\ufeff甲\r\n😀\r\n乙', '甲\n😀\n乙\n', '甲\r😀\r乙', '\ufeff甲\n😀\r\n乙\r尾']) {
    const display = displaySource(raw);
    assert.equal(sourceFromInput(raw, display), raw);
    assert.equal(sourceFromInput(raw, display.replace('😀', '雪')), raw.replace('😀', '雪'));
    assert.equal(replaceSourceLine(raw, 2, '😀', '雪'), raw.replace('😀', '雪'));
    assert.deepEqual(changeRegion(raw, raw.replace('😀', '雪')), { line: 2, removed: 1, added: 1, before: '😀', after: '雪' });
    assert.throws(() => replaceSourceLine(raw, 2, '', '雪'), { errorCode: 'workspace_source_changed' });
    assert.throws(() => replaceSourceLine(raw, 2, '😀', 'x\ny'), { errorCode: 'workspace_request_invalid' });
  }
  assert.equal(sourceFormat('a\r\nb\n').mixed, true);
  assert.equal(sourceFormat('a\r\nb\n').label, 'UTF-8 · CRLF / LF');
  assert.equal(sourceFormat('\ufeffa\rb').label, 'UTF-8 BOM · CR');
  assert.equal(sourceFromInput('a\r\nb\nc\rd', 'a\nnew\nb\nc\nd'), 'a\r\nnew\nb\nc\rd');
  assert.equal(sourceFromInput('a\r\nb\nc\rd', 'a\nc\nd'), 'a\r\nc\rd');
  assert.equal(replaceSourceLine('\ufeff\nx\n', 3, '', 'y'), '\ufeff\nx\ny');
  assert.throws(() => replaceSourceLine('a', 2, '', 'z'), { errorCode: 'workspace_source_changed' });
});

test('review identifies changed line endings even outside the visible text diff with identical format labels', () => {
  const disk = 'a\r\nsame\r\nb\nend', draft = 'A\r\nsame\nb\r\nend';
  assert.equal(changeRegion(disk, draft).removed, 1);
  const review = sourceReviewFormat(disk, draft);
  assert.equal(review.originalFormat, review.candidateFormat);
  assert.deepEqual(review.lineEndings, { count: 2, line: 2, before: 'CRLF', after: 'LF' });
  assert.deepEqual(sourceReviewFormat(disk, draft.replace('A', 'a')).lineEndings, review.lineEndings);
  assert.equal(sourceReviewFormat(disk, '\ufeff' + disk).lineEndings, undefined);
  assert.equal(sourceReviewFormat(disk, disk + '\r\nextra').lineEndings, undefined);
  assert.equal(sourceReviewFormat('no break', 'new\nrow').lineEndings, undefined);
  assert.deepEqual(sourceReviewFormat('a\rb\r', 'a\nb\n').lineEndings, { count: 2, line: 1, before: 'CR', after: 'LF' });
});

test('clearing a source row between CR and LF keeps two breaks in the textarea and line proposal', () => {
  const raw = '\ufeff甲\r🚉\n乙\r\n';
  const blank = '\ufeff甲\r\r\n乙\r\n';
  assert.equal(sourceFromInput(raw, '甲\n\n乙\n'), blank);
  assert.equal(replaceSourceLine(raw, 2, '🚉', ''), blank);
  assert.deepEqual(changeRegion(raw, blank), { line: 2, removed: 1, added: 1, before: '🚉', after: '' });
  for (const left of ['\r', '\n', '\r\n']) for (const right of ['\r', '\n', '\r\n']) {
    const source = 'A' + left + 'B' + right + 'C';
    for (const value of ['A\n\nC', 'A\n\n\nC', 'A\nC', 'A\n\nB\nC']) {
      assert.equal(displaySource(sourceFromInput(source, value)), value);
    }
    assert.equal(displaySource(replaceSourceLine(source, 2, 'B', '')), 'A\n\nC');
  }
});

test('a single paste moving an intact passage preserves the line endings of that passage', () => {
  const disk = '\ufeff先\n左\r\n同一行\r同一行\n右\r\n终';
  assert.equal(sourceFromInput(disk, '前\n先\n左\n同一行\n同一行\n右'), '\ufeff前\n先\n左\r\n同一行\r同一行\n右');
  assert.equal(sourceFromInput(disk, '左\n同一行\n同一行\n右\n终\n后'), '\ufeff左\r\n同一行\r同一行\n右\r\n终\n后');
  // An isolated repeated label cannot establish which original row moved.
  const repeat = '先\n甲\r\n乙\n甲\r尾';
  assert.equal(sourceFromInput(repeat, '前\n先改\n甲\n末尾\n终'), '前\n先改\r\n甲\n末尾\r终');
});

test('restoring whole rows between unique neighbors repairs their line endings without losing another edit', () => {
  for (const middle of ['乙\n', '乙\r', '乙\n第二行\r']) {
    const disk = '\ufeff甲\r\n' + middle + '丙\r\n尾';
    const edited = sourceFromInput(disk, displaySource(disk).replace('尾', '尾改'), disk);
    const removed = sourceFromInput(edited, '甲\n丙\n尾改', disk);
    assert.equal(removed, '\ufeff甲\r\n丙\r\n尾改');
    assert.equal(sourceFromInput(removed, displaySource(edited), disk), edited);
  }
  const mixed = '甲\r\n乙\n丙\r\n尾\r完';
  const removed = '甲\r\n丙\r\n尾改\r完';
  assert.equal(sourceFromInput(removed, '甲\n乙\n丙\n尾改\n完', mixed), mixed.replace('尾', '尾改'));
  assert.equal(sourceFromInput(removed, '甲\n新行\n丙\n尾改\n完', mixed), '甲\r\n新行\r\n丙\r\n尾改\r完');
  // Similar lines alone do not identify the deleted passage.
  assert.equal(sourceFromInput('甲\r\n丙\r\n甲', '甲\n乙\n丙\n甲', '甲\r\n乙\n丙\r\n甲'), '甲\r\n乙\r\n丙\r\n甲');
});

test('restoring whole rows can follow a passage shifted by a separate edit', () => {
  const original = '\ufeff头\r\n左\r\n乙\n丁\r右\r\n尾';
  for (const editedText of ['前言\n头\n左\n乙\n丁\n右\n尾', '左\n乙\n丁\n右\n尾', '头\n左\n乙\n丁\n右']) {
    const edited = sourceFromInput(original, editedText, original);
    const removed = sourceFromInput(edited, editedText.replace('乙\n丁\n', ''), original);
    assert.equal(sourceFromInput(removed, editedText, original), edited);
  }
  // Only the exact text and its two unique neighbors are evidence.
  const current = '前言\r\n头\r\n左\r\n右\r\n尾';
  const attempted = '前言\n头\n左\n乙\n丁\n右\n尾';
  for (const disk of ['左\r\n乙\n丁\r间隔\n右', '左\r\n乙\n丁\r右\n左', '新左\r\n乙\n丁\r右', '左\r\n新乙\n丁\r右']) {
    assert.equal(sourceFromInput(current, attempted, disk), attempted.replaceAll('\n', '\r\n'));
  }
});

test('refilling an empty source row restores only an LF protected by a matching disk baseline', () => {
  const original = '\ufeff甲\r🚉\n乙\r\n';
  const blank = sourceFromInput(original, '甲\n\n乙\n');
  const typed = '甲\n回\n乙\n';
  assert.equal(sourceFromInput(blank, typed, original), original.replace('🚉', '回'));
  assert.equal(sourceFromInput(blank, typed, blank), '\ufeff甲\r回\r\n乙\r\n');
  assert.equal(sourceFromInput(blank, typed, '甲\r🚉\n乙\n'), '\ufeff甲\r回\r\n乙\r\n');
  assert.equal(sourceFromInput(blank, typed, '甲\r🚉\n乙'), '\ufeff甲\r回\r\n乙\r\n');
  const genuine = '甲\r\r\n乙\r\n';
  assert.equal(sourceFromInput(genuine, typed, '甲\r原文\r\n乙\r\n'), '甲\r回\r\n乙\r\n');
});

test('review is write-free, applies exactly once, invalidates old tasks and restores the previous bytes only by review', linux, async t => {
  const f = await nativeProject(t);
  const raw = '\ufeff' + brokenScript.trimEnd().replaceAll('\n', '\r\n');
  await f.write(script, raw);
  const location = path.join(f.folder, script);
  await fs.chmod(location, 0o640);
  const first = await f.fingerprint();
  const { app, view } = await open(t, f, { executable: await simulatedEditor(f, 'parse') });
  const task = app.run(review(view)).job;
  await app.wait(task.jobId);
  const current = await app.inspect();
  assert.equal(current.job.diagnostics[0].line, 3);
  const content = replaceSourceLine(raw, 3, '    var broken =', '    print("月")');
  const request = draft(current, content);
  const receipt = await app.reviewEdit(request);
  assert.equal(await f.fingerprint(), first);
  assert.equal(receipt.line, 3);
  assert.equal(receipt.path, script);
  request.content = 'changed outside review';
  await reject(app.applyEdit({ ...ticket(receipt), path: script }), 'godot_request_invalid');
  await reject(app.applyEdit({ ...ticket(receipt), digest: 'other' }), 'godot_edit_expired');
  const committed = await app.applyEdit(ticket(receipt));
  assert.equal(committed.lastEdit.status, 'saved');
  assert.equal(committed.snapshotId, receipt.nextSnapshotId);
  assert.equal(committed.job, null);
  assert.equal(await read(f), content);
  assert.equal((await fs.stat(location)).mode & 0o777, 0o640);
  assert.equal((await app.editResult({ editId: receipt.editId })).snapshotId, committed.snapshotId);
  await reject(app.applyEdit(ticket(receipt)), 'godot_edit_expired');
  await reject(app.source({ snapshotId: current.snapshotId, index: request.index }), 'godot_review_changed');
  assert.throws(() => app.run(review(current)), { errorCode: 'godot_review_changed' });
  const refreshed = await app.inspect({ refresh: true });
  assert.deepEqual(refreshed.project, committed.project);
  const restore = await app.previousSource({ editId: receipt.editId, index: request.index, snapshotId: refreshed.snapshotId });
  assert.equal(restore.content, raw);
  assert.equal(await read(f), content);
  const revert = await app.reviewEdit(draft(refreshed, restore.content));
  assert.equal((await app.applyEdit(ticket(revert))).snapshotId, current.snapshotId);
  assert.equal(await f.fingerprint(), first);
});

test('predicted config and scene UID changes require a resolvable entry, then match the next full index', linux, async t => {
  const f = await nativeProject(t);
  await f.write('project.godot', config('uid://b1zzfz7aa4jg4'));
  const start = await f.fingerprint();
  const { app, view } = await open(t, f);
  await reject(app.reviewEdit(draft(view, config('res://gone.tscn'), 'project.godot')), 'godot_entry_missing');
  await reject(app.reviewEdit(draft(view, '[gd_scene]\n', 'main.tscn')), 'godot_entry_missing');
  await reject(app.reviewEdit(draft(view, 'not godot', 'project.godot')), 'godot_project_format');
  assert.equal(await f.fingerprint(), start);
  const next = await app.reviewEdit(draft(view, config().replace('Station', '駅'), 'project.godot'));
  assert.equal(next.name, 'Twilight 駅');
  const outcome = await app.applyEdit(ticket(next));
  assert.deepEqual(outcome.project, (await app.inspect({ refresh: true })).project);
});

test('read-only, invalid text, extra request keys, binary files, links and non-writable files fail before publication', linux, async t => {
  const f = await nativeProject(t);
  await f.write('icon.png', Buffer.from([7, 4]));
  const disabled = await open(t, f, { readOnly: true });
  await reject(disabled.app.reviewEdit(draft(disabled.view, brokenScript)), 'godot_edit_forbidden');
  assert.equal(disabled.view.canEdit, false);
  const { app, view } = await open(t, f);
  await reject(app.reviewEdit(draft(view, 'text', 'icon.png')), 'godot_edit_forbidden');
  await reject(app.reviewEdit({ ...draft(view, 'text'), path: '../a' }), 'godot_request_invalid');
  await reject(app.reviewEdit(draft(view, validScript)), 'godot_edit_unchanged');
  for (const content of ['x\0', '\udc00', '\ud800', null, 12]) {
    await reject(app.reviewEdit(draft(view, content)), 'godot_source_encoding');
  }
  await reject(app.reviewEdit(draft(view, '新'.repeat(350000))), 'godot_project_limit');
  await fs.chmod(path.join(f.folder, script), 0o400);
  await reject(app.reviewEdit(draft(view, brokenScript)), 'godot_edit_forbidden');
  await fs.chmod(path.join(f.folder, script), 0o600);
  await fs.link(path.join(f.folder, script), path.join(f.root, 'alias'));
  await reject(app.reviewEdit(draft(view, brokenScript)), 'godot_edit_forbidden');
  assert.equal(await read(f), validScript);
});

test('reset, replacement review, new job and another file changing revoke saved author intent', linux, async t => {
  const f = await nativeProject(t);
  const { app, view } = await open(t, f, { executable: '/test', execute: async () => {} });
  const first = await app.reviewEdit(draft(view, brokenScript));
  const second = await app.reviewEdit(draft(view, 'second'));
  await reject(app.applyEdit(ticket(first)), 'godot_edit_expired');
  const refreshed = await app.inspect({ refresh: true });
  await reject(app.applyEdit(ticket(second)), 'godot_edit_expired');
  const before = await app.reviewEdit(draft(refreshed, 'third'));
  const job = app.run(review(refreshed)).job;
  await reject(app.reviewEdit(draft(refreshed, 'while live')), 'godot_busy');
  await app.wait(job.jobId);
  await reject(app.applyEdit(ticket(before)), 'godot_edit_expired');
  const final = await app.reviewEdit(draft(await app.inspect(), 'fourth'));
  await f.write('new.cfg', 'foreign');
  const changed = await f.fingerprint();
  await reject(app.applyEdit(ticket(final)), 'godot_source_changed');
  await reject(app.applyEdit(ticket(final)), 'godot_edit_expired');
  assert.equal((await app.editResult({ editId: final.editId })).lastEdit.status, 'failed');
  assert.equal(await f.fingerprint(), changed);
});

test('a same-byte inode replacement, external modification or late link cannot redirect a reviewed write', linux, async t => {
  for (const kind of ['same', 'other', 'symlink', 'directory']) {
    const f = await nativeProject(t);
    const { app, view } = await open(t, f);
    const plan = await app.reviewEdit(draft(view, brokenScript));
    const file = path.join(f.folder, script);
    const outside = path.join(f.root, 'elsewhere');
    if (kind === 'directory') {
      await fs.rename(path.dirname(file), outside);
      await fs.symlink(outside, path.dirname(file));
    } else {
      await fs.rename(file, outside);
      if (kind === 'symlink') await fs.symlink(outside, file);
      else await f.write(script, kind === 'same' ? validScript : validScript.replace('READY', 'OTHER'));
    }
    await reject(app.applyEdit(ticket(plan)), 'godot_source_changed');
    assert.equal(await fs.readFile(kind === 'directory' ? path.join(outside, 'start.gd') : outside, 'utf8'), validScript);
    assert.equal(await read(f), kind === 'other' ? validScript.replace('READY', 'OTHER') : validScript);
  }
});

// Hold the real kernel lock and staged file while changing other owners.
async function stageGate(t) {
  const reached = Promise.withResolvers(), release = Promise.withResolvers();
  const original = fs.open;
  fs.open = async (...args) => {
    const file = await original(...args);
    if (String(args[0]).includes('/.viento-') && args[1] === 'wx+') {
      const sync = file.sync.bind(file);
      file.sync = async () => { await sync(); reached.resolve(); await release.promise; };
    }
    return file;
  };
  t.after(() => { fs.open = original; release.resolve(); });
  return { reached: reached.promise, release: release.resolve };
}

test('another host cannot publish while a save drains, a lost reply is queryable, and the lock is released', linux, async t => {
  const f = await nativeProject(t);
  const a = await open(t, f), b = await open(t, f);
  const one = await a.app.reviewEdit(draft(a.view, 'one')), two = await b.app.reviewEdit(draft(b.view, 'two'));
  const gate = await stageGate(t);
  const pending = a.app.applyEdit(ticket(one));
  await gate.reached;
  try {
    assert.equal(a.app.status().lastEdit.status, 'saving');
    await reject(b.app.applyEdit(ticket(two)), 'godot_edit_busy');
    await reject(a.app.inspect({ refresh: true }), 'godot_busy');
    await reject(a.app.applyEdit(ticket(one)), 'godot_busy');
    assert.equal(await read(f), validScript);
  } finally { gate.release(); }
  const reconcile = a.app.editResult({ editId: one.editId });
  assert.deepEqual(await reconcile, await pending);
  const retry = await b.app.reviewEdit(draft(await b.app.inspect({ refresh: true }), 'two'));
  assert.equal((await b.app.applyEdit(ticket(retry))).lastEdit.status, 'saved');
  assert.equal(await read(f), 'two');
});

test('a changed staged file fails without publishing or leaving temporary content', linux, async t => {
  const f = await nativeProject(t);
  const original = await f.fingerprint();
  const { app, view } = await open(t, f);
  const plan = await app.reviewEdit(draft(view, 'fixed'));
  const gate = await stageGate(t);
  const result = reject(app.applyEdit(ticket(plan)), 'godot_source_changed');
  await gate.reached;
  try {
    const folder = path.join(f.folder, 'scripts');
    const entry = (await fs.readdir(folder)).find(name => name.startsWith('.viento-'));
    await fs.writeFile(path.join(folder, entry), 'other');
  } finally { gate.release(); }
  await result;
  assert.equal(await f.fingerprint(), original);
});

test('closing mid-stage drains its private file without replacing the original', linux, async t => {
  const f = await nativeProject(t);
  const original = await f.fingerprint();
  const { app, view } = await open(t, f);
  const plan = await app.reviewEdit(draft(view, brokenScript));
  const gate = await stageGate(t);
  const pending = app.applyEdit(ticket(plan));
  await gate.reached;
  const closing = app.close();
  let closed = false;
  closing.then(() => { closed = true; });
  await new Promise(resolve => setImmediate(resolve));
  gate.release();
  assert.equal(closed, false);
  await assert.rejects(pending, { name: 'AbortError' });
  await closing;
  assert.equal(await f.fingerprint(), original);
});

test('a failed rename leaves the source intact, and a failed directory sync reports the committed save', linux, async t => {
  const f = await nativeProject(t);
  const original = await f.fingerprint();
  const { app, view } = await open(t, f);
  const first = await app.reviewEdit(draft(view, brokenScript));
  const rename = fs.rename, openFile = fs.open;
  try {
    fs.rename = async () => { throw Object.assign(Error('temporary failure'), { code: 'EIO' }); };
    await reject(app.applyEdit(ticket(first)), 'godot_edit_failed');
  } finally { fs.rename = rename; }
  assert.equal(await f.fingerprint(), original);
  assert.equal((await app.editResult({ editId: first.editId })).lastEdit.status, 'failed');
  await reject(app.applyEdit(ticket(first)), 'godot_edit_expired');
  const next = await app.reviewEdit(draft(view, brokenScript));
  try {
    fs.open = async (...args) => {
      const file = await openFile(...args);
      if (args[0] === path.join(f.folder, 'scripts')) file.sync = async () => { throw Error('directory flush failed'); };
      return file;
    };
    const committed = await app.applyEdit(ticket(next));
    assert.equal(committed.lastEdit.status, 'saved');
    assert.equal(committed.lastEdit.warning, 'godot_edit_durability');
    assert.equal(committed.job, null);
    assert.equal(committed.snapshotId, next.nextSnapshotId);
  } finally { fs.open = openFile; }
  assert.equal(await read(f), brokenScript);
  await reject(app.applyEdit(ticket(next)), 'godot_edit_expired');
  assert.equal((await app.editResult({ editId: next.editId })).lastEdit.warning, 'godot_edit_durability');
});

test('CLI publishes only the exact reviewed input, with a new snapshot for a separate run', linux, async t => {
  const f = await nativeProject(t);
  const first = await f.fingerprint();
  async function cmd(command, ...args) { return previewCommand(['--command', command, '--project', f.project, ...args]); }
  const base = await cmd('inspect'), input = path.join(f.root, 'patch.txt');
  await fs.writeFile(input, brokenScript);
  const fields = ['--expected-snapshot', base.snapshotId, '--file', script, '--input', input];
  const plan = await cmd('review-edit', ...fields);
  assert.equal(plan.changes.line, 3);
  assert.equal(plan.originalFormat, 'UTF-8 · LF');
  const formatted = '\ufeff' + validScript.replaceAll('\n', '\r\n');
  await fs.writeFile(input, formatted);
  const format = await cmd('review-edit', ...fields);
  assert.equal(format.candidateFormat, 'UTF-8 BOM · CRLF');
  assert.deepEqual(format.lineEndings, { count: 4, line: 1, before: 'LF', after: 'CRLF' });
  assert.equal(format.changes.after, formatted);
  assert.equal(format.changes.before, validScript);
  assert.equal(await f.fingerprint(), first);
  await fs.writeFile(input, 'different');
  await reject(cmd('apply-edit', ...fields, '--expected-edit', plan.digest), 'godot_edit_expired');
  await fs.writeFile(input, brokenScript);
  const saved = await cmd('apply-edit', ...fields, '--expected-edit', plan.digest);
  assert.equal(saved.snapshotId, (await cmd('inspect')).snapshotId);
  await reject(cmd('apply-edit', ...fields, '--expected-edit', plan.digest), 'godot_source_changed');
  assert.equal(await read(f), brokenScript);
});
