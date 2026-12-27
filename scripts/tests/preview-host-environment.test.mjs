import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { previewEnvironment, request, serve } from './helpers.mjs';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));

// Only the child launch sees the simulated workstation. Restore the test
// process immediately, before doing asynchronous work against the server.
function launch(t, root, temporary, inherited) {
  const previous = new Map(Object.keys(inherited).map(name => [name, process.env[name]]));
  try {
    Object.assign(process.env, inherited);
    const env = previewEnvironment({ appRoot, root, temporary });
    assert.equal(process.env.VIENTO_GODOT_BIN, inherited.VIENTO_GODOT_BIN);
    assert.equal(env.VIENTO_SESSION_TOKEN, undefined);
    assert.equal(env.VIENTO_PREFERENCES_PATH, undefined);
    return serve(t, appRoot, env);
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

for (const [label, defaults] of [
  ['a configured Godot executable', { VIENTO_GODOT_BIN: process.execPath, VIENTO_EXECUTION_BACKEND: 'org.viento.godot4' }],
  ['a disabled local host and an unrelated backend', { VIENTO_GODOT_BIN: process.execPath,
    VIENTO_EXECUTION_BACKEND: 'org.viento.bevy', VIENTO_BEVY_BIN: process.execPath,
    VIENTO_BEVY_RUST_CARGO: process.execPath, VIENTO_DISABLE_PROJECT_BUILD: '1' }],
]) {
  test('preview fixture keeps the canvas without running an engine under ' + label, async t => {
    const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-preview-env-'));
    t.after(() => fs.rm(temporary, { recursive: true, force: true }));
    const root = path.join(temporary, 'author');
    await fs.cp(path.join(appRoot, 'examples/scene2d'), root, { recursive: true });
    const base = await launch(t, root, temporary, {
      ...defaults, VIENTO_SESSION_TOKEN: 'fixture-only', VIENTO_PREFERENCES_PATH: path.join(temporary, 'unused'),
    });
    const features = await request(base, '/api/capabilities');
    assert.equal(features.status, 200);
    assert.equal(features.data.scenePreview, process.platform === 'linux');
    const build = await request(base, '/api/project-build');
    assert.equal(build.status, 200);
    assert.equal(build.data.available, false);
    assert.equal(build.data.job, null);
  });
}
