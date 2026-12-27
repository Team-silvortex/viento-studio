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
import { createStudioWorldReadServices } from '../lib/studio-world-read-services.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';
import { write } from './helpers.mjs';
import { inspectionOnly } from './helpers/leselang-inspection-runtime.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { createProjectAssemblyDocumentService } from '../lib/project-assembly-documents.mjs';
import { validateAssemblyInputReview, validateAssemblyInputResult } from '../../engine/assembly-input-review.mjs';
import { LESELANG_OPERATIONS, LESELANG_ASSEMBLY_INPUT_SCOPE as scope, LESELANG_ASSEMBLY_INPUT_OPERATIONS as operations,
  LESELANG_ASSEMBLY_INPUT_CAPABILITY as linkGrant, LESELANG_READ_CAPABILITY as readGrant,
  captureLeselangCatalog, captureLeselangRun } from '../../engine/leselang-control.mjs';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const native = { skip: !worker || !path.isAbsolute(worker) ? 'Set VIENTO_LESELANG_TEST_WORKER for assembly input selection' : false };
const revision = text => 'sha256:' + createHash('sha256').update(text).digest('hex');
const diagnostic = code => e => e.errorCode === code || e.payload?.diagnostics?.some(d => d.code === code);
const token = p => ({ proposalId: p.id });
const target = { assembly_object_id: 'c011ec70-2026-4113-8113-000000000100' };
const original = 'c011ec70-2026-4113-8113-000000000101';
const alternate = 'c011ec70-2026-4113-8113-000000000602';
const choice = { ...target, input_map_id: alternate };
const propose = 'propose_set', clear = 'propose_clear';
const sourcePath = 'documents/projects/game.json';
const location = 'documents/inputs/変更 α.json';
async function setup(t, opts = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-assembly-input-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.cp(new URL('../../examples/topdown-collect/', import.meta.url), root, { recursive: true });
  const file = path.join(root, sourcePath), other = path.join(root, location);
  const data = JSON.parse(await fs.readFile(path.join(root, 'metadata/documents/' + original + '.json')));
  await write(root, 'metadata/documents/' + alternate + '.json', JSON.stringify({ ...data, id: alternate, sourcePath: location }));
  const keys = await fs.readFile(path.join(root, 'documents/inputs/keyboard.json'), 'utf8');
  await write(root, location, keys.replace('KeyR', 'KeyT'));
  // The project author owns this formatting, including escaped keys.
  const before = (await fs.readFile(file, 'utf8')).replace('"inputMapId"', '"inputMap\\u0049d"')
    .replace('Crystal Courtyard', '星空 🌐').replaceAll('\n', '\r\n');
  await fs.writeFile(file, before);
  const { queryWorld } = createStudioWorldReadServices(root);
  const documents = createProjectAssemblyDocumentService(root, { beforePublish: () => opts.beforePublish?.(other) });
  const saves = [], grants = [];
  const service = createLeselangService({
    queryWorld, executeWorldCommand() { assert.fail('Assembly selection does not submit a World command'); },
    assemblyDocuments: opts.missing ? undefined : {
      async list() {
        const list = await documents.list();
        return opts.list ? opts.list(list, other) : list;
      },
      async load(id) {
        const result = await documents.load(id);
        return opts.load ? opts.load(result, other) : result;
      },
      async inspectInputs(request) {
        const result = await documents.inspectInputs(request);
        return opts.impact ? opts.impact(result, other) : result;
      },
      async save(command) {
        saves.push(structuredClone(command));
        const result = await documents.save(command);
        return opts.save ? opts.save(result, file) : result;
      },
    },
    canPropose: () => opts.allowed !== false,
    now: opts.now,
    runtime: opts.runtime ?? createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }),
      createHost: options => createNodeOperationHost({ ...options, grants: () => {
        const list = opts.grant ?? options.grants(); grants.push(list); return list;
      } }) }),
  });
  t.after(() => service.dispose());
  const view = {};
  async function refresh() {
    const current = await queryWorld({ command: 'world.inspect' });
    view.id = current.worldId; view.revision = current.revision;
  }
  await refresh();
  const request = (operation = propose, args = choice, allowProposals = operation.startsWith('propose_'), offset = 0) => {
    const keys = Object.keys(args), call = keys.map(k => k + ': ' + k);
    if (operation.endsWith('.page')) call.push('offset: ' + offset);
    const source = 'fn main(' + keys.map(k => k + ': string').join(', ') + ') = studio.assembly.input.' + operation + '(' + call.join(', ') + ')';
    return { scope, expectedWorldId: view.id, expectedRevision: view.revision, source, arguments: args, allowProposals };
  };
  const run = (...args) => service.run(request(...args));
  async function read(...args) {
    const result = await run(...args);
    assert.equal(result.status, 'verified'); assert.equal(result.scope, scope); assert.deepEqual(result.proposals, []);
    return result.report.result.value;
  }
  return { root, file, other, before, service, request, run, read, refresh, grants, saves, view };
}

