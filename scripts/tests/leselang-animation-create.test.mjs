// Opt into the actual registered worker. Every run has its own disposable project.
import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createSceneAnimationCreationService } from '../lib/scene-animation-creation-service.mjs';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { LESELANG_ANIMATION_OPERATIONS, LESELANG_ANIMATION_SCOPE as scope,
  LESELANG_ANIMATION_PROPOSE_CAPABILITY, LESELANG_OPERATIONS, captureLeselangRun } from '../../engine/leselang-control.mjs';
import { createSceneAnimationCreationDraft } from '../../engine/scene-animation-create-plan.mjs';
import { createSceneAnimationCreationRequest, validateSceneAnimationCreationResult } from '../../engine/scene-animation-creation-contract.mjs';
import { animationFixture, fingerprint, sceneId } from './helpers/world-animation-create-fixture.mjs';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const available = typeof worker === 'string' && path.isAbsolute(worker)
  && await fs.access(worker, fs.constants.X_OK).then(() => true, () => false);
const native = { skip: !available ? 'Set VIENTO_LESELANG_TEST_WORKER for the actual Rust compiler and VM.' : false };
const hash = value => createHash('sha256').update(value).digest('hex');
const diagnostic = code => error => error.errorCode === code || error.payload?.diagnostics?.some(row => row.code === code);
const changedRevision = `sha256:${'e'.repeat(64)}`;
const creationSource = 'fn main(scene: string, doc: string, path: string, settings: string) = studio.animation.propose_create(scene_object_id: scene, document_type: doc, source_path: path, settings: settings)';
const summary = 'fn main(scene: string) = studio.animation.creation.summary(scene_object_id: scene)';
const page = (kind, offset = 0) => 'fn main(scene: string) = studio.animation.creation.' + kind + '.page(scene_object_id: scene, offset: ' + offset + ')';
const actorRef = { kind: 'tool', id: 'viento-leselang' };
const defaultSettings = targets => ({ durationSeconds: 2.5, loop: true,
  tracks: targets.map(({ instanceId }) => ({ instanceId, property: 'rotation2d', endValue: 360 })) });
const gate = () => { let resolve; return { promise: new Promise(done => { resolve = done; }), resolve }; };
async function fixture(t, options = {}) {
  const f = await animationFixture(t, options.version);
  if (options.existing) await f.execute(f.input);
  const query = createWorldQueryService(f.root), creation = createSceneAnimationCreationService(f.root);
  const view = await query({ command: 'world.inspect' }), commands = [], grants = [], reads = { world: 0, creation: 0 };
  let permitted = options.permitted !== false;
  const service = createLeselangService({
    queryWorld: async payload => { const value = await query(payload); reads.world++; return options.query ? options.query(value, reads.world) : value; },
    executeWorldCommand: async command => { commands.push(structuredClone(command)); return options.execute ? options.execute(command, f.execute) : f.execute(command); },
    inspectAnimationCreation: options.noCreation ? undefined : async payload => {
      reads.creation++; const raw = await creation.inspect(payload); return options.creation ? options.creation(structuredClone(raw)) : raw;
    },
    canPropose: () => permitted,
    runtime: createNodeLeselangRuntime({ resolveTool: async () => available ? { available: true, executable: worker, protocolVersion: 4 }
      : { available: false, reason: 'not_installed' },
      createHost: settings => createNodeOperationHost({ ...settings, grants: () => {
        const list = typeof options.grants === 'function' ? options.grants(settings.grants()) : options.grants ?? settings.grants(); grants.push([...list]); return list;
      } }) }),
  });
  t.after(() => service.dispose());
  const catalog = await creation.inspect({ sceneObjectId: sceneId });
  const settings = defaultSettings(catalog.targets);
  const request = (params = settings, overrides = {}) => ({ scope, source: creationSource, arguments: {
    scene: sceneId, doc: f.input.documentType, path: f.input.sourcePath,
    settings: typeof params === 'string' ? params : JSON.stringify(params), ...overrides,
  }, expectedWorldId: view.worldId, expectedRevision: view.revision, allowProposals: true });
  const read = (source, expectedRevision = view.revision) => service.run({ ...request(), source,
    arguments: { scene: sceneId }, expectedRevision, allowProposals: false });
  return { ...f, service, catalog, settings, query, view, reads, commands, grants, request, read, setPermitted: value => { permitted = value; } };
}

