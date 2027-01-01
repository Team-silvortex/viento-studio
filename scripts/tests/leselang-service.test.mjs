import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { createWorldCommandService } from '../adapters/node-world-commands.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { LESELANG_SOURCE_REVISION, LESELANG_VERSION } from '../lib/leselang-tool.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createSceneBehaviorCreationService } from '../lib/scene-behavior-creation-service.mjs';
import { createSceneAnimationDirectoryService } from '../lib/scene-animation-directory-service.mjs';
import { behaviorFixture, fingerprint, sceneId, scriptId } from './helpers/world-behavior-create-fixture.mjs';
import { LESELANG_LIMITS } from '../../engine/leselang-control.mjs';

// This intentionally artificial carrier exercises the official SDK's wire and
// completion admission. Native tests below exercise the actual Rust VM/compiler.
const peer = String.raw`
import { createInterface } from 'node:readline';
const lines=createInterface({input:process.stdin})[Symbol.asyncIterator]();
const start=JSON.parse((await lines.next()).value);
const emit=(kind,extra)=>process.stdout.write(JSON.stringify({agent_worker_version:4,kind,...extra})+'\n');
let effects=0,result={type:'none',value:null};
const mode=start.source;
const generic=start.arguments.operation;
const specs=generic?[[generic,JSON.parse(start.arguments.parameters),start.arguments.result_type]]:mode==='summary'?[['studio.world.summary',{},'string']]:mode==='valid'?[['studio.world.valid',{},'boolean']]:
 mode==='objects'?[['studio.objects.page',{search:'',type_ref:'',offset:start.arguments.offset||'0'},'string_list']]:
 mode==='read'?[['studio.property.read',{object_id:start.arguments.object,property_path:start.arguments.property},'optional_string']]:
 mode==='noop'||mode==='hang'?[]:[['studio.property.propose_set',{object_id:start.arguments.object,property_path:start.arguments.property,value:start.arguments.value},'string']];
if(mode==='double'||mode==='operation-double')specs.push(specs[0]);
if(specs.some(([name])=>!start.grants.includes(start.operations.find(op=>op.name===name).capability))){emit('error',{error:'missing_capability'});process.stdin.destroy();}
else{
 for(const [operation,args,type] of specs){
  // A real worker gives each request its own challenge, including repeated operations.
  emit('request',{challenge:(effects+1).toString(16).padStart(64,'0'),request:{transport_version:1,...start.scope,request_id:effects+1,budget_ms:5000,operation,arguments:args}});
  const wire=JSON.parse((await lines.next()).value);
  if(wire.reply.status!=='ok'){emit('error',{error:'callback_rejected'});process.stdin.destroy();process.exit(0);}
  effects++;result={type,value:wire.reply.value};
 }
 if(mode==='error-after'||mode==='operation-error-after'){emit('error',{error:'deliberate_after_callback'});process.stdin.destroy();}
 else if(mode==='hang'||mode==='cancel-after'||mode==='operation-cancel-after'){await new Promise(()=>{});}
 else{
  emit('report',{report_json:JSON.stringify({schema_version:1,kind:'operation_task_run',profile:start.profile,result,effects:effects+(mode==='forged'?1:0),fuel_remaining:9990})});
  if(mode==='trailing')process.stdout.write('unexpected trailing bytes\n');
  process.stdin.destroy();
 }
}
`;
const nativeWorker = process.env.VIENTO_LESELANG_TEST_WORKER;
const nativeAvailable = typeof nativeWorker === 'string' && path.isAbsolute(nativeWorker)
  && await fs.access(nativeWorker, fs.constants.X_OK).then(() => true, () => false);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
async function fingerprints(root) {
  const result = {};
  async function walk(folder) { for (const entry of await fs.readdir(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) await walk(file); else result[path.relative(root, file)] = hash(await fs.readFile(file));
  } }
  await walk(root); return result;
}
async function fixture(t, options = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-leselang-service-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const data = JSON.parse(await fs.readFile(new URL('./fixtures/predecessor/v3.json', import.meta.url)));
  for (const [name, content] of Object.entries(data.files)) { const file = path.join(root, name); await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, content); }
  const query = createWorldQueryService(root), execute = createWorldCommandService(root), calls = [], dispatches = [];
  const view = await query({ command: 'world.inspect' });
  const object = view.objects.find(item => Object.values(item.properties).some(field => field.label === '生命'));
  const [key] = Object.entries(object.properties).find(([, field]) => field.label === '生命');
  let permitted = true, clock = 10000;
  const createHost = settings => {
    const registry = { describe: () => settings.registry.describe(), dispatch(...args) { dispatches.push(args[0]); return settings.registry.dispatch(...args); } };
    return createNodeOperationHost({ ...settings, registry, ...(options.native ? {} : { args: ['--input-type=module', '-e', peer, '--'] }) });
  };
  const service = createLeselangService({ queryWorld: options.queryWorld ? query_ => options.queryWorld(query_, query) : query,
    executeWorldCommand: async command => { calls.push(structuredClone(command)); return options.execute ? options.execute(command, execute) : execute(command); },
    runtime: options.runtime || createNodeLeselangRuntime({
      resolveTool: async () => options.unavailable ? { available: false, protocolVersion: 4, reason: 'not_installed' } : { available: true, executable: options.native ? nativeWorker : process.execPath, protocolVersion: 4 },
      createHost }), canPropose: () => permitted, now: () => clock, timeoutMs: 3000 });
  t.after(() => service.dispose());
  const input = source => ({ source, arguments: { object: object.id, property: `/properties/${key}`, value: '125' },
    expectedWorldId: view.worldId, expectedRevision: view.revision, allowProposals: true });
  return { root, service, query, execute, calls, dispatches, view, object, input,
    setPermitted(value) { permitted = value; }, advance(ms) { clock += ms; } };
}
const errorCode = code => error => error.errorCode === code;

