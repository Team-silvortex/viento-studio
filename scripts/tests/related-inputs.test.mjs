import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { testInputs } from './helpers/test-inputs.mjs';

test('explicit files are relative to the caller, deduplicated and confined to the checkout', async () => {
  const root = path.resolve('test-repository'), cwd = path.join(root, 'web');
  const select = files => testInputs({ root, cwd, files });
  assert.deepEqual(await select(['../engine/core.mjs', './index.js', 'index.js']), ['engine/core.mjs', 'web/index.js']);
  for (const file of ['', '../..', '../../other.js', '..']) await assert.rejects(select([file]), /within this repository/);
  await assert.rejects(testInputs({ root, cwd, files: [], under: ['.'] }), /requires --changed/);
  await assert.rejects(testInputs({ root, cwd, files: [], includeChanges: true, under: ['../../other'] }), /within this repository/);
});

test('changed inputs use exact file and directory boundaries, retain deleted names and leave the index untouched', async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-test-inputs-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  git('init', '--quiet');
  for (const folder of ['web', 'web/ui', 'web/ui-old', 'engine']) await fs.mkdir(path.join(root, folder));
  const write = (file, text = 'initial') => fs.writeFile(path.join(root, file), text);
  await write('.gitignore', '*.ignored\n');
  await write('web/ui/staged.js');
  await write('web/ui/gone.js');
  await write('web/ui/renamed.js');
  await write('web/ui/twice.js');
  git('add', '--', '.gitignore', 'web');
  await fs.rename(path.join(root, 'web/ui/renamed.js'), path.join(root, 'web/ui/改名 后.js'));
  await fs.unlink(path.join(root, 'web/ui/gone.js'));
  await write('web/ui/twice.js', 'changed after staging');
  await write('web/ui/untracked.js');
  await write('web/ui/sample.ignored');
  await write('web/ui-old/legacy.js');
  await write('engine/core.mjs');
  const index = path.join(root, '.git/index');
  const before = await fs.readFile(index);
  const select = (under, files = []) => testInputs({ root, cwd: root, under, files, includeChanges: true });
  const web = ['web/ui/gone.js', 'web/ui/renamed.js', 'web/ui/staged.js', 'web/ui/twice.js', 'web/ui/untracked.js', 'web/ui/改名 后.js'];
  assert.deepEqual(await select(['web/ui/']), web);
  assert.deepEqual(await select(['web/ui/staged.js', 'engine', 'engine']), ['engine/core.mjs', 'web/ui/staged.js']);
  assert.deepEqual(await select(['web/ui', 'web/ui/staged.js'], ['engine/core.mjs']), ['engine/core.mjs', ...web]);
  assert.deepEqual(await select(['web/u']), []);
  assert.deepEqual(await select(['web/ui/*.js']), []);
  assert.deepEqual(await select([]), ['.gitignore', 'engine/core.mjs', 'web/ui-old/legacy.js', ...web]);
  assert.deepEqual(await fs.readFile(index), before);
});
