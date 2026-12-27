import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { createStudioWorldReadServices } from '../lib/studio-world-read-services.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createNodeOperationHost } from '../vendor/leselang/node/index.js';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { createProjectAssemblyDocumentService } from '../lib/project-assembly-documents.mjs';
import { planProgressProfile, progressProfileTarget } from '../../engine/progress-profile-plan.mjs';
import { parsePreviewProfile } from '../../engine/project-progress-preview.mjs';
import { captureLeselangRun, LESELANG_PROFILE_DRAFT_OPERATIONS, LESELANG_PROFILE_DRAFT_SCOPE as scope,
  LESELANG_READ_CAPABILITY } from '../../engine/leselang-control.mjs';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const native = { skip: worker && path.isAbsolute(worker) ? false : 'Set VIENTO_LESELANG_TEST_WORKER for profile planning' };
const profile = JSON.parse(await fs.readFile(new URL('../../examples/topdown-collect/progress-profile.json', import.meta.url)));
const target = progressProfileTarget(profile.gameId, profile.assemblyId);
const args = { slotId: 'courtyard', contentVersion: 1, fields: 'health, collected' };
const digest = text => 'sha256:' + createHash('sha256').update(text).digest('hex');
const diagnostic = code => e => e.errorCode === code || e.payload?.diagnostics?.some(d => d.code === code);
const program = 'fn main(assembly: string, slot: string, fields: string) = studio.assembly.progress.profile('
  + 'assembly_object_id: assembly, slot_id: slot, content_version: 1, fields: fields)';

test('drafts use trusted assembly IDs and match an existing JSON save profile', () => {
  assert.equal(progressProfileTarget('not a game', profile.assemblyId), null);
  assert.equal(progressProfileTarget(profile.gameId, null), null);
  const planned = planProgressProfile(target, { ...args, gameId: 'ignored', keys: ['ignored'] });
  assert.ok(Object.isFrozen(planned.keys));
  assert.deepEqual(planned, profile);
  assert.deepEqual(parsePreviewProfile(JSON.stringify(planned, null, 2)), profile);
  assert.deepEqual(planProgressProfile(target, { ...args, fields: ' \tcollected\r\nhealth\n' }), profile);
  assert.deepEqual(planProgressProfile(target, { ...args, fields: 'z,Z' }).keys, ['Z', 'z']);
  const names = Array.from({ length: 32 }, (_, i) => ('score-' + i).padEnd(64, 'x'));
  const full = planProgressProfile(target, { fields: names.join('\n'), slotId: 'x'.repeat(32), contentVersion: 1000000000 });
  assert.deepEqual(full.keys, names.sort());
  assert.deepEqual(parsePreviewProfile(JSON.stringify(full)), full);
});

test('drafting refuses ambiguous fields, invalid identifiers, unsupported values and overlong lists', () => {
  assert.throws(() => planProgressProfile(null, args), diagnostic('progress_profile_target'));
  for (const slotId of [null, 1, 'Main', 'a/b', 'a b', 'x'.repeat(33)]) {
    assert.throws(() => planProgressProfile(target, { ...args, slotId }), diagnostic('progress_profile_slot'));
  }
  for (const contentVersion of ['1', 0, -1, 1.2, 1000000001]) {
    assert.throws(() => planProgressProfile(target, { ...args, contentVersion }), diagnostic('progress_profile_version'));
  }
  for (const fields of ['', '1', 'a,,b', 'a\n\nb', 'x'.repeat(65), ['score'], 'health now',
    'constructor', 'prototype', '__proto__', 'x'.repeat(4097), Array.from({length: 33}, (_, i) => 'k' + i).join(',')]) {
    assert.throws(() => planProgressProfile(target, { ...args, fields }), diagnostic('progress_profile_fields'));
  }
  assert.throws(() => planProgressProfile(target, { ...args, fields: 'score, score' }), diagnostic('progress_profile_duplicate'));
});

async function fixture(t, options = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-profile-draft-'));
  t.after(() => fs.rm(root, { force: true, recursive: true }));
  await fs.cp(new URL('../../examples/topdown-collect/', import.meta.url), root, { recursive: true });
  const file = path.join(root, 'documents/projects/game.json');
  const { queryWorld } = createStudioWorldReadServices(root);
  const docs = createProjectAssemblyDocumentService(root);
  const grants = [];
  const service = createLeselangService({
    queryWorld, executeWorldCommand: () => assert.fail('Unexpected World command'),
    assemblyReader: options.missing ? undefined : {
      async list() { const rows = await docs.list(); options.list?.(rows); return rows; },
      async load(id) { const doc = await docs.load(id); return options.load ? options.load(doc, file) : doc; },
    },
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({available:true, executable:worker, protocolVersion:4}),
      createHost: value => createNodeOperationHost({ ...value, grants: () => {
        const enabled = options.grants ?? value.grants(); grants.push(enabled); return enabled;
      } }) }),
  });
  t.after(() => service.dispose());
  const view = await queryWorld({ command:'world.inspect' });
  const command = { scope, expectedWorldId: view.worldId, expectedRevision: view.revision, source: program,
    arguments: { assembly: profile.assemblyId, slot: profile.slotId, fields: args.fields } };
  const run = changes => service.run({ ...command, ...changes });
  return { service, view, command, root, file, grants, run };
}