test('catalog reflects thirty-two operations and tool availability without executing a worker or writing', async t => {
  const f = await fixture(t, { unavailable: true }), before = await fingerprints(f.root);
  const catalog = await f.service.catalog();
  assert.equal(catalog.supported, true); assert.equal(catalog.available, false); assert.equal(catalog.profile, 'lese.operations');
  assert.equal(catalog.operations.length, 32); assert.deepEqual(catalog.world, { id: f.view.worldId, revision: f.view.revision });
  assert.deepEqual(await fingerprints(f.root), before); assert.equal(f.calls.length, 0);
  await assert.rejects(f.service.run(f.input('summary')), errorCode('leselang_worker_unavailable'));
});

test('fake carrier: saved snapshot queries and proposal preparation are zero-write, application consumes an immutable opaque ID', async t => {
  const f = await fixture(t), before = await fingerprints(f.root);
  const summary = await f.service.run(f.input('summary'));
  assert.equal(summary.status, 'verified'); assert.equal(summary.report.profile, 'lese.operations');
  assert.equal(JSON.parse(summary.report.result.value).id, f.view.worldId); assert.deepEqual(summary.proposals, []);
  const run = await f.service.run(f.input('proposal')), proposal = run.proposals[0];
  assert.equal(run.report.result.value, proposal.id); assert.equal(proposal.beforeValue, '100'); assert.equal(proposal.afterValue, '125');
  assert.deepEqual(await fingerprints(f.root), before); assert.equal(f.calls[0].mode, 'preview');
  for (const replacement of [{ value: '999' }, { root: '/tmp' }, { expectedRevision: f.view.revision }]) {
    await assert.rejects(f.service.apply({ proposalId: proposal.id, ...replacement }), errorCode('leselang_request_invalid'));
  }
  const applied = await f.service.apply({ proposalId: proposal.id });
  assert.equal(applied.status, 'applied'); assert.equal(f.calls.filter(command => command.mode === 'apply').length, 1);
  const after = await fingerprints(f.root), changed = Object.keys(before).filter(key => before[key] !== after[key]);
  assert.deepEqual(changed, ['documents/characters/traveler.md']);
  assert.match(await fs.readFile(path.join(f.root, changed[0]), 'utf8'), /生命：125/);
  await assert.rejects(f.service.apply({ proposalId: proposal.id }), errorCode('leselang_proposal_missing'));
  assert.equal(f.calls.filter(command => command.mode === 'apply').length, 1);
});

test('fake carrier: grants deny proposals before callbacks and pagination never rounds unsigned offsets', async t => {
  const f = await fixture(t);
  await assert.rejects(f.service.run({ ...f.input('proposal'), allowProposals: false }), errorCode('leselang_execution_failed'));
  assert.deepEqual(f.dispatches, []); assert.deepEqual(f.calls, []);
  const run = await f.service.run({ ...f.input('objects'), arguments: { offset: '18446744073709551615' } });
  assert.deepEqual(run.report.result, { type: 'string_list', value: [] });
  const read = await f.service.run(f.input('read')); assert.equal(read.report.result.value, '100');
});

test('fake carrier: program errors, extra proposals, forged reports and trailing output never publish staged proposals', async t => {
  const f = await fixture(t), before = await fingerprints(f.root);
  for (const mode of ['double', 'error-after', 'forged', 'trailing']) {
    const beforeCalls = f.calls.length;
    await assert.rejects(f.service.run(f.input(mode)), error => error.errorCode === 'leselang_execution_failed' && error.payload.diagnostics.length === 1
      && (mode !== 'double' || error.payload.diagnostics[0].code === 'leselang_proposal_limit'));
    assert.ok(f.calls.length - beforeCalls <= 1, 'at most one preview callback');
  }
  assert.deepEqual(await fingerprints(f.root), before); assert.ok(f.calls.every(command => command.mode === 'preview'));
});

test('stale input and changed saved-world verification reject before publication', async t => {
  const f = await fixture(t);
  await assert.rejects(f.service.run({ ...f.input('proposal'), expectedWorldId: 'world:other' }), errorCode('leselang_world_changed'));
  assert.deepEqual(f.dispatches, []);
  let reads = 0;
  const changed = await fixture(t, { queryWorld: async (query, read) => {
    const result = await read(query); if (++reads === 2) return { ...result, revision: `sha256:${'f'.repeat(64)}` }; return result;
  } });
  await assert.rejects(changed.service.run(changed.input('proposal')), errorCode('leselang_world_changed'));
  assert.equal(changed.calls.length, 1); assert.equal(changed.calls[0].mode, 'preview');
});

test('expiry and changed source consume unavailable proposals without publishing; live editor policy is rechecked', async t => {
  const f = await fixture(t);
  const expired = (await f.service.run(f.input('proposal'))).proposals[0]; f.advance(LESELANG_LIMITS.proposalTtlMs);
  await assert.rejects(f.service.apply({ proposalId: expired.id }), errorCode('leselang_proposal_expired'));
  const proposal = (await f.service.run(f.input('proposal'))).proposals[0];
  f.setPermitted(false); await assert.rejects(f.service.apply({ proposalId: proposal.id }), errorCode('leselang_proposal_forbidden'));
  f.setPermitted(true);
  const file = path.join(f.root, 'documents/characters/traveler.md'); await fs.appendFile(file, '\nexternal edit\n');
  await assert.rejects(f.service.apply({ proposalId: proposal.id }), errorCode('leselang_world_changed'));
  await assert.rejects(f.service.apply({ proposalId: proposal.id }), errorCode('leselang_proposal_missing'));
  assert.equal(f.calls.filter(command => command.mode === 'apply').length, 0);
});

test('an application with a lost reply has an unknown outcome and cannot be dispatched again', async t => {
  const f = await fixture(t, { execute: async (command, execute) => {
    const result = await execute(command); if (command.mode === 'apply') throw new Error('simulated lost successful reply'); return result;
  } });
  const proposal = (await f.service.run(f.input('proposal'))).proposals[0];
  await assert.rejects(f.service.apply({ proposalId: proposal.id }), error => error.errorCode === 'leselang_apply_unknown' && error.payload.outcome === 'unknown');
  await assert.rejects(f.service.apply({ proposalId: proposal.id }), errorCode('leselang_proposal_missing'));
  assert.equal(f.calls.filter(command => command.mode === 'apply').length, 1);
  assert.match(await fs.readFile(path.join(f.root, 'documents/characters/traveler.md'), 'utf8'), /生命：125/);
});

