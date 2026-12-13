// First Physics2D creation through the real cached Rust Lese VM and the same
// saved-directory / preview / explicit publisher used by ordinary GUI authoring.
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
import { createScenePhysics2DCreationService } from '../lib/scene-physics2d-creation-service.mjs';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { LESELANG_OPERATIONS, LESELANG_TASK_OPERATIONS, LESELANG_PHYSICS2D_PROPOSE_CAPABILITY } from '../../engine/leselang-control.mjs';
import { describeLeselangControl } from '../../engine/leselang-control-manifest.mjs';
import { createScenePhysics2DCreationRequest, validateScenePhysics2DCreationResult } from '../../engine/scene-physics2d-creation-contract.mjs';
import { createScenePhysics2DCreationBodiesDraft } from '../../engine/scene-physics2d-create-plan.mjs';
import { physics2DFixture, fingerprint, sceneId } from './helpers/world-physics2d-create-fixture.mjs';
const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const available = typeof worker === 'string' && path.isAbsolute(worker)
  && await fs.access(worker, fs.constants.X_OK).then(() => true, () => false);
const native = { skip: !available ? 'Set VIENTO_LESELANG_TEST_WORKER for the actual Rust compiler and VM.' : false };
const hash = value => createHash('sha256').update(value).digest('hex');
const diagnostic = code => error => error.errorCode === code || error.payload?.diagnostics?.some(row => row.code === code);
const changedRevision = `sha256:${'e'.repeat(64)}`;
const names = ['studio.physics2d.creation.summary', 'studio.physics2d.creation.targets.page', 'studio.physics2d.propose_create'];
const source = 'fn main(scene_object_id: string, document_type: string, source_path: string, content: string) = studio.physics2d.propose_create(scene_object_id: scene_object_id, document_type: document_type, source_path: source_path, content: content)';
const summarySource = 'fn main(scene_object_id: string) = studio.physics2d.creation.summary(scene_object_id: scene_object_id)';
function platformer(f, schemaVersion = 6) {
  const [player, platform] = structuredClone(f.manifest.bodies);
  player.collisionResponse = 'slide';
  player.characterMotion = { kind: 'platformer', gravity: 980, jumpSpeed: 360, maxFallSpeed: 1200 };
  platform.kind = 'static'; platform.shape = { kind: 'box', size: [180, 20] }; platform.layer = 1;
  if (schemaVersion >= 4) platform.oneWay = { margin: 2 };
  if (schemaVersion === 5) platform.platformMotion = { kind: 'horizontal', offsetX: 120, speed: 60 };
  if (schemaVersion === 6) platform.platformMotion = { kind: 'vertical', offsetY: -128, speed: 60 };
  return { ...f.manifest, schemaVersion, bodies: [player, platform] };
}
const contentOf = document => '\uFEFF' + JSON.stringify(document, null, 2).replaceAll('\n', '\r\n') + '\r\n';
const gate = () => { let resolve; return { promise: new Promise(done => { resolve = done; }), resolve }; };
async function fixture(t, options = {}) {
  const f = await physics2DFixture(t);
  if (options.existing) await f.execute(f.input);
  const query = createWorldQueryService(f.root), creation = createScenePhysics2DCreationService(f.root);
  const view = await query({ command: 'world.inspect' }), commands = [], grants = [], reads = { world: 0, creation: 0 };
  let permitted = options.permitted !== false;
  const service = createLeselangService({
    queryWorld: async payload => { const value = await query(payload); reads.world++; return options.query ? options.query(value, reads.world) : value; },
    executeWorldCommand: async command => { commands.push(structuredClone(command)); return options.execute ? options.execute(command, f.execute) : f.execute(command); },
    inspectPhysics2DCreation: options.noCreation ? undefined : async payload => {
      reads.creation++; const raw = await creation.inspect(payload); return options.creation ? options.creation(structuredClone(raw)) : raw;
    },
    canPropose: () => permitted,
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }),
      createHost: settings => createNodeOperationHost({ ...settings, grants: () => {
        const list = typeof options.grants === 'function' ? options.grants(settings.grants()) : options.grants ?? settings.grants(); grants.push([...list]); return list;
      } }) }),
  });
  t.after(() => service.dispose());
  const request = (content = f.input.content) => ({ source, arguments: { scene_object_id: sceneId, document_type: f.input.documentType, source_path: f.input.sourcePath, content },
    expectedWorldId: view.worldId, expectedRevision: view.revision, allowProposals: true });
  const read = (program, arguments_ = { scene_object_id: sceneId }) => service.run({ ...request(), source: program, arguments: arguments_, allowProposals: false });
  return { ...f, service, query, creation, view, reads, commands, grants, request, read, setPermitted: value => { permitted = value; } };
}

