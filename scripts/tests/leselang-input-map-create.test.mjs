import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { createWorldCommandService } from '../adapters/node-world-commands.mjs';
import { createStudioWorldReadServices } from '../lib/studio-world-read-services.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';
import { write } from './helpers.mjs';
import { inspectionOnly } from './helpers/leselang-inspection-runtime.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { reviewInputMap } from '../../engine/editor-input-map.mjs';
import { PROJECT_INPUT_MAP_KEYS } from '../../engine/project-input-map.mjs';
import { validateInputMapCreationReview, validateInputMapCreationResult } from '../../engine/input-map-creation-review.mjs';
import { LESELANG_OPERATIONS, LESELANG_INPUT_CREATE_SCOPE as scope, LESELANG_INPUT_CREATE_OPERATIONS as operations,
  LESELANG_INPUT_CREATE_CAPABILITY as createGrant, LESELANG_INPUT_PROPOSE_CAPABILITY as rebindGrant,
  LESELANG_READ_CAPABILITY as readGrant, captureLeselangCatalog, captureLeselangRun } from '../../engine/leselang-control.mjs';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const native = { skip: !worker || !path.isAbsolute(worker) ? 'Set VIENTO_LESELANG_TEST_WORKER for input-map creation' : false };
const revision = text => 'sha256:' + createHash('sha256').update(text).digest('hex');
const diagnostic = code => e => e.errorCode === code || e.payload?.diagnostics?.some(d => d.code === code);
const token = p => ({ proposalId: p.id });
const location = 'documents/inputs/Player 二.json';
const actions = [{ name: 'pause', keys: ['KeyP'] }, { name: 'restart_game', keys: ['KeyT', 'KeyP'] }];
const settings = { document_type: 'document', source_path: location, actions_json: JSON.stringify(actions) };
const propose = 'propose_create';

async function setup(t, opts = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-input-create-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  if (opts.version) {
    const frozen = JSON.parse(await fs.readFile(new URL(`fixtures/predecessor/v${opts.version}.json`, import.meta.url)));
    for (const [name, content] of Object.entries(frozen.files)) await write(root, name, content);
  } else await fs.cp(new URL('../../examples/topdown-collect/', import.meta.url), root, { recursive: true });
  const { queryWorld, inspectInputMapCreation, inspectInputMap } = createStudioWorldReadServices(root);
  const execute = createWorldCommandService(root, opts.checkpoint ? { checkpoint: opts.checkpoint } : {});
  const current = await queryWorld({ command: 'world.inspect' });
  const view = { id: current.worldId, revision: current.revision };
  const catalog = await inspectInputMapCreation();
  const file = path.join(root, location), commands = [], grants = [], reads = [];
  const service = createLeselangService({
    queryWorld, inspectInputMap,
    inspectInputMapCreation: opts.missing ? undefined : async () => {
      const result = await inspectInputMapCreation();
      reads.push(result.revision);
      return opts.inspect ? opts.inspect(result, file) : result;
    },
    async executeWorldCommand(command) {
      commands.push(structuredClone(command));
      const result = await execute(command);
      return opts.command ? opts.command(command, result, file) : result;
    },
    canPropose: () => opts.allowed !== false,
    now: opts.now,
    runtime: opts.runtime ?? createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }),
      createHost: options => createNodeOperationHost({ ...options, grants: () => {
        const list = opts.grant ?? options.grants(); grants.push(list); return list;
      } }) }),
  });
  t.after(() => service.dispose());
  const request = (operation = propose, args = settings, allowProposals = operation === propose, offset = 0) => {
    const keys = Object.keys(args), call = keys.map(k => k + ': ' + k);
    if (operation.endsWith('.page')) call.push('offset: ' + offset);
    const source = 'fn main(' + keys.map(k => k + ': string').join(', ') + ') = studio.input_map.' + operation + '(' + call.join(', ') + ')';
    return { scope, expectedWorldId: view.id, expectedRevision: view.revision, source, arguments: args, allowProposals };
  };
  const run = (...args) => service.run(request(...args));
  async function read(...args) {
    const result = await run(...args);
    assert.equal(result.status, 'verified'); assert.equal(result.scope, scope); assert.deepEqual(result.proposals, []);
    return result.report.result.value;
  }
  return { root, file, service, request, run, read, commands, grants, reads, view, catalog, queryWorld, execute };
}

