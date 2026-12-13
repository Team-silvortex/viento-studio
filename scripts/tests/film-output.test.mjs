import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { filmOutputOptions } from '../lib/film-output-cli.mjs';

async function fixture(t, kind, extension) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-film-output-'));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const root = path.join(base, 'project');
  const destination = path.join(base, 'destination');
  const file = path.join(base, 'download');
  await fs.mkdir(path.join(root, '.viento'), { recursive: true });
  await fs.mkdir(destination);
  await fs.writeFile(file, 'movie');
  const options = (directory, signal) => filmOutputOptions(kind, ['--root', root, '--episode', 'episode',
    '--output', path.join(directory, 'new.' + extension)], signal);
  return { root, destination, file, options };
}

for (const [kind, extension] of [['render', 'mp4'], ['delivery', 'zip']]) {
  test(kind + ' rejects aliases of a separate asset store and rechecks the binding before copying', async t => {
    const { root, destination, options } = await fixture(t, kind, extension);
    const { publish } = await options(destination);
    const alias = path.join(root, '..', 'alias');
    await fs.symlink(destination, alias, 'junction');
    await fs.writeFile(path.join(root, '.viento/local.json'), JSON.stringify({
      version: 1, assetStores: { main: destination },
    }));
    const invalid = { errorCode: 'film_' + kind + '_invalid' };
    await assert.rejects(options(alias), invalid);
    await assert.rejects(publish(() => assert.fail('unexpected download')), invalid);
    assert.deepEqual(await fs.readdir(destination), []);
  });

  test(kind + ' never replaces a file created during download and removes the stage', async t => {
    const { destination, file, options } = await fixture(t, kind, extension);
    const { publish, output } = await options(destination);
    await assert.rejects(publish(async send => {
      await send({ file });
      await fs.writeFile(output, 'other', { flag: 'wx' });
    }), { errorCode: 'film_' + kind + '_exists' });
    assert.equal(await fs.readFile(output, 'utf8'), 'other');
    assert.deepEqual(await fs.readdir(destination), [path.basename(output)]);
  });

  test(kind + ' publishes nothing after cancellation or a failed transfer', async t => {
    const { destination, file, options } = await fixture(t, kind, extension);
    const controller = new AbortController();
    const { publish } = await options(destination, controller.signal);
    await assert.rejects(publish(async send => {
      await send({ file });
      throw new Error('unfinished');
    }), /unfinished/);
    await assert.rejects(publish(async send => {
      await send({ file });
      controller.abort();
    }), { name: 'AbortError' });
    assert.deepEqual(await fs.readdir(destination), []);
  });

  test(kind + ' CLI keeps its JSON error, usage and exit status for unsupported flags', async () => {
    const script = fileURLToPath(new URL('../film-' + kind + '.mjs', import.meta.url));
    await assert.rejects(promisify(execFile)(process.execPath, [script, '--unknown']), error => {
      assert.equal(error.code, 1);
      assert.deepEqual(JSON.parse(error.stdout), {
        ok: false, status: 'failed', errorCode: 'film_' + kind + '_invalid',
        error: 'Use --root <workspace> --episode <registered UUID> --output <new.' + extension + '> outside the workspace.',
      });
      return true;
    });
  });
}

test('CLI reports cancellation as JSON when the abort exception has a numeric code', async () => {
  const cli = new URL('../lib/film-output-cli.mjs', import.meta.url);
  const script = `
    import { runFilmOutputCli } from ${JSON.stringify(cli.href)};
    await runFilmOutputCli(${JSON.stringify(cli.href)}, 'delivery', async (argv, { signal }) => {
      process.emit('SIGINT');
      signal.throwIfAborted();
    });
  `;
  const args = ['--input-type=module', '--eval', script, fileURLToPath(cli)];
  await assert.rejects(promisify(execFile)(process.execPath, args), error => {
    assert.equal(error.code, 1);
    assert.deepEqual(JSON.parse(error.stdout), { ok: false, status: 'cancelled', errorCode: 'film_delivery_failed' });
    return true;
  });
});