test('Physics2D appends three typed signatures with an independent proposal grant and unchanged task scope', () => {
  assert.equal(LESELANG_OPERATIONS.length, 32);
  assert.equal(hash(JSON.stringify(LESELANG_OPERATIONS.slice(0, 29))), '730796969384586c9a2b1590107f71f8ea319110f2994987303c1b065fa08723');
  assert.equal(hash(JSON.stringify(LESELANG_TASK_OPERATIONS.slice(0, 3))), 'f287f90fc8b14aa224630a2a8d99bdf22da4b2667da7cdc42a19b8ed42f3c0db');
  assert.deepEqual(LESELANG_OPERATIONS.slice(29), [
    { name: names[0], parameters: { scene_object_id: 'string' }, result: 'string', capability: 'studio.world.read' },
    { name: names[1], parameters: { scene_object_id: 'string', offset: 'integer' }, result: 'string_list', capability: 'studio.world.read' },
    { name: names[2], parameters: { scene_object_id: 'string', document_type: 'string', source_path: 'string', content: 'string' }, result: 'string', capability: LESELANG_PHYSICS2D_PROPOSE_CAPABILITY },
  ]);
  const ready = describeLeselangControl({ runtimeAvailable: true, canPropose: true, physics2DCreationAvailable: true });
  assert.ok(ready.operations.slice(29).every(row => row.available));
  assert.equal(ready.operations[31].command, 'physics2d.create');
  const missing = describeLeselangControl({ runtimeAvailable: true, canPropose: true });
  for (const row of missing.operations.slice(29)) assert.deepEqual(row.unavailableReasons, ['physics2d_creation_unavailable']);
  const denied = describeLeselangControl({ runtimeAvailable: true, physics2DCreationAvailable: true });
  assert.deepEqual(denied.operations[31].unavailableReasons, ['proposal_policy_denied']);
  assert.ok(denied.operations.slice(29, 31).every(row => row.available));
  assert.deepEqual(ready.apply, { action: 'apply', input: 'proposalId', explicit: true, singleDispatch: true, unknownOutcome: 'refresh-before-next-action' });
});