test('cancellation and disposal prevent publication of in-flight staged proposals', async t => {
  const controller = new AbortController();
  const f = await fixture(t, { execute: async (command, execute) => {
    const result = await execute(command); setTimeout(() => controller.abort(), 20); return result;
  } });
  const before = await fingerprints(f.root);
  await assert.rejects(f.service.run(f.input('cancel-after'), { signal: controller.signal }), errorCode('leselang_cancelled'));
  assert.deepEqual(await fingerprints(f.root), before);
  const cancelled = new AbortController(); cancelled.abort();
  await assert.rejects(f.service.run(f.input('summary'), { signal: cancelled.signal }), errorCode('leselang_cancelled'));
  f.service.dispose(); await assert.rejects(f.service.catalog(), errorCode('leselang_closed'));
});

const native = { skip: !nativeAvailable ? 'The independently built Leselang worker v4 is unavailable.' : false };
const nativeSource = 'fn main(object: string, property: string, value: string) = studio.property.propose_set(object_id: object, property_path: property, value: value)';
test('native Rust VM binds the original named strings at the UTF-8 byte limits', native, async t => {
  const f = await fixture(t, { native: true }), before = await fingerprints(f.root);
  const caption = '雪🦊\n'.repeat(512);
  const args = { notes: 'n'.repeat(4096), caption, alt: 'a'.repeat(4096), title: 't'.repeat(4096) };
  assert.equal(Buffer.byteLength(caption), LESELANG_LIMITS.argumentBytes);
  assert.equal(Buffer.byteLength(Object.values(args).join('')), LESELANG_LIMITS.argumentTotalBytes);
  const source = 'fn main(caption: string, title: string, alt: string, notes: string) = caption';
  const pending = f.service.run({ ...f.input(source), arguments: args, allowProposals: false });
  args.caption = 'edited after submission';
  const { report, proposals } = await pending;
  assert.deepEqual(report.result, { type: 'string', value: caption });
  assert.equal(report.effects, 0);
  assert.deepEqual(proposals, []);
  assert.deepEqual(f.dispatches, []);
  assert.deepEqual(await fingerprints(f.root), before);
});

test('native Rust VM: real source executes, verifies a zero-write preview, and applies through the existing World publisher', native, async t => {
  const f = await fixture(t, { native: true }), before = await fingerprints(f.root);
  const result = await f.service.run(f.input(nativeSource));
  assert.equal(result.status, 'verified'); assert.equal(result.report.effects, 1); assert.equal(result.report.profile, 'lese.operations');
  assert.deepEqual(await fingerprints(f.root), before);
  assert.equal((await f.service.apply({ proposalId: result.proposals[0].id })).status, 'applied');
  assert.match(await fs.readFile(path.join(f.root, 'documents/characters/traveler.md'), 'utf8'), /生命：125/);
});

test('the pinned compiler locates invalid calls after Unicode without dispatching or exposing the program', native, async t => {
  const runtime = createNodeLeselangRuntime({ resolveTool: async () => ({
    available: true, executable: nativeWorker, protocolVersion: 4, sourceRevision: LESELANG_SOURCE_REVISION,
  }) });
  const f = await fixture(t, { runtime }), before = await fingerprints(f.root);
  for (const [source, code] of [
    ['fn main() = bind(note: "雪🚉", body: studio.world.absent())', 'unknown_operation'],
    ['fn main() = studio.objects.page(search: "雪🚉", type_ref: "", offset: "bad")', 'argument_type_mismatch'],
  ]) {
    await assert.rejects(f.service.run({ ...f.input(source), arguments: {} }), error => {
      assert.equal(error.errorCode, 'leselang_execution_failed');
      const [detail] = error.payload.diagnostics;
      assert.equal(detail.phase, 'compile');
      assert.equal(detail.code, code);
      const { span, utf16 } = detail;
      assert.ok(utf16.start < span.start && utf16.start < utf16.end);
      assert.equal(Buffer.from(source).toString('utf8', span.start, span.end), source.slice(utf16.start, utf16.end));
      if (code === 'unknown_operation') assert.equal(detail.operation, 'studio.world.absent');
      else assert.equal(detail.parameter, 'offset');
      assert.doesNotMatch(JSON.stringify(error.payload), /雪|🚉|fn main/);
      return true;
    });
  }
  let nested = 'x0';
  for (let i = 15; i >= 0; i--) nested = `bind(x${i}: studio.world.valid(), body: ${nested})`;
  await assert.rejects(f.service.run({ ...f.input('fn main() = ' + nested), arguments: {} }), error => {
    assert.equal(error.errorCode, 'leselang_execution_failed');
    assert.deepEqual(error.payload.diagnostics, [{ phase: 'compile', code: 'syntax_call_depth_exceeded' }]);
    return true;
  });
  assert.deepEqual(f.calls, []);
  assert.deepEqual(await fingerprints(f.root), before);
});

test('native Rust compiler: missing proposal capability fails before any callback, and source errors publish nothing', native, async t => {
  const f = await fixture(t, { native: true });
  const source = 'fn main(object: string, property: string, value: string) = bind(read: studio.world.valid(), body: studio.property.propose_set(object_id: object, property_path: property, value: value))';
  await assert.rejects(f.service.run({ ...f.input(source), allowProposals: false }), errorCode('leselang_execution_failed'));
  assert.deepEqual(f.dispatches, []); assert.deepEqual(f.calls, []);
  await assert.rejects(f.service.run(f.input('fn main() = studio.unknown()')), errorCode('leselang_execution_failed'));
  assert.deepEqual(f.dispatches, []);
});

test('one active request gates overlapping runs and applications; proposal IDs are confined to their host instance', async t => {
  const f = await fixture(t), other = await fixture(t);
  const proposal = (await f.service.run(f.input('proposal'))).proposals[0];
  await assert.rejects(other.service.apply({ proposalId: proposal.id }), errorCode('leselang_proposal_missing'));
  const pending = f.service.run(f.input('hang'));
  await assert.rejects(f.service.run(f.input('summary')), errorCode('leselang_busy'));
  await assert.rejects(f.service.apply({ proposalId: proposal.id }), errorCode('leselang_busy'));
  f.service.dispose(); await assert.rejects(pending, errorCode('leselang_cancelled'));
  assert.equal(f.calls.filter(command => command.mode === 'apply').length, 0);
});