test('assembly input registry needs its own host and has no World, build or arbitrary file commands', async t => {
  const f = await setup(t, { missing: true, runtime: inspectionOnly(true) });
  assert.equal(LESELANG_OPERATIONS.length, 32);
  assert.equal(operations.length, 9);
  assert.deepEqual(captureLeselangCatalog({ scope }), { scope });
  assert.equal(captureLeselangRun(f.request()).scope, scope);
  const catalog = await f.service.catalog({ scope });
  assert.equal(catalog.runtime.available, true);
  assert.equal(catalog.available, false); assert.equal(catalog.canPropose, false);
  assert.ok(catalog.control.operations.every(row => !row.available && row.unavailableReasons.includes('assembly_documents_unavailable')));
  assert.equal(catalog.control.operations.filter(row => row.command === 'assembly.input_map').length, 2);
  await assert.rejects(f.run(), { errorCode: 'leselang_assembly_unavailable' });
  assert.deepEqual(f.saves, []);
});

test('assembly input selection distinguishes an unavailable runtime from a missing host', async t => {
  const f = await setup(t, { runtime: inspectionOnly(false) });
  const catalog = await f.service.catalog({ scope });
  assert.equal(catalog.available, false);
  assert.ok(catalog.control.operations.every(row => !row.available &&
    row.unavailableReasons.includes('runtime_unavailable') && !row.unavailableReasons.includes('assembly_documents_unavailable')));
  await assert.rejects(f.run(), { errorCode: 'leselang_worker_unavailable' });
  assert.deepEqual(f.saves, []);
});

test('real VM selects, clears and restores one map via a single explicit assembly save per review', native, async t => {
  const f = await setup(t), before = await fingerprint(f.root);
  const data = await f.service.catalog({ scope });
  assert.equal(data.available, true); assert.deepEqual(data.operations, operations);
  const list = (await f.read('assemblies.page', {})).map(row => JSON.parse(row));
  assert.equal(list.length, 1); assert.equal(list[0].id, target.assembly_object_id);
  const maps = (await f.read('maps.page', {})).map(row => JSON.parse(row));
  assert.deepEqual(maps.map(v => v.id).sort(), [original, alternate]);
  assert.deepEqual(await f.read('maps.page', {}, false, 1), [JSON.stringify(maps[1])]);
  const selected = JSON.parse(await f.read('summary', target));
  assert.equal(selected.sceneCount, 4); assert.equal(selected.inputMap.id, original);
  const preview = JSON.parse(await f.read('preview', choice));
  assert.equal(preview.previous.id, original); assert.equal(preview.next.id, alternate);
  assert.equal(preview.afterSourceRevision, revision(f.before.replace(original, alternate)));
  assert.equal(preview.content, undefined);
  assert.equal(preview.impact.changeCount, 1);
  const diff = (await f.read('changes.page', choice)).map(row => JSON.parse(row));
  assert.equal(diff.length, 1); assert.equal(diff[0].name, 'restart_game');
  assert.deepEqual(diff[0].before, ['KeyR']); assert.deepEqual(diff[0].after, ['KeyT']);
  assert.deepEqual(await f.read('changes.page', choice, false, 1), []);
  const result = await f.run(), [p] = result.proposals;
  assert.equal(result.report.result.value, p.id); assert.equal(p.command, 'assembly.input_map');
  assert.equal(p.beforeText, f.before); assert.equal(p.content, f.before.replace(original, alternate));
  assert.equal(p.inputSelection.next.path, location);
  assert.deepEqual(f.grants.at(-1), [readGrant, linkGrant]);
  validateAssemblyInputReview(p, f.view);
  assert.deepEqual(f.saves, []); assert.deepEqual(await fingerprint(f.root), before);
  const request = f.service.proposalApplyRequest(token(p));
  assert.deepEqual(request, { action: 'assembly-save', worldId: f.view.id, baseRevision: f.view.revision,
    documentId: target.assembly_object_id, expectedVersion: revision(f.before), content: p.content });
  const receipt = await f.service.apply(token(p));
  validateAssemblyInputResult(p, receipt.result);
  assert.deepEqual(f.saves, [request]);
  assert.equal(await fs.readFile(f.file, 'utf8'), p.content);
  await assert.rejects(f.service.apply(token(p)), diagnostic('leselang_proposal_missing'));
  await f.refresh();
  assert.equal(f.view.revision, receipt.result.revision);
  const removed = JSON.parse(await f.read('preview_clear', target));
  assert.equal(removed.impact.removedCount, 4);
  const gone = (await f.read('clear_changes.page', target)).map(row => JSON.parse(row));
  assert.equal(gone.length, 4); assert.ok(gone.every(row => row.status === 'missing'));
  assert.equal(removed.previous.id, alternate); assert.equal(removed.next, null);
  const [detach] = (await f.run(clear, target)).proposals;
  assert.equal(detach.inputSelection.next, null);
  validateAssemblyInputResult(detach, (await f.service.apply(token(detach))).result);
  const detached = JSON.parse(await fs.readFile(f.file));
  assert.equal(detached.schemaVersion, 1); assert.ok(!Object.hasOwn(detached, 'inputMapId'));
  await f.refresh();
  assert.equal(JSON.parse(await f.read('summary', target)).inputMap, null);
  await assert.rejects(f.run(clear, target), diagnostic('leselang_assembly_input_invalid'));
  const [restore] = (await f.run(propose, { ...target, input_map_id: original })).proposals;
  assert.equal(restore.inputSelection.previous, null);
  validateAssemblyInputResult(restore, (await f.service.apply(token(restore))).result);
  const final = await fs.readFile(f.file, 'utf8');
  assert.deepEqual(JSON.parse(final), JSON.parse(f.before));
  assert.equal(f.saves.length, 3);
  const after = await fingerprint(f.root);
  delete before[sourcePath]; delete after[sourcePath]; assert.deepEqual(after, before);
});