test('shared receipt verification keeps GUI actor default and admits only an explicit descriptor-safe trusted host actor', async t => {
  const f = await fixture(t), catalog = await f.creation.inspect({ sceneObjectId: sceneId });
  const request = createScenePhysics2DCreationRequest(catalog, { objectId: f.input.objectId, documentType: f.input.documentType, sourcePath: f.input.sourcePath, content: f.input.content });
  const sourceRevision = `sha256:${hash(request.content)}`, gui = await f.execute(request);
  assert.equal(validateScenePhysics2DCreationResult(gui, request, catalog, sourceRevision).status, 'preview');
  const actorRef = { kind: 'tool', id: 'viento-leselang' }, toolRequest = { ...request, actorRef }, tool = await f.execute(toolRequest);
  assert.throws(() => validateScenePhysics2DCreationResult(tool, toolRequest, catalog, sourceRevision), { errorCode: 'scene_physics2d_creation_invalid' });
  assert.equal(validateScenePhysics2DCreationResult(tool, toolRequest, catalog, sourceRevision, { actorRef }).status, 'preview');
  assert.throws(() => validateScenePhysics2DCreationResult(tool, toolRequest, catalog, sourceRevision, { actorRef: { kind: 'tool', id: 'other-host' } }), { errorCode: 'scene_physics2d_creation_invalid' });
  let calls = 0; const getter = {}; Object.defineProperty(getter, 'actorRef', { enumerable: true, get() { calls++; return actorRef; } });
  const actorGetter = {}; Object.defineProperty(actorGetter, 'kind', { enumerable: true, get() { calls++; return 'tool'; } }); actorGetter.id = actorRef.id;
  for (const options of [getter, { actorRef: actorGetter }, { actorRef, extra: true }, { actorRef: { kind: 'invalid', id: actorRef.id } }, null]) {
    assert.throws(() => validateScenePhysics2DCreationResult(tool, toolRequest, catalog, sourceRevision, options), { errorCode: 'scene_physics2d_creation_invalid' });
  }
  assert.equal(calls, 0);
});

test('real Rust VM discovers exact saved scene targets and ready-manifest metadata with no author writes', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root);
  const summary = await f.read(summarySource);
  const value = JSON.parse(summary.report.result.value), catalog = await f.creation.inspect({ sceneObjectId: sceneId });
  assert.deepEqual(value.featureVersions, { collisionResponse: 2, characterMotion: 3, oneWay: 4, horizontal: 5, vertical: 6 });
  assert.equal(value.status, 'empty'); assert.equal(value.manifest, null); assert.equal(value.targetCount, 2);
  assert.deepEqual(value.scene, catalog.scene); assert.deepEqual(value.documentTypes, catalog.documentTypes); assert.deepEqual(summary.proposals, []);
  const page = await f.read('fn main(scene_object_id: string) = studio.physics2d.creation.targets.page(scene_object_id: scene_object_id, offset: 0)');
  assert.deepEqual(page.report.result.value.map(JSON.parse), catalog.targets);
  const empty = await f.read('fn main(scene_object_id: string) = studio.physics2d.creation.targets.page(scene_object_id: scene_object_id, offset: 18446744073709551615)');
  assert.deepEqual(empty.report.result.value, []);
  assert.equal(f.commands.length, 0); assert.deepEqual(await fingerprint(f.root), before);
  assert.ok(f.grants.every(list => list.length === 1 && list[0] === 'studio.world.read'));
  const saved = await fixture(t, { existing: true }), savedBefore = await fingerprint(saved.root);
  const existing = await saved.read(summarySource);
  const metadata = JSON.parse(existing.report.result.value); assert.equal(metadata.status, 'ready'); assert.equal(metadata.manifest.bodyCount, 2);
  assert.equal(metadata.manifest.schemaVersion, 1);
  assert.deepEqual(metadata.manifest.motionCounts, { characterMotion: 0, oneWay: 0, horizontal: 0, vertical: 0 });
  assert.equal(metadata.manifest.content, undefined); assert.deepEqual(await fingerprint(saved.root), savedBefore);
});