test('pending proposals have a bounded capacity and expire before the next admission', async t => {
  const f = await fixture(t);
  for (let index = 0; index < LESELANG_LIMITS.proposals; index++) {
    assert.equal((await f.service.run(f.input('proposal'))).proposals.length, 1);
  }
  await assert.rejects(f.service.run(f.input('proposal')), errorCode('leselang_proposal_capacity'));
  assert.equal(f.calls.filter(command => command.mode === 'apply').length, 0);
  f.advance(LESELANG_LIMITS.proposalTtlMs);
  assert.equal((await f.service.run(f.input('proposal'))).proposals.length, 1);
});

test('native CLI returns a verified proposal and an explicit separate World request without applying it', native, async t => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const f = await fixture(t), sourcePath = path.join(f.root, 'control source.lese');
  await fs.writeFile(sourcePath, nativeSource);
  const before = await fingerprints(f.root), executable = promisify(execFile);
  const cli = new URL('../leselang.mjs', import.meta.url);
  const args = [cli.pathname, '--root', f.root, '--source', sourcePath, '--allow-proposals',
    '--arg', `object=${f.object.id}`, '--arg', `property=${f.input('proposal').arguments.property}`, '--arg', 'value=125'];
  const result = await executable(process.execPath, args, { env: { ...process.env, VIENTO_LESELANG_WORKER: nativeWorker } });
  const run = JSON.parse(result.stdout); assert.equal(run.status, 'verified'); assert.equal(run.proposals.length, 1);
  assert.equal(run.proposals[0].applyRequest.command, 'property.set'); assert.equal(run.proposals[0].applyRequest.mode, 'apply');
  assert.equal(run.proposals[0].applyRequest.value, '125'); assert.deepEqual(await fingerprints(f.root), before);
  await fs.writeFile(sourcePath, 'fn main() = studio.unknown()');
  await assert.rejects(executable(process.execPath, args, { env: { ...process.env, VIENTO_LESELANG_WORKER: nativeWorker } }), error => {
    const report = JSON.parse(error.stderr); return error.code !== 0 && report.errorCode === 'leselang_execution_failed' && report.diagnostics.length === 1;
  });
});


test('cancellation after ordinary World publication returns unknown and consumes the opaque proposal', async t => {
  const controller = new AbortController();
  const f = await fixture(t, { execute: async (command, execute) => {
    const result = await execute(command); if (command.mode === 'apply') controller.abort(); return result;
  } });
  const proposal = (await f.service.run(f.input('proposal'))).proposals[0];
  await assert.rejects(f.service.apply({ proposalId: proposal.id }, { signal: controller.signal }), errorCode('leselang_apply_unknown'));
  await assert.rejects(f.service.apply({ proposalId: proposal.id }), errorCode('leselang_proposal_missing'));
  assert.equal(f.calls.filter(command => command.mode === 'apply').length, 1);
  assert.match(await fs.readFile(path.join(f.root, 'documents/characters/traveler.md'), 'utf8'), /生命：125/);
});

const animationId = '88888888-8888-4888-8888-888888888887';
const clipId = '77777777-7777-4777-8777-777777777777';
async function creationFixture(t, options = {}) {
  const f = await behaviorFixture(t), calls = [], dispatches = [], reads = { creation: 0, animation: 0 };
  f.command = f.input;
  const animation = JSON.parse(await fs.readFile(new URL('../../examples/scene-animation/documents/animations/demo.json', import.meta.url)));
  animation.schemaVersion = 3; animation.clips = [{ id: clipId, name: '待機 / Idle', startSeconds: 0, endSeconds: 1, loop: true }];
  await fs.mkdir(path.join(f.root, 'documents/animations'), { recursive: true });
  await fs.writeFile(path.join(f.root, 'documents/animations/demo.json'), JSON.stringify(animation));
  await fs.copyFile(new URL(`../../examples/scene-animation/metadata/documents/${animationId}.json`, import.meta.url), path.join(f.root, `metadata/documents/${animationId}.json`));
  const recordPath = path.join(f.root, `metadata/documents/${sceneId}.json`), record = JSON.parse(await fs.readFile(recordPath));
  record.relations.push({ kind: 'animation', targetId: animationId, slot: 'visual animation' }); await fs.writeFile(recordPath, JSON.stringify(record));
  const query = createWorldQueryService(f.root), creation = createSceneBehaviorCreationService(f.root), directory = createSceneAnimationDirectoryService(f.root);
  const view = await query({ command: 'world.inspect' }); let permitted = true, clock = 10000;
  const service = createLeselangService({ queryWorld: options.queryWorld ? payload => options.queryWorld(payload, query) : query,
    executeWorldCommand: async command => { calls.push(structuredClone(command)); return options.execute ? options.execute(command, f.execute) : f.execute(command); },
    inspectBehaviorCreation: options.noCreation ? undefined : async payload => { reads.creation++; const value = await creation.inspect(payload); return options.creation ? options.creation(value) : value; },
    inspectAnimationDirectory: async payload => { reads.animation++; const value = await directory.inspect(payload); return options.animation ? options.animation(value) : value; },
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: options.native ? nativeWorker : process.execPath, protocolVersion: 4 }),
    createHost: settings => createNodeOperationHost({ ...settings,
      registry: { describe: () => settings.registry.describe(), dispatch(...args) { dispatches.push(args[0]); return settings.registry.dispatch(...args); } },
      ...(options.native ? {} : { args: ['--input-type=module', '-e', peer, '--'] }) }) }),
    canPropose: () => permitted, now: () => clock, timeoutMs: 5000 });
  t.after(() => service.dispose());
  const input = (operation, parameters, result_type = 'string', source = 'operation') => ({ source,
    arguments: { operation, parameters: JSON.stringify(parameters), result_type }, expectedWorldId: view.worldId, expectedRevision: view.revision, allowProposals: true });
  const content = JSON.stringify({ ...f.manifest, bindings: [{ ...f.manifest.bindings[0], parameters: { clip_id: clipId }, events: [] }] });
  const proposal = (source = 'operation', change = {}) => input('studio.behavior.propose_create', {
    scene_object_id: sceneId, document_type: 'behavior', source_path: f.command.sourcePath, content, ...change }, 'string', source);
  return { ...f, service, calls, dispatches, reads, query, view, content, input, proposal,
    setPermitted(value) { permitted = value; }, advance(ms) { clock += ms; } };
}

