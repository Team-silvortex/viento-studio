// A warm editor may have initialized the Studio core by building a scene.
// Exercise the CLI with a new host for every read, preview and apply.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { runCommand } from '../lib/process.mjs';
import { audioFixture, fingerprint as audioFiles } from './helpers/world-audio-create-fixture.mjs';
import { animationFixture, fingerprint as animationFiles } from './helpers/world-animation-create-fixture.mjs';
import { physics2DFixture, fingerprint as physicsFiles } from './helpers/world-physics2d-create-fixture.mjs';

const cli = fileURLToPath(new URL('../world.mjs', import.meta.url));
for (const [kind, fixture, files] of [
  ['audio', audioFixture, audioFiles],
  ['animation', animationFixture, animationFiles],
  ['physics2d', physics2DFixture, physicsFiles],
]) {
  test(kind + ' creation previews and commits the same revision across independent CLI processes', async t => {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'studio-world-command-'));
    t.after(() => fs.rm(temp, { recursive: true, force: true }));
    const { root, input } = await fixture(t);
    const request = path.join(temp, 'request.json');
    const query = async (...args) => {
      const { stdout } = await runCommand(process.execPath, [cli, '--root', root, ...args]);
      return JSON.parse(stdout);
    };
    const submit = async mode => {
      await fs.writeFile(request, JSON.stringify({ ...input, mode }));
      return query('--request', request);
    };
    const before = await files(root);
    assert.equal((await query()).revision, input.baseRevision);
    const preview = await submit('preview');
    assert.equal(preview.status, 'preview');
    assert.deepEqual(await files(root), before);
    const applied = await submit('apply');
    assert.equal(applied.receipt.state, 'committed');
    assert.equal(applied.revision, preview.revision);
    assert.equal((await query()).revision, preview.revision);
    assert.equal(await fs.readFile(path.join(root, input.sourcePath), 'utf8'), input.content);
    const after = await files(root);
    await assert.rejects(submit('apply'), /world_.*conflict/);
    assert.deepEqual(await files(root), after);
  });
}
