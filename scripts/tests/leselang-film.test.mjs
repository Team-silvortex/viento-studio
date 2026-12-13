import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { LESELANG_FILM_OPERATIONS, LESELANG_OPERATIONS, captureLeselangRun } from '../../engine/leselang-control.mjs';
import { describeLeselangFilmControl } from '../../engine/leselang-control-manifest.mjs';
import { newFilmEpisode, newFilmShot, newFilmCue, moveFilmShot, readFilmEpisode } from '../../engine/film-episode.mjs';
import { prepareFilmHandoff } from '../../engine/film-handoff.mjs';
import { createFilmCut, editFilmCut, filmCutTimeline, nextFilmCut } from '../../engine/film-timeline.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const native = { skip: !worker || !path.isAbsolute(worker) ? 'Set VIENTO_LESELANG_TEST_WORKER for the native Rust VM.' : false };
const scope = 'film', id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', sceneId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const revision = 'sha256:' + 'a'.repeat(64), worldId = 'world:film';
const digest = text => 'sha256:' + createHash('sha256').update(text).digest('hex');
const episode = () => ({ ...newFilmEpisode(), title: '两扇门', budgetMs: 5000,
  shots: ['A', 'B'].map(key => ({ ...newFilmShot(key), sceneId, action: 'Point ' + key, result: 'The arrow turns' })),
  cues: [{ ...newFilmCue('fx'), kind: 'foley', shotId: 'A', note: 'click' }] });
const text = value => '\uFEFF' + JSON.stringify(value, null, 2).replaceAll('\n', '\r\n').replace('两扇门', '\\u4e24扇门') + '\r\n';
const diagnostic = code => error => error.errorCode === code || error.payload?.diagnostics?.some(item => item.code === code);
function request(operation, args = {}, offset = 0) {
  const keys = Object.keys(args).filter(key => typeof args[key] === 'string');
  const call = Object.entries(args).map(([key, value]) => key + ': ' + (typeof value === 'string' ? key : value));
  if (operation.endsWith('.page') || operation.endsWith('.diagnostics')) call.push('offset: ' + offset);
  const source = 'fn main(' + keys.map(k => k + ': string').join(', ') + ') = studio.film.' + operation + '(' + call.join(', ') + ')';
  return { scope, source, arguments: Object.fromEntries(keys.map(key => [key, args[key]])), expectedWorldId: worldId, expectedRevision: revision };
}
const selected = { episode_object_id: id }, shot = { ...selected, shot_id: 'A' };
const move = request('shot.move', { ...shot, direction: 'down' });

function fixture(t, options = {}) {
  const content = text(options.episode || episode()), sourceRevision = digest(content);
  const view = { worldId, revision, objects: [{ id, typeRef: 'io.viento.document/episode', documentRefs: [{ sourceRevision }] }] };
  const directory = { worldId, revision, assets: [], documents: [{ id, type: 'episode', revision: sourceRevision },
    { id: sceneId, type: 'scene', revision }] };
  const grants = [], reads = []; let snapshots = 0;
  const service = createLeselangService({
    queryWorld: async () => ++snapshots > 1 && options.changed ? { ...view, revision: digest('changed') } : view,
    executeWorldCommand: () => assert.fail('No author command is available.'), canPropose: () => assert.fail('No proposal scope.'),
    filmEpisode: options.noPort ? undefined : async ({ episodeObjectId }, { signal }) => {
      reads.push(episodeObjectId); signal.throwIfAborted();
      const raw = structuredClone(episodeObjectId ? { ...directory, content, sourceRevision } : directory);
      options.change?.(raw); return raw;
    },
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }),
      createHost: options_ => createNodeOperationHost({ ...options_, grants: () => {
        const current = options_.grants(); grants.push(current); return options.deny ? [] : current;
      } }) }),
  });
  t.after(() => service.dispose());
  async function run(input) {
    const result = await service.run(input);
    assert.equal(result.scope, scope); assert.equal(result.status, 'verified');
    assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
    return result.report.result.value;
  }
  return { service, run, reads, grants, content };
}