test('fake carrier: first-creation directories and shared animation fragment filling are saved, bounded, zero-write reads', async t => {
  const f = await creationFixture(t), before = await fingerprint(f.root), scene = { scene_object_id: sceneId };
  const summary = JSON.parse((await f.service.run(f.input('studio.behavior.creation.summary', scene))).report.result.value);
  assert.equal(summary.scene.objectId, sceneId); assert.equal(summary.instanceCount, 2); assert.equal(summary.sourceCount, 1);
  const instances = (await f.service.run(f.input('studio.behavior.creation.instances.page', { ...scene, offset: '0' }, 'string_list'))).report.result.value;
  assert.equal(instances.length, 2);
  const instance = JSON.parse((await f.service.run(f.input('studio.behavior.creation.instance.summary', { ...scene, instance_id: instances[0] }))).report.result.value);
  assert.equal(instance.instanceId, instances[0]);
  assert.deepEqual((await f.service.run(f.input('studio.behavior.creation.sources.page', { ...scene, offset: '18446744073709551615' }, 'string_list'))).report.result.value, []);
  const source = JSON.parse((await f.service.run(f.input('studio.behavior.creation.source.summary', { ...scene, source_object_id: scriptId }))).report.result.value);
  assert.equal(source.objectId, scriptId); assert.equal(source.sourcePath, f.scriptPath); assert.equal(source.content, undefined);
  assert.deepEqual((await f.service.run(f.input('studio.animation.clips.page', { ...scene, offset: '0' }, 'string_list'))).report.result.value, [clipId]);
  const clip = JSON.parse((await f.service.run(f.input('studio.animation.clip.summary', { ...scene, clip_id: clipId }))).report.result.value);
  assert.equal(clip.name, '待機 / Idle'); assert.equal(clip.loop, true); assert.equal(clip.manifest.content, undefined);
  const fragment = '\ufeff{\r\n  "clip_id" : "", "number":1e+2\r\n}';
  const filled = await f.service.run({ ...f.input('studio.behavior.creation.animation.fill', { ...scene, parameters: fragment, parameter: 'clip_id', clip_id: clipId }), allowProposals: false });
  assert.equal(filled.report.result.value, fragment.replace('""', JSON.stringify(clipId))); assert.deepEqual(filled.proposals, []);
  for (const [parameter, chosen] of [['number', clipId], ['missing', clipId], ['clip_id', sceneId]]) {
    await assert.rejects(f.service.run(f.input('studio.behavior.creation.animation.fill', { ...scene, parameters: fragment, parameter, clip_id: chosen })), errorCode('leselang_execution_failed'));
  }
  assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
});

test('fake carrier: behavior preview reviews full content and both changes; opaque application publishes exactly three files once', async t => {
  const f = await creationFixture(t), before = await fingerprint(f.root), run = await f.service.run(f.proposal()), p = run.proposals[0];
  assert.equal(run.status, 'verified'); assert.equal(p.command, 'behavior.create'); assert.notEqual(p.objectId, f.command.objectId);
  assert.equal(p.sceneObjectId, sceneId); assert.equal(p.content, f.content); assert.equal(p.documentType, 'behavior');
  assert.deepEqual(p.changes.map(item => item.kind), ['behavior.create', 'relation.add']);
  assert.equal(p.changes[0].afterText, f.content); assert.equal(p.changes[0].record.id, p.objectId);
  assert.deepEqual(await fingerprint(f.root), before); assert.equal(f.calls.length, 1); assert.equal(f.calls[0].mode, 'preview');
  const exported = f.service.proposalApplyRequest({ proposalId: p.id }); assert.deepEqual(exported, { ...f.calls[0], mode: 'apply' });
  exported.content = '{}'; p.content = '{}'; p.changes[0].record.id = sceneId;
  for (const patch of [{ content: '{}' }, { command: 'property.set' }, { root: '/tmp' }, { objectId: sceneId }]) {
    await assert.rejects(f.service.apply({ proposalId: p.id, ...patch }), errorCode('leselang_request_invalid'));
  }
  const applied = await f.service.apply({ proposalId: p.id }); assert.equal(applied.status, 'applied');
  assert.equal(f.calls[1].content, f.content); assert.equal(await fs.readFile(path.join(f.root, f.command.sourcePath), 'utf8'), f.content);
  const after = await fingerprint(f.root), changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(key => before[key] !== after[key] && !key.startsWith('.viento/')).sort();
  assert.deepEqual(changed, [f.command.sourcePath, `metadata/documents/${f.calls[0].objectId}.json`, `metadata/documents/${sceneId}.json`].sort());
  await assert.rejects(f.service.apply({ proposalId: p.id }), errorCode('leselang_proposal_missing'));
  assert.equal(f.calls.filter(command => command.mode === 'apply').length, 1);
});

test('fake carrier: behavior capability denial precedes callbacks; invalid content, two proposals and error completion publish nothing', async t => {
  const f = await creationFixture(t), before = await fingerprint(f.root);
  await assert.rejects(f.service.run({ ...f.proposal(), allowProposals: false }), errorCode('leselang_execution_failed'));
  assert.deepEqual(f.dispatches, []); assert.equal(f.reads.creation, 0);
  for (const change of [{ content: '{}' }, { source_path: '../escape.json' }, { document_type: 'missing' },
    { content: f.content.replace(scriptId, sceneId) }, { content: f.content.replace(sceneId, scriptId) }]) {
    await assert.rejects(f.service.run(f.proposal('operation', change)), errorCode('leselang_execution_failed'));
  }
  for (const mode of ['operation-double', 'operation-error-after']) await assert.rejects(f.service.run(f.proposal(mode)), errorCode('leselang_execution_failed'));
  await assert.rejects(f.service.run(f.proposal('operation', { content: '中'.repeat(1400) })), errorCode('leselang_request_invalid'));
  assert.ok(f.calls.every(command => command.mode === 'preview')); assert.deepEqual(await fingerprint(f.root), before);
  const noPort = await creationFixture(t, { noCreation: true });
  await assert.rejects(noPort.service.run(noPort.proposal()), errorCode('leselang_execution_failed')); assert.deepEqual(noPort.dispatches, []);
});

