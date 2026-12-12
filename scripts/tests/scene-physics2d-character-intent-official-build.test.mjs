import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { scenePhysics2DPlatformMotionAuthor } from './helpers/scene-physics2d-platform-motion-author-fixture.mjs';
import { captureBuildSnapshot } from '../adapters/node-build-snapshot.mjs';
import { GODOT4_EXECUTION_ADAPTER as adapter } from '../backends/godot4-adapter.mjs';
import { validateGodotGameProgressInventory } from '../backends/godot4-game-progress.mjs';
import { godotPhysicsCharacterIntentAssemblyScripts } from '../backends/godot4-physics-character-intent.mjs';
import { godotPhysicsPlatformControlAssemblyScripts } from '../backends/godot4-physics-platform-control.mjs';

const executable = process.env.VIENTO_GODOT_BIN;
const real = { skip: !executable ? 'Set VIENTO_GODOT_BIN for native Godot build verification' : false, timeout: 240000 };

test('official Godot import and script-check cover intent, one-way platforms and moving-platform scripts', real, async t => {
  const author = await scenePhysics2DPlatformMotionAuthor(t, { consumers: false });
  await author.edit('documents/scenes/demo.json', scene => {
    scene.actors[0].controls = 'none';
    scene.actors[0].speed = 240;
  });
  const captured = await captureBuildSnapshot(author.author, author.assemblyId);
  assert.equal(captured.ok, true, JSON.stringify(captured.diagnostics));
  const generated = await adapter.generate(captured.plan);
  assert.equal(generated.backend.version, '0.50.0');
  assert.ok(generated.backend.capabilities.includes('project.progress-port'));
  assert.ok(generated.backend.capabilities.includes('physics.character-intent2d'));
  assert.ok(generated.backend.capabilities.includes('physics.character-drop-through2d'));
  assert.ok(generated.backend.capabilities.includes('physics.platform-motion2d'));

  const directory = await fs.mkdtemp(path.join(author.temporary, 'intent-official-build-'));
  for (const [name, bytes] of [...generated.files, ...[...generated.resourceFiles].map(([resourceId, name]) => [name, captured.resources.get(resourceId)])]) {
    await fs.mkdir(path.dirname(path.join(directory, name)), { recursive: true });
    await fs.writeFile(path.join(directory, name), bytes);
  }
  // Script-check combines the 52 existing scripts and both independent
  // progress scripts. Historical .gd.txt backups remain data only.
  const intentScripts = await godotPhysicsCharacterIntentAssemblyScripts(directory);
  const controls = await godotPhysicsPlatformControlAssemblyScripts(directory);
  const progress = await validateGodotGameProgressInventory(directory);
  assert.equal(controls.length, 52);
  assert.deepEqual(progress.scripts, ['progress-runtime.gd', 'progress-transport.gd']);
  const scripts = [...controls, ...progress.scripts];
  assert.ok(intentScripts.every(name => scripts.includes(name)));
  const allScripts = [...generated.files.keys()].filter(name => name.endsWith('.gd'));
  assert.equal(allScripts.length, 54);
  assert.equal(new Set(scripts).size, scripts.length);
  assert.deepEqual(scripts.sort(), allScripts.sort());
  for (const name of ['movement-contacts-helper.gd', 'character-intent-original-contacts.gd',
    'character-intent-helper.gd', 'character-intent-port.gd']) assert.ok(scripts.includes(name), name);
  const backups = [...generated.files.keys()].filter(name => name.includes('character-intent-original-') && name.endsWith('.gd.txt'));
  assert.equal(backups.length, 2);
  assert.ok(backups.every(name => !scripts.includes(name)));

  assert.deepEqual(adapter.buildPhases, ['import', 'script-check']);
  const tool = await adapter.identify(executable);
  for (const phase of adapter.buildPhases) {
    const result = await adapter.executePhase({ phase, directory, tool, timeoutMs: 180000 });
    assert.equal(result.status, 'succeeded', `${phase}: ${result.stdout}\n${result.stderr}`);
    assert.deepEqual(adapter.diagnostics(result, captured.plan), [], `${phase}: ${result.stdout}\n${result.stderr}`);
  }
});