test('film keeps a separate World read catalog and rejects proposal flags and missing revision fences', () => {
  assert.equal(LESELANG_OPERATIONS.length, 32);
  assert.equal(LESELANG_FILM_OPERATIONS.length, 18);
  assert.ok(LESELANG_FILM_OPERATIONS.every(row => row.capability === 'studio.world.read'));
  const unavailable = describeLeselangFilmControl({ runtimeAvailable: true });
  assert.ok(unavailable.operations.every(row => !row.available && row.unavailableReasons[0] === 'film_episode_unavailable'));
  assert.equal(unavailable.operations.filter(row => row.effect === 'pure').length, 6);
  assert.equal(captureLeselangRun(move).scope, scope);
  for (const extra of [{ allowProposals: false }, { allowProposals: true }, { expectedRevision: '' }, { expectedWorldId: '' }]) {
    assert.throws(() => captureLeselangRun({ ...move, ...extra }), diagnostic('leselang_request_invalid'));
  }
});

test('real Rust Film operations discover the saved cut, page diagnostics and return an exact source move', native, async t => {
  const f = fixture(t), catalog = await f.service.catalog({ scope });
  assert.equal(catalog.canPropose, false); assert.equal(catalog.control.proposals.maxPerRun, 0);
  assert.deepEqual(catalog.operations, LESELANG_FILM_OPERATIONS);
  assert.ok(catalog.control.operations.every(row => row.available));
  assert.deepEqual(await f.run(request('episodes.page')), [id]);
  const summary = JSON.parse(await f.run(request('episode.summary', selected)));
  assert.equal(summary.totalMs, 6000); assert.equal(summary.sourceRevision, digest(f.content)); assert.equal(summary.issueCount, 1);
  assert.deepEqual((await f.run(request('episode.diagnostics', selected))).map(JSON.parse), [{ code: 'budget', path: '/budgetMs' }]);
  assert.deepEqual(await f.run(request('episode.diagnostics', selected, 1)), []);
  assert.deepEqual(await f.run(request('shots.page', selected)), ['A', 'B']);
  assert.deepEqual(await f.run(request('shots.page', selected, 1)), ['B']);
  assert.deepEqual(JSON.parse(await f.run(request('shot.summary', shot))), { index: 0, shot: episode().shots[0], cues: episode().cues });
  const moved = await f.run(move);
  assert.equal(moved, moveFilmShot(f.content, 'A', 'down'));
  assert.deepEqual(readFilmEpisode(moved).shots.map(row => row.id), ['B', 'A']);
  assert.equal(moveFilmShot(moved, 'A', 'up'), f.content);
  assert.ok(f.grants.length > 0); for (const grant of f.grants) assert.deepEqual(grant, ['studio.world.read']);
});

test('native film rejects stale content, denied grants, cancellation, invalid moves and oversized complete results', native, async t => {
  const f = fixture(t);
  await assert.rejects(f.run({ ...move, expectedRevision: digest('old') }), diagnostic('leselang_world_changed'));
  await assert.rejects(f.run({ ...move, expectedWorldId: 'world:other' }), diagnostic('leselang_world_changed'));
  await assert.rejects(f.run({ ...move, source: 'fn main() = studio.world.valid()', arguments: {} }), diagnostic('leselang_execution_failed'));
  await assert.rejects(f.service.run(move, { signal: AbortSignal.abort() }), diagnostic('leselang_cancelled'));
  assert.equal(f.reads.length, 0);
  for (const direction of ['up', 'left']) {
    await assert.rejects(f.run(request('shot.move', { ...shot, direction })), diagnostic('film_episode_invalid'));
  }
  for (const options of [{ changed: true }, { change: raw => { raw.content += ' '; } },
    { change: raw => { raw.documents[0].revision = revision; } }, { change: raw => { raw.worldId = 'other'; } }]) {
    await assert.rejects(fixture(t, options).run(move), diagnostic('leselang_world_changed'));
  }
  const denied = fixture(t, { deny: true });
  await assert.rejects(denied.run(move), diagnostic('leselang_execution_failed')); assert.equal(denied.reads.length, 0);
  await assert.rejects(fixture(t, { noPort: true }).run(move), diagnostic('leselang_domain_unavailable'));
  const duplicate = episode(); duplicate.shots[1].id = 'A';
  await assert.rejects(fixture(t, { episode: duplicate }).run(request('shot.summary', shot)), diagnostic('leselang_directory_entry_missing'));
  const large = episode(); large.shots[0].frame = '雪'.repeat(1700);
  await assert.rejects(fixture(t, { episode: large }).run(move), diagnostic('leselang_scalar_limit'));
  await assert.rejects(fixture(t, { episode: large }).run(request('shot.summary', shot)), diagnostic('leselang_scalar_limit'));
});