test('fake carrier: domain reads are cached per program and require exact frozen World and scene source provenance', async t => {
  const f = await creationFixture(t);
  const input = f.input('studio.behavior.creation.summary', { scene_object_id: sceneId }, 'string', 'operation-double');
  assert.equal((await f.service.run(input)).report.effects, 2); assert.equal(f.reads.creation, 1);
  const animation = f.input('studio.animation.clips.page', { scene_object_id: sceneId, offset: '0' }, 'string_list', 'operation-double');
  assert.equal((await f.service.run(animation)).report.effects, 2); assert.equal(f.reads.animation, 1);
  for (const options of [
    { creation: raw => ({ ...raw, baseRevision: `sha256:${'0'.repeat(64)}` }) },
    { creation: raw => ({ ...raw, scene: { ...raw.scene, sourceRevision: `sha256:${'0'.repeat(64)}` } }) },
    { creation: raw => ({ ...raw, sources: raw.sources.map(source => ({ ...source, sourceRevision: `sha256:${'0'.repeat(64)}` })) }) },
    { animation: raw => ({ ...raw, revision: `sha256:${'0'.repeat(64)}` }) },
  ]) {
    const changed = await creationFixture(t, options);
    const request = options.animation ? changed.input('studio.animation.clips.page', { scene_object_id: sceneId, offset: '0' }, 'string_list') : changed.proposal();
    await assert.rejects(changed.service.run(request), error => error.errorCode === 'leselang_execution_failed' && error.payload.diagnostics[0].code === 'leselang_world_changed');
    assert.deepEqual(changed.calls, []);
  }
});

test('behavior proposal expiry, changed sources, cancelled completion and unknown publication never replay a command', async t => {
  const expired = await creationFixture(t), p = (await expired.service.run(expired.proposal())).proposals[0]; expired.advance(LESELANG_LIMITS.proposalTtlMs);
  await assert.rejects(expired.service.apply({ proposalId: p.id }), errorCode('leselang_proposal_expired'));
  const stale = await creationFixture(t), old = (await stale.service.run(stale.proposal())).proposals[0];
  await fs.appendFile(path.join(stale.root, 'documents/animations/demo.json'), '\n');
  await assert.rejects(stale.service.apply({ proposalId: old.id }), errorCode('leselang_world_changed'));
  await assert.rejects(stale.service.apply({ proposalId: old.id }), errorCode('leselang_proposal_missing'));
  assert.ok(stale.calls.every(command => command.mode === 'preview'));
  const controller = new AbortController(), cancel = await creationFixture(t, { execute: async (command, execute) => {
    const result = await execute(command); setTimeout(() => controller.abort(), 20); return result;
  } });
  await assert.rejects(cancel.service.run(cancel.proposal('operation-cancel-after'), { signal: controller.signal }), errorCode('leselang_cancelled'));
  const unknown = await creationFixture(t, { execute: async (command, execute) => {
    const result = await execute(command); if (command.mode === 'apply') throw new Error('lost behavior create receipt'); return result;
  } });
  const q = (await unknown.service.run(unknown.proposal())).proposals[0];
  await assert.rejects(unknown.service.apply({ proposalId: q.id }), errorCode('leselang_apply_unknown'));
  await assert.rejects(unknown.service.apply({ proposalId: q.id }), errorCode('leselang_proposal_missing'));
  assert.equal(unknown.calls.filter(command => command.mode === 'apply').length, 1);
  assert.equal(await fs.readFile(path.join(unknown.root, unknown.command.sourcePath), 'utf8'), unknown.content);
});

const nativeCreateSource = 'fn main(scene: string, path: string, content: string) = studio.behavior.propose_create(scene_object_id: scene, document_type: "behavior", source_path: path, content: content)';
test('native Rust VM: named animation directory and shared first-creation fill feed a verified behavior creation and single explicit application', native, async t => {
  const f = await creationFixture(t, { native: true }), before = await fingerprint(f.root);
  const input = (source, arguments_) => ({ source, arguments: arguments_, expectedWorldId: f.view.worldId, expectedRevision: f.view.revision, allowProposals: true });
  const clips = await f.service.run(input('fn main(scene: string) = studio.animation.clips.page(scene_object_id: scene, offset: 0)', { scene: sceneId }));
  assert.deepEqual(clips.report.result.value, [clipId]);
  const filled = await f.service.run(input('fn main(scene: string, params: string, clip: string) = studio.behavior.creation.animation.fill(scene_object_id: scene, parameters: params, parameter: "clip_id", clip_id: clip)', { scene: sceneId, params: '{"clip_id":""}', clip: clipId }));
  assert.equal(JSON.parse(filled.report.result.value).clip_id, clipId); assert.deepEqual(filled.proposals, []);
  const manifest = JSON.parse(f.content); manifest.bindings[0].parameters = JSON.parse(filled.report.result.value); const content = JSON.stringify(manifest);
  const request = input(nativeCreateSource, { scene: sceneId, path: f.command.sourcePath, content });
  await assert.rejects(f.service.run({ ...request, allowProposals: false }), errorCode('leselang_execution_failed'));
  assert.equal(f.calls.length, 0);
  const run = await f.service.run(request); assert.equal(run.proposals[0].command, 'behavior.create'); assert.equal(run.report.effects, 1);
  assert.deepEqual(await fingerprint(f.root), before);
  assert.equal((await f.service.apply({ proposalId: run.proposals[0].id })).status, 'applied');
  assert.equal(await fs.readFile(path.join(f.root, f.command.sourcePath), 'utf8'), content);
});