test('map creation has an independent scope and requires a host inspection port', async t => {
  assert.equal(LESELANG_OPERATIONS.length, 32);
  assert.notEqual(createGrant, rebindGrant);
  assert.deepEqual(operations.map(o => o.capability), [readGrant, readGrant, readGrant, readGrant, createGrant]);
  assert.deepEqual(captureLeselangCatalog({ scope }), { scope });
  const f = await setup(t, { missing: true, runtime: inspectionOnly(true) });
  const cat = await f.service.catalog({ scope });
  assert.equal(cat.runtime.available, true);
  assert.equal(cat.canPropose, false); assert.equal(cat.available, false);
  assert.ok(cat.control.operations.every(o => o.unavailableReasons.includes('input_creation_unavailable')));
  assert.equal(captureLeselangRun(f.request()).allowProposals, true);
  assert.throws(() => captureLeselangRun({ ...f.request(), allowProposals: 1 }));
  assert.throws(() => captureLeselangRun({ ...f.request(), content: '{}' }));
  await assert.rejects(f.run(), { errorCode: 'leselang_input_creation_unavailable' });
  assert.deepEqual(f.commands, []);
});

test('input map creation distinguishes an unavailable runtime from a missing host', async t => {
  const f = await setup(t, { runtime: inspectionOnly(false) });
  const catalog = await f.service.catalog({ scope });
  assert.equal(catalog.available, false);
  assert.ok(catalog.control.operations.every(row => !row.available &&
    row.unavailableReasons.includes('runtime_unavailable') && !row.unavailableReasons.includes('input_creation_unavailable')));
  await assert.rejects(f.run(), { errorCode: 'leselang_worker_unavailable' });
  assert.deepEqual(f.commands, []);
});

test('real VM previews the ordinary form bytes and registers one new input map only after approval', native, async t => {
  const f = await setup(t), before = await fingerprint(f.root);
  const catalog = await f.service.catalog({ scope });
  assert.equal(catalog.canPropose, true);
  assert.deepEqual(catalog.control.operations.map(o => o.effect), ['read', 'read', 'read', 'pure', 'propose']);
  assert.equal(catalog.control.operations.at(-1).command, 'object.create');
  const summary = JSON.parse(await f.read('creation.summary', {}));
  assert.equal(summary.documentRoot, 'documents'); assert.equal(summary.revision, f.view.revision);
  assert.deepEqual((await f.read('creation.types.page', {})).map(v => JSON.parse(v)), f.catalog.documentTypes);
  assert.deepEqual(await f.read('creation.keys.page', {}), PROJECT_INPUT_MAP_KEYS);
  assert.deepEqual(await f.read('creation.keys.page', {}, false, 5), PROJECT_INPUT_MAP_KEYS.slice(5));
  assert.deepEqual(await f.read('creation.types.page', {}, false, 999), []);
  const { after } = reviewInputMap({ ...f.catalog, mode: 'create' }, { actions, path: location, type: 'document' });
  const preview = JSON.parse(await f.read('creation.preview', settings));
  assert.equal(preview.sourceRevision, revision(after)); assert.equal(preview.bytes, Buffer.byteLength(after));
  assert.equal(preview.actionCount, 2); assert.equal(preview.bindingCount, 3); assert.deepEqual(preview.sharedKeys, ['KeyP']);
  assert.deepEqual(f.commands, []);
  const result = await f.run(), [p] = result.proposals;
  assert.equal(result.report.result.value, p.id); assert.equal(p.command, 'object.create');
  assert.equal(p.content, after); assert.equal(p.inputCreation.sourceRevision, preview.sourceRevision);
  validateInputMapCreationReview(p, f.view);
  assert.deepEqual(f.grants.at(-1), [readGrant, createGrant]); assert.equal(f.commands.length, 1);
  assert.equal(f.commands[0].mode, 'preview'); assert.deepEqual(await fingerprint(f.root), before);
  const receipt = await f.service.apply(token(p));
  validateInputMapCreationResult(p, receipt.result, 'applied');
  assert.equal(await fs.readFile(f.file, 'utf8'), after);
  const recordPath = 'metadata/documents/' + p.objectId + '.json';
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(f.root, recordPath), 'utf8')), p.changes[0].record);
  const saved = await f.queryWorld({ command: 'world.inspect' });
  assert.equal(saved.revision, p.inputCreation.revision);
  assert.equal(saved.objects.find(o => o.id === p.objectId).documentRefs[0].sourcePath, location);
  const files = await fingerprint(f.root);
  assert.deepEqual(Object.keys(files).filter(k => !k.startsWith('.viento/') && before[k] !== files[k]).sort(), [location, recordPath]);
  for (const [name, digest] of Object.entries(before)) assert.equal(files[name], digest, name);
  await assert.rejects(f.service.apply(token(p)), diagnostic('leselang_proposal_missing'));
  assert.equal(f.commands.length, 2);
});


