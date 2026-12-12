import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GODOT4_EXECUTION_ADAPTER as adapter } from '../backends/godot4-adapter.mjs';
import { validateGodotGameProgressInventory, validateGodotProgressEnvironment } from '../backends/godot4-game-progress.mjs';
import { validateGodotSceneRetryInventory } from '../backends/godot4-scene-retry-inventory.mjs';
import { runtimeProject } from './helpers/project-runtime-fixture.mjs';
const token = 'a'.repeat(64), endpoint = 'http://127.0.0.1:12345/progress';
async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-progress-projection-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  const plan = runtimeProject(), generated = await adapter.generate(plan);
  for (const [name, bytes] of generated.files) { const file = path.join(directory, name); await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, bytes); }
  return { directory, plan, generated };
}
test('new project carries a dormant independent progress layer while session wire remains unchanged', async t => {
  const f = await fixture(t), view = await validateGodotGameProgressInventory(f.directory);
  assert.deepEqual(view.scripts, ['progress-runtime.gd', 'progress-transport.gd']);
  assert.equal(view.gameId, f.plan.projectId); assert.equal(view.assemblyId, f.plan.assembly.objectId);
  assert.equal(f.generated.backend.version, '0.50.0'); assert.ok(f.generated.backend.capabilities.includes('project.progress-port'));
  assert.equal(f.generated.backend.protocolVersion, 4);
  assert.ok(await validateGodotSceneRetryInventory(f.directory));
  assert.doesNotMatch([...f.generated.files.values()].map(b => b.toString()).join('\n'), /127\.0\.0\.1:12345|Bearer a{64}/);
});
test('inventory rejects changed helpers, settings, ownership and missing manifest without mutating files', async t => {
  const f = await fixture(t);
  for (const name of ['progress-runtime.gd', 'progress-transport.gd', 'progress-project.tscn', 'progress-runtime.json', 'project.godot']) {
    const file = path.join(f.directory, name), before = await fs.readFile(file);
    await fs.appendFile(file, '\n# changed\n');
    await assert.rejects(validateGodotGameProgressInventory(f.directory), { errorCode: 'build_game_progress_inventory_invalid' });
    assert.ok((await fs.readFile(file)).includes('# changed')); await fs.writeFile(file, before);
  }
  await fs.unlink(path.join(f.directory, 'progress-runtime.json'));
  await assert.rejects(validateGodotGameProgressInventory(f.directory), { errorCode: 'build_game_progress_inventory_invalid' });
});
test('legacy generated projects may omit the entire new layer', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-progress-legacy-'));
  t.after(() => fs.rm(directory, { recursive: true, force: true }));
  await fs.writeFile(path.join(directory, 'project.godot'), '[application]\nrun/main_scene="res://project.tscn"\n');
  assert.equal(await validateGodotGameProgressInventory(directory), null);
});
test('runtime grant accepts only one literal loopback endpoint and detached token', () => {
  const input = { VIENTO_GAME_PROGRESS_ENDPOINT: endpoint, VIENTO_GAME_PROGRESS_TOKEN: token }, result = validateGodotProgressEnvironment(input);
  input.VIENTO_GAME_PROGRESS_TOKEN = 'b'.repeat(64); assert.equal(result.VIENTO_GAME_PROGRESS_TOKEN, token); assert.ok(Object.isFrozen(result));
  for (const url of ['https://127.0.0.1:12345/progress','http://localhost:12345/progress','http://127.0.0.1:12345/progress?x=1','http://127.0.0.1:0/progress'])
    assert.throws(() => validateGodotProgressEnvironment({ VIENTO_GAME_PROGRESS_ENDPOINT: url, VIENTO_GAME_PROGRESS_TOKEN: token }));
  assert.throws(() => validateGodotProgressEnvironment({ VIENTO_GAME_PROGRESS_ENDPOINT: endpoint, VIENTO_GAME_PROGRESS_TOKEN: token, dataRoot: '/tmp' }));
});
test('smoke or tool phases refuse explicit progress grants before spawning', async () => {
  const progressEnvironment = { VIENTO_GAME_PROGRESS_ENDPOINT: endpoint, VIENTO_GAME_PROGRESS_TOKEN: token };
  for (const options of [{ phase: 'run' }, { phase: 'import', smoke: false }, { phase: 'script-check', smoke: false }, { phase: 'run', smoke: false, mode: 'windowCapture' }])
    await assert.rejects(adapter.executePhase({ ...options, progressEnvironment }), { errorCode: 'game_progress_runtime_mode_invalid' });
});