test('native CLI: behavior apply request preserves the exact verified host command and stays zero-write', native, async t => {
  const { execFile } = await import('node:child_process'), { promisify } = await import('node:util');
  const f = await creationFixture(t), file = path.join(f.root, 'create.lese'); await fs.writeFile(file, nativeCreateSource);
  const before = await fingerprint(f.root);
  const result = await promisify(execFile)(process.execPath, [new URL('../leselang.mjs', import.meta.url).pathname, '--root', f.root, '--source', file, '--allow-proposals',
    '--arg', `scene=${sceneId}`, '--arg', `path=${f.command.sourcePath}`, '--arg', `content=${f.content}`], { env: { ...process.env, VIENTO_LESELANG_WORKER: nativeWorker } });
  const run = JSON.parse(result.stdout), p = run.proposals[0];
  assert.equal(p.applyRequest.command, 'behavior.create'); assert.equal(p.applyRequest.mode, 'apply'); assert.equal(p.applyRequest.objectId, p.objectId);
  assert.equal(p.applyRequest.content, f.content); assert.equal(p.applyRequest.sceneObjectRevision, p.sceneObjectRevision);
  assert.deepEqual(p.applyRequest.actorRef, { kind: 'tool', id: 'viento-leselang' }); assert.deepEqual(await fingerprint(f.root), before);
});

test('behavior preview publication requires exact preview evidence, a fresh unchanged World and live proposal permission', async t => {
  const corrupt = await creationFixture(t, { execute: async (command, execute) => {
    const result = await execute(command); result.changes[0].afterText = '{}'; return result;
  } });
  await assert.rejects(corrupt.service.run(corrupt.proposal()), error => error.errorCode === 'leselang_execution_failed'
    && error.payload.diagnostics[0].code === 'leselang_preview_invalid');
  assert.equal(corrupt.calls.length, 1); assert.equal(corrupt.calls[0].mode, 'preview');
  let reads = 0;
  const stale = await creationFixture(t, { queryWorld: async (payload, query) => {
    const result = await query(payload); return ++reads === 2 ? { ...result, revision: `sha256:${'f'.repeat(64)}` } : result;
  } });
  await assert.rejects(stale.service.run(stale.proposal()), errorCode('leselang_world_changed'));
  assert.equal(stale.calls.length, 1); assert.equal(stale.calls[0].mode, 'preview');
  const revoked = await creationFixture(t, { execute: async (command, execute) => {
    const result = await execute(command); revoked.setPermitted(false); return result;
  } });
  await assert.rejects(revoked.service.run(revoked.proposal()), error => error.errorCode === 'leselang_execution_failed'
    && error.payload.diagnostics[0].code === 'leselang_proposal_forbidden');
  const oversized = await creationFixture(t, { creation: value => ({ ...value, sources: value.sources.map(source => ({ ...source, name: '中'.repeat(1400) })) }) });
  await assert.rejects(oversized.service.run(oversized.input('studio.behavior.creation.source.summary', { scene_object_id: sceneId, source_object_id: scriptId })), error => error.errorCode === 'leselang_execution_failed'
    && error.payload.diagnostics[0].code === 'leselang_scalar_limit');
});

test('native Rust VM: capability admission rejects the whole behavior program before reads, and complete fill output is never truncated', native, async t => {
  const f = await creationFixture(t, { native: true }), before = await fingerprint(f.root);
  const source = 'fn main(scene: string, path: string, content: string) = bind(ready: studio.world.valid(), body: studio.behavior.propose_create(scene_object_id: scene, document_type: "behavior", source_path: path, content: content))';
  const input = { source, arguments: { scene: sceneId, path: f.command.sourcePath, content: f.content },
    expectedWorldId: f.view.worldId, expectedRevision: f.view.revision, allowProposals: false };
  await assert.rejects(f.service.run(input), errorCode('leselang_execution_failed'));
  assert.deepEqual(f.dispatches, []); assert.deepEqual(f.calls, []); assert.equal(f.reads.creation, 0);
  const skeleton = '{"clip_id":"","padding":""}', fragment = skeleton.replace('"padding":""', '"padding":"' + 'x'.repeat(4090 - skeleton.length) + '"');
  assert.equal(Buffer.byteLength(fragment), 4090);
  await assert.rejects(f.service.run({ ...input,
    source: 'fn main(scene: string, params: string, clip: string) = studio.behavior.creation.animation.fill(scene_object_id: scene, parameters: params, parameter: "clip_id", clip_id: clip)',
    arguments: { scene: sceneId, params: fragment, clip: clipId } }), error => error.errorCode === 'leselang_execution_failed'
      && error.payload.diagnostics[0].code === 'leselang_scalar_limit');
  assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprint(f.root), before);
});

// This trusted test adapter deliberately has no executable in its description
// or service options. The SDK carrier inside it remains the artificial peer;
// this proves port substitution, not browser/WASM execution support.
function injectedRuntime({ verify = true, created = () => {}, closed = () => {} } = {}) {
  return { describe: async () => ({ id: 'test-runtime', profile: 'lese.operations', available: true }),
    createHost(settings) {
      assert.equal(Object.hasOwn(settings, 'executable'), false);
      created(settings);
      const { signal, ...options } = settings;
      const host = createNodeOperationHost({ ...options, executable: process.execPath, args: ['--input-type=module', '-e', peer, '--'] });
      return { execute: (...args) => host.execute(...args),
        verify: async (...args) => (await host.verify(...args)) && verify,
        close() { closed(); host.close(); } };
    } };
}

