import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const missingTool = ['git', 'python3'].find(tool => spawnSync(tool, ['--version']).error?.code === 'ENOENT');
const integration = (title, run) => test(title, { skip: missingTool ? 'Requires ' + missingTool : false }, run);

const raw = 'docs/test-results/demo/raw.log';
const small = 'docs/test-results/demo/small.log';
const payload = 'x'.repeat(72 * 1024);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-evidence-checkout-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  // No inherited Git directory, index, worktree or filters from the caller.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.GIT_CONFIG_GLOBAL = path.join(root, '.git', 'empty-test-config');
  function run(command, args, { input, reject = false } = {}) {
    const result = spawnSync(command, args, { cwd: root, env, input, encoding: 'utf8', timeout: 15000 });
    assert.ifError(result.error);
    assert.equal(result.signal, null);
    const message = (result.stdout + result.stderr).slice(0, 2048);
    if (reject) assert.notEqual(result.status, 0, message);
    else assert.equal(result.status, 0, message);
    return result.stdout;
  }
  const git = (...args) => run('git', args);
  const checkout = (args, options) => run('python3', ['-B', 'desktop/evidence-checkout.py', ...args], options);
  const status = () => git('status', '--porcelain', '--untracked-files=all');
  const read = name => fs.readFile(path.join(root, name));
  const missing = name => assert.rejects(fs.lstat(path.join(root, name)), { code: 'ENOENT' });
  const files = new Map();
  async function write(name, contents) {
    const file = path.join(root, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, contents);
    files.set(name, digest(contents));
  }
  async function verify(excluded) {
    for (const [file, hash] of files) {
      if (file === excluded) await missing(file);
      else assert.equal(digest(await read(file)), hash, file);
    }
  }
  git('init', '--quiet');
  for (const file of ['desktop/evidence-checkout.py', 'desktop/source_evidence.py']) {
    await write(file, await fs.readFile(new URL('../../' + file, import.meta.url)));
  }
  await write('docs/function-atlas.json', JSON.stringify({
    sourceSnapshot: { 'docs/test-results/demo/atlas.json': 'a'.repeat(64) },
  }));
  await write('docs/function-atlas-review.json', JSON.stringify({
    observations: [{ refs: [{ path: 'docs/test-results/demo/review.json' }] }],
  }));
  await write('docs/guides/guide.md', '[Report](../test-results/demo/linked.log)\n');
  await write(raw, payload);
  await write(small, 'short log\n');
  await write('docs/test-results/demo/atlas.json', JSON.stringify(payload));
  await write('docs/test-results/demo/review.json', JSON.stringify(payload));
  await write('docs/test-results/demo/linked.log', payload);
  await write('docs/test-results/demo/previous-studio-core.wasm', payload);
  await write('docs/test-results/demo/browser/author-final/contents.json', JSON.stringify(payload));
  await write('docs/test-results/recorded/proofs/manifest.json', '{}\n');
  await write('docs/test-results/recorded/other/raw.log', payload);
  await write('docs/test-results/demo/modified.log', payload);
  git('add', '--', 'desktop', 'docs');
  git('-c', 'user.name=Checkout test', '-c', 'user.email=test@example.invalid', 'commit', '--quiet', '-m', 'Record fixture');
  return { git, run, checkout, status, read, write, verify };
}

integration('evidence checkout previews, omits only clean unreferenced attachments and restores exact bytes', async t => {
  const f = await fixture(t);
  await f.write('docs/test-results/demo/modified.log', payload + 'local edits\n');
  await f.write('docs/test-results/demo/untracked.log', payload);
  const before = f.status();
  assert.match(before, / M docs\/test-results\/demo\/modified\.log/);
  assert.match(before, /\?\? docs\/test-results\/demo\/untracked\.log/);
  f.checkout([]);
  await f.verify();
  assert.equal(f.status(), before);
  f.checkout(['--apply']);
  await f.verify(raw);
  assert.equal(f.status(), before);
  f.checkout(['--restore']);
  await f.verify();
  assert.equal(f.status(), before);
});

