import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { prepareTopdownGameplayFixture } from './helpers/topdown-gameplay-fixture.mjs';
import { godotSceneRestartAuthor, sceneRestartInventory } from './helpers/godot-scene-restart-author-fixture.mjs';
import { godotProjectPauseAuthor } from './helpers/project-pause-author-fixture.mjs';
import { captureBuildSnapshot } from '../adapters/node-build-snapshot.mjs';

const sample = fileURLToPath(new URL('../../examples/topdown-collect/', import.meta.url));
const id = n => `c011ec70-2026-4113-8113-${String(n).padStart(12, '0')}`;
const read = async (root, name) => JSON.parse(await fs.readFile(path.join(root, name), 'utf8'));
async function captured(author) {
  const result = await captureBuildSnapshot(author, id(100));
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.diagnostics, []);
  const level = result.plan.scenes.find(scene => scene.scene.objectId === id(31));
  assert.ok(level.behaviors.bindings.length <= 32); assert.ok(level.behaviors.sources.length <= 8);
  return { plan: result.plan, level };
}

// These are separate author pilots. They must not accidentally inherit a menu
// controller, duplicate mapped actions or exceed the real scene source budget.
test('the gameplay-only pilot projection preserves the documented live sample and has an admitted ordinary baseline', async t => {
  const before = await sceneRestartInventory(sample); assert.equal(Object.keys(before).length, 108);
  assert.ok(before['documents/scripts/start.txt']);
  assert.ok(before['progress-profile.json']);
  assert.ok(before['README.md']); assert.ok(before['README.zh-CN.md']);
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-topdown-gameplay-fixture-'));
  t.after(() => fs.rm(temporary, { recursive: true, force: true }));
  t.after(async () => assert.deepEqual(await sceneRestartInventory(sample), before));
  await assert.rejects(prepareTopdownGameplayFixture(sample), TypeError);
  const author = path.join(temporary, 'author'); await fs.cp(sample, author, { recursive: true });
  const projection = await prepareTopdownGameplayFixture(author);
  assert.equal(projection.kind, 'explicit-disposable-gameplay-only-author-fixture');
  const { plan, level } = await captured(author);
  assert.equal(level.behaviors.bindings.length, 11); assert.equal(level.behaviors.sources.length, 5);
  assert.deepEqual(plan.inputMap.document.actions, [{ name: 'start_retry', keys: ['Enter', 'Space'] }]);
  for (const capability of ['project.menu', 'project.pause', 'project.scene-restart']) assert.equal(plan.requiredCapabilities.includes(capability), false);
  for (const scene of plan.scenes.filter(scene => scene.scene.objectId !== id(31))) {
    assert.equal(scene.behaviors.bindings.length, 1);
    const binding = scene.behaviors.bindings[0];
    assert.equal(binding.implementation.sourceObjectId, id(113));
    assert.deepEqual(JSON.parse(binding.parameters.state_values_json), { score: 0, health: 3, door_open: false });
  }
  const after = await sceneRestartInventory(author);
  for (const name of Object.keys(before).filter(name => /^(assets|documents\/definitions|documents\/scripts)\//.test(name)
    && !['documents/scripts/menu.txt', 'documents/scripts/pause.txt', 'documents/scripts/restart.txt'].includes(name))) assert.equal(after[name], before[name], name);
});

test('the existing default restart pilot builds with one restart controller and distinct source identities', async t => {
  const previous = process.env.VIENTO_SCENE_RESTART_AUTHOR; delete process.env.VIENTO_SCENE_RESTART_AUTHOR;
  let fixture; try { fixture = await godotSceneRestartAuthor(t); }
  finally { if (previous !== undefined) process.env.VIENTO_SCENE_RESTART_AUTHOR = previous; }
  const { plan, level } = await captured(fixture.author);
  assert.equal(level.behaviors.bindings.length, 12); assert.equal(level.behaviors.sources.length, 6);
  assert.equal(level.behaviors.bindings.filter(binding => binding.implementation.sourceObjectId === fixture.scriptId).length, 1);
  assert.equal(new Set(level.behaviors.sources.map(source => source.objectId)).size, 6);
  assert.ok(plan.requiredCapabilities.includes('project.scene-restart'));
  for (const capability of ['project.pause', 'project.menu']) assert.equal(plan.requiredCapabilities.includes(capability), false);
  assert.deepEqual(plan.inputMap.document.actions, [{ name: 'start_retry', keys: ['Enter', 'Space'] }, { name: 'restart_game', keys: ['KeyR', 'Space'] }]);
});

test('the existing default pause pilot builds with one pause controller and its independent tick source within the source budget', async t => {
  const previous = process.env.VIENTO_PROJECT_PAUSE_AUTHOR; delete process.env.VIENTO_PROJECT_PAUSE_AUTHOR;
  let fixture; try { fixture = await godotProjectPauseAuthor(t); }
  finally { if (previous !== undefined) process.env.VIENTO_PROJECT_PAUSE_AUTHOR = previous; }
  const { plan, level } = await captured(fixture.author);
  assert.equal(level.behaviors.bindings.length, 13); assert.equal(level.behaviors.sources.length, 7);
  assert.equal(level.behaviors.bindings.filter(binding => binding.implementation.sourceObjectId === fixture.scriptId).length, 1);
  assert.equal(level.behaviors.bindings.filter(binding => binding.implementation.sourceObjectId === fixture.tickScriptId).length, 1);
  assert.equal(new Set(level.behaviors.sources.map(source => source.objectId)).size, 7);
  assert.ok(plan.requiredCapabilities.includes('project.pause'));
  for (const capability of ['project.scene-restart', 'project.menu']) assert.equal(plan.requiredCapabilities.includes(capability), false);
  assert.deepEqual(plan.inputMap.document.actions, [{ name: 'start_retry', keys: ['Enter', 'Space'] }, { name: 'pause', keys: ['KeyP', 'Space'] }]);
  const registry = (await fs.readdir(path.join(fixture.author, 'metadata/documents'))).filter(name => name.endsWith('.json'));
  assert.equal(new Set(await Promise.all(registry.map(async name => (await read(fixture.author, 'metadata/documents/' + name)).sourcePath))).size, registry.length);
});