test('assembly selection requires its own explicit grant even with World, creation and rebind permission', native, async t => {
  for (const opts of [{ grant: [readGrant, 'studio.input_map.propose', 'studio.input_map.creation.propose', 'studio.property.propose'] },
    { allowed: false }, {}]) {
    const f = await setup(t, opts);
    await assert.rejects(f.run(propose, choice, Boolean(opts.grant) || opts.allowed === false), diagnostic('leselang_execution_failed'));
    await assert.rejects(f.run(clear, target, false), diagnostic('leselang_execution_failed'));
    assert.deepEqual(f.saves, []);
  }
  const opts = {}, f = await setup(t, opts);
  for (const source of ['fn main() = studio.world.summary()', 'fn main() = studio.input_map.creation.summary()']) {
    await assert.rejects(f.service.run({ ...f.request(), arguments: {}, source }), diagnostic('leselang_execution_failed'));
  }
  const [p] = (await f.run()).proposals;
  opts.allowed = false;
  await assert.rejects(f.service.apply(token(p)), diagnostic('leselang_proposal_forbidden'));
  assert.deepEqual(f.saves, []); assert.equal(await fs.readFile(f.file, 'utf8'), f.before);
});

test('assembly selection rejects no-ops, blanks, unregistered or swapped documents and non-authoring inputs', native, async t => {
  const f = await setup(t), before = await fingerprint(f.root);
  for (const row of [{ input_map_id: original }, { input_map_id: '' }, { input_map_id: target.assembly_object_id },
    { input_map_id: 'c011ec70-2026-4113-8113-000000000030' }, { assembly_object_id: original },
    { input_map_id: 'documents/inputs/keyboard.json' }]) {
    await assert.rejects(f.run(propose, { ...choice, ...row }), diagnostic('leselang_assembly_input_invalid'));
  }
  assert.deepEqual(f.saves, []); assert.deepEqual(await fingerprint(f.root), before);
  for (const opts of [
    { list: row => ({ ...row, baseRevision: revision('expired') }) },
    { list: row => ({ ...row, inputMaps: row.inputMaps.map(x => ({ ...x, version: revision('replaced map') })) }) },
    { load: row => ({ ...row, content: row.content + ' ' }) },
    { load: row => ({ ...row, documentType: 'other' }) },
  ]) {
    const bad = await setup(t, opts);
    await assert.rejects(bad.run(), diagnostic('leselang_world_changed')); assert.deepEqual(bad.saves, []);
  }
});

