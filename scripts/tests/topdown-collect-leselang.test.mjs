import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { createWorldCommandService } from '../adapters/node-world-commands.mjs';
import { captureBuildSnapshot } from '../adapters/node-build-snapshot.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { createSceneBehaviorCreationService } from '../lib/scene-behavior-creation-service.mjs';
import { createSceneAnimationDirectoryService } from '../lib/scene-animation-directory-service.mjs';
import { parseJsonSource, locateJsonSource } from '../../engine/json-source.mjs';

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
const id = n => `c011ec70-2026-4113-8113-${String(n).padStart(12, '0')}`;
const sample = process.env.VIENTO_TOPDOWN_SOURCE || new URL('../../examples/topdown-collect/', import.meta.url);
async function inventory(root) {
  const result = {};
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath || entry.path, entry.name);
    result[path.relative(root.toString(), file)] = createHash('sha256').update(await fs.readFile(file)).digest('hex');
  }
  return result;
}
const bindingBytes = content => {
  const parsed = parseJsonSource(content); assert.equal(parsed.ok, true);
  return Object.fromEntries(parsed.value.bindings.map((row, index) => {
    const range = locateJsonSource(parsed, `/bindings/${index}`); assert.equal(range.exact, true);
    return [row.bindingId, content.slice(range.start, range.end)];
  }));
};

test('native Lese: complete reference-game controls remain discoverable and a reviewed menu edit uses the ordinary field publisher', {
  skip: !worker ? 'Set VIENTO_LESELANG_TEST_WORKER to exercise the actual Rust compiler and VM.' : false,
}, async t => {
  const source = sample instanceof URL ? (await import('node:url')).fileURLToPath(sample) : path.resolve(sample);
  const original = await inventory(source), temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-topdown-lese-'));
  t.after(() => fs.rm(temporary, { recursive: true, force: true }));
  const root = path.join(temporary, 'author'); await fs.cp(source, root, { recursive: true });
  const before = await inventory(root), query = createWorldQueryService(root), execute = createWorldCommandService(root);
  const creation = createSceneBehaviorCreationService(root), animation = createSceneAnimationDirectoryService(root);
  const calls = [], service = createLeselangService({ queryWorld: query,
    executeWorldCommand: async request => { calls.push(structuredClone(request)); return execute(request); },
    inspectBehaviorCreation: request => creation.inspect(request), inspectAnimationDirectory: request => animation.inspect(request),
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }) }),
  });
  t.after(() => service.dispose());
  const view = await query({ command: 'world.inspect' }), catalog = await service.catalog();
  assert.equal(catalog.operations.length, 32); assert.equal(catalog.runtime.id, 'native-worker');
  const request = (source, arguments_ = {}, allowProposals = false) => ({ source, arguments: arguments_, allowProposals,
    expectedWorldId: view.worldId, expectedRevision: view.revision });
  for (const [identity, sourcePath] of [[116, 'menu'], [117, 'pause'], [118, 'restart'], [121, 'start'], [110, 'controller'], [111, 'zone']]) {
    const result = await service.run(request('fn main(object_id: string) = studio.object.summary(object_id: object_id)', { object_id: id(identity) }));
    assert.equal(result.status, 'verified'); assert.equal(JSON.parse(result.report.result.value).sourcePath, `documents/scripts/${sourcePath}.txt`);
    assert.deepEqual(result.proposals, []);
  }
  const behavior = view.objects.find(row => row.id === id(41)), file = 'documents/behaviors/level.json';
  const originalText = await fs.readFile(path.join(root, file), 'utf8'), document = JSON.parse(originalText);
  const menuIndex = document.bindings.findIndex(row => row.bindingId === id(422)); assert.ok(menuIndex >= 0);
  const [field] = Object.entries(behavior.properties).find(([, value]) => value.label === `[${menuIndex + 1}] / parameters / title`);
  const propertyPath = `/properties/${field}`, oldTitle = document.bindings[menuIndex].parameters.title, title = 'Paused / Lese review';
  const read = await service.run(request('fn main(object_id: string, property_path: string) = studio.property.read(object_id: object_id, property_path: property_path)',
    { object_id: id(41), property_path: propertyPath }));
  assert.equal(read.report.result.value, oldTitle);
  const program = 'fn main(object_id: string, property_path: string, value: string) = studio.property.propose_set(object_id: object_id, property_path: property_path, value: value)';
  const input = { object_id: id(41), property_path: propertyPath, value: title };
  await assert.rejects(service.run(request(program, input)), error => error.errorCode === 'leselang_execution_failed');
  assert.deepEqual(await inventory(root), before); assert.deepEqual(calls, []);
  const result = await service.run(request(program, input, true));
  assert.equal(result.status, 'verified'); assert.equal(result.proposals.length, 1);
  assert.deepEqual(await inventory(root), before, 'VM reads and reviewed proposal must remain zero-write');
  const proposal = result.proposals[0]; assert.equal(proposal.beforeValue, oldTitle); assert.equal(proposal.afterValue, title);
  assert.equal((await service.apply({ proposalId: proposal.id })).status, 'applied');
  await assert.rejects(service.apply({ proposalId: proposal.id }), error => error.errorCode === 'leselang_proposal_missing');
  assert.equal(calls.filter(row => row.mode === 'apply').length, 1);
  const after = await inventory(root); assert.deepEqual(Object.keys(after).filter(name => after[name] !== before[name]), [file]);
  const updatedText = await fs.readFile(path.join(root, file), 'utf8'), expected = structuredClone(document);
  expected.bindings[menuIndex].parameters.title = title; assert.deepEqual(JSON.parse(updatedText), expected);
  const oldBindings = bindingBytes(originalText), updatedBindings = bindingBytes(updatedText);
  for (const [bindingId, raw] of Object.entries(oldBindings)) if (bindingId !== id(422)) assert.equal(updatedBindings[bindingId], raw, bindingId);
  const capture = await captureBuildSnapshot(root, id(100));
  assert.equal(capture.ok, true, JSON.stringify(capture.diagnostics));
  assert.ok(capture.plan.requiredCapabilities.includes('project.menu')); assert.ok(capture.plan.requiredCapabilities.includes('project.pause'));
  assert.deepEqual(await inventory(source), original, 'the public reference game remains untouched by native Lese validation');
});