test('real Film CLI reads a registered episode at an explicit revision without rewriting the author file', native, async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-film-operator-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const { files } = JSON.parse(await fs.readFile(new URL('./fixtures/predecessor/v3.json', import.meta.url), 'utf8'));
  const manifest = JSON.parse(files['workspace.json']), sourcePath = 'documents/episodes/first.json';
  manifest.documentTypes.push({ id: 'episode', label: 'Episode', directory: 'episodes', parserProfile: 'structured', template: 'episode.json' });
  const scenePath = 'documents/scenes/first.md';
  manifest.documentTypes.push({ id: 'scene', label: 'Scene', directory: 'scenes', parserProfile: 'prose', template: 'scene.md' });
  files['workspace.json'] = JSON.stringify(manifest);
  files['templates/scene.md'] = '# Scene';
  files[scenePath] = '# The first scene';
  files['metadata/documents/' + sceneId + '.json'] = JSON.stringify({ id: sceneId, sourcePath: scenePath, format: 'viento-document',
    version: 1, documentType: 'scene', parserProfile: 'prose', relations: [], assetBindings: [] });
  files['templates/episode.json'] = JSON.stringify(newFilmEpisode());
  const plan = { ...episode(), budgetMs: 6000 };
  const directory = { documents: [{ id: sceneId, type: 'scene', revision: digest(files[scenePath]) }], assets: [] };
  const cut = createFilmCut(await prepareFilmHandoff(text(plan), directory), directory, rate);
  files[sourcePath] = text({ ...plan, cuts: [cut] });
  files['metadata/documents/' + id + '.json'] = JSON.stringify({ id, sourcePath, format: 'viento-document', version: 1,
    documentType: 'episode', parserProfile: 'structured', relations: [], assetBindings: [] });
  for (const [file, data] of Object.entries(files)) {
    const target = path.join(root, file);
    await fs.mkdir(path.dirname(target), { recursive: true }); await fs.writeFile(target, data);
  }
  const program = path.join(root, 'move.lese'); await fs.writeFile(program, move.source);
  const view = await createWorldQueryService(root)({ command: 'world.inspect' });
  const args = [fileURLToPath(new URL('../leselang.mjs', import.meta.url)), '--root', root, '--scope', scope, '--source', program];
  for (const [key, value] of Object.entries(move.arguments)) args.push('--arg', key + '=' + value);
  const run = (...extra) => promisify(execFile)(process.execPath, [...args, ...extra], { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } });
  const response = JSON.parse((await run('--expected-revision', view.revision)).stdout);
  assert.equal(response.scope, scope); assert.deepEqual(response.proposals, []);
  assert.equal(response.report.result.value, moveFilmShot(files[sourcePath], 'A', 'down'));
  await assert.rejects(run('--allow-proposals'), /read-only/);
  await assert.rejects(run('--expected-revision', digest('old')), /leselang_world_changed/);
  async function query(input) {
    await fs.writeFile(program, input.source);
    args.splice(args.indexOf('--arg'));
    for (const [key, value] of Object.entries(input.arguments)) args.push('--arg', key + '=' + value);
    return JSON.parse((await run('--expected-revision', view.revision)).stdout);
  }
  const check = await query(request('clip.trim', { ...target, source_in: 2, source_out: 20 }));
  assert.deepEqual(check.proposals, []);
  const preview = JSON.parse(check.report.result.value);
  assert.equal(preview.preview, true);
  assert.equal(preview.parentId, cut.id);
  assert.equal(preview.totalFrames, 90);
  assert.equal(preview.sourceRevision, digest(files[sourcePath]));
  const crossing = JSON.parse((await query(atFrame(72))).report.result.value);
  assert.equal(crossing.cutId, cut.id); assert.equal(crossing.clipId, 'V002'); assert.equal(crossing.sourceFrame, 0);
  assert.equal(crossing.sourceRevision, digest(files[sourcePath]));
  assert.deepEqual((await query(soundsAt(0))).report.result.value, []);
  assert.equal(await fs.readFile(path.join(root, sourcePath), 'utf8'), files[sourcePath]);
});