test('newer saved assembly, selected or previous map invalidates approval before dispatch', native, async t => {
  for (const name of [sourcePath, location, 'documents/inputs/keyboard.json']) {
    const f = await setup(t), [p] = (await f.run()).proposals;
    await fs.appendFile(path.join(f.root, name), ' ');
    const before = await fingerprint(f.root);
    await assert.rejects(f.service.apply(token(p)), diagnostic('leselang_world_changed'));
    await assert.rejects(f.service.apply(token(p)), diagnostic('leselang_proposal_missing'));
    assert.deepEqual(f.saves, []); assert.deepEqual(await fingerprint(f.root), before);
  }
  let now = 10;
  const f = await setup(t, { now: () => now }), [p] = (await f.run()).proposals;
  now = p.expiresAt;
  await assert.rejects(f.service.apply(token(p)), diagnostic('leselang_proposal_expired'));
  assert.deepEqual(f.saves, []);
});

test('cancellation during catalog, document read or before approval leaves all files alone and drains', native, async t => {
  for (const phase of ['catalog', 'load', 'impact', 'apply']) {
    const controller = new AbortController(), options = { signal: controller.signal };
    const f = await setup(t, {
      list: data => { if (phase === 'catalog') controller.abort(); return data; },
      load: data => { if (phase === 'load') controller.abort(); return data; },
      impact: data => { if (phase === 'impact') controller.abort(); return data; },
    });
    const before = await fingerprint(f.root);
    if (phase === 'apply') {
      const [p] = (await f.run()).proposals;
      controller.abort();
      await assert.rejects(f.service.apply(token(p), options), diagnostic('leselang_cancelled'));
    } else await assert.rejects(f.service.run(f.request(), options), diagnostic('leselang_cancelled'));
    assert.deepEqual(f.saves, []);
    assert.deepEqual(await fingerprint(f.root), before);
    assert.equal((await f.service.catalog({ scope })).available, true);
  }
});

test('map edit during publication blocks the versioned save and consumes the token', native, async t => {
  const f = await setup(t, { beforePublish: other => fs.appendFile(other, ' ') });
  const [p] = (await f.run()).proposals;
  await assert.rejects(f.service.apply(token(p)), diagnostic('leselang_apply_unknown'));
  await assert.rejects(f.service.apply(token(p)), diagnostic('leselang_proposal_missing'));
  assert.equal(f.saves.length, 1);
  assert.equal(await fs.readFile(f.file, 'utf8'), f.before);
  assert.ok((await fs.readFile(f.other, 'utf8')).endsWith(' '));
});

test('lost, aborted or contradictory save replies are unknown and cannot publish twice', native, async t => {
  for (const phase of ['lost', 'cancelled', 'replaced', 'version', 'diagnostic', 'contradiction', 'definition', 'base']) {
    const controller = new AbortController();
    const f = await setup(t, { save: value => {
      if (phase === 'lost') throw Error('Lost after dispatch');
      if (phase === 'cancelled') controller.abort();
      if (phase === 'replaced') value.content += ' ';
      if (phase === 'version') value.version = revision('other');
      if (phase === 'diagnostic') value.valid = false;
      if (phase === 'contradiction') value.diagnostics = [{ severity: 'error' }];
      if (phase === 'definition') value.definition = { ...value.definition, inputMapId: original };
      if (phase === 'base') value.baseRevision = f.view.revision;
      return value;
    } });
    const [p] = (await f.run()).proposals;
    await assert.rejects(f.service.apply(token(p), { signal: controller.signal }), diagnostic('leselang_apply_unknown'));
    await assert.rejects(f.service.apply(token(p)), diagnostic('leselang_proposal_missing'));
    assert.equal(f.saves.length, 1); assert.equal(await fs.readFile(f.file, 'utf8'), p.content);
  }
});