test('profile catalogue is read only and unavailable without assembly lookup', native, async t => {
  const f = await fixture(t, {missing:true});
  const c = await f.service.catalog({scope});
  assert.equal(c.available, false);
  assert.equal(c.canPropose, false);
  assert.ok(c.control.operations.every(op => op.effect === 'read' && !op.available && op.unavailableReasons.includes('assembly_unavailable')));
  assert.throws(() => captureLeselangRun({...f.command, allowProposals:true}));
  await assert.rejects(f.run(), diagnostic('leselang_assembly_unavailable'));
});

test('native worker discovers a saved assembly and returns only a source-bound profile with no writes', native, async t => {
  const f = await fixture(t);
  const before = await fingerprint(f.root);
  const c = await f.service.catalog({scope});
  assert.ok(c.available);
  assert.deepEqual(c.operations, LESELANG_PROFILE_DRAFT_OPERATIONS);
  assert.deepEqual(c.control.operations.map(x => x.name), c.operations.map(x => x.name));
  const listing = await f.run({source: 'fn main() = studio.assembly.progress.assemblies.page(offset: 0)', arguments: {}});
  const row = listing.report.result.value.map(JSON.parse).find(item => item.id === profile.assemblyId);
  assert.equal(row.sourceRevision, digest(await fs.readFile(f.file)));
  const result = await f.run();
  assert.equal(result.status, 'verified');
  assert.equal(result.scope, scope);
  assert.deepEqual(result.proposals, []);
  assert.ok(f.grants.length && f.grants.every(g => g.length === 1 && g[0] === LESELANG_READ_CAPABILITY));
  assert.deepEqual(JSON.parse(result.report.result.value), { profile, sourceRevision:row.sourceRevision,
    revision:f.view.revision, worldId:f.view.worldId });
  assert.deepEqual(await fingerprint(f.root), before);
});

test('typed reads reject invalid fields and cannot inspect saves or call publication operations', native, async t => {
  const f = await fixture(t);
  const before = await fingerprint(f.root);
  const bad = (args, code) => assert.rejects(f.run({ arguments:{...f.command.arguments, ...args} }), diagnostic(code));
  for (const value of ['0', '1000000001', '9007199254740993']) {
    await assert.rejects(f.run({source: program.replace('content_version: 1', 'content_version: ' + value)}),
      diagnostic('leselang_progress_profile_version'));
  }
  await bad({ fields:'a,a' }, 'leselang_progress_profile_duplicate');
  await bad({ slot:'a/b' }, 'leselang_progress_profile_slot');
  await bad({ assembly:profile.gameId }, 'leselang_profile_assembly_invalid');
  for (const source of ['fn main() = studio.progress.summary()', 'fn main() = studio.world.summary()',
    'fn main() = studio.assembly.input.propose_clear(assembly_object_id: "test")']) {
    await assert.rejects(f.run({source, arguments:{}}));
  }
  const denied = await fixture(t, {grants:['studio.progress.read', 'studio.assembly.input.propose']});
  await assert.rejects(denied.run(), diagnostic('leselang_execution_failed'));
  assert.deepEqual(await fingerprint(f.root), before);
});

test('cancelled catalogue and source lookups leave no pending write or player data', native, async t => {
  for (const step of ['list', 'load']) {
    const controller = new AbortController();
    const f = await fixture(t, { [step]: value => {controller.abort();return value;} });
    const before = await fingerprint(f.root);
    await assert.rejects(f.service.run(f.command, { signal: controller.signal }), diagnostic('leselang_cancelled'));
    assert.deepEqual(await fingerprint(f.root), before);
  }
});

test('saved profile rejects a stale World, a mismatched document and an external replacement during lookup', native, async t => {
  const f = await fixture(t);
  await assert.rejects(f.run({expectedRevision:digest('old')}), diagnostic('leselang_world_changed'));
  const stale = await fixture(t, {load: doc => ({...doc, content:doc.content + ' '})});
  await assert.rejects(stale.run(), diagnostic('leselang_world_changed'));
  const changed = await fixture(t, { load: async (doc, file) => {await fs.appendFile(file, '\n'); return doc;} });
  const text = await fs.readFile(changed.file, 'utf8');
  await assert.rejects(changed.run(), diagnostic('leselang_world_changed'));
  assert.equal(await fs.readFile(changed.file, 'utf8'), text + '\n');
});

test('CLI requires a checked revision for a saved profile and never accepts proposals', native, async t => {
  const f = await fixture(t);
  const source = path.join(f.root, 'profile.lese');
  await fs.writeFile(source, program);
  const before = await fingerprint(f.root);
  const invoke = (...extra) => promisify(execFile)(process.execPath, ['scripts/leselang.mjs',
    '--root',f.root,'--scope',scope,'--source',source,
    ...Object.entries(f.command.arguments).flatMap(([k,v]) => ['--arg',k + '=' + v]), ...extra],
    {env:{...process.env,VIENTO_LESELANG_WORKER:worker}});
  await assert.rejects(invoke('--allow-proposals'), /read-only/);
  await assert.rejects(invoke('--expected-revision',digest('old')), /leselang_world_changed/);
  const reply = JSON.parse((await invoke('--expected-revision',f.view.revision)).stdout);
  assert.deepEqual(reply.proposals, []);
  assert.deepEqual(JSON.parse(reply.report.result.value).profile, profile);
  assert.deepEqual(await fingerprint(f.root), before);
});