test('physics discovery preserves all existing directory metadata at the native scalar limit', native, async t => {
  const extra = [];
  const f = await fixture(t, { existing: true, creation: row => { row.documentTypes.push(...extra); return row; } });
  const before = await fingerprint(f.root), base = JSON.parse((await f.read(summarySource)).report.result.value);
  delete base.featureVersions; delete base.manifest.schemaVersion; delete base.manifest.motionCounts;
  while (Buffer.byteLength(JSON.stringify(base)) < 4032) {
    const type = { id: 'entry' + extra.length, label: '场景'.repeat(4) };
    extra.push(type); base.documentTypes.push(type);
  }
  const result = await f.read(summarySource);
  assert.ok(Buffer.byteLength(result.report.result.value) <= 4096);
  assert.deepEqual(JSON.parse(result.report.result.value), base);
  extra.push({ id: 'overflow', label: '界'.repeat(32) });
  await assert.rejects(f.read(summarySource), diagnostic('leselang_scalar_limit'));
  assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust VM reviews two bodies through the shared creation request and explicit opaque apply changes exactly three files once', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root), result = await f.service.run(f.request());
  assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 1); assert.equal(result.proposals.length, 1);
  const p = result.proposals[0]; assert.equal(p.command, 'physics2d.create'); assert.equal(p.content, f.input.content);
  assert.equal(p.sceneObjectId, sceneId); assert.deepEqual(p.changes.map(row => row.kind), ['physics2d.create', 'relation.add']);
  assert.equal(JSON.parse(p.content.replace(/^\uFEFF/, '')).bodies.length, 2);
  const catalog = await f.creation.inspect({ sceneObjectId: sceneId });
  const expected = createScenePhysics2DCreationRequest(catalog, { objectId: p.objectId, documentType: p.documentType, sourcePath: p.sourcePath, content: p.content });
  assert.deepEqual(f.commands[0], { ...expected, actorRef: { kind: 'tool', id: 'viento-leselang' } });
  assert.deepEqual(await fingerprint(f.root), before);
  const exported = f.service.proposalApplyRequest({ proposalId: p.id }); exported.content = '{}'; p.content = '{}';
  for (const patch of [{ content: '{}' }, { command: 'property.set' }, { root: '/tmp' }]) await assert.rejects(f.service.apply({ proposalId: p.id, ...patch }), diagnostic('leselang_request_invalid'));
  const applied = await f.service.apply({ proposalId: p.id }); assert.equal(applied.status, 'applied');
  assert.equal(await fs.readFile(path.join(f.root, f.input.sourcePath), 'utf8'), f.input.content);
  assert.equal(f.commands.length, 2); assert.equal(f.commands[1].mode, 'apply'); assert.equal(f.commands[1].content, f.input.content);
  const after = await fingerprint(f.root), changed = Object.keys(after).filter(file => !file.startsWith('.viento/') && after[file] !== before[file]).sort();
  assert.deepEqual(changed, [f.input.sourcePath, `metadata/documents/${p.objectId}.json`, `metadata/documents/${sceneId}.json`].sort());
  const sceneRecord = await fs.readFile(path.join(f.root, `metadata/documents/${sceneId}.json`), 'utf8');
  assert.ok(sceneRecord.includes('900719925474099312345')); assert.ok(sceneRecord.includes('\r\n')); assert.ok(sceneRecord.includes('保留'));
  await assert.rejects(f.service.apply({ proposalId: p.id }), diagnostic('leselang_proposal_missing'));
  assert.equal(f.commands.filter(row => row.mode === 'apply').length, 1);
});

