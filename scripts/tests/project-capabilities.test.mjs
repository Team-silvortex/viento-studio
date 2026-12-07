import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { createStudioModuleRegistry } from '../../engine/studio-modules.mjs';
import { captureProjectCapabilities, projectCapabilityPlan } from '../../engine/project-capabilities.mjs';
import { validateWorldQuery, queryWorldProjection, worldCommandDescriptors } from '../../engine/world-query.mjs';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { PROJECT_TEMPLATE_CATALOG, WORKSPACE_LAYOUT } from '../lib/project-layout.mjs';
import { registerWorkspace } from '../lib/workspace.mjs';
import { serve } from './helpers.mjs';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const profile = (capability = 'document.edit', apiVersion = 1) => ({ format: 'viento-studio-profile', schemaVersion: 1,
  required: [{ capability, apiVersion }], optional: [{ capability: 'future.robotics', apiVersion: 1 }] });
const sha = data => createHash('sha256').update(data).digest('hex');
async function hashes(root) {
  const result = {};
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) if (entry.isFile()) {
    const file = path.join(entry.parentPath || entry.path, entry.name);
    result[path.relative(root, file)] = sha(await fs.readFile(file));
  }
  return result;
}
async function saved(t, { template = PROJECT_TEMPLATE_CATALOG.templates[0], declaration, declared = false } = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-project-capabilities-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  for (const name of ['documents', 'templates', 'assets', 'metadata']) await fs.mkdir(path.join(root, name));
  const manifest = { format: 'viento-workspace', version: 3, id: randomUUID(), name: '通用工程 🦊', createdAt: 0,
    ...WORKSPACE_LAYOUT, documentTypes: template.documentTypes,
    projectTemplate: { packageId: template.packageId, version: template.version },
    ...(declared ? { studioProfile: declaration } : {}) };
  await fs.writeFile(path.join(root, 'workspace.json'), JSON.stringify(manifest));
  for (const [name, content] of Object.entries(template.templates)) await fs.writeFile(path.join(root, 'templates', name), content);
  await fs.writeFile(path.join(root, 'documents/original.md'), '\ufeff# 原文\r\n\r\n人物甲：旅人。\r\n人物甲：我也是。\r\n');
  await registerWorkspace(root);
  return { root, manifest, query: createWorldQueryService(root) };
}
const invalid = { errorCode: 'project_capabilities_invalid' };

test('project capability requirements distinguish absent, explicit null and valid declarations', () => {
  const registry = createStudioModuleRegistry();
  assert.deepEqual(projectCapabilityPlan({}), { profileState: 'absent', profile: null, plan: registry.plan() });
  for (const raw of [null, undefined, {}, { ...profile(), schemaVersion: 2 }]) {
    const value = projectCapabilityPlan({ studioProfile: raw });
    assert.equal(value.profileState, 'invalid'); assert.equal(value.profile, null);
    assert.equal(value.plan.satisfied, false); assert.equal(value.plan.diagnostics[0].code, 'studio_profile_invalid');
  }
  const raw = profile(), value = projectCapabilityPlan({ studioProfile: raw });
  assert.equal(value.profileState, 'valid'); assert.equal(value.plan.satisfied, true);
  assert.equal(value.plan.requests.find(item => item.capability === 'future.robotics').status, 'missing');
  raw.required[0].capability = 'changed'; assert.equal(value.profile.required[0].capability, 'document.edit');
  assert.ok(Object.isFrozen(value.plan.capabilities[0]));
  let called = 0; const getter = {}; Object.defineProperty(getter, 'studioProfile', { get() { called++; return profile(); } });
  assert.equal(projectCapabilityPlan(getter).profileState, 'invalid'); assert.equal(called, 0);
});

test('capability queries reject unsupported arguments before any saved snapshot read', async () => {
  let reads = 0; const query = createWorldQueryService('/unused', { readSnapshot() { reads++; throw new Error('must not read'); } });
  for (const args of [{ objectId: 'x' }, { profile: profile() }, { hostAvailabilityVerified: true }, { expectedRevision: 'stale' }]) {
    await assert.rejects(query({ command: 'project.capabilities', ...args }), { errorCode: 'world_query_invalid' });
  }
  assert.equal(reads, 0);
  assert.deepEqual(validateWorldQuery({ command: 'project.capabilities' }), { command: 'project.capabilities' });
  const command = worldCommandDescriptors().find(item => item.id === 'project.capabilities');
  assert.deepEqual(command.effects, []); assert.deepEqual(command.requiredCapabilities, ['world.read']);
  assert.throws(() => queryWorldProjection({ world: { id: 'world', revision: 'sha256:' + 'a'.repeat(64) } }, { command: 'project.capabilities' }), invalid);
});

test('all six starters use the same directory without template-based runtime assumptions or author writes', async t => {
  let baseline;
  for (const template of PROJECT_TEMPLATE_CATALOG.templates) {
    const f = await saved(t, { template }), before = await hashes(f.root);
    const result = await f.query({ command: 'project.capabilities' });
    assert.equal(result.projectId, f.manifest.id); assert.equal(result.profileState, 'absent');
    assert.equal(result.scope, 'registered-studio-requirements'); assert.equal(result.hostAvailabilityVerified, false);
    assert.equal(result.plan.capabilities.length, 46); assert.equal(result.plan.modules.length, 24);
    assert.deepEqual(result.plan.requests, []); assert.equal(result.plan.satisfied, true);
    if (!baseline) baseline = result.plan; else assert.deepEqual(result.plan, baseline);
    assert.deepEqual(await hashes(f.root), before);
  }
});