test('animation-create keeps write authority separate from the default and read-only registries', async t => {
  const f = await fixture(t);
  assert.equal(LESELANG_OPERATIONS.length, 32);
  assert.equal(LESELANG_ANIMATION_OPERATIONS.length, 5);
  const [a, b, c, d, propose] = LESELANG_ANIMATION_OPERATIONS;
  for (const item of [a, b, c, d]) assert.equal(item.capability, 'studio.world.read');
  assert.equal(propose.capability, LESELANG_ANIMATION_PROPOSE_CAPABILITY);
  assert.equal(captureLeselangRun(f.request()).allowProposals, true);
  assert.throws(() => captureLeselangRun({ ...f.request(), scope: 'menu-edit' }), diagnostic('leselang_request_invalid'));
  assert.throws(() => captureLeselangRun({ ...f.request(), scope: 'world' }), diagnostic('leselang_request_invalid'));
  const catalog = await f.service.catalog({ scope });
  assert.deepEqual(catalog.operations, LESELANG_ANIMATION_OPERATIONS);
  assert.equal(catalog.control.operations.at(-1).command, 'animation.create');
  assert.equal(catalog.control.apply.singleDispatch, true);
  f.setPermitted(false);
  const denied = await f.service.catalog({ scope });
  assert.equal(denied.canPropose, false);
  assert.ok(denied.control.operations.at(-1).unavailableReasons.includes('proposal_policy_denied'));
  const missing = await fixture(t, { noCreation: true });
  const unavailable = await missing.service.catalog({ scope });
  assert.ok(unavailable.control.operations.every(row => !row.available && row.unavailableReasons.includes('animation_creation_unavailable')));
  assert.equal(unavailable.canPropose, false);
});

test('native VM reads the saved catalog and proposes the same ordered tracks as the form, then applies exactly once', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root);
  const info = JSON.parse((await f.read(summary)).report.result.value);
  assert.equal(info.status, 'empty'); assert.equal(info.manifest, null); assert.equal(info.targetCount, 2);
  assert.deepEqual(info.scene, f.catalog.scene);
  const values = async (kind, offset = 0, revision) => (await f.read(page(kind, offset), revision)).report.result.value.map(JSON.parse);
  assert.deepEqual(await values('types'), f.catalog.documentTypes);
  assert.deepEqual(await values('targets'), f.catalog.targets);
  assert.deepEqual(await values('targets', 1), f.catalog.targets.slice(1));
  assert.deepEqual(await values('tracks'), []);
  const run = await f.service.run(f.request());
  assert.equal(run.scope, scope); assert.equal(run.status, 'verified'); assert.equal(run.report.effects, 1);
  assert.equal(run.proposals.length, 1);
  const p = run.proposals[0];
  assert.equal(p.command, 'animation.create');
  assert.equal(p.id, run.report.result.value);
  const doc = JSON.parse(p.content);
  const planned = createSceneAnimationCreationDraft({ sceneObjectId: sceneId, ...f.settings,
    tracks: f.settings.tracks.map((item, i) => ({ ...item, trackId: doc.tracks[i].id })) });
  assert.equal(planned.content, p.content);
  const ordinary = createSceneAnimationCreationRequest(f.catalog, { objectId: p.objectId, documentType: p.documentType,
    sourcePath: p.sourcePath, content: planned.content });
  assert.deepEqual(f.commands[0], { ...ordinary, actorRef });
  assert.deepEqual(await fingerprint(f.root), before);
  const token = { proposalId: p.id };
  f.service.proposalApplyRequest(token).content = '{}'; p.content = '{}';
  await assert.rejects(f.service.apply({ ...token, content: '{}' }), diagnostic('leselang_request_invalid'));
  const result = await f.service.apply(token);
  assert.equal(result.status, 'applied'); assert.equal(result.result.receipt.state, 'committed');
  assert.deepEqual(f.commands, [{ ...ordinary, actorRef }, { ...ordinary, actorRef, mode: 'apply' }]);
  const after = await fingerprint(f.root);
  assert.deepEqual(Object.keys(after).filter(key => !key.startsWith('.viento/') && before[key] !== after[key]).sort(),
    [p.sourcePath, 'metadata/documents/' + p.objectId + '.json', f.files[2]].sort());
  assert.equal(await fs.readFile(path.join(f.root, p.sourcePath), 'utf8'), planned.content);
  assert.match(await fs.readFile(path.join(f.root, f.files[2]), 'utf8'), /900719925474099312345.*保留/);
  await assert.rejects(f.service.apply(token), diagnostic('leselang_proposal_missing'));
  const revision = result.result.revision;
  const saved = JSON.parse((await f.read(summary, revision)).report.result.value);
  assert.equal(saved.status, 'ready'); assert.equal(saved.manifest.trackCount, 2);
  assert.equal(saved.manifest.sourceRevision, 'sha256:' + hash(planned.content));
  assert.deepEqual(await values('tracks', 0, revision), doc.tracks.map(t => ({ trackId: t.id, instanceId: t.instanceId,
    property: t.property, interpolation: 'linear', keyframeCount: 2 })));
  await assert.rejects(f.service.run({ ...f.request(), expectedRevision: revision }), diagnostic('leselang_animation_create_invalid'));
  assert.deepEqual(await fingerprint(f.root), after);
});