test('real Rust VM reviews first platformer physics, preserves the approved bytes and reads back motion counts', native, async t => {
  for (const version of [3, 4, 5, 6]) {
    const f = await fixture(t), before = await fingerprint(f.root), document = platformer(f, version);
    const gui = createScenePhysics2DCreationBodiesDraft({ sceneObjectId: sceneId,
      bodies: document.bodies.map(({ id, ...body }) => ({ bodyId: id, ...body })) });
    assert.equal(gui.ok, true); assert.deepEqual(JSON.parse(gui.content), document);
    const content = contentOf(document).replace('"gravity": 980', '"gravity": 9.8e2');
    const run = await f.service.run(f.request(content));
    assert.equal(run.status, 'verified'); assert.equal(run.proposals.length, 1);
    const proposal = run.proposals[0];
    assert.equal(proposal.content, content); assert.equal(f.commands[0].mode, 'preview');
    assert.deepEqual(await fingerprint(f.root), before);
    const receipt = await f.service.apply({ proposalId: proposal.id });
    assert.equal(receipt.status, 'applied');
    assert.equal(await fs.readFile(path.join(f.root, f.input.sourcePath), 'utf8'), content);
    await assert.rejects(f.service.apply({ proposalId: proposal.id }), diagnostic('leselang_proposal_missing'));
    await assert.rejects(f.read(summarySource), diagnostic('leselang_world_changed'));
    const current = await f.query({ command: 'world.inspect' });
    const result = await f.service.run({ ...f.request(), source: summarySource, arguments: { scene_object_id: sceneId },
      expectedRevision: current.revision, allowProposals: false });
    assert.deepEqual(result.proposals, []); assert.deepEqual(f.grants.at(-1), ['studio.world.read']);
    const { manifest } = JSON.parse(result.report.result.value);
    assert.equal(manifest.objectId, proposal.objectId); assert.equal(manifest.sourceRevision, 'sha256:' + hash(content));
    assert.equal(manifest.schemaVersion, version); assert.equal(manifest.content, undefined);
    assert.deepEqual(manifest.motionCounts, { characterMotion: 1, oneWay: Number(version >= 4),
      horizontal: Number(version === 5), vertical: Number(version === 6) });
    assert.deepEqual(f.commands.map(row => row.mode), ['preview', 'apply']);
  }
});

test('real Rust VM rejects invalid platformer declarations before preview and verifies saved motion against source bytes', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root);
  for (const change of [
    player => { delete player.collisionResponse; },
    player => { player.collisionResponse = 'stop'; },
    player => { player.characterMotion.gravity = 0; },
    player => { player.oneWay = { margin: 1 }; },
    (_, platform) => { platform.kind = 'sensor'; },
    (_, platform) => { platform.shape = { kind: 'circle', radius: 40 }; },
    (_, platform) => { platform.oneWay.margin = 0; },
    (_, platform) => { platform.platformMotion.offsetX = 100; },
    (_, platform) => { platform.platformMotion.offsetY = 0; },
    (_, platform, doc) => { doc.schemaVersion = 5; },
  ]) {
    const doc = platformer(f); change(...doc.bodies, doc);
    await assert.rejects(f.service.run(f.request(contentOf(doc))), diagnostic('leselang_physics2d_create_invalid'));
  }
  assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
  const stale = await fixture(t, { existing: true, creation: row => { row.manifest.content += '\n'; return row; } });
  await assert.rejects(stale.read(summarySource), diagnostic('leselang_world_changed'));
  assert.deepEqual(stale.commands, []);
});

test('real Rust VM enforces proposal opt-in and the dedicated grant before domain reads or commands', native, async t => {
  for (const options of [{ permitted: false }, { grants: ['studio.world.read', 'studio.property.propose', 'studio.behavior.propose'] }]) {
    const f = await fixture(t, options), before = await fingerprint(f.root);
    await assert.rejects(f.service.run(f.request(contentOf(platformer(f)))), diagnostic('leselang_execution_failed'));
    assert.equal(f.reads.creation, 0); assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
  }
  const noOptIn = await fixture(t), before = await fingerprint(noOptIn.root);
  await assert.rejects(noOptIn.service.run({ ...noOptIn.request(), allowProposals: false }), diagnostic('leselang_execution_failed'));
  assert.equal(noOptIn.reads.creation, 0); assert.deepEqual(await fingerprint(noOptIn.root), before);
  const missing = await fixture(t, { noCreation: true });
  await assert.rejects(missing.read(summarySource), diagnostic('leselang_domain_unavailable'));
});