test('trusted runtime injection keeps saved reads, proposal verification and explicit one-time World application independent of tool paths', async t => {
  let constructions = 0, closures = 0;
  const runtime = injectedRuntime({ created: () => constructions++, closed: () => closures++ });
  const f = await fixture(t, { runtime }), before = await fingerprints(f.root);
  const catalog = await f.service.catalog();
  assert.deepEqual(catalog.runtime, { id: 'test-runtime', profile: 'lese.operations', available: true });
  assert.equal(catalog.protocolVersion, null); assert.equal(constructions, 0);
  assert.equal(JSON.stringify(catalog).includes(process.execPath), false);
  assert.equal((await f.service.run(f.input('summary'))).status, 'verified');
  const proposal = (await f.service.run(f.input('proposal'))).proposals[0];
  assert.deepEqual(await fingerprints(f.root), before);
  assert.equal(constructions, 2); assert.equal(closures, 2);
  assert.equal((await f.service.apply({ proposalId: proposal.id })).status, 'applied');
  await assert.rejects(f.service.apply({ proposalId: proposal.id }), errorCode('leselang_proposal_missing'));
  assert.equal(f.calls.filter(item => item.mode === 'apply').length, 1);
  assert.equal(constructions, 2); assert.equal(closures, 2);
});

test('invalid trusted runtime descriptions and host shapes fail before execution or author publication', async t => {
  for (const description of [
    { id: 'test-runtime', profile: 'javascript.registered', protocolVersion: 3, available: true },
    { id: 'test-runtime', profile: 'lese.operations', protocolVersion: 4, available: 'true' },
    { id: 'test-runtime', profile: 'lese.operations', protocolVersion: 4, available: true, executable: '/private/path' },
  ]) {
    const f = await fixture(t, { runtime: { describe: async () => description, createHost() { assert.fail('Invalid description cannot create a host.'); } } });
    await assert.rejects(f.service.catalog(), errorCode('leselang_runtime_invalid'));
    await assert.rejects(f.service.run(f.input('summary')), errorCode('leselang_runtime_invalid'));
    assert.deepEqual(f.calls, []);
  }
  for (const missing of ['execute', 'verify', 'close']) {
    let closures = 0;
    const host = { execute() { assert.fail('Invalid host cannot execute.'); }, verify() { assert.fail('Invalid host cannot verify.'); }, close() { closures++; } };
    delete host[missing];
    const runtime = { ...injectedRuntime(), createHost: async () => host };
    const f = await fixture(t, { runtime }), before = await fingerprints(f.root);
    await assert.rejects(f.service.run(f.input('proposal')), errorCode('leselang_runtime_invalid'));
    assert.equal(closures, missing === 'close' ? 0 : 1);
    assert.deepEqual(f.calls, []); assert.deepEqual(await fingerprints(f.root), before);
  }
});

test('injected host verification failure and live grant loss publish no proposal or author change', async t => {
  let closures = 0;
  const rejected = await fixture(t, { runtime: injectedRuntime({ verify: false, closed: () => closures++ }) });
  const before = await fingerprints(rejected.root);
  await assert.rejects(rejected.service.run(rejected.input('proposal')), errorCode('leselang_verification_failed'));
  assert.equal(closures, 1); assert.ok(rejected.calls.every(item => item.mode === 'preview'));
  assert.deepEqual(await fingerprints(rejected.root), before);
  let f;
  f = await fixture(t, { runtime: injectedRuntime({ created: () => f.setPermitted(false) }) });
  await assert.rejects(f.service.run(f.input('proposal')), errorCode('leselang_execution_failed'));
  assert.deepEqual(f.calls, []);
});

test('disposal cancels an injected host and closes it exactly once', async t => {
  let closures = 0, started;
  const ready = new Promise(resolve => { started = resolve; });
  const f = await fixture(t, { runtime: injectedRuntime({ created: started, closed: () => closures++ }) });
  const pending = f.service.run(f.input('hang'));
  await ready; f.service.dispose();
  await assert.rejects(pending, errorCode('leselang_cancelled'));
  assert.equal(closures, 1); assert.deepEqual(f.calls, []);
});


test('catalog readiness separates runtime, live policy and missing domain inspection ports without constructing a host', async t => {
  const f = await fixture(t), catalog = await f.service.catalog();
  assert.deepEqual(catalog.runtime, { id: 'native-worker', sdkVersion: LESELANG_VERSION, profile: 'lese.operations', protocolVersion: 4, available: true });
  assert.equal(catalog.protocolVersion, 4);
  const policies = new Map(catalog.control.operations.map(item => [item.name, item]));
  assert.equal(policies.get('studio.world.summary').available, true);
  assert.equal(policies.get('studio.property.propose_set').available, true);
  assert.deepEqual(policies.get('studio.animation.clips.page').unavailableReasons, ['animation_directory_unavailable']);
  assert.deepEqual(policies.get('studio.behavior.propose_create').unavailableReasons, ['behavior_creation_unavailable']);
  assert.deepEqual(policies.get('studio.behavior.creation.animation.fill').unavailableReasons,
    ['behavior_creation_unavailable', 'animation_directory_unavailable']);
  f.setPermitted(false);
  const denied = await f.service.catalog(), deniedPolicies = new Map(denied.control.operations.map(item => [item.name, item]));
  assert.equal(denied.canPropose, false);
  assert.equal(deniedPolicies.get('studio.world.summary').available, true);
  assert.deepEqual(deniedPolicies.get('studio.property.propose_set').unavailableReasons, ['proposal_policy_denied']);
  assert.deepEqual(f.calls, []); assert.deepEqual(f.dispatches, []);
});

test('cancellation or disposal during async host creation retires the late host once without executing it', async t => {
  for (const mode of ['cancel', 'dispose']) {
    let started, release, closures = 0;
    const ready = new Promise(resolve => { started = resolve; }), pendingHost = new Promise(resolve => { release = resolve; });
    const runtime = { ...injectedRuntime(), async createHost() { started(); return pendingHost; } };
    const f = await fixture(t, { runtime }), before = await fingerprints(f.root), controller = new AbortController();
    const pending = f.service.run(f.input('proposal'), { signal: controller.signal });
    await ready;
    if (mode === 'cancel') controller.abort(); else f.service.dispose();
    release({ execute() { assert.fail('A late cancelled host cannot execute.'); },
      verify() { assert.fail('A late cancelled host cannot verify.'); }, close() { closures++; } });
    await assert.rejects(pending, errorCode('leselang_cancelled'));
    assert.equal(closures, 1); assert.deepEqual(f.calls, []);
    assert.deepEqual(await fingerprints(f.root), before);
  }
});