test('real VM refuses ungranted creation and never treats a rebind or a generic property grant as document creation', native, async t => {
  for (const opts of [{ grant: [] }, { grant: [readGrant, rebindGrant, 'studio.property.propose'] }, { allowed: false }, {}]) {
    const f = await setup(t, opts), before = await fingerprint(f.root);
    const allow = Boolean(opts.grant) || opts.allowed === false;
    await assert.rejects(f.run(propose, settings, allow), diagnostic('leselang_execution_failed'));
    if (opts.grant?.length === 0) await assert.rejects(f.read('creation.summary', {}), diagnostic('leselang_execution_failed'));
    assert.deepEqual(f.reads, []); assert.deepEqual(f.commands, []);
    assert.deepEqual(await fingerprint(f.root), before);
  }
  const opts = {}, f = await setup(t, opts);
  for (const request of [{ ...f.request(), scope: 'input-map' },
    { ...f.request(), arguments: {}, source: 'fn main() = studio.world.summary()' }]) {
    await assert.rejects(f.service.run(request), diagnostic('leselang_execution_failed'));
  }
  const [p] = (await f.run()).proposals;
  opts.allowed = false;
  await assert.rejects(f.service.apply(token(p)), diagnostic('leselang_proposal_forbidden'));
  assert.equal(f.commands.length, 1);
  await assert.rejects(fs.access(f.file), { code: 'ENOENT' });
});

test('real VM rejects invalid input structures, reserved actions, duplicate JSON fields and occupied paths before proposal', native, async t => {
  const f = await setup(t), before = await fingerprint(f.root);
  for (const patch of [
    { document_type: 'no_such_type' }, { source_path: 'other/test.json' },
    { source_path: 'documents/old.md' }, { source_path: 'documents/../old.json' },
    { source_path: 'documents/.hidden/map.json' }, { actions_json: '{}' }, { actions_json: '[]' },
    { actions_json: '[{"name":"pause","name":"ok","keys":["KeyT"]}]' },
    { actions_json: '[{"name":"ui_accept","keys":["KeyT"]}]' },
    { actions_json: '[{"name":"pause","keys":["KeyT","KeyT"]}]' },
    { actions_json: '[{"name":"pause","keys":["Escape"]}]' },
    { actions_json: '[{"name":"pause","keys":["KeyT"],"objectId":"wrong"}]' },
    { actions_json: JSON.stringify([actions[0], actions[0]]) },
    { actions_json: JSON.stringify([{ name:'too_many', keys:PROJECT_INPUT_MAP_KEYS.slice(0,17) }]) },
    { actions_json: JSON.stringify(Array.from({ length:65 }, (_, i) => ({ name:'a'+i, keys:['KeyP'] }))) },
  ]) await assert.rejects(f.run(propose, { ...settings, ...patch }), diagnostic('leselang_input_creation_invalid'));
  for (const path of ['documents/inputs/keyboard.json', 'documents/INPUTS/Keyboard.JSON',
    'documents/inputs/keyboard.json/child.json']) {
    await assert.rejects(f.run(propose, { ...settings, source_path: path }), diagnostic('leselang_input_path_conflict'));
  }
  assert.deepEqual(f.commands, []);
  assert.deepEqual(await fingerprint(f.root), before);
  const full = Array.from({ length:64 }, (_, i) => ({ name:'a'+i, keys:['KeyP'] }));
  const large = { ...settings, actions_json: JSON.stringify(full) };
  const preview = JSON.parse(await f.read('creation.preview', large));
  const [p] = (await f.run(propose, large)).proposals;
  assert.ok(preview.bytes > 4096); assert.equal(preview.actionCount,64);
  assert.equal(p.inputCreation.sourceRevision, preview.sourceRevision);
  assert.deepEqual(JSON.parse(p.content).actions, full);
  assert.deepEqual(await fingerprint(f.root), before);
});

