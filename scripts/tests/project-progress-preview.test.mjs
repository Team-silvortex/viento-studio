import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { createProjectProgressPreview } from '../lib/project-progress-preview.mjs';
import { createProjectTaskReader } from '../lib/project-task-reader.mjs';
import { gameProgressSnapshot } from '../../engine/game-progress.mjs';
import { parsePreviewProfile, capturePreviewReviewRequest, capturePreviewProgressRun,
  createPreviewReview, validatePreviewReview } from '../../engine/project-progress-preview.mjs';
import { createPreviewProgressState, observePreviewProgress, capturePreviewProgressTask,
  validatePreviewProgressTask } from '../../engine/project-progress-task.mjs';

const id = n => '90000000-0000-4000-8000-' + String(n).padStart(12, '0');
const revision = char => 'sha256:' + char.repeat(64);
const profile = { format: 'viento-game-progress-profile', schemaVersion: 1, gameId: id(1), assemblyId: id(2),
  slotId: 'preview-one', contentVersion: 1, keys: ['checkpoint', 'score'] };
const request = { action: 'progress-review', profile, buildId: id(3), expectedSnapshotId: revision('a') };
const launch = (value, buildId = id(3)) => ({ action: 'run', buildId, mode: 'progress', progressReviewId: value.reviewId });
const stale = { errorCode: 'game_progress_review_stale' };

async function fixture(t, { enabled = true, capabilities = ['project.progress-port'], verify = async () => {} } = {}) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-preview-review-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'author'), cacheRoot = path.join(base, 'builds'), previewRoot = path.join(base, 'preview');
  await fs.mkdir(root);
  const entry = { id: id(3), sceneId: profile.assemblyId, targetKind: 'project', progressGameId: profile.gameId, snapshotId: revision('a') };
  const selection = { entry, idle: true };
  const dependencies = { enabled, root, cacheRoot, previewRoot, descriptor: { id: 'org.viento.godot4', capabilities },
    artifacts: { runnable: buildId => buildId === entry.id ? entry : null, isSelected: value => selection.entry === value, verify },
    isIdle: () => selection.idle };
  return { entry, selection, dependencies, previewRoot, preview: createProjectProgressPreview(dependencies),
    store: createGameProgressStore({ profile, dataRoot: previewRoot }) };
}

test('the profile, review and launch are separate exact contracts with no storage fields or executable properties', () => {
  const text = JSON.stringify(profile);
  assert.deepEqual(parsePreviewProfile(text), profile);
  for (const value of [text.replace('{', '{"slotId":"double",'), ' '.repeat(65536) + text,
    JSON.stringify({ ...profile, path: '/tmp/slot' }), JSON.stringify({ ...profile, keys: ['score','score'] })]) {
    assert.throws(() => parsePreviewProfile(value));
  }
  const changed = structuredClone(request), accepted = capturePreviewReviewRequest(changed);
  changed.profile.keys.length = 0;
  assert.deepEqual(accepted, request);
  assert.ok(Object.isFrozen(accepted.profile.keys));
  let ran = false;
  assert.throws(() => capturePreviewReviewRequest({ ...request, get profile() { ran = true; } }));
  assert.equal(ran, false);
  const run = launch({ reviewId: id(5) });
  assert.deepEqual(capturePreviewProgressRun(run), run);
  for (const extra of [{ mode: 'headless' }, { controlProgram: {} }, { dataRoot: '/' }, { profile },
    { progressReviewId: null }, { action: 'build' }, { expectedRevision: null }]) {
    assert.throws(() => capturePreviewProgressRun({ ...run, ...extra }));
  }
});

test('one reviewed empty slot grants one run, no read side effects, no grant fields in the command', async t => {
  const f = await fixture(t);
  const value = await f.preview.review(request);
  assert.equal(value.status, 'missing');
  assert.deepEqual(value.profile, profile);
  assert.ok(Object.isFrozen(value));
  assert.doesNotMatch(JSON.stringify(value), /dataRoot|progress\.json|\/tmp\/|entries/);
  await assert.rejects(fs.stat(f.previewRoot), { code: 'ENOENT' });
  assert.throws(() => f.preview.claim(launch(value, id(9)), f.entry), stale);
  assert.throws(() => f.preview.claim(launch({ reviewId: id(8) }), f.entry), stale);
  const grant = f.preview.claim(launch(value), f.entry);
  assert.deepEqual(grant.configuration, { profile, dataRoot: f.previewRoot, expectedRevision: null });
  assert.throws(() => f.preview.claim(launch(value), f.entry), stale);
  const next = await f.preview.review(request);
  f.preview.invalidate();
  assert.throws(() => f.preview.claim(launch(next), f.entry), stale);
});

test('a ready selection shows a count and pins the actual revision without returning player values', async t => {
  const f = await fixture(t);
  const proposal = await f.store.reviewSave({ expectedRevision: null, commitId: id(7),
    entries: [{ key: 'score', value: 'secret-score' }] });
  const result = await f.store.applySave({ proposal });
  const value = await f.preview.review(request);
  assert.equal(value.revision, result.snapshot.revision);
  assert.equal(value.keyCount, 1);
  assert.equal(value.generation, 1);
  assert.doesNotMatch(JSON.stringify(value), /secret-score|entries/);
  assert.equal(f.preview.claim(launch(value), f.entry).configuration.expectedRevision, result.snapshot.revision);
  const other = await f.preview.review({ ...request, profile: { ...profile, contentVersion: 2 } });
  assert.equal(other.status, 'incompatible');
  assert.equal(other.reviewId, null);
  assert.equal(other.revision, null);
  assert.throws(() => f.preview.claim(launch(other), f.entry), stale);
  assert.deepEqual(await f.store.read(), result.snapshot);
});

