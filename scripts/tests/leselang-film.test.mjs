import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { LESELANG_FILM_OPERATIONS, LESELANG_FILM_MOTION_OPERATIONS, LESELANG_OPERATIONS, captureLeselangRun } from '../../engine/leselang-control.mjs';
import { describeLeselangFilmControl } from '../../engine/leselang-control-manifest.mjs';
import { newFilmEpisode, newFilmShot, newFilmCue, moveFilmShot, readFilmEpisode } from '../../engine/film-episode.mjs';
import { editFilmAudio, filmAudioClips } from '../../engine/film-audio-tracks.mjs';
import { editFilmMix } from '../../engine/film-mix.mjs';
import { editFilmLayer, newFilmLayer, projectFilmLayers } from '../../engine/film-layers.mjs';
import { editFilmMotion } from '../../engine/film-motion.mjs';
import { addFilmReview, prepareFilmHandoff, prepareFilmTimeline } from '../../engine/film-handoff.mjs';
import { createFilmCut, editFilmCut, filmCutTimeline, nextFilmCut } from '../../engine/film-timeline.mjs';
import { createLeselangFilmHandlers } from '../lib/leselang-film-service.mjs';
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
    filmRenderStatus: options.filmRenderStatus,
    canReadFilmRenderStatus: options.canReadFilmRenderStatus,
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
    assert.equal(result.scope, input.scope); assert.equal(result.status, 'verified');
    assert.equal(result.report.effects, 1); assert.deepEqual(result.proposals, []);
    return result.report.result.value;
  }
  return { service, run, reads, grants, content };
}

test('Film builds only the requested registry and preserves the direct combined handler API', () => {
  const names = operations => operations.map(op => op.name).sort();
  const film = names(LESELANG_FILM_OPERATIONS), motion = names(LESELANG_FILM_MOTION_OPERATIONS);
  const handlers = scope => Object.keys(createLeselangFilmHandlers({ scope })).sort();
  assert.deepEqual(handlers('film'), film);
  assert.deepEqual(handlers('film-motion'), motion);
  assert.deepEqual(handlers(), [...new Set([...film, ...motion])].sort());
  assert.throws(() => handlers('task'), diagnostic('leselang_request_invalid'));
});