integration('evidence checkout refuses to replace or restore a custom sparse checkout', async t => {
  const f = await fixture(t);
  f.run('git', ['sparse-checkout', 'set', '--no-cone', '--stdin'], { input: '/*\n!/' + small + '\n' });
  const patterns = '.git/info/sparse-checkout';
  const before = digest(await f.read(patterns));
  await f.verify(small);
  for (const flag of ['--apply', '--restore']) {
    f.checkout([flag], { reject: true });
    assert.equal(digest(await f.read(patterns)), before);
    await f.verify(small);
    assert.equal(f.status(), '');
  }
});

integration('full packaging reads exact omitted blobs offline and lean packaging names recoverable evidence', async t => {
  const f = await fixture(t);
  await f.write('docs/test-results/demo/modified.log', payload + 'local edits\n');
  const archive = 'desktop/package-source.py';
  for (const name of [archive, 'scripts/lib/build-output-layout.json']) {
    await f.write(name, await fs.readFile(new URL('../../' + name, import.meta.url)));
  }
  await f.write('VERSION', '0.3.5\n');
  await f.write('package.json', '{"version":"0.3.5"}');
  f.run('python3', ['-B', '-c', `import runpy, pathlib
p = runpy.run_path('desktop/package-source.py')
for item in p['INPUTS']:
    file = pathlib.Path(item)
    if not file.exists():
        file.mkdir(parents=True)
`]);
  const packageSource = (name, lean = false) => JSON.parse(f.run('python3', ['-B', archive,
    ...(lean ? ['--lean'] : []), 'dist/' + name + '.tar.gz']));
  const inspect = name => JSON.parse(f.run('python3', ['-B', '-c', `import hashlib, json, sys, tarfile
with tarfile.open(sys.argv[1]) as tar:
    root = tar.getnames()[0].split('/')[0] + '/'
    get = lambda file: tar.extractfile(root + file).read()
    manifest = json.loads(get('SOURCE_MANIFEST.json'))
    assert all(hashlib.sha256(get(key)).hexdigest() == entry['sha256'] for key, entry in manifest.items())
    omitted = json.loads(get('EVIDENCE_OMISSIONS.json')) if 'EVIDENCE_OMISSIONS.json' in manifest else None
    print(json.dumps(dict(manifest=manifest, omitted=omitted)))
`, 'dist/' + name + '.tar.gz']));
  await f.write('docs/test-results/demo/staged.log', payload);
  f.git('add', '--', 'docs/test-results/demo/staged.log');
  const full = packageSource('full');
  assert.equal(full.fromGit, 0);
  const expected = inspect('full');
  assert.equal(expected.manifest[raw].sha256, digest(payload));
  assert.equal(expected.omitted, null);
  f.checkout(['--apply']);
  const backed = packageSource('backed');
  assert.equal(backed.fromGit, 1);
  assert.deepEqual(inspect('backed'), expected);
  const lean = packageSource('lean', true);
  assert.equal(lean.omitted, 1);
  assert.equal(lean.fromGit, 0);
  const { manifest, omitted } = inspect('lean');
  assert.equal(omitted.baseCommit, f.git('rev-parse', 'HEAD').trim());
  assert.deepEqual(omitted.files, { [raw]: { ...expected.manifest[raw], blob: f.git('rev-parse', 'HEAD:' + raw).trim() } });
  assert.equal(manifest[raw], undefined);
  delete manifest['EVIDENCE_OMISSIONS.json'];
  delete expected.manifest[raw];
  assert.deepEqual(manifest, expected.manifest);
  await f.verify(raw);
  // A link added in the working tree immediately protects a currently hidden blob.
  await f.write('docs/guides/current.md', '[Current](../test-results/demo/raw.log)\n');
  const required = packageSource('required', true);
  assert.equal(required.omitted, 0);
  assert.equal(required.fromGit, 1);
  assert.equal(inspect('required').manifest[raw].sha256, digest(payload));
  f.checkout(['--restore']);
  await f.verify();
});