test('blocked states never confer approval and cannot masquerade as an empty or ready slot', () => {
  for (const status of ['busy', 'foreign', 'corrupt', 'interrupted', 'incompatible']) {
    const blocked = createPreviewReview(request, gameProgressSnapshot(profile, status), id(7));
    assert.equal(blocked.reviewId, null);
    for (const extra of [{ reviewId: id(7) }, { generation: 1 }, { keyCount: 0 }, { revision: revision('a') }, { entries: [] },
      { status: 'ready' }, { status: 'missing' }]) assert.throws(() => validatePreviewReview({ ...blocked, ...extra }));
  }
  assert.throws(() => createPreviewReview(request, gameProgressSnapshot({ ...profile, slotId: 'other' }, 'missing'), id(6)));
});

test('disabled hosts, missing capabilities, wrong game, assembly, snapshot and stale selections stop before reads', async t => {
  for (const options of [{ enabled: false }, { capabilities: [] }]) {
    const f = await fixture(t, options);
    assert.equal(f.preview.available, false);
    await assert.rejects(f.preview.review(request), { errorCode: 'game_progress_preview_unavailable' });
  }
  const f = await fixture(t);
  for (const key of ['gameId', 'assemblyId']) await assert.rejects(f.preview.review({
    ...request, profile: { ...profile, [key]: id(8) } }), { errorCode: 'game_progress_runtime_identity' });
  await assert.rejects(f.preview.review({ ...request, expectedSnapshotId: revision('b') }), stale);
  await assert.rejects(f.preview.review({ ...request, buildId: id(8) }), stale);
  f.selection.idle = false;
  await assert.rejects(f.preview.review(request), { errorCode: 'build_busy' });
  f.selection.idle = true;
  const value = await f.preview.review(request);
  f.selection.entry = { ...f.entry };
  assert.throws(() => f.preview.claim(launch(value), f.entry), stale);
  await assert.rejects(f.preview.review(request), stale);
  await assert.rejects(fs.stat(f.previewRoot), { code: 'ENOENT' });
});

test('replacing a pending review or closing while verification is delayed cannot resurrect its approval', async t => {
  let gate = Promise.withResolvers();
  let calls = 0;
  const f = await fixture(t, { verify: async () => { if (++calls % 2) await gate.promise; } });
  const late = f.preview.review(request);
  const current = await f.preview.review(request);
  gate.resolve();
  await assert.rejects(late, stale);
  assert.ok(f.preview.claim(launch(current), f.entry));
  gate = Promise.withResolvers();
  const closing = f.preview.review(request);
  f.preview.invalidate();
  gate.resolve();
  await assert.rejects(closing, stale);
  assert.throws(() => f.preview.claim(launch(current), f.entry), stale);
});

test('playtest slots stay outside author roots, bound assets, build caches and symlinks', async t => {
  const f = await fixture(t);
  const { root, cacheRoot } = f.dependencies;
  const assets = path.join(path.dirname(root), 'external-assets');
  await fs.mkdir(path.join(root, '.viento'));
  await fs.writeFile(path.join(root, '.viento/local.json'), JSON.stringify({ version: 1, assetStores: { main: assets } }));
  await fs.symlink(root, f.previewRoot, 'dir');
  for (const previewRoot of [root, cacheRoot, assets, f.previewRoot]) {
    await assert.rejects(createProjectProgressPreview({ ...f.dependencies, previewRoot }).review(request),
      { errorCode: 'game_progress_runtime_location', statusCode: 403 });
  }
  assert.deepEqual(await fs.readdir(root), ['.viento']);
});

test('the task reader distinguishes unstarted, committed, rejected and unknown outcomes across cancellation', () => {
  const review = createPreviewReview(request, gameProgressSnapshot(profile, 'missing'), id(6));
  const job = { id: id(9), mode: 'progress', kind: 'run', status: 'running', targetId: profile.assemblyId,
    backendId: 'org.viento.godot4', buildId: review.buildId, snapshotId: review.snapshotId, progressPreview: createPreviewProgressState(review) };
  const read = createProjectTaskReader({ readProgress: jobId => { assert.equal(jobId, job.id); return capturePreviewProgressTask(job); } });
  const query = () => read({ type: 'progress', jobId: job.id });
  assert.equal(query().opened, false);
  assert.equal(capturePreviewProgressTask({ ...job, mode: 'window' }), null);
  job.progressPreview = observePreviewProgress(job.progressPreview, [
    { requestId: 9, status: 'saved', revision: revision('b') }, { requestId: 1, status: 'saved', revision: revision('c') },
    { requestId: 5, status: 'rejected' }, { requestId: 2, status: 'unknown' }]);
  job.status = 'cancelled';
  const result = query();
  assert.equal(result.status, 'cancelled');
  assert.equal(result.opened, true);
  assert.equal(result.saved, 2);
  assert.equal(result.rejected, 1);
  assert.equal(result.unknown, 1);
  assert.equal(result.lastSavedRevision, revision('c'));
  for (const extra of [{ opened: false }, { saved: 0 }, { saved: 64 }, { unknown: 2 }, { initialGeneration: 1 },
    { lastSavedRevision: null }, { entries: [] }, { path: '/' }, { status: 'done' }]) {
    assert.throws(() => validatePreviewProgressTask({ ...result, ...extra }));
  }
  assert.throws(() => capturePreviewProgressTask({ ...job, targetId: id(7) }));
  assert.throws(() => observePreviewProgress(job.progressPreview, [{ requestId: 1, status: 'unknown' }, { requestId: 1, status: 'rejected' }]));
});