test('native preview requires the dedicated grant, enabled port, per-run opt-in and continuous permission', native, async t => {
  for (const options of [{ permitted: false }, { noCreation: true }, { allow: false },
    { grants: ['studio.world.read', 'studio.property.propose', 'studio.physics2d.propose'] }]) {
    const f = await fixture(t, options), before = await fingerprint(f.root);
    await assert.rejects(f.service.run({ ...f.request(), allowProposals: options.allow !== false }), diagnostic('leselang_execution_failed'));
    assert.equal(f.reads.creation, 0); assert.equal(f.commands.length, 0);
    assert.deepEqual(await fingerprint(f.root), before);
  }
  const f = await fixture(t, { execute: async (command, execute) => {
    const result = await execute(command); f.setPermitted(false); return result;
  } });
  const before = await fingerprint(f.root);
  await assert.rejects(f.service.run(f.request()), diagnostic('leselang_proposal_forbidden'));
  assert.equal(f.commands.length, 1); assert.equal(f.commands[0].mode, 'preview');
  assert.deepEqual(await fingerprint(f.root), before);
});

test('native VM refuses ambiguous settings, unknown tracks, duplicate channels and invalid endpoints before preview', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root), { tracks } = f.settings;
  const track = tracks[0];
  const bad = [{ ...f.settings, durationSeconds: 0 }, { ...f.settings, loop: 'true' },
    { ...f.settings, actorRef }, JSON.stringify(f.settings).replace('{', '{"loop":false,'),
    ...[[], [track, track], [{ ...track, instanceId: sceneId }], [{ ...track, trackId: sceneId }],
      [{ ...track, endValue: '360' }], [{ ...track, endValue: 36001 }], [{ ...track, property: 'spriteFrame2d' }],
      [{ ...track, property: 'offset2d', endValue: [0] }], Array(33).fill(track)]
      .map(tracks => ({ ...f.settings, tracks }))];
  for (const settings of bad) await assert.rejects(f.service.run(f.request(settings)), diagnostic('leselang_animation_create_invalid'));
  for (const extra of [{ path: '../outside.json' }, { path: 'documents/invalid.txt' }, { doc: 'no-such-type' }]) {
    await assert.rejects(f.service.run(f.request(f.settings, extra)), diagnostic('leselang_animation_create_invalid'));
  }
  assert.equal(f.commands.length, 0);
  assert.deepEqual(await fingerprint(f.root), before);
});

test('animation preview checks the exact tool actor and both registration directions', async t => {
  const f = await fixture(t), command = { ...f.input, actorRef, mode: 'preview' };
  const preview = await f.execute(command), digest = 'sha256:' + hash(command.content);
  const check = (result, options) => validateSceneAnimationCreationResult(result, command, f.catalog, digest, options);
  assert.throws(() => check(preview));
  assert.throws(() => check(preview, { actorRef: f.input.actorRef }));
  let accesses = 0;
  assert.throws(() => check(preview, { get actorRef() { accesses++; return actorRef; } }));
  assert.equal(accesses, 0);
  assert.equal(check(preview, { actorRef }).status, 'preview');
  for (const mutate of [
    value => { value.changes[0].record.relations = []; },
    value => { value.changes[1].relation.kind = 'behavior'; },
    value => { value.changes[0].afterSourceRevision = changedRevision; },
    value => { value.proposal.preconditions.pop(); },
    value => { value.proposal.actorRef.id = 'other-tool'; },
  ]) {
    const bad = structuredClone(preview); mutate(bad);
    assert.throws(() => check(bad, { actorRef }));
  }
});

test('native VM binds membership, names, source revisions and the preview to the observed World', native, async t => {
  for (const mutate of [
    value => { value.scene.sourceRevision = changedRevision; },
    value => { value.targets.forEach(target => { target.name += ' replaced'; }); },
    value => { value.baseRevision = changedRevision; },
  ]) {
    const f = await fixture(t, { creation: value => { mutate(value); return value; } });
    const before = await fingerprint(f.root);
    await assert.rejects(f.service.run(f.request()), diagnostic('leselang_world_changed'));
    assert.equal(f.commands.length, 0); assert.deepEqual(await fingerprint(f.root), before);
  }
  const broken = await fixture(t, { execute: async (command, execute) => {
    const raw = await execute(command); raw.changes[0].record.relations = []; return raw;
  } });
  await assert.rejects(broken.service.run(broken.request()), diagnostic('leselang_preview_invalid'));
  const stale = await fixture(t, { query: (view, count) => count === 2 ? { ...view, revision: changedRevision } : view });
  const before = await fingerprint(stale.root);
  await assert.rejects(stale.service.run(stale.request()), diagnostic('leselang_world_changed'));
  assert.equal(stale.commands.length, 1);
  assert.deepEqual(await fingerprint(stale.root), before);
});