test('a different capture, unsupported registration, expiry or another editor retires a create request without overwriting', native, async t => {
  for (const [patch, code] of [[{ revision: revision('other') }, 'leselang_world_changed'],
    [{ version: 1 }, 'leselang_input_creation_unavailable']]) {
    const f = await setup(t, { inspect: row => ({ ...row, ...patch }) });
    await assert.rejects(f.run(), diagnostic(code)); assert.deepEqual(f.commands, []);
  }
  let now = 1;
  const short = await setup(t, { now: () => now });
  const [old] = (await short.run()).proposals;
  now = old.expiresAt;
  await assert.rejects(short.service.apply(token(old)), diagnostic('leselang_proposal_expired'));
  assert.equal(short.commands.length, 1);
  const f = await setup(t);
  const [p] = (await f.run()).proposals;
  const foreign = { ...f.service.proposalApplyRequest(token(p)),
    objectId: '66959ca2-1111-4888-aabb-001122334455', content: p.content.replace('KeyT', 'KeyR') };
  await f.execute(foreign);
  const before = await fingerprint(f.root);
  await assert.rejects(f.service.apply(token(p)), diagnostic('leselang_world_changed'));
  await assert.rejects(f.service.apply(token(p)), diagnostic('leselang_proposal_missing'));
  assert.deepEqual(await fingerprint(f.root), before);
  assert.equal(await fs.readFile(f.file, 'utf8'), foreign.content);
  assert.equal(f.commands.length, 1);
});

test('cancelled create reads, previews and pre-dispatch approvals leave the project intact and release the host', native, async t => {
  for (const phase of ['read','preview','apply']) {
    const controller = new AbortController(), options = { signal:controller.signal };
    const f = await setup(t, {
      inspect: row => { if (phase === 'read') controller.abort(); return row; },
      command: (_, result) => { if (phase === 'preview') controller.abort(); return result; },
    });
    const before = await fingerprint(f.root);
    if (phase === 'apply') {
      const [p] = (await f.run()).proposals;
      controller.abort();
      await assert.rejects(f.service.apply(token(p), options), diagnostic('leselang_cancelled'));
    } else await assert.rejects(f.service.run(f.request(), options), diagnostic('leselang_cancelled'));
    assert.equal(JSON.parse(await f.read('creation.summary', {})).revision, f.view.revision);
    assert.ok(f.commands.every(c => c.mode === 'preview'));
    assert.deepEqual(await fingerprint(f.root), before);
  }
});

test('malformed plans do not issue IDs and lost or contradictory responses consume an approval once', native, async t => {
  for (const alter of [r => { r.changes[0].record.relations.push({}); },
    r => { r.changes[0].recordPath = 'metadata/other.json'; }, r => { r.changes[0].afterText += ' '; },
    r => { r.changes.push(r.changes[0]); }, r => { r.proposal.id = 'proposal:' + '0'.repeat(64); },
    r => { r.proposal.commands[0].input.objectId = 'other'; }, r => { r.object.documentRefs[0].sourceRevision = revision('other'); }]) {
    const f = await setup(t, { command: (_, result) => { alter(result); return result; } });
    await assert.rejects(f.run(), diagnostic('leselang_preview_invalid'));
    assert.deepEqual(f.commands.map(c => c.mode), ['preview']);
    await assert.rejects(fs.access(f.file), { code:'ENOENT' });
  }
  for (const failure of ['lost', 'cancelled', 'changed', 'receipt']) {
    const controller = new AbortController();
    const f = await setup(t, { command: (c, result) => {
      if (c.mode === 'preview') return result;
      if (failure === 'lost') throw Error('Lost after save');
      if (failure === 'cancelled') controller.abort();
      if (failure === 'changed') result.changes[0].record.assetBindings.push({});
      if (failure === 'receipt') result.receipt.proposalId = 'proposal:' + '2'.repeat(64);
      return result;
    } });
    const [p] = (await f.run()).proposals;
    await assert.rejects(f.service.apply(token(p), { signal:controller.signal }), diagnostic('leselang_apply_unknown'));
    await assert.rejects(f.service.apply(token(p)), diagnostic('leselang_proposal_missing'));
    assert.equal(await fs.readFile(f.file, 'utf8'), p.content);
    assert.equal(f.commands.length,2);
  }
});