const scene = { id: sceneId, type: 'scene', revision };
const picture = { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', kind: 'image', revision: digest('picture') };
const rate = { numerator: 24, denominator: 1 }, latest = { ...selected, cut_id: '' };
const target = { ...selected, clip_id: 'V001' };
async function savedSequence(length = 2) {
  const plan = { ...episode(), budgetMs: 3000 * length };
  while (plan.shots.length < length) plan.shots.push({ ...plan.shots[0], id: 'S' + plan.shots.length });
  const directory = { documents: [scene], assets: [] };
  const handoff = await prepareFilmHandoff(text(plan), directory);
  const cut = createFilmCut(handoff, directory, rate);
  return { ...plan, cuts: [cut] };
}

test('native film derives a frame sequence without writing and pages saved versions and historical clips', native, async t => {
  const saved = await savedSequence(), [parent] = saved.cuts;
  const { cuts, ...plan } = saved;
  const empty = fixture(t, { episode: plan });
  assert.deepEqual(await empty.run(request('cuts.page', selected)), []);
  await assert.rejects(empty.run(request('cut.summary', latest)), diagnostic('leselang_directory_entry_missing'));
  const preview = JSON.parse(await empty.run(request('cut.create', { ...selected, ...rate })));
  assert.equal(preview.preview, true); assert.equal(preview.id, parent.id); assert.equal(preview.parentId, '');
  assert.equal(preview.sourceRevision, digest(empty.content)); assert.equal(preview.planFingerprint, parent.planFingerprint);
  assert.equal(preview.clipCount, 2); assert.equal(preview.totalFrames, 144);
  assert.deepEqual(preview.clips, [filmCutTimeline(parent).clips[0]]);
  assert.deepEqual(await empty.run(request('cuts.page', selected)), []);

  const child = nextFilmCut(editFilmCut(parent, { type: 'move', clipId: 'V001', direction: 'down' }), parent);
  const f = fixture(t, { episode: { ...plan, cuts: [parent, child] } });
  const summary = JSON.parse(await f.run(request('episode.summary', selected)));
  assert.equal(summary.activeCutId, child.id); assert.equal(summary.cutCount, 2);
  assert.deepEqual(await f.run(request('cuts.page', selected)), ['C001', 'C002']);
  assert.deepEqual(await f.run(request('cuts.page', selected, 1)), ['C002']);
  const old = { ...selected, cut_id: parent.id };
  const first = JSON.parse(await f.run(request('cut.summary', old)));
  assert.equal(first.active, false); assert.equal(first.id, parent.id);
  const active = JSON.parse(await f.run(request('cut.summary', latest)));
  assert.equal(active.active, true); assert.equal(active.parentId, parent.id); assert.equal(active.id, child.id);
  assert.equal(active.planStatus, 'current'); assert.equal(active.issueCount, 0);
  assert.deepEqual(await f.run(request('cut.diagnostics', latest)), []);
  assert.deepEqual(await f.run(request('clips.page', old)), ['V001', 'V002']);
  assert.deepEqual(await f.run(request('clips.page', latest)), ['V002', 'V001']);
  const clip = JSON.parse(await f.run(request('clip.summary', { ...latest, clip_id: target.clip_id })));
  assert.deepEqual(clip, { cutId: child.id, clip: filmCutTimeline(child).clips[1] });
  for (const input of [request('clip.summary', { ...latest, clip_id: 'missing' }), request('cut.summary', { ...selected, cut_id: 'missing' })]) {
    await assert.rejects(f.run(input), diagnostic('leselang_directory_entry_missing'));
  }
  const regenerated = JSON.parse(await f.run(request('cut.create', { ...selected, numerator: 30000, denominator: 1001 })));
  assert.equal(regenerated.parentId, child.id); assert.equal(regenerated.totalFrames, 180);
  assert.equal(regenerated.clips[0].shotId, 'A');
});

test('native clip previews match shared trim, move, split and replacement, even beyond the source scalar limit', native, async t => {
  const saved = await savedSequence(65), parent = saved.cuts[0], directory = { assets: [picture] };
  const f = fixture(t, { episode: saved, change: raw => { raw.assets = directory.assets; } });
  assert.ok(Buffer.byteLength(f.content) > 4096);
  assert.equal((await f.run(request('clips.page', latest))).length, 64);
  assert.deepEqual(await f.run(request('clips.page', latest, 64)), ['V065']);
  for (const [type, args, command, spans, omitted] of [
    ['trim', { source_in: 24, source_out: 48 }, { sourceIn: 24, sourceOut: 48 }, 0, 1],
    ['move', { direction: 'down' }, { direction: 'down' }, 1, 0],
    ['split', { at: 12 }, { at: 12 }, 2, 0],
    ['replace', { asset_id: picture.id }, { assetId: picture.id }, 1, 0],
  ]) {
    const draft = JSON.parse(await f.run(request('clip.' + type, { ...target, ...args })));
    const changed = editFilmCut(parent, { type, clipId: target.clip_id, ...command }, directory);
    const expected = filmCutTimeline(changed);
    assert.equal(draft.preview, true); assert.equal(draft.parentId, 'C001'); assert.equal(draft.id, 'C002');
    assert.equal(draft.totalFrames, expected.totalFrames); assert.equal(draft.clipCount, expected.clips.length);
    assert.deepEqual(draft.clips, expected.clips.filter(c => c.shotId === 'A'));
    assert.equal(draft.cueSpanCount, spans); assert.equal(draft.omittedCueCount, omitted);
    assert.equal(draft.issueCount, 0); assert.equal(draft.sourceRevision, digest(f.content));
  }
  assert.deepEqual(await f.run(request('cuts.page', selected)), ['C001']);
  assert.deepEqual(JSON.parse(await f.run(request('clip.summary', { ...latest, clip_id: target.clip_id }))).clip,
    filmCutTimeline(parent).clips[0]);
  assert.ok(f.grants.every(grant => grant.length === 1 && grant[0] === 'studio.world.read'));
});

test('native film keeps historical inspection available on plan and asset changes, rejecting stale edits', native, async t => {
  const saved = await savedSequence();
  const stale = fixture(t, { episode: { ...saved, title: 'A different plan' } });
  assert.equal(JSON.parse(await stale.run(request('cut.summary', latest))).planStatus, 'stale');
  assert.deepEqual((await stale.run(request('cut.diagnostics', latest))).map(JSON.parse), [{ code: 'stale', path: '/planFingerprint' }]);
  assert.deepEqual(await stale.run(request('clips.page', latest)), ['V001', 'V002']);
  await assert.rejects(stale.run(request('clip.split', { ...target, at: 1 })), diagnostic('leselang_film_cut_stale'));
  const blocked = fixture(t, { episode: { ...saved, title: '' } });
  assert.equal(JSON.parse(await blocked.run(request('cut.summary', latest))).planStatus, 'blocked');
  assert.deepEqual((await blocked.run(request('cut.diagnostics', latest))).map(JSON.parse), [{ code: 'title', path: '/title' }]);
  await assert.rejects(blocked.run(request('cut.create', { ...selected, ...rate })), diagnostic('leselang_film_plan_invalid'));
  const changed = editFilmCut(saved.cuts[0], { type: 'replace', clipId: target.clip_id, assetId: picture.id }, { assets: [picture] });
  const replaced = fixture(t, { episode: { ...saved, cuts: [changed] }, change: raw => { raw.assets = [{ ...picture, revision }]; } });
  assert.deepEqual((await replaced.run(request('cut.diagnostics', latest))).map(JSON.parse), [{ code: 'asset', path: '/clips/0/assetId' }]);
  const fixed = JSON.parse(await replaced.run(request('clip.replace', { ...target, asset_id: picture.id })));
  assert.equal(fixed.issueCount, 0); assert.equal(fixed.clips[0].assetRevision, revision);
  assert.deepEqual(await replaced.run(request('cut.diagnostics', latest, 1)), []);
});

test('native frame previews reject invalid inputs, denied reads, cancelled runs and source changes', native, async t => {
  const saved = await savedSequence(), f = fixture(t, { episode: saved });
  const preview = request('clip.trim', { ...target, source_in: 1, source_out: 10 });
  for (const input of [request('cut.create', { ...selected, numerator: 0, denominator: 1 }),
    request('clip.trim', { ...target, source_in: 20, source_out: 20 }),
    request('clip.trim', { ...target, source_in: 1, source_out: 18446744073709551615n }),
    request('clip.split', { ...target, at: 72 }), request('clip.move', { ...target, direction: 'up' }),
    request('clip.replace', { ...target, asset_id: 'missing' })]) {
    await assert.rejects(f.run(input), diagnostic('film_episode_invalid'));
  }
  await assert.rejects(f.service.run(preview, { signal: AbortSignal.abort() }), diagnostic('leselang_cancelled'));
  const denied = fixture(t, { episode: saved, deny: true });
  await assert.rejects(denied.run(preview), diagnostic('leselang_execution_failed'));
  assert.equal(denied.reads.length, 0);
  await assert.rejects(fixture(t, { episode: saved, changed: true }).run(preview), diagnostic('leselang_world_changed'));
  const mismatch = fixture(t, { episode: saved, change: raw => { raw.content += ' '; } });
  await assert.rejects(mismatch.run(preview), diagnostic('leselang_world_changed'));
});

const atFrame = (frame, cut_id = '') => request('cut.frame', { ...selected, cut_id, frame });
const soundsAt = (frame, offset = 0, cut_id = '') => request('cut.audio.page', { ...selected, cut_id, frame }, offset);
const bell = { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', kind: 'audio', revision: digest('bell') };

async function audibleCut(t, cueCount = 1) {
  const plan = { ...episode(), budgetMs: 6000 };
  // The original note has no recording. Only these bound cues should be audible.
  for (let i = 0; i < cueCount; i++) plan.cues.push({ ...plan.cues[0], id: 'bell' + i, assetId: bell.id, startMs: 250, endMs: 1250 });
  const directory = { documents: [scene], assets: [bell] };
  const parent = createFilmCut(await prepareFilmHandoff(text(plan), directory), directory, rate);
  const trim = { type: 'trim', clipId: 'V001', sourceIn: 12, sourceOut: 24 };
  const child = nextFilmCut(editFilmCut(parent, trim, directory), parent);
  return fixture(t, { episode: { ...plan, cuts: [parent, child] }, change: raw => { raw.assets = [bell]; } });
}

test('native film locates cut boundaries and reads source audio offsets on trimmed and historical clips', native, async t => {
  const f = await audibleCut(t);
  const first = JSON.parse(await f.run(atFrame(0)));
  assert.equal(first.cutId, 'C002'); assert.equal(first.sourceRevision, digest(f.content)); assert.deepEqual(first.rate, rate);
  assert.equal(first.totalFrames, 84); assert.equal(first.frame, 0); assert.equal(first.sourceFrame, 12);
  assert.equal(first.timeSeconds, 0); assert.equal(first.sourceSeconds, 0.5); assert.equal(first.shotId, 'A');
  assert.equal(first.audioCount, 1); assert.equal(first.audio, undefined);
  const [cue] = (await f.run(soundsAt(0))).map(JSON.parse);
  assert.equal(cue.assetId, bell.id); assert.equal(cue.kind, 'foley'); assert.equal(cue.cueId, 'bell0');
  assert.equal(cue.clipId, first.clipId); assert.equal(cue.offsetSeconds, 0.25); assert.equal(cue.remainingSeconds, 0.5);
  const next = JSON.parse(await f.run(atFrame(12)));
  assert.equal(next.clipId, 'V002'); assert.equal(next.sourceFrame, 0); assert.equal(next.shotId, 'B'); assert.equal(next.audioCount, 0);
  assert.deepEqual(await f.run(soundsAt(12)), []);
  assert.deepEqual(await f.run(soundsAt(5, 0, 'C001')), []);
  assert.equal(JSON.parse(await f.run(atFrame(6, 'C001'))).audioCount, 1);
  assert.equal(JSON.parse((await f.run(soundsAt(6, 0, 'C001')))[0]).offsetSeconds, 0);
  assert.deepEqual(await f.run(soundsAt(30, 0, 'C001')), []);
  assert.ok(f.grants.every(row => row.length === 1 && row[0] === 'studio.world.read'));
});

test('native film pages simultaneous sounds on the UTF-8 budget without omitting or duplicating cues', native, async t => {
  const f = await audibleCut(t, 70);
  const count = JSON.parse(await f.run(atFrame(0))).audioCount;
  assert.equal(count, 70);
  const ids = [];
  while (ids.length < count) {
    const page = await f.run(soundsAt(0, ids.length));
    assert.ok(page.length > 0 && page.length < 64);
    assert.ok(Buffer.byteLength(page.join('')) <= 4096);
    ids.push(...page.map(item => JSON.parse(item).cueId));
  }
  assert.equal(ids.length, count);
  assert.deepEqual(new Set(ids), new Set(Array.from({ length: count }, (_, i) => 'bell' + i)));
  assert.deepEqual(await f.run(soundsAt(0, count)), []);
});

test('native playback queries reject plan, media, frame and run conflicts without issuing commands', native, async t => {
  const saved = await savedSequence();
  const clean = fixture(t, { episode: saved });
  const stale = fixture(t, { episode: { ...saved, version: 'recut' } });
  const blocked = fixture(t, { episode: { ...saved, title: '' } });
  const cut = editFilmCut(saved.cuts[0], { type: 'replace', clipId: 'V002', assetId: picture.id }, { assets: [picture] });
  const media = fixture(t, { episode: { ...saved, cuts: [cut] }, change: raw => { raw.assets = [{ ...picture, revision }]; } });
  const denied = fixture(t, { episode: saved, deny: true });
  const changed = fixture(t, { episode: saved, changed: true });
  for (const make of [atFrame, soundsAt]) {
    await assert.rejects(clean.run(make(144)), diagnostic('film_episode_invalid'));
    await assert.rejects(clean.run(make(18446744073709551615n)), diagnostic('film_episode_invalid'));
    await assert.rejects(stale.run(make(0)), diagnostic('leselang_film_cut_stale'));
    await assert.rejects(blocked.run(make(0)), diagnostic('leselang_film_plan_invalid'));
    await assert.rejects(media.run(make(0)), diagnostic('leselang_film_cut_invalid'));
    await assert.rejects(denied.run(make(0)), diagnostic('leselang_execution_failed'));
    await assert.rejects(changed.run(make(0)), diagnostic('leselang_world_changed'));
    await assert.rejects(clean.service.run(make(0), { signal: AbortSignal.abort() }), diagnostic('leselang_cancelled'));
  }
  assert.equal(denied.reads.length, 0);
});