test('native VM cancels pending animation reads and never publishes a second proposal', native, async t => {
  const entered = gate(), release = gate(), controller = new AbortController();
  const f = await fixture(t, { creation: async catalog => { entered.resolve(); await release.promise; return catalog; } });
  const before = await fingerprint(f.root);
  const task = f.service.run(f.request(), { signal: controller.signal });
  await Promise.race([entered.promise, task]);
  const rejected = assert.rejects(task, diagnostic('leselang_cancelled'));
  controller.abort(); release.resolve(); await rejected;
  assert.equal(f.commands.length, 0);
  const request = f.request(), call = creationSource.split(' = ')[1];
  request.source = creationSource.replace('= studio.', '= bind(first: studio.') + ', body: ' + call + ')';
  await assert.rejects(f.service.run(request), diagnostic('leselang_proposal_limit'));
  assert.deepEqual(f.commands.map(row => row.mode), ['preview']);
  assert.deepEqual(await fingerprint(f.root), before);
});

test('native preview cannot be applied over a scene edit, cancelled before dispatch or used after permission loss', native, async t => {
  const f = await fixture(t);
  const { id } = (await f.service.run(f.request())).proposals[0], token = { proposalId: id };
  await assert.rejects(f.service.apply(token, { signal: AbortSignal.abort() }), diagnostic('leselang_cancelled'));
  f.setPermitted(false);
  await assert.rejects(f.service.apply(token), diagnostic('leselang_proposal_forbidden'));
  f.setPermitted(true);
  await fs.appendFile(path.join(f.root, f.scenePath), '\n');
  const before = await fingerprint(f.root);
  await assert.rejects(f.service.apply(token), diagnostic('leselang_world_changed'));
  await assert.rejects(f.service.apply(token), diagnostic('leselang_proposal_missing'));
  assert.deepEqual(f.commands.map(row => row.mode), ['preview']);
  assert.deepEqual(await fingerprint(f.root), before);
});

test('lost, cancelled or inconsistent native apply receipts stay unknown with only one dispatch', native, async t => {
  for (const failure of ['lost', 'cancelled', 'mismatch']) {
    const controller = new AbortController();
    const f = await fixture(t, { execute: async (command, execute) => {
      const value = await execute(command);
      if (command.mode === 'apply') {
        if (failure === 'lost') throw Error('Dropped response');
        if (failure === 'cancelled') controller.abort();
        if (failure === 'mismatch') value.changes[0].afterText += ' ';
      }
      return value;
    } });
    const p = (await f.service.run(f.request())).proposals[0], token = { proposalId: p.id };
    await assert.rejects(f.service.apply(token, { signal: controller.signal }), err =>
      err.errorCode === 'leselang_apply_unknown' && err.payload.outcome === 'unknown');
    await assert.rejects(f.service.apply(token), diagnostic('leselang_proposal_missing'));
    assert.deepEqual(f.commands.map(row => row.mode), ['preview', 'apply']);
    assert.equal(await fs.readFile(path.join(f.root, p.sourcePath), 'utf8'), p.content);
    const fresh = await f.query({ command: 'world.inspect' });
    assert.equal(JSON.parse((await f.read(summary, fresh.revision)).report.result.value).status, 'ready');
  }
});

test('local CLI lists the animation scope and exports the reviewed apply request without writing', native, async t => {
  const f = await fixture(t), file = path.join(f.root, 'animation-create.lese');
  await fs.writeFile(file, creationSource);
  const before = await fingerprint(f.root);
  const cli = async args => JSON.parse((await promisify(execFile)(process.execPath, [
    new URL('../leselang.mjs', import.meta.url).pathname, '--root', f.root, '--scope', scope, ...args,
  ], { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } })).stdout);
  assert.deepEqual((await cli(['--catalog'])).operations, LESELANG_ANIMATION_OPERATIONS);
  const args = ['--source', file, ...Object.entries(f.request().arguments).flatMap(([key, value]) => ['--arg', key + '=' + value])];
  await assert.rejects(cli(args));
  await assert.rejects(cli([...args, '--allow-proposals', '--expected-revision', changedRevision]));
  const result = await cli([...args, '--allow-proposals', '--expected-revision', f.view.revision]);
  assert.equal(result.scope, scope);
  const p = result.proposals[0];
  assert.equal(p.command, 'animation.create'); assert.equal(p.applyRequest.command, p.command);
  assert.equal(p.applyRequest.mode, 'apply'); assert.equal(p.applyRequest.content, p.content);
  assert.deepEqual(p.applyRequest.actorRef, actorRef); assert.equal(p.applyRequest.objectId, p.objectId);
  assert.deepEqual(await fingerprint(f.root), before);
});