test('registration uses the ordinary two-file recovery path across interrupted creation and a committed write', native, async t => {
  for (const stage of ['data','commit']) {
    let interrupted = false;
    const f = await setup(t, { checkpoint: (type, event) => {
      if (type === stage && (stage !== 'data' || event.index === 0)) {
        interrupted = true; throw Error('Interrupt transaction');
      }
    } });
    const [p] = (await f.run()).proposals;
    const pathToRegistration = path.join(f.root, p.changes[0].recordPath);
    if (stage === 'data') {
      await assert.rejects(f.service.apply(token(p)), diagnostic('leselang_apply_unknown'));
      for (const name of [f.file, pathToRegistration]) await assert.rejects(fs.access(name), { code:'ENOENT' });
      assert.equal((await f.queryWorld({ command:'world.inspect' })).revision, f.view.revision);
    } else {
      const applied = await f.service.apply(token(p));
      validateInputMapCreationResult(p, applied.result, 'applied');
      assert.equal(await fs.readFile(f.file, 'utf8'), p.content);
      assert.deepEqual(JSON.parse(await fs.readFile(pathToRegistration, 'utf8')), p.changes[0].record);
    }
    assert.ok(interrupted);
    await assert.rejects(f.service.apply(token(p)), diagnostic('leselang_proposal_missing'));
  }
});

test('create CLI offers only the approved object command and leaves publication to the caller', native, async t => {
  const f = await setup(t), request = f.request(), program = path.join(f.root,'map.lese');
  await fs.writeFile(program, request.source);
  const run = (...args) => promisify(execFile)(process.execPath, [
    fileURLToPath(new URL('../leselang.mjs', import.meta.url)), '--root', f.root, '--scope', scope, '--source', program,
    ...Object.entries(request.arguments).flatMap(([k,v]) => ['--arg', k+'='+v]), ...args,
  ], { env:{ ...process.env, VIENTO_LESELANG_WORKER:worker } });
  await assert.rejects(run('--allow-proposals','--expected-revision',revision('old')), /leselang_world_changed/);
  await assert.rejects(run());
  const result = JSON.parse((await run('--allow-proposals','--expected-revision',f.view.revision)).stdout);
  const [p] = result.proposals, command = p.applyRequest;
  assert.equal(command.command,'object.create'); assert.equal(command.mode,'apply');
  assert.equal(command.content,p.content); assert.equal(command.objectId,p.objectId);
  await assert.rejects(fs.access(f.file), { code:'ENOENT' });
  validateInputMapCreationResult(p, await f.execute(command), 'applied');
  await assert.rejects(f.execute(command), diagnostic('world_revision_conflict'));
});


for (const version of [2,3]) test('v'+version+' creation respects project-defined document root and type, supports immediate rebind inspection', native, async t => {
  const f = await setup(t, { version }), before = await fingerprint(f.root);
  const { documentRoot } = JSON.parse(await f.read('creation.summary', {}));
  assert.equal(documentRoot, version === 2 ? 'design-data' : 'documents');
  const source_path = documentRoot + '/game/controls.json', document_type = 'character';
  const types = (await f.read('creation.types.page', {})).map(s => JSON.parse(s));
  assert.ok(types.some(t => t.id === document_type));
  if (version === 2) await assert.rejects(f.run(propose, { ...settings, document_type }), diagnostic('leselang_input_creation_invalid'));
  const [p] = (await f.run(propose, { ...settings, source_path, document_type })).proposals;
  const receipt = await f.service.apply(token(p));
  validateInputMapCreationResult(p, receipt.result, 'applied');
  assert.equal(await fs.readFile(path.join(f.root, source_path),'utf8'), p.content);
  const result = await f.service.run({ scope:'input-map', expectedWorldId:f.view.id, expectedRevision:receipt.result.revision,
    arguments:{ object_id:p.objectId }, source:'fn main(object_id: string) = studio.input_map.actions.page(object_id: object_id, offset: 0)' });
  assert.deepEqual(result.report.result.value, ['pause','restart_game']); assert.deepEqual(result.proposals, []);
  const after = await fingerprint(f.root);
  for (const [path,digest] of Object.entries(before)) assert.equal(after[path], digest, path);
});