test('real Rust VM rejects wrong scene membership, malformed native physics, used scene, and source/path/type bounds without author changes', native, async t => {
  const f = await fixture(t), before = await fingerprint(f.root);
  for (const update of [
    { content: '{}' }, { content: f.input.content.replace(sceneId, f.manifest.bodies[0].id) },
    { content: f.input.content.replace(f.manifest.bodies[1].instanceId, f.manifest.bodies[1].id) },
    { content: f.input.content.replace('"radius": 40', '"radius": 0') },
    { source_path: '../escape.json' }, { document_type: 'missing' },
  ]) await assert.rejects(f.service.run({ ...f.request(), arguments: { ...f.request().arguments, ...update } }), diagnostic('leselang_physics2d_create_invalid'));
  await assert.rejects(f.service.run(f.request('中'.repeat(1400))), diagnostic('leselang_request_invalid'));
  assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
  const existing = await fixture(t, { existing: true }), existingBefore = await fingerprint(existing.root);
  await assert.rejects(existing.service.run(existing.request()), diagnostic('leselang_physics2d_create_invalid'));
  assert.deepEqual(existing.commands, []); assert.deepEqual(await fingerprint(existing.root), existingBefore);
});

test('real Rust VM rejects source revision conflicts, forged directory provenance and late World changes', native, async t => {
  const early = await fixture(t), request = early.request(); request.expectedRevision = changedRevision;
  await assert.rejects(early.service.run(request), diagnostic('leselang_world_changed')); assert.equal(early.reads.creation, 0);
  for (const creation of [raw => ({ ...raw, baseRevision: changedRevision }), raw => ({ ...raw, scene: { ...raw.scene, sourceRevision: changedRevision } }),
    raw => ({ ...raw, targets: raw.targets.map(row => ({ ...row, sourcePath: 'documents/wrong.md' })) })]) {
    const f = await fixture(t, { creation }), before = await fingerprint(f.root);
    await assert.rejects(f.service.run(f.request()), diagnostic('leselang_world_changed')); assert.deepEqual(await fingerprint(f.root), before); assert.deepEqual(f.commands, []);
  }
  const late = await fixture(t, { query: (value, count) => count === 2 ? { ...value, revision: changedRevision } : value }), before = await fingerprint(late.root);
  await assert.rejects(late.service.run(late.request()), diagnostic('leselang_world_changed'));
  assert.equal(late.commands.length, 1); assert.equal(late.commands[0].mode, 'preview'); assert.deepEqual(await fingerprint(late.root), before);
});

test('real Rust VM rejects incomplete reverse registration, assets, source hash and object/scene/proposal preview closure', native, async t => {
  const corruptions = [
    value => { value.changes[0].record.relations = []; },
    value => { value.changes[0].record.assetBindings = [{ assetId: sceneId, role: 'unexpected' }]; },
    value => { value.changes[0].afterSourceRevision = changedRevision; },
    value => { value.changes[0].record.sourcePath = 'documents/wrong.json'; },
    value => { value.object.id = sceneId; },
    value => { value.object.documentRefs[0].sourceRevision = changedRevision; },
    value => { value.scene.documentRefs[0].sourceRevision = changedRevision; },
    value => { value.scene.provenance.descriptor.relations = []; },
    value => { value.relation.properties.slot = 'camera2d'; },
    value => { value.proposal.preconditions.pop(); },
    value => { value.proposal.actorRef.id = 'other-host'; },
  ];
  for (const mutate of corruptions) {
    const f = await fixture(t, { execute: async (command, execute) => { const value = await execute(command); mutate(value); return value; } });
    const before = await fingerprint(f.root);
    await assert.rejects(f.service.run(f.request()), diagnostic('leselang_preview_invalid'));
    assert.equal(f.commands.length, 1); assert.equal(f.commands[0].mode, 'preview'); assert.deepEqual(await fingerprint(f.root), before);
  }
});