test('CLI exposes a separate assembly-save request and never dispatches during proposal', native, async t => {
  const f = await setup(t), request = f.request(), program = path.join(f.root, 'select.lese');
  await fs.writeFile(program, request.source);
  const before = await fingerprint(f.root);
  const run = (...args) => promisify(execFile)(process.execPath, [
    fileURLToPath(new URL('../leselang.mjs', import.meta.url)), '--root', f.root, '--scope', scope, '--source', program,
    ...Object.entries(request.arguments).flatMap(([k, v]) => ['--arg', k + '=' + v]), ...args,
  ], { env: { ...process.env, VIENTO_LESELANG_WORKER: worker } });
  await assert.rejects(run('--allow-proposals', '--expected-revision', revision('old')), /leselang_world_changed/);
  await assert.rejects(run());
  const result = JSON.parse((await run('--allow-proposals', '--expected-revision', f.view.revision)).stdout);
  const [p] = result.proposals, command = p.applyRequest;
  assert.equal(p.publisher, 'project-build');
  assert.equal(command.action, 'assembly-save'); assert.equal(command.documentId, target.assembly_object_id);
  assert.equal(command.content, p.content); assert.equal(command.mode, undefined);
  assert.equal(command.expectedVersion, revision(f.before)); assert.equal(command.baseRevision, f.view.revision);
  assert.deepEqual(await fingerprint(f.root), before);
  const docs = createProjectAssemblyDocumentService(f.root);
  assert.equal((await docs.save(command)).version, p.inputSelection.afterSourceRevision);
  await assert.rejects(docs.save(command));
});


test('impact reads require read authority and malformed comparisons cannot issue a write proposal', native, async t => {
  const denied = await setup(t, {grant:[linkGrant]});
  for (const [operation, args] of [['changes.page',choice],['clear_changes.page',target]]) {
    await assert.rejects(denied.run(operation,args,false),diagnostic('leselang_execution_failed'));
  }
  assert.deepEqual(denied.saves,[]);
  const opts = {}, f = await setup(t,opts), before = await fingerprint(f.root);
  for (const transform of [
    row => ({...row,request:{...row.request,inputMapId:null}}),
    row => ({...row,next:{...row.next,version:revision('different')}}),
    row => ({...row,previous:null}),
    row => ({...row,usage:{references:[['not_bound_here',2]],unexaminedBindings:0,checkpointBindings:0}}),
    row => ({...row,usage:{references:[],unexaminedBindings:0,checkpointBindings:1}}),
    row => ({...row,extra:1}),
  ]) {
    opts.impact=transform;
    await assert.rejects(f.run('changes.page',choice,false),diagnostic('leselang_assembly_input_invalid'));
    await assert.rejects(f.run(),diagnostic('leselang_assembly_input_invalid'));
  }
  opts.impact=undefined;
  assert.equal((await f.read('changes.page',choice,false)).length,1);
  assert.deepEqual(f.grants.at(-1),[readGrant]);
  assert.equal((await f.run()).proposals.length,1);
  assert.deepEqual(f.saves,[]);
  assert.deepEqual(await fingerprint(f.root),before);
});


test('layout inspection is a saved snapshot read that refuses stale or mixed identities before returning any comparison',async t=>{
  const f=await setup(t), before=await fingerprint(f.root);
  const docs=createProjectAssemblyDocumentService(f.root,{onWrite:()=>assert.fail('inspection wrote an author file')});
  const doc=await docs.load(target.assembly_object_id);
  const query={action:'assembly-input-inspect',worldId:doc.worldId,baseRevision:doc.baseRevision,
    documentId:doc.id,expectedVersion:doc.version,inputMapId:alternate};
  const reply=await docs.inspectInputs(query);
  assert.deepEqual(reply.request,query);
  assert.equal(reply.previous.id,original);assert.equal(reply.next.id,alternate);
  assert.deepEqual(Object.keys(reply.next).sort(),['actions','id','path','version']);
  assert.equal((await docs.inspectInputs({...query,inputMapId:null})).next,null);
  await assert.rejects(docs.inspectInputs({...query,inputMapId:original}),diagnostic('project_assembly_input_unavailable'));
  for(const patch of [{inputMapId:doc.id},{documentId:alternate},{inputMapId:''},{worldId:'other'},{content:f.before},{expectedVersion:null}]) {
    await assert.rejects(docs.inspectInputs({...query,...patch}),diagnostic('project_assembly_document_request'));
  }
  for(const patch of [{baseRevision:revision('changed')},{expectedVersion:revision('changed')},
    {worldId:'world:'+'b'.repeat(64)},{documentId:original},{inputMapId:'d4154e6e-eed4-4c6e-942a-620aacabd7f7'}]) {
    await assert.rejects(docs.inspectInputs({...query,...patch}),diagnostic('project_assembly_document_conflict'));
  }
  assert.deepEqual(await fingerprint(f.root),before);
  await fs.appendFile(f.other,' ');
  const external=await fingerprint(f.root);
  await assert.rejects(docs.inspectInputs(query),diagnostic('project_assembly_document_conflict'));
  assert.deepEqual(await fingerprint(f.root),external);
});