test('saved required missing and unsupported versions remain distinct from optional warnings', async t => {
  const declaration = profile('future.robotics'); declaration.optional = [{ capability: 'document.edit', apiVersion: 2 }];
  const f = await saved(t, { declaration, declared: true }), result = await f.query({ command: 'project.capabilities' });
  assert.equal(result.plan.satisfied, false);
  assert.deepEqual(result.plan.requests.map(item => [item.status, item.required]), [['missing', true], ['version_unsupported', false]]);
  assert.deepEqual(result.plan.diagnostics.map(item => item.severity), ['error', 'warning']);
  assert.equal(result.hostAvailabilityVerified, false);
});

test('receipts reject forged readiness, plans, provenance and executable accessors', async t => {
  const f = await saved(t, { declaration: profile(), declared: true }), source = await f.query({ command: 'project.capabilities' });
  const expected = { worldId: source.worldId, revision: source.revision, projectId: source.projectId };
  const captured = captureProjectCapabilities(source, expected); assert.notEqual(captured, source);
  assert.ok(Object.isFrozen(captured.profile.required[0]));
  for (const change of [x => x.hostAvailabilityVerified = true, x => x.scope = 'installed',
    x => x.worldId = 'world:forged', x => x.projectId = 'foreign', x => x.revision = 'sha256:' + 'b'.repeat(64),
    x => x.plan.capabilities[0].active = false, x => x.plan.satisfied = false, x => x.plan.requests[1].status = 'supported',
    x => x.plan.diagnostics = [], x => x.plan.extra = true, x => x.profileState = 'absent', x => x.extra = true,
    x => x.profile.required[0].capability = 'different', x => x.plan.capabilities.push(x.plan.capabilities[0])]) {
    const value = structuredClone(source); change(value); assert.throws(() => captureProjectCapabilities(value, expected), invalid);
  }
  let called = 0;
  for (const key of ['plan', 'profile']) {
    const value = structuredClone(source); Object.defineProperty(value, key, { enumerable: true, get() { called++; return source[key]; } });
    assert.throws(() => captureProjectCapabilities(value), invalid);
  }
  const serializer = structuredClone(source); serializer.toJSON = () => { called++; return source; };
  assert.throws(() => captureProjectCapabilities(serializer), invalid); assert.equal(called, 0);
});

test('same-byte external profile edits with restored timestamps revoke earlier World receipts', async t => {
  const f = await saved(t, { declaration: profile(), declared: true });
  const before = await f.query({ command: 'project.capabilities' }), file = path.join(f.root, 'workspace.json'), stat = await fs.stat(file);
  const text = await fs.readFile(file, 'utf8'), next = text.replace('"apiVersion": 1', '"apiVersion": 2');
  assert.notEqual(next, text); assert.equal(Buffer.byteLength(next), Buffer.byteLength(text));
  await fs.writeFile(file, next); await fs.utimes(file, stat.atime, stat.mtime);
  await assert.rejects(f.query({ command: 'project.capabilities', expectedRevision: before.revision }), { errorCode: 'world_revision_conflict' });
  const after = await f.query({ command: 'project.capabilities' }); assert.notEqual(after.revision, before.revision);
  assert.equal(after.plan.satisfied, false); assert.equal(after.plan.requests[0].status, 'version_unsupported');
});

test('pending author recovery still fences project capability reads', async t => {
  const f = await saved(t); await fs.mkdir(path.join(f.root, '.viento/world-transactions/active'), { recursive: true });
  await assert.rejects(f.query({ command: 'project.capabilities' }), { errorCode: 'world_recovery_required' });
});

test('actual HTTP and spawned World CLI return the same saved directory with full provenance', async t => {
  const f = await saved(t, { declaration: profile(), declared: true }), before = await hashes(f.root);
  const base = await serve(t, appRoot, { VIENTO_APP_ROOT: appRoot, VIENTO_WORKSPACE_ROOT: f.root,
    XDG_CACHE_HOME: path.join(f.root, '.host-cache') });
  const expected = await f.query({ command: 'project.capabilities' });
  const response = await fetch(`${base}/api/world?command=project.capabilities&expectedRevision=${encodeURIComponent(expected.revision)}`);
  assert.equal(response.status, 200); const body = await response.json(); assert.deepEqual(body.data || body, expected);
  const { stdout } = await promisify(execFile)(process.execPath, ['scripts/world.mjs', '--root', f.root,
    '--command', 'project.capabilities', '--revision', expected.revision], { cwd: appRoot });
  assert.deepEqual(JSON.parse(stdout), expected);
  assert.equal((await fetch(`${base}/api/world?command=project.capabilities&objectId=wrong`)).status, 400);
  assert.deepEqual(await hashes(f.root), before);
});