test('real Rust VM cancellation abandons a pending directory read without publishing a proposal or touching author bytes', native, async t => {
  const entered = gate(), released = gate(), controller = new AbortController();
  const f = await fixture(t, { creation: async raw => { entered.resolve(); await released.promise; return raw; } }), before = await fingerprint(f.root);
  const pending = f.service.run(f.request(contentOf(platformer(f))), { signal: controller.signal });
  await entered.promise; controller.abort(); released.resolve();
  await assert.rejects(pending, diagnostic('leselang_cancelled')); assert.deepEqual(f.commands, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('real Rust VM admits only one proposal and discards a staged preview when live proposal permission is revoked', native, async t => {
  const double = await fixture(t), request = double.request(), before = await fingerprint(double.root);
  request.source = source.replace('= studio.', '= bind(first: studio.') + ', body: studio.physics2d.propose_create(scene_object_id: scene_object_id, document_type: document_type, source_path: source_path, content: content))';
  await assert.rejects(double.service.run(request), diagnostic('leselang_proposal_limit'));
  assert.equal(double.commands.length, 1); assert.equal(double.commands[0].mode, 'preview'); assert.deepEqual(await fingerprint(double.root), before);
  let revoked; const f = await fixture(t, { execute: async (command, execute) => { const result = await execute(command); revoked.setPermitted(false); return result; } }); revoked = f;
  const original = await fingerprint(f.root); await assert.rejects(f.service.run(f.request()), diagnostic('leselang_proposal_forbidden'));
  assert.equal(f.commands.length, 1); assert.deepEqual(await fingerprint(f.root), original);
});

test('real Rust VM proposal apply rejects later World changes and lost apply receipts are unknown and never redispatched', native, async t => {
  const f = await fixture(t), run = await f.service.run(f.request(contentOf(platformer(f)))), id = run.proposals[0].id;
  await fs.appendFile(path.join(f.root, f.scenePath), '\n');
  const before = await fingerprint(f.root); await assert.rejects(f.service.apply({ proposalId: id }), diagnostic('leselang_world_changed'));
  assert.deepEqual(await fingerprint(f.root), before); assert.equal(f.commands.filter(row => row.mode === 'apply').length, 0);
  await assert.rejects(f.service.apply({ proposalId: id }), diagnostic('leselang_proposal_missing'));
  const unknown = await fixture(t, { execute: async (command, execute) => { const result = await execute(command); if (command.mode === 'apply') throw Error('Lost physics create receipt'); return result; } });
  const proposed = await unknown.service.run(unknown.request()), proposalId = proposed.proposals[0].id;
  await assert.rejects(unknown.service.apply({ proposalId }), error => error.errorCode === 'leselang_apply_unknown' && error.payload.outcome === 'unknown');
  assert.equal(await fs.readFile(path.join(unknown.root, unknown.input.sourcePath), 'utf8'), unknown.input.content);
  await assert.rejects(unknown.service.apply({ proposalId }), diagnostic('leselang_proposal_missing'));
  assert.equal(unknown.commands.filter(row => row.mode === 'apply').length, 1);
});

test('real Rust VM local CLI exports the same exact physics apply request without executing it', native, async t => {
  const f = await fixture(t), file = path.join(f.root, 'physics-create.lese'); await fs.writeFile(file, source);
  const before = await fingerprint(f.root), content = contentOf(platformer(f, 5));
  const result = await promisify(execFile)(process.execPath, [new URL('../leselang.mjs', import.meta.url).pathname, '--root', f.root, '--source', file, '--allow-proposals',
    '--arg', `scene_object_id=${sceneId}`, '--arg', `document_type=${f.input.documentType}`, '--arg', `source_path=${f.input.sourcePath}`, '--arg', `content=${content}`],
  { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } });
  const output = JSON.parse(result.stdout), p = output.proposals[0]; assert.equal(p.command, 'physics2d.create'); assert.equal(p.applyRequest.command, 'physics2d.create');
  assert.equal(p.applyRequest.mode, 'apply'); assert.equal(p.applyRequest.content, content); assert.equal(p.applyRequest.objectId, p.objectId);
  assert.deepEqual(p.applyRequest.actorRef, { kind: 'tool', id: 'viento-leselang' }); assert.deepEqual(await fingerprint(f.root), before);
});