test('film keeps a separate World read catalog and rejects proposal flags and missing revision fences', () => {
  assert.equal(LESELANG_OPERATIONS.length, 32);
  assert.equal(LESELANG_FILM_OPERATIONS.length, 32);
  assert.ok(LESELANG_FILM_OPERATIONS.every(row => Object.keys(row.parameters).length <= 8));
  assert.ok(LESELANG_FILM_OPERATIONS.every(row => row.capability === 'studio.world.read'));
  const unavailable = describeLeselangFilmControl({ runtimeAvailable: true });
  assert.ok(unavailable.operations.every(row => !row.available && row.unavailableReasons[0] === 'film_episode_unavailable'));
  assert.equal(unavailable.operations.filter(row => row.effect === 'pure').length, 17);
  assert.equal(unavailable.operations.filter(row => row.effect === 'read').length, 15);
  assert.deepEqual(unavailable.operations.slice(-14).map(({ name, effect }) => [name, effect]),
    [['studio.film.cue.summary', 'read'], ['studio.film.cue.mix', 'pure'],
      ['studio.film.audio.page', 'read'], ['studio.film.audio.put', 'pure'], ['studio.film.audio.mix', 'pure'],
      ['studio.film.audio.remove', 'pure'], ['studio.film.audio.mute', 'pure'],
      ['studio.film.layers.page', 'read'], ['studio.film.layer.text', 'pure'], ['studio.film.layer.media', 'pure'],
      ['studio.film.layer.place', 'pure'], ['studio.film.layer.style', 'pure'], ['studio.film.layer.move', 'pure'],
      ['studio.film.layer.remove', 'pure']]);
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
  const toneId = '99999999-9999-4999-8999-999999999999';
  for (const file of ['assets/tone.wav', 'metadata/assets/' + toneId + '.json']) {
    files[file] = await fs.readFile(new URL('../../examples/scene-audio/' + file, import.meta.url));
  }
  Object.assign(plan.cues[0], { assetId: toneId, startMs: 250, endMs: 650 });
  const directory = { documents: [{ id: sceneId, type: 'scene', revision: digest(files[scenePath]) }],
    assets: [{ id: toneId, kind: 'audio', revision: digest(files['assets/tone.wav']) }] };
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
    args[args.indexOf('--scope') + 1] = input.scope;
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
  const original = request('cue.summary', { ...latest, cue_id: 'fx' });
  const mix = await query(request('cue.mix', { ...selected, cue_id: 'fx', gain_percent: 80,
    muted: false, fade_in_ms: 50, fade_out_ms: 50 }));
  assert.deepEqual(mix.proposals, []);
  assert.deepEqual(JSON.parse(mix.report.result.value).mix,
    { cueId: 'fx', gainPercent: 80, muted: false, fadeInMs: 50, fadeOutMs: 50 });
  assert.deepEqual(JSON.parse((await query(original)).report.result.value).mix,
    { cueId: 'fx', gainPercent: 100, muted: false, fadeInMs: 0, fadeOutMs: 0 });
  const audio = await query(audioPut({ asset_id: toneId, start_frame: 69, source_in: 1, source_out: 8 }));
  assert.deepEqual(audio.proposals, []);
  const placed = JSON.parse(audio.report.result.value);
  assert.equal(placed.sourceRevision, digest(files[sourcePath]));
  assert.equal(placed.audioClip.id, 'A001'); assert.equal(placed.audioClip.kind, 'music');
  assert.equal(placed.audioClip.assetRevision, digest(files['assets/tone.wav']));
  assert.equal(placed.audioClip.startFrame, 69); assert.equal(placed.audioClip.endFrame, 76);
  assert.deepEqual((await query(audioPage())).report.result.value, []);
  const caption = await query(layerText());
  assert.deepEqual(caption.proposals, []);
  const draft = JSON.parse(caption.report.result.value);
  assert.equal(draft.sourceRevision, digest(files[sourcePath]));
  assert.equal(draft.parentId, cut.id); assert.equal(draft.layer.id, 'L001');
  assert.equal(draft.layer.text, '下一站\n雨港'); assert.equal(draft.layer.durationFrames, 8);
  assert.deepEqual((await query(layerPage())).report.result.value, []);
  const transition = await query(transitionPut());
  assert.equal(transition.scope, 'film-motion'); assert.deepEqual(transition.proposals, []);
  assert.deepEqual(JSON.parse(transition.report.result.value).transition,
    { clipId: 'V002', kind: 'dissolve', durationFrames: 6, tail: 'hold' });
  assert.deepEqual((await query(motion('transitions.page'))).report.result.value, []);
  const render = JSON.parse((await query(renderPlan)).report.result.value);
  assert.equal(render.cutId, cut.id); assert.equal(render.sourceRevision, digest(files[sourcePath]));
  assert.equal(render.totalFrames, 144); assert.equal(render.assetCount, 1);
  const cli = await promisify(execFile)(process.execPath, [...args.slice(0, args.indexOf('--source')), '--catalog'],
    { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } });
  const [planRead, statusRead] = JSON.parse(cli.stdout).control.operations.filter(row => row.name.startsWith('studio.film.render.'));
  assert.equal(planRead.available, true); assert.equal(statusRead.available, false);
  assert.deepEqual(statusRead.unavailableReasons, ['film_render_status_unavailable']);
  await assert.rejects(query(renderStatus), /leselang_domain_unavailable/);
  assert.deepEqual((await query(reviewsPage())).report.result.value, []);
  assert.equal(JSON.parse((await query(deliveryPlan)).report.result.value).eligible, false);
  await assert.rejects(query(reviewCompare()), /film_delivery_invalid/);
  await assert.rejects(run('--allow-proposals'), /read-only/);
  await assert.rejects(run('--expected-revision', digest('old')), /leselang_world_changed/);
  assert.deepEqual(await fs.readFile(path.join(root, 'assets/tone.wav')), files['assets/tone.wav']);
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

async function audibleSequence(cueCount = 1) {
  const plan = { ...episode(), budgetMs: 6000 };
  // The original note has no recording. Only these bound cues should be audible.
  for (let i = 0; i < cueCount; i++) plan.cues.push({ ...plan.cues[0], id: 'bell' + i, assetId: bell.id, startMs: 250, endMs: 1250 });
  const directory = { documents: [scene], assets: [bell] };
  const parent = createFilmCut(await prepareFilmHandoff(text(plan), directory), directory, rate);
  const trim = { type: 'trim', clipId: 'V001', sourceIn: 12, sourceOut: 24 };
  const child = nextFilmCut(editFilmCut(parent, trim, directory), parent);
  return { ...plan, cuts: [parent, child] };
}
async function audibleCut(t, cueCount = 1) {
  return fixture(t, { episode: await audibleSequence(cueCount), change: raw => { raw.assets = [bell]; } });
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

const cueRead = (cut_id = '', cue_id = 'bell0') => request('cue.summary', { ...selected, cut_id, cue_id });
const cueMix = (changes = {}) => request('cue.mix', { ...selected, cue_id: 'bell0', gain_percent: 80,
  muted: false, fade_in_ms: 500, fade_out_ms: 250, ...changes });

test('a mix preview and subsequent reads share one unmodified saved episode even beyond the scalar budget', async () => {
  const content = text(await audibleSequence(20)), sourceRevision = digest(content);
  assert.ok(Buffer.byteLength(content) > 4096);
  const view = { worldId, revision, objects: [{ id, typeRef: 'io.viento.document/episode', documentRefs: [{ sourceRevision }] }] };
  let reads = 0;
  const handlers = createLeselangFilmHandlers({ view, signal: new AbortController().signal, filmEpisode: async () => {
    reads++;
    return { worldId, revision, content, sourceRevision, documents: [scene, { id, type: 'episode', revision: sourceRevision }], assets: [bell] };
  } });
  const input = { ...selected, cue_id: 'bell1' };
  const preview = JSON.parse(await handlers['studio.film.cue.mix']({ ...input,
    gain_percent: 200n, muted: true, fade_in_ms: 500n, fade_out_ms: 500n }));
  assert.deepEqual(preview.mix, { cueId: 'bell1', gainPercent: 200, muted: true, fadeInMs: 500, fadeOutMs: 500 });
  const saved = JSON.parse(await handlers['studio.film.cue.summary']({ ...input, cut_id: '' }));
  assert.equal(saved.sourceRevision, sourceRevision); assert.equal(saved.cutId, preview.parentId);
  assert.deepEqual(saved.mix, { cueId: 'bell1', gainPercent: 100, muted: false, fadeInMs: 0, fadeOutMs: 0 });
  assert.equal(reads, 1);
});

test('native cue mix reads, pure previews and per-frame gain agree across cuts without altering shared audio', native, async t => {
  const saved = await audibleSequence(2), parent = saved.cuts.at(-1);
  const initial = { cueId: 'bell0', gainPercent: 100, muted: false, fadeInMs: 0, fadeOutMs: 0 };
  const settings = { cueId: 'bell0', gainPercent: 80, muted: false, fadeInMs: 500, fadeOutMs: 250 };
  const child = nextFilmCut(editFilmMix(parent, saved.cues, settings), parent);
  saved.cuts.push(child);
  const f = fixture(t, { episode: saved, change: raw => { raw.assets = [bell]; } });
  const old = JSON.parse(await f.run(cueRead('C002')));
  assert.deepEqual(old, { cutId: parent.id, sourceRevision: digest(f.content), shotId: 'A', kind: 'foley',
    assetId: bell.id, startMs: 250, endMs: 1250, mix: initial });
  const active = JSON.parse(await f.run(cueRead()));
  assert.deepEqual(active, { ...old, cutId: child.id, mix: settings });
  const [first, other] = (await f.run(soundsAt(0))).map(JSON.parse);
  assert.deepEqual(first.mix, settings);
  assert.equal(first.offsetSeconds, 0.25); assert.equal(first.gain, 0.4);
  assert.equal(other.assetId, first.assetId); assert.equal(other.cueId, 'bell1'); assert.equal(other.mix, undefined);
  assert.equal(JSON.parse((await f.run(soundsAt(6)))[0]).gain, 0.8);
  const muted = JSON.parse(await f.run(cueMix({ muted: true })));
  assert.equal(muted.preview, true); assert.equal(muted.id, 'C004'); assert.equal(muted.parentId, child.id);
  assert.equal(muted.sourceRevision, digest(f.content)); assert.equal(muted.totalFrames, 84);
  assert.deepEqual(muted.mix, { ...settings, muted: true });
  const reset = JSON.parse(await f.run(cueMix({ gain_percent: 100, fade_in_ms: 0, fade_out_ms: 0 })));
  assert.deepEqual(reset.mix, initial);
  assert.deepEqual(await f.run(request('cuts.page', selected)), ['C001', 'C002', 'C003']);
  assert.deepEqual(JSON.parse(await f.run(cueRead())), active);
  assert.ok(f.grants.every(grant => grant.length === 1 && grant[0] === 'studio.world.read'));
});

test('native cue mix rejects missing recordings, invalid envelopes, stale sources and revoked access', native, async t => {
  const saved = await audibleSequence();
  const recorded = { episode: saved, change: raw => { raw.assets = [bell]; } };
  const f = fixture(t, recorded);
  for (const cueId of ['fx', 'missing']) {
    await assert.rejects(f.run(cueRead('', cueId)), diagnostic('leselang_directory_entry_missing'));
    await assert.rejects(f.run(cueMix({ cue_id: cueId })), diagnostic('film_episode_invalid'));
  }
  for (const patch of [{ gain_percent: 201 }, { fade_out_ms: 501 }, { fade_in_ms: 18446744073709551615n }]) {
    await assert.rejects(f.run(cueMix(patch)), diagnostic('film_episode_invalid'));
  }
  const denied = fixture(t, { ...recorded, deny: true });
  const stale = fixture(t, { episode: saved, change: raw => { raw.assets = [{ ...bell, revision }]; } });
  const changed = fixture(t, { ...recorded, changed: true });
  const mismatch = fixture(t, { episode: saved, change: raw => { raw.content += ' '; } });
  const blocked = fixture(t, { episode: saved });
  const badCut = structuredClone(saved);
  badCut.cuts.at(-1).mix = [{ cueId: 'bell0', gainPercent: 100, muted: false, fadeInMs: 1100, fadeOutMs: 0 }];
  const invalid = fixture(t, { ...recorded, episode: badCut });
  assert.deepEqual((await invalid.run(request('cut.diagnostics', latest))).map(JSON.parse), [{ code: 'mix', path: '/mix/0' }]);
  for (const input of [cueRead(), cueMix()]) {
    await assert.rejects(invalid.run(input), diagnostic('leselang_film_cut_invalid'));
    await assert.rejects(blocked.run(input), diagnostic('leselang_film_plan_invalid'));
    await assert.rejects(stale.run(input), diagnostic('leselang_film_cut_stale'));
    await assert.rejects(denied.run(input), diagnostic('leselang_execution_failed'));
    await assert.rejects(changed.run(input), diagnostic('leselang_world_changed'));
    await assert.rejects(mismatch.run(input), diagnostic('leselang_world_changed'));
    await assert.rejects(f.service.run(input, { signal: AbortSignal.abort() }), diagnostic('leselang_cancelled'));
  }
  assert.equal(denied.reads.length, 0);
});

const audioPage = (cut_id = '', offset = 0) => request('audio.page', { ...selected, cut_id }, offset);
const audioPut = (changes = {}) => request('audio.put', { ...selected, audio_clip_id: '', kind: 'music', asset_id: bell.id,
  start_frame: 68, source_in: 2, source_out: 10, ...changes });
const audioMix = (changes = {}) => request('audio.mix', { ...selected, audio_clip_id: 'A001', gain_percent: 80, muted: false,
  fade_in_ms: 50, fade_out_ms: 50, ...changes });
const audioMute = (kind = 'music') => request('audio.mute', { ...selected, kind, muted: true });
const audioRemove = (audio_clip_id = 'A001') => request('audio.remove', { ...selected, audio_clip_id });
const placement = { type: 'put', id: '', kind: 'music', assetId: bell.id, startFrame: 68, sourceIn: 2, sourceOut: 10,
  gainPercent: 100, muted: false, fadeInMs: 0, fadeOutMs: 0 };

async function trackedSequence(count = 1) {
  const saved = await savedSequence(), [cut] = saved.cuts;
  let edit = cut;
  for (let i = 0; i < count; i++) {
    edit = editFilmAudio(edit, { ...placement, gainPercent: 75, fadeInMs: 20, startFrame: 68 + i },
      { assets: [bell] }, saved);
  }
  saved.cuts.push(nextFilmCut(edit, cut));
  return saved;
}

test('independent clip placement, mix, mute and removal all preview the same saved cut without writes', async () => {
  const saved = await trackedSequence(), content = text(saved), sourceRevision = digest(content);
  const view = { worldId, revision, objects: [{ id, typeRef: 'io.viento.document/episode', documentRefs: [{ sourceRevision }] }] };
  let reads = 0;
  const handlers = createLeselangFilmHandlers({ view, signal: new AbortController().signal, filmEpisode: async () => {
    reads++;
    return { worldId, revision, content, sourceRevision, documents: [scene, { id, type: 'episode', revision: sourceRevision }], assets: [bell] };
  } });
  const run = async (name, input) => JSON.parse(await handlers['studio.film.audio.' + name]({ ...selected, ...input }));
  const placementArgs = { audio_clip_id: '', kind: 'ambient', asset_id: bell.id, start_frame: 70n, source_in: 2n, source_out: 9n };
  const created = await run('put', placementArgs);
  assert.equal(created.audioClip.id, 'A002'); assert.equal(created.audioClip.gainPercent, 100);
  const moved = await run('put', { ...placementArgs, audio_clip_id: 'A001' });
  assert.equal(moved.audioClip.id, 'A001'); assert.equal(moved.audioClip.gainPercent, 75); assert.equal(moved.audioClip.fadeInMs, 20);
  const mixed = await run('mix', { audio_clip_id: 'A001', gain_percent: 50n, muted: true, fade_in_ms: 0n, fade_out_ms: 25n });
  assert.equal(mixed.audioClip.gainPercent, 50); assert.equal(mixed.audioClip.muted, true);
  const muted = await run('mute', { kind: 'music', muted: true });
  assert.deepEqual(muted.track, { kind: 'music', muted: true });
  const removed = await run('remove', { audio_clip_id: 'A001' });
  assert.equal(removed.removedAudioClipId, 'A001'); assert.equal(removed.audioClipCount, 0);
  for (const preview of [created, moved, mixed, muted, removed]) {
    assert.equal(preview.preview, true); assert.equal(preview.sourceRevision, sourceRevision);
    assert.equal(preview.id, 'C003'); assert.equal(preview.parentId, 'C002'); assert.equal(preview.issueCount, 0);
  }
  const [row] = (await handlers['studio.film.audio.page']({ ...latest, offset: 0n })).map(JSON.parse);
  assert.equal(row.gainPercent, 75); assert.equal(row.trackMuted, false); assert.equal(row.kind, 'music');
  assert.equal(row.durationFrames, 8); assert.equal(row.playedSourceOut, 10);
  assert.equal(reads, 1);
});

test('native Lese pages independent tracks, preserves source levels across a picture boundary and previews typed edits', native, async t => {
  const saved = await trackedSequence(24);
  const f = fixture(t, { episode: saved, change: raw => { raw.assets = [bell]; } });
  const original = text(saved);
  const rows = [];
  assert.deepEqual(await f.run(audioPage('C001')), []);
  const summary = JSON.parse(await f.run(request('cut.summary', latest)));
  assert.equal(summary.audioClipCount, 24);
  while (rows.length < summary.audioClipCount) {
    const page = await f.run(audioPage('', rows.length));
    assert.ok(page.length && page.length < 24 && Buffer.byteLength(page.join('')) <= 4096);
    rows.push(...page.map(JSON.parse));
  }
  assert.deepEqual(rows.map(row => row.id), filmAudioClips(saved.cuts.at(-1)).map(clip => clip.id));
  assert.ok(rows.every(row => row.cutId === 'C002' && row.sourceRevision === digest(original) && row.assetRevision === bell.revision));
  assert.deepEqual(await f.run(audioPage('', 24)), []);
  const added = JSON.parse(await f.run(audioPut()));
  assert.equal(added.audioClip.id, 'A025'); assert.equal(added.audioClip.gainPercent, 100);
  const tail = JSON.parse(await f.run(audioPut({ start_frame: 142 }))).audioClip;
  assert.equal(tail.endFrame, 150); assert.equal(tail.durationFrames, 2); assert.equal(tail.playedSourceOut, 4);
  const moved = JSON.parse(await f.run(audioPut({ audio_clip_id: 'A001', kind: 'dialogue', start_frame: 4, source_in: 3 })));
  assert.equal(moved.audioClip.startFrame, 4); assert.equal(moved.audioClip.endFrame, 11);
  assert.equal(moved.audioClip.kind, 'dialogue'); assert.equal(moved.audioClip.gainPercent, 75);
  const mixed = JSON.parse(await f.run(audioMix({ muted: true })));
  assert.equal(mixed.audioClip.gainPercent, 80); assert.equal(mixed.audioClip.muted, true);
  assert.equal(mixed.audioClip.startFrame, 68); assert.equal(mixed.audioClip.fadeOutMs, 50);
  assert.deepEqual(JSON.parse(await f.run(audioMute())).track, { kind: 'music', muted: true });
  assert.equal(JSON.parse(await f.run(audioRemove())).audioClipCount, 23);
  for (const frame of [71, 72]) {
    const active = (await f.run(soundsAt(frame))).map(JSON.parse).find(row => row.audioClipId === 'A001');
    assert.equal(active.kind, 'music'); assert.equal(active.gain, .75);
    assert.ok(Math.abs(active.offsetSeconds - (2 + frame - 68) / 24) < 1e-9);
    assert.ok(Math.abs(active.remainingSeconds - (76 - frame) / 24) < 1e-9);
  }
  assert.ok((await f.run(soundsAt(76))).every(raw => JSON.parse(raw).audioClipId !== 'A001'));
  assert.deepEqual((await f.run(audioPage())).map(JSON.parse)[0], rows[0]);
  assert.ok(f.grants.every(grant => grant.length === 1 && grant[0] === 'studio.world.read'));
  assert.equal(f.content, original);
});

test('native audio previews enforce source policies and permit explicit stale-asset repair without silent rebinding', native, async t => {
  const saved = await trackedSequence();
  const recorded = { episode: saved, change: raw => { raw.assets = [bell]; } };
  const f = fixture(t, recorded);
  for (const input of [audioPut({ kind: 'else' }), audioPut({ asset_id: 'unknown' }), audioPut({ source_out: 2 }),
    audioPut({ start_frame: 18446744073709551615n }), audioMix({ gain_percent: 201 }), audioMix({ fade_in_ms: 333 }),
    audioRemove('missing'), audioMute('ambient')]) {
    await assert.rejects(f.run(input), diagnostic('film_episode_invalid'));
  }
  await assert.rejects(f.run(audioMix({ audio_clip_id: '' })), diagnostic('leselang_directory_entry_missing'));
  const silent = { ...episode(), budgetMs: 6000, noMusic: true, noVoice: true };
  const cut = createFilmCut(await prepareFilmHandoff(text(silent), { documents: [scene], assets: [bell] }), { assets: [bell] }, rate);
  const restricted = fixture(t, { ...recorded, episode: { ...silent, cuts: [cut] } });
  for (const kind of ['music','dialogue']) await assert.rejects(restricted.run(audioPut({ kind })), diagnostic('film_episode_invalid'));
  const replacement = digest('replaced');
  const changedMedia = fixture(t, { episode: saved, change: raw => { raw.assets = [{ ...bell, revision: replacement }]; } });
  const old = JSON.parse((await changedMedia.run(audioPage()))[0]);
  assert.equal(old.assetRevision, bell.revision);
  await assert.rejects(changedMedia.run(audioMix()), diagnostic('leselang_film_cut_invalid'));
  await assert.rejects(changedMedia.run(soundsAt(72)), diagnostic('leselang_film_cut_invalid'));
  const repaired = JSON.parse(await changedMedia.run(audioPut({ audio_clip_id: old.id })));
  assert.equal(repaired.issueCount, 0); assert.equal(repaired.audioClip.assetRevision, replacement);
  assert.equal(JSON.parse(await changedMedia.run(audioRemove())).issueCount, 0);
  assert.deepEqual((await changedMedia.run(request('cut.diagnostics', latest))).map(JSON.parse),
    [{ code: 'asset', path: '/audioTracks/0/clips/0/assetId' }]);
  const stale = fixture(t, { ...recorded, episode: { ...saved, title: 'revised' } });
  const denied = fixture(t, { ...recorded, deny: true });
  const conflict = fixture(t, { ...recorded, changed: true });
  const page = audioPage();
  assert.equal(JSON.parse((await stale.run(page))[0]).assetRevision, bell.revision);
  for (const input of [page, audioPut(), audioMix(), audioMute(), audioRemove()]) {
    if (input !== page) await assert.rejects(stale.run(input), diagnostic('leselang_film_cut_stale'));
    await assert.rejects(denied.run(input), diagnostic('leselang_execution_failed'));
    await assert.rejects(conflict.run(input), diagnostic('leselang_world_changed'));
    await assert.rejects(f.service.run(input, { signal: AbortSignal.abort() }), diagnostic('leselang_cancelled'));
  }
  assert.equal(denied.reads.length, 0);
});

const footage = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', kind: 'video', revision: digest('video') };
const layerPage = (cut_id = '', offset = 0) => request('layers.page', { ...selected, cut_id }, offset);
const layerText = (patch = {}) => request('layer.text', { ...selected, layer_id: '', kind: 'caption',
  text: '下一站\n雨港', start_frame: 76, end_frame: 84, ...patch });
const layerMedia = (patch = {}) => request('layer.media', { ...selected, layer_id: '', kind: 'video',
  asset_id: footage.id, start_frame: 70, end_frame: 80, source_in: 5, fit: 'cover', ...patch });
const layerPlace = (patch = {}) => request('layer.place', { ...selected, layer_id: 'L004', x: 50, y: 0,
  width: 50, height: 100, opacity: 75, ...patch });
const layerStyle = (patch = {}) => request('layer.style', { ...selected, layer_id: 'L001', font_size: 66,
  color: '#abcdef', backdrop: false, ...patch });
const layerMove = (layer_id = 'L002', direction = 'front') => request('layer.move', { ...selected, layer_id, direction });
const layerRemove = (layer_id = 'L004') => request('layer.remove', { ...selected, layer_id });

async function layeredSequence() {
  const saved = await savedSequence(), [parent] = saved.cuts;
  const assets = [picture, footage];
  let edit = parent;
  for (const command of [
    { ...newFilmLayer('caption', 70, 76, saved), text: '返航', fontSize: 44, color: '#ffbb00' },
    { ...newFilmLayer('text', 68, 74, saved), text: 'EP01' },
    { ...newFilmLayer('image', 69, 78, saved), assetId: picture.id },
    { ...newFilmLayer('video', 72, 150, saved), assetId: footage.id, sourceIn: 2, opacity: 70 },
  ]) edit = editFilmLayer(edit, command, { assets });
  saved.cuts.push(nextFilmCut(edit, parent));
  return { episode: saved, change: raw => { raw.assets = assets; } };
}

test('native captions and overlays use the shared layer order, exclusive boundaries and pure version previews', native, async t => {
  const options = await layeredSequence(), f = fixture(t, options);
  const cut = options.episode.cuts.at(-1), sourceRevision = digest(f.content);
  assert.deepEqual(await f.run(layerPage('C001')), []);
  assert.equal(JSON.parse(await f.run(request('cut.summary', latest))).layerCount, 4);
  const initial = (await f.run(layerPage())).map(JSON.parse);
  assert.deepEqual(initial, projectFilmLayers(cut, 144).map((row, index) => ({ ...row, index, cutId: cut.id, sourceRevision })));
  assert.equal(initial[2].playedSourceOut, 74);
  for (const [frame, ids] of [[67, []], [71, ['L002','L003','L001']], [72, ['L002','L003','L004','L001']],
    [74, ['L003','L004','L001']], [76, ['L003','L004']], [78, ['L004']]]) {
    const position = JSON.parse(await f.run(atFrame(frame)));
    assert.deepEqual(position.layerIds, ids); assert.equal(position.layerCount, ids.length);
    assert.equal(position.layers, undefined); assert.equal(position.audioCount, 0);
  }
  assert.deepEqual(JSON.parse(await f.run(atFrame(72, 'C001'))).layerIds, []);
  const preview = async input => {
    const row = JSON.parse(await f.run(input));
    assert.equal(row.id, 'C003'); assert.equal(row.parentId, cut.id);
    assert.equal(row.preview, true); assert.equal(row.sourceRevision, sourceRevision);
    return row;
  };
  const caption = (await preview(layerText())).layer;
  assert.equal(caption.id, 'L005'); assert.equal(caption.index, 4); assert.equal(caption.text, '下一站\n雨港');
  const update = (await preview(layerText({ layer_id: 'L001' }))).layer;
  assert.equal(update.fontSize, 44); assert.equal(update.color, '#ffbb00'); assert.equal(update.startFrame, 76);
  const video = (await preview(layerMedia({ layer_id: 'L004' }))).layer;
  assert.equal(video.opacity, 70); assert.equal(video.fit, 'cover'); assert.equal(video.sourceIn, 5);
  assert.equal(video.assetRevision, footage.revision); assert.equal(video.playedSourceOut, 15);
  const image = (await preview(layerMedia({ kind: 'image', asset_id: picture.id, source_in: 0 }))).layer;
  assert.equal(image.id, 'L005'); assert.equal(image.index, 3); assert.equal(image.assetRevision, picture.revision);
  const placed = (await preview(layerPlace())).layer;
  assert.equal(placed.width, 50); assert.equal(placed.opacity, 75); assert.equal(placed.sourceIn, 2);
  const styled = (await preview(layerStyle())).layer;
  assert.equal(styled.text, '返航'); assert.equal(styled.color, '#abcdef'); assert.equal(styled.backdrop, false);
  assert.equal((await preview(layerMove())).layer.index, 1);
  assert.equal((await preview(layerMove('L004', 'back'))).layer.index, 1);
  const removed = await preview(layerRemove());
  assert.equal(removed.removedLayerId, 'L004'); assert.equal(removed.layerCount, 3);
  assert.deepEqual((await f.run(layerPage())).map(JSON.parse), initial);
  assert.ok(f.grants.every(grant => grant.length === 1 && grant[0] === 'studio.world.read'));
});

test('layer pages and frame summaries stay bounded with eight overlays and a caption in one frame', async () => {
  const saved = await savedSequence(), [cut] = saved.cuts;
  const escaped = '\u0001'.repeat(1024);
  let edit = cut;
  for (let i = 0; i < 9; i++) {
    const layer = newFilmLayer(i === 8 ? 'caption' : 'text', 0, 10, saved);
    edit = editFilmLayer(edit, { ...layer, text: i === 4 ? escaped : '雨'.repeat(1024) });
  }
  saved.cuts.push(nextFilmCut(edit, cut));
  const content = text(saved), sourceRevision = digest(content);
  const view = { worldId, revision, objects: [{ id, typeRef: 'io.viento.document/episode', documentRefs: [{ sourceRevision }] }] };
  let reads = 0;
  const handlers = createLeselangFilmHandlers({ view, signal: new AbortController().signal, filmEpisode: async () => {
    reads++;
    return { worldId, revision, content, sourceRevision, documents: [scene, { id, type: 'episode', revision: sourceRevision }], assets: [] };
  } });
  const frame = JSON.parse(await handlers['studio.film.cut.frame']({ ...latest, frame: 0n }));
  assert.equal(frame.layerCount, 9); assert.equal(frame.layers, undefined);
  const rows = [];
  while (rows.length < frame.layerCount) {
    const page = await handlers['studio.film.layers.page']({ ...latest, offset: BigInt(rows.length) });
    assert.ok(page.length && Buffer.byteLength(page.join('')) <= 4096);
    rows.push(...page.map(JSON.parse));
  }
  assert.deepEqual(frame.layerIds, rows.map(row => row.id));
  assert.equal(rows[4].text, undefined); assert.equal(rows[4].textOmitted, true); assert.equal(rows[4].textLength, 1024);
  assert.equal(rows[5].text, '雨'.repeat(1024));
  const preview = JSON.parse(await handlers['studio.film.layer.text']({ ...selected, layer_id: 'L001',
    kind: 'text', text: escaped, start_frame: 1n, end_frame: 2n }));
  assert.equal(preview.layer.textOmitted, true); assert.equal(preview.layer.text, undefined);
  assert.equal(JSON.parse((await handlers['studio.film.layers.page']({ ...latest, offset: 0n }))[0]).text, rows[0].text);
  assert.equal(reads, 1);
});

test('native layer previews reject invalid shapes, revoked reads and stale media except for explicit repair', native, async t => {
  const options = await layeredSequence(), f = fixture(t, options);
  for (const input of [layerText({ text: ' ' }), layerText({ start_frame: 75 }), layerText({ kind: 'video' }),
    layerText({ layer_id: 'L002' }), layerText({ end_frame: 18446744073709551615n }),
    layerMedia({ asset_id: picture.id }), layerMedia({ kind: 'image', asset_id: picture.id }), layerMedia({ fit: 'stretch' }),
    layerPlace({ x: 51 }), layerStyle({ layer_id: 'L004' }), layerStyle({ font_size: 0 }),
    layerMove('L001'), layerMove('L004'), layerRemove('missing')]) {
    await assert.rejects(f.run(input), diagnostic('film_episode_invalid'));
  }
  await assert.rejects(f.run(layerPlace({ layer_id: '' })), diagnostic('leselang_directory_entry_missing'));
  const replacement = digest('new footage');
  const changed = fixture(t, { ...options, change: raw => { raw.assets = [picture, { ...footage, revision: replacement }]; } });
  assert.equal(JSON.parse((await changed.run(layerPage()))[2]).assetRevision, footage.revision);
  await assert.rejects(changed.run(layerPlace()), diagnostic('leselang_film_cut_invalid'));
  await assert.rejects(changed.run(atFrame(72)), diagnostic('leselang_film_cut_invalid'));
  const rebound = JSON.parse(await changed.run(layerMedia({ layer_id: 'L004' })));
  assert.equal(rebound.layer.assetRevision, replacement); assert.equal(rebound.issueCount, 0);
  assert.equal(JSON.parse(await changed.run(layerRemove())).issueCount, 0);
  assert.deepEqual((await changed.run(request('cut.diagnostics', latest))).map(JSON.parse),
    [{ code: 'asset', path: '/layers/2/assetId' }]);
  const stale = fixture(t, { ...options, episode: { ...options.episode, title: 'recut' } });
  const denied = fixture(t, { ...options, deny: true });
  const conflict = fixture(t, { ...options, changed: true });
  const page = layerPage();
  assert.equal(JSON.parse((await stale.run(page))[0]).text, 'EP01');
  for (const input of [page, layerText(), layerMedia(), layerPlace(), layerStyle(), layerMove(), layerRemove()]) {
    if (input !== page) await assert.rejects(stale.run(input), diagnostic('leselang_film_cut_stale'));
    await assert.rejects(denied.run(input), diagnostic('leselang_execution_failed'));
    await assert.rejects(conflict.run(input), diagnostic('leselang_world_changed'));
    await assert.rejects(f.service.run(input, { signal: AbortSignal.abort() }), diagnostic('leselang_cancelled'));
  }
  assert.equal(denied.reads.length, 0);
});

const motion = (operation, args = latest, offset = 0) => ({ ...request(operation, args, offset), scope: 'film-motion' });
const poses = (frame, cut_id = '', start = 0) => motion('poses.page', { ...selected, cut_id, frame }, start);
const keyPut = (easing = 'smooth', patch = {}) => motion('keyframe.' + easing,
  { ...selected, layer_id: 'L004', offset: 6, x: 10, y: 15, width: 60, height: 40, opacity: 25, ...patch });
const keyRemove = (offset = 6) => motion('keyframe.remove', { ...selected, layer_id: 'L004', offset });
const transitionPut = (patch = {}) => motion('transition.put',
  { ...selected, clip_id: 'V002', kind: 'dissolve', duration_frames: 6, tail: 'hold', ...patch });
const transitionRemove = (clip_id = 'V002') => motion('transition.remove', { ...selected, clip_id });

async function motionSequence() {
  const options = await layeredSequence(), parent = options.episode.cuts.at(-1);
  let edit = editFilmMotion(parent, { type: 'transition', clipId: 'V002', kind: 'wipe', durationFrames: 6, tail: 'continue' });
  for (let offset = 6; offset < 30; offset++) {
    edit = editFilmMotion(edit, { type: 'key', layerId: 'L004', offset, easing: 'smooth',
      x: 20, y: 10, width: 50, height: 20, opacity: 10 });
  }
  options.episode.cuts.push(nextFilmCut(edit, parent));
  return options;
}

test('motion discovery is an independent saved-World read scope without proposals', () => {
  const input = keyPut(), control = describeLeselangFilmControl({ scope: input.scope, runtimeAvailable: true });
  assert.equal(control.scope, 'film-motion'); assert.equal(control.proposals.maxPerRun, 0);
  assert.equal(control.operations.filter(row => row.effect === 'read').length, 16);
  assert.equal(control.operations.filter(row => row.effect === 'pure').length, 6);
  assert.ok(control.operations.every(row => !row.available && row.unavailableReasons[0] === 'film_episode_unavailable'));
  assert.ok(LESELANG_FILM_MOTION_OPERATIONS.every(row =>
    row.capability === 'studio.world.read' && Object.keys(row.parameters).length <= 8));
  assert.equal(captureLeselangRun(input).scope, input.scope);
  for (const extra of [{ allowProposals: true }, { allowProposals: false }, { expectedRevision: '' }, { expectedWorldId: '' }]) {
    assert.throws(() => captureLeselangRun({ ...input, ...extra }), diagnostic('leselang_request_invalid'));
  }
});

test('native motion pages share the saved playback frame, including fractional poses and outgoing source time', native, async t => {
  const options = await motionSequence(), f = fixture(t, options);
  const catalog = await f.service.catalog({ scope: 'film-motion' });
  assert.deepEqual(catalog.operations, LESELANG_FILM_MOTION_OPERATIONS);
  assert.equal(catalog.control.scope, 'film-motion'); assert.equal(catalog.canPropose, false);
  assert.deepEqual(catalog.control.operations.filter(row => !row.available).map(row => row.name), ['studio.film.render.status']);
  const cut = options.episode.cuts.at(-1), sourceRevision = digest(f.content);
  const saved = { cutId: cut.id, sourceRevision };
  const summary = JSON.parse(await f.run(motion('cut.summary')));
  assert.equal(summary.keyframeCount, 24); assert.equal(summary.transitionCount, 1);
  assert.deepEqual(await f.run(motion('cuts.page', selected)), ['C001', 'C002', 'C003']);
  assert.deepEqual(await f.run(motion('keyframes.page', { ...selected, cut_id: 'C002' })), []);
  assert.deepEqual(await f.run(motion('transitions.page', { ...selected, cut_id: 'C002' })), []);
  const keys = [];
  while (keys.length < summary.keyframeCount) {
    const page = await f.run(motion('keyframes.page', latest, keys.length));
    assert.ok(page.length && page.length < 24 && Buffer.byteLength(page.join('')) <= 4096);
    keys.push(...page.map(JSON.parse));
  }
  assert.deepEqual(keys, cut.keyframes.map(row => ({ ...saved, ...row })));
  assert.deepEqual(await f.run(motion('keyframes.page', latest, 24)), []);
  assert.deepEqual((await f.run(motion('transitions.page'))).map(JSON.parse), [{ ...saved, ...cut.transitions[0] }]);
  const position = async frame => JSON.parse(await f.run(motion('cut.frame', { ...latest, frame })));
  for (const frame of [71, 72, 75, 77, 78]) {
    const current = await position(frame);
    assert.deepEqual(current, JSON.parse(await f.run(atFrame(frame))));
    assert.deepEqual(current.transition, frame < 72 || frame >= 78 ? undefined : {
      ...cut.transitions[0], fromClipId: 'V001', progress: (frame - 71) / 7, sourceFrame: frame });
  }
  const active = (await f.run(poses(75))).map(JSON.parse);
  assert.deepEqual(active.map(row => row.id), (await position(75)).layerIds);
  assert.deepEqual(active[1], { ...saved, frame: 75, id: 'L004', kind: 'video',
    x: 37.5, y: 20, width: 45, height: 30, opacity: 40, sourceFrame: 5 });
  assert.deepEqual((await f.run(poses(75, '', 1))).map(JSON.parse), active.slice(1));
  assert.equal(JSON.parse((await f.run(poses(75, 'C002')))[1]).x, 55);
  assert.deepEqual(await f.run(poses(75, 'C001')), []);
  assert.deepEqual(await f.run(poses(67)), []);
});

test('native motion previews upsert and remove on the latest cut without publishing or changing later reads', native, async t => {
  const options = await motionSequence(), f = fixture(t, options);
  const original = text(options.episode), before = await f.run(motion('keyframes.page'));
  const transitions = await f.run(motion('transitions.page'));
  const preview = async input => {
    const row = JSON.parse(await f.run(input));
    assert.equal(row.sourceRevision, digest(original)); assert.equal(row.preview, true);
    assert.equal(row.id, 'C004'); assert.equal(row.parentId, 'C003'); assert.equal(row.issueCount, 0);
    return row;
  };
  for (const easing of ['linear', 'smooth', 'hold']) {
    const result = await preview(keyPut(easing));
    assert.equal(result.keyframeCount, 24);
    assert.deepEqual(result.keyframe, { layerId: 'L004', offset: 6, x: 10, y: 15, width: 60, height: 40, opacity: 25, easing });
  }
  assert.equal((await preview(keyPut('hold', { offset: 0 }))).keyframeCount, 25);
  const removed = await preview(keyRemove());
  assert.equal(removed.keyframeCount, 23); assert.deepEqual(removed.removedKeyframe, { layerId: 'L004', offset: 6 });
  const update = await preview(transitionPut());
  assert.equal(update.transitionCount, 1);
  assert.deepEqual(update.transition, { clipId: 'V002', kind: 'dissolve', durationFrames: 6, tail: 'hold' });
  const hard = await preview(transitionRemove());
  assert.equal(hard.transitionCount, 0); assert.equal(hard.removedTransitionClipId, 'V002');
  assert.equal((await preview(layerRemove())).keyframeCount, 0);
  assert.deepEqual(await f.run(motion('keyframes.page')), before);
  assert.deepEqual(await f.run(motion('transitions.page')), transitions);
  assert.ok(f.grants.every(grant => grant.length === 1 && grant[0] === 'studio.world.read'));
  assert.equal(f.content, original);
});

test('native motion rejects cross-scope calls, invalid edits, stale media, revoked reads, conflicts and cancellation', native, async t => {
  const options = await motionSequence(), f = fixture(t, options);
  for (const input of [{ ...keyPut(), scope: 'film' }, { ...layerPlace(), scope: 'film-motion' }]) {
    await assert.rejects(f.run(input), diagnostic('leselang_execution_failed'));
  }
  assert.equal(f.reads.length, 0);
  for (const input of [poses(144), keyPut('linear', { x: 41 }), keyPut('smooth', { opacity: 101 }),
    keyPut('hold', { offset: 78 }), keyPut('hold', { offset: 18446744073709551615n }), keyRemove(1),
    transitionPut({ clip_id: 'V001' }), transitionPut({ duration_frames: 73 }), transitionPut({ tail: 'loop' }),
    transitionPut({ kind: 'unknown' }), transitionRemove('missing')]) {
    await assert.rejects(f.run(input), diagnostic('film_episode_invalid'));
  }
  const denied = fixture(t, { ...options, deny: true }), changed = fixture(t, { ...options, changed: true });
  const mismatch = fixture(t, { ...options, change: raw => { raw.content += ' '; } });
  const stale = fixture(t, { ...options, episode: { ...options.episode, title: 'Changed' } });
  const missing = fixture(t, { ...options, change: raw => { raw.assets = [picture]; } });
  const pages = [motion('keyframes.page'), motion('transitions.page')];
  const resolved = [poses(75), keyPut(), keyRemove(), transitionPut(), transitionRemove()];
  for (const page of pages) {
    const rows = (await f.run(page)).map(JSON.parse);
    assert.deepEqual((await stale.run(page)).map(JSON.parse), rows.map(row => ({ ...row, sourceRevision: digest(stale.content) })));
    assert.deepEqual((await missing.run(page)).map(JSON.parse), rows);
  }
  for (const input of resolved) {
    await assert.rejects(stale.run(input), diagnostic('leselang_film_cut_stale'));
    await assert.rejects(missing.run(input), diagnostic('leselang_film_cut_invalid'));
  }
  for (const input of [...pages, ...resolved]) {
    await assert.rejects(denied.run(input), diagnostic('leselang_execution_failed'));
    await assert.rejects(changed.run(input), diagnostic('leselang_world_changed'));
    await assert.rejects(mismatch.run(input), diagnostic('leselang_world_changed'));
    await assert.rejects(f.service.run(input, { signal: AbortSignal.abort() }), diagnostic('leselang_cancelled'));
  }
  assert.equal(denied.reads.length, 0);
  const controller = new AbortController();
  const cancelled = fixture(t, { ...options, change: () => controller.abort() });
  await assert.rejects(cancelled.service.run(keyPut(), { signal: controller.signal }), diagnostic('leselang_cancelled'));
  assert.deepEqual(cancelled.reads, [id]);
});

const jobId = '22222222-2222-4222-8222-222222222222';
const renderPlan = motion('render.plan', selected);
const renderStatus = motion('render.status', { ...selected, job_id: jobId });

test('concurrent timeline, motion and output reads share one saved episode but poll live progress', async () => {
  const { episode, change } = await motionSequence(), content = text(episode), sourceRevision = digest(content);
  const view = { worldId, revision, objects: [{ id, typeRef: 'io.viento.document/episode', documentRefs: [{ sourceRevision }] }] };
  let reads = 0, polls = 0, plan;
  const handlers = createLeselangFilmHandlers({ scope: 'film-motion', view, signal: new AbortController().signal,
    filmEpisode: async ({ episodeObjectId }) => {
      assert.equal(episodeObjectId, id);
      reads++;
      const raw = { worldId, revision, content, sourceRevision, documents: [scene, { id, type: 'episode', revision: sourceRevision }] };
      change(raw);
      return raw;
    },
    filmRenderStatus: async job => {
      assert.equal(job, jobId);
      return { ...plan, jobId, episodeObjectId: id, status: 'running', completedFrames: ++polls };
    },
  });
  const run = async (name, args = {}) => JSON.parse(await handlers['studio.film.' + name]({ ...selected, ...args }));
  const [saved, preview, render, delivery] = await Promise.all([
    run('cut.summary', latest), run('transition.remove', { clip_id: 'V002' }), run('render.plan'), run('delivery.plan'),
  ]);
  assert.equal(saved.transitionCount, 1);
  assert.equal(preview.transitionCount, 0);
  assert.equal(preview.parentId, saved.id);
  assert.equal(render.cutId, saved.id);
  assert.equal(delivery.eligible, false);
  for (const row of [saved, preview, render, delivery]) assert.equal(row.sourceRevision, sourceRevision);
  assert.equal(polls, 0);
  plan = render;
  for (const frames of [1, 2]) {
    const status = await run('render.status', { job_id: jobId });
    assert.equal(status.completedFrames, frames);
    assert.equal(status.cutId, saved.id);
  }
  assert.deepEqual(await run('cut.summary', latest), saved);
  assert.equal(reads, 1);
});

test('the local renderer is probed only for motion control and a disabled port stays unavailable', native, async t => {
  let probes = 0;
  const f = fixture(t, { ...await motionSequence(),
    filmRenderStatus: () => assert.fail('Disabled job status must not be read'),
    canReadFilmRenderStatus: () => { probes++; return false; },
  });
  await f.service.catalog({ scope: 'film' });
  assert.equal(probes, 0);
  const { control } = await f.service.catalog({ scope: 'film-motion' });
  assert.equal(probes, 1);
  const available = name => control.operations.find(row => row.name === 'studio.film.' + name).available;
  assert.equal(available('render.status'), false);
  assert.equal(available('render.plan'), true);
  assert.equal(available('delivery.plan'), true);
  await assert.rejects(f.run(renderStatus), diagnostic('leselang_domain_unavailable'));
});

test('native render queries match the latest saved cut and expose bounded progress without download authority', native, async t => {
  const options = await motionSequence(), original = text(options.episode), sourceRevision = digest(original);
  let job, reads = 0;
  const f = fixture(t, { ...options, filmRenderStatus: value => { assert.equal(value, jobId); reads++; return job; } });
  const { control } = await f.service.catalog({ scope: 'film-motion' });
  assert.ok(control.operations.every(row => row.available));
  assert.deepEqual(control.operations.filter(row => row.name.startsWith('studio.film.render.')).map(row => [row.name, row.effect]),
    [['studio.film.render.plan', 'read'], ['studio.film.render.status', 'read']]);
  const { fingerprint, ...plan } = JSON.parse(await f.run(renderPlan));
  assert.equal(reads, 0); assert.match(fingerprint, /^sha256:[a-f0-9]{64}$/);
  assert.deepEqual(plan, { worldId, revision, sourceRevision, cutId: 'C003', rate, width: 1080, height: 1920,
    totalFrames: 144, durationSeconds: 6, assetCount: 2 });
  const saved = { cutId: plan.cutId, sourceRevision, fingerprint, totalFrames: plan.totalFrames };
  const complete = { status: 'completed', completedFrames: 144, bytes: 1234, sha256: 'b'.repeat(64) };
  const hidden = { fileName: '/private/file', path: '/private/location', downloadUrl: '/private/url', log: '/private/log' };
  for (const state of [{ status: 'running', completedFrames: 4 }, { status: 'cancelled', completedFrames: 8 },
    { status: 'failed', completedFrames: 9, errorCode: 'film_render_media' }, complete]) {
    job = { ...saved, jobId, episodeObjectId: id, ...hidden, ...state };
    assert.deepEqual(JSON.parse(await f.run(renderStatus)), { ...saved, ...state });
  }
  assert.equal(reads, 4);
  for (const patch of [{ episodeObjectId: sceneId }, { jobId: sceneId }, { cutId: 'C002' },
    { sourceRevision: revision }, { fingerprint: digest('other') }, { totalFrames: 145 }]) {
    job = { ...saved, jobId, episodeObjectId: id, ...complete, ...patch };
    await assert.rejects(f.run(renderStatus), diagnostic(patch.episodeObjectId || patch.jobId
      ? 'leselang_directory_entry_missing' : 'film_render_conflict'));
  }
  for (const patch of [{ status: 'unknown' }, { completedFrames: 145 }, { bytes: -1 }, { sha256: '/private/log' }]) {
    job = { ...saved, jobId, episodeObjectId: id, ...complete, ...patch };
    await assert.rejects(f.run(renderStatus), diagnostic('leselang_domain_unavailable'));
  }
  assert.ok(f.grants.every(grant => grant.length === 1 && grant[0] === 'studio.world.read'));
  assert.equal(f.content, original);
});

test('native render queries refuse unfenced, stale or denied reads and cannot control the job', native, async t => {
  const options = await motionSequence();
  let reads = 0;
  options.filmRenderStatus = () => { reads++; throw new Error('/private/file'); };
  const f = fixture(t, options), denied = fixture(t, { ...options, deny: true });
  const stale = fixture(t, { ...options, episode: { ...options.episode, title: 'Changed' } });
  const mismatch = fixture(t, { ...options, change: raw => { raw.content += ' '; } });
  const changed = fixture(t, { ...options, changed: true });
  for (const input of [renderPlan, renderStatus]) {
    await assert.rejects(f.run({ ...input, scope: 'film' }), diagnostic('leselang_execution_failed'));
    await assert.rejects(f.run({ ...input, expectedRevision: digest('old') }), diagnostic('leselang_world_changed'));
    await assert.rejects(f.service.run(input, { signal: AbortSignal.abort() }), diagnostic('leselang_cancelled'));
    await assert.rejects(denied.run(input), diagnostic('leselang_execution_failed'));
    await assert.rejects(stale.run(input), diagnostic('film_render_conflict'));
    await assert.rejects(mismatch.run(input), diagnostic('leselang_world_changed'));
  }
  for (const command of ['start', 'cancel', 'download']) {
    await assert.rejects(f.run(motion('render.' + command, selected)), diagnostic('leselang_execution_failed'));
  }
  assert.equal(f.reads.length + denied.reads.length + reads, 0);
  const empty = fixture(t, { episode: { ...episode(), budgetMs: 6000 } });
  await assert.rejects(empty.run(renderPlan), diagnostic('film_render_invalid'));
  const controller = new AbortController();
  const stopped = fixture(t, { ...options, filmRenderStatus: () => controller.abort() });
  await assert.rejects(stopped.service.run(renderStatus, { signal: controller.signal }), diagnostic('leselang_cancelled'));
  assert.deepEqual(stopped.reads, [id]);
  await assert.rejects(changed.run(renderPlan), diagnostic('leselang_world_changed'));
  await assert.rejects(f.run(renderStatus), error => diagnostic('leselang_domain_unavailable')(error)
    && !JSON.stringify(error.payload).includes('/private/'));
  assert.equal(reads, 1);
});

const reviewsPage = (offset = 0) => motion('reviews.page', selected, offset);
const reviewCompare = (left_index = 0, right_index = 1) => motion('review.compare', { ...selected, left_index, right_index });
const deliveryPlan = motion('delivery.plan', selected);

async function reviewSequence() {
  const saved = await savedSequence();
  const [first, second] = [footage, { ...footage, id: picture.id, revision: digest('new-movie') }]
    .map((asset, i) => ({ ...asset, path: 'private/' + i + '.mp4', name: 'private-name-' + i }));
  const directory = { assets: [first, second], documents: [scene] };
  async function review(asset, decision) {
    const content = text(saved);
    const { fingerprint } = await prepareFilmTimeline(await prepareFilmHandoff(content, directory), saved.cuts.at(-1), directory);
    saved.reviews.push(await addFilmReview(content, directory, { assetId: asset.id, fingerprint, decision,
      silent: 'private-visual', sound: 'private-audio', url: decision === 'published' ? 'https://example.org/private-release' : '' }));
  }
  await review(first, 'candidate');
  const cut = saved.cuts[0];
  saved.cuts.push(nextFilmCut(editFilmCut(cut, { type: 'trim', clipId: 'V001', sourceIn: 0, sourceOut: 24 }), cut));
  for (const decision of ['candidate', 'approved', 'master', 'authorized', 'published']) await review(second, decision);
  return { episode: saved, change: raw => { raw.assets = structuredClone(directory.assets); } };
}

test('native receipt history and comparison preserve edit and movie identities without private delivery data', native, async t => {
  const options = await reviewSequence(), f = fixture(t, options);
  const { control } = await f.service.catalog({ scope: 'film-motion' });
  assert.deepEqual(control.operations.slice(-3).map(row => [row.name, row.effect, row.available]),
    [['studio.film.reviews.page', 'read', true], ['studio.film.review.compare', 'read', true],
      ['studio.film.delivery.plan', 'read', true]]);
  const { reviews } = options.episode;
  const sourceRevision = digest(f.content);
  const row = index => {
    const { version, assetId, assetRevision, decision, fingerprint } = reviews[index];
    return { index, cutId: index ? 'C002' : 'C001', version, assetId, assetRevision, decision, fingerprint,
      current: index === reviews.length - 1, available: true };
  };
  const history = (await f.run(reviewsPage())).map(JSON.parse);
  assert.deepEqual(history, reviews.map((_, i) => ({ sourceRevision, ...row(i) })));
  assert.deepEqual((await f.run(reviewsPage(3))).map(JSON.parse), history.slice(3));
  assert.deepEqual(await f.run(reviewsPage(6)), []);
  assert.deepEqual(JSON.parse(await f.run(reviewCompare())), {
    sourceRevision, left: row(0), right: row(1), sameMovie: false, sameEdit: false });
  assert.deepEqual(JSON.parse(await f.run(reviewCompare(5, 1))), {
    sourceRevision, left: row(5), right: row(1), sameMovie: true, sameEdit: true });
  const { assetId, assetRevision, decision, fingerprint } = reviews.at(-1);
  assert.deepEqual(JSON.parse(await f.run(deliveryPlan)), {
    worldId, revision, sourceRevision, eligible: true, cutId: 'C002', assetId, assetRevision, decision, fingerprint, reviewCount: 5 });
  assert.ok(f.grants.every(grant => grant.length === 1 && grant[0] === 'studio.world.read'));
  assert.equal(f.content, text(options.episode));
  const candidate = fixture(t, { ...options, episode: { ...options.episode, reviews: reviews.slice(0, 2) } });
  assert.deepEqual(JSON.parse(await candidate.run(deliveryPlan)), { worldId, revision, sourceRevision: digest(candidate.content),
    eligible: false, reason: 'film_delivery_ineligible' });
});

test('native delivery checks paginate large histories and reject stale registrations, forged chains and invalid indices', native, async t => {
  const options = await reviewSequence();
  const large = structuredClone(options.episode);
  large.reviews.unshift(...Array(30).fill(large.reviews[0]));
  const f = fixture(t, { ...options, episode: large });
  const indices = [];
  while (indices.length < large.reviews.length) {
    const page = await f.run(reviewsPage(indices.length));
    assert.ok(page.length > 0 && Buffer.byteLength(page.join('')) <= 4096);
    indices.push(...page.map(item => JSON.parse(item).index));
  }
  assert.deepEqual(indices, large.reviews.map((_, index) => index));
  for (const input of [reviewCompare(1, 1), reviewCompare(36, 0), reviewCompare(0, 9007199254740992)]) {
    await assert.rejects(f.run(input), diagnostic('film_delivery_invalid'));
  }
  const stale = fixture(t, { ...options, change: raw => { options.change(raw); raw.assets[1].revision = revision; } });
  const history = (await stale.run(reviewsPage())).map(JSON.parse);
  assert.equal(history[0].available, true);
  assert.equal(history[1].available, false);
  assert.ok(history.every(row => !row.current));
  for (const input of [reviewCompare(), deliveryPlan]) await assert.rejects(stale.run(input), diagnostic('film_delivery_conflict'));
  const forged = structuredClone(options.episode);
  forged.reviews[2].sound = '';
  await assert.rejects(fixture(t, { ...options, episode: forged }).run(deliveryPlan), diagnostic('film_delivery_conflict'));
});

test('delivery reads reject mutation authority, missing grants, stale source and cancellation before and during a query', native, async t => {
  const options = await reviewSequence();
  const f = fixture(t, options), denied = fixture(t, { ...options, deny: true });
  const mismatch = fixture(t, { ...options, change: raw => { raw.content += ' '; } });
  const changed = fixture(t, { ...options, changed: true });
  for (const input of [reviewsPage(), reviewCompare(), deliveryPlan]) {
    await assert.rejects(f.run({ ...input, scope: 'film' }), diagnostic('leselang_execution_failed'));
    await assert.rejects(f.run({ ...input, expectedRevision: digest('prior') }), diagnostic('leselang_world_changed'));
    await assert.rejects(denied.run(input), diagnostic('leselang_execution_failed'));
    await assert.rejects(mismatch.run(input), diagnostic('leselang_world_changed'));
    await assert.rejects(changed.run(input), diagnostic('leselang_world_changed'));
    await assert.rejects(f.service.run(input, { signal: AbortSignal.abort() }), diagnostic('leselang_cancelled'));
    const controller = new AbortController();
    const stopped = fixture(t, { ...options, change: raw => { options.change(raw); controller.abort(); } });
    await assert.rejects(stopped.service.run(input, { signal: controller.signal }), diagnostic('leselang_cancelled'));
    assert.deepEqual(stopped.reads, [id]);
  }
  for (const command of ['render.import', 'review.approve', 'delivery.download']) {
    await assert.rejects(f.run(motion(command, selected)), diagnostic('leselang_execution_failed'));
  }
  assert.equal(f.reads.length + denied.reads.length, 0);
});
