import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { getLeselangTool, leselangCacheRoot, leselangInstallRoot, LESELANG_VERSION, LESELANG_SOURCE_REVISION, LESELANG_PROTOCOL_VERSION, LESELANG_WORKER_NAME } from '../lib/leselang-tool.mjs';
import { parsePrepareArguments, prepareLeselang } from '../prepare-leselang.mjs';
import { runBuildProcess } from '../lib/build-process.mjs';

async function fixture(t) {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-leselang-tool-'));
  t.after(() => fs.rm(temporary, { recursive: true, force: true }));
  return temporary;
}

test('tool cache uses platform-local cache locations and ignores relative environment overrides', () => {
  assert.equal(leselangCacheRoot({ platform: 'linux', home: '/users/test', env: { XDG_CACHE_HOME: '/cache' } }), '/cache/io.viento.studio');
  assert.equal(leselangCacheRoot({ platform: 'linux', home: '/users/test', env: { XDG_CACHE_HOME: 'relative' } }), '/users/test/.cache/io.viento.studio');
  assert.equal(leselangCacheRoot({ platform: 'darwin', home: '/Users/test', env: { XDG_CACHE_HOME: '/ignored' } }), '/Users/test/Library/Caches/io.viento.studio');
  assert.equal(leselangCacheRoot({ platform: 'win32', home: 'C:\\Users\\test', env: { LOCALAPPDATA: 'D:\\Local', APPDATA: 'E:\\Roaming' } }), 'D:\\Local\\io.viento.studio');
  assert.equal(leselangCacheRoot({ platform: 'win32', home: 'C:\\Users\\test', env: { LOCALAPPDATA: 'relative' } }), 'C:\\Users\\test\\AppData\\Local\\io.viento.studio');
  assert.throws(() => leselangInstallRoot({ cacheRoot: 'relative' }), /absolute/);
});

test('presence discovery only stats an executable and does not run it', async t => {
  const directory = await fixture(t), marker = path.join(directory, 'executed'), executable = path.join(directory, 'worker');
  await fs.writeFile(executable, `#!/bin/sh\nprintf executed > '${marker}'\n`, { mode: 0o755 });
  const result = await getLeselangTool({ executable });
  assert.deepEqual(result, { available: true, executable, protocolVersion: 4 });
  await assert.rejects(fs.stat(marker), { code: 'ENOENT' });
  assert.equal(LESELANG_PROTOCOL_VERSION, 4);
  assert.equal((await getLeselangTool({ executable: 'worker' })).reason, 'invalid_executable');
  assert.equal((await getLeselangTool({ executable: '' })).available, false);
  assert.equal((await getLeselangTool({ executable: directory })).reason, 'not_executable');
  assert.equal((await getLeselangTool({ executable: path.join(directory, 'absent') })).reason, 'not_installed');
});

test('default cache discovery selects the fixed source revision without creating directories', async t => {
  const directory = await fixture(t), cacheRoot = path.join(directory, 'app-cache');
  const saved = process.env.VIENTO_LESELANG_WORKER;
  delete process.env.VIENTO_LESELANG_WORKER;
  t.after(() => { if (saved === undefined) delete process.env.VIENTO_LESELANG_WORKER; else process.env.VIENTO_LESELANG_WORKER = saved; });
  assert.equal((await getLeselangTool({ cacheRoot })).reason, 'not_installed');
  await assert.rejects(fs.stat(cacheRoot), { code: 'ENOENT' });
  const install = leselangInstallRoot({ cacheRoot });
  assert.equal(install, path.join(cacheRoot, 'toolchains', 'leselang', LESELANG_SOURCE_REVISION));
  await fs.mkdir(install, { recursive: true });
  const executable = path.join(install, LESELANG_WORKER_NAME);
  await fs.writeFile(executable, 'never run during discovery', { mode: 0o755 });
  assert.deepEqual(await getLeselangTool({ cacheRoot }), { available: true, executable, sourceRevision: LESELANG_SOURCE_REVISION, protocolVersion: 4 });
  if (process.platform !== 'win32') {
    await fs.chmod(executable, 0o644);
    assert.equal((await getLeselangTool({ cacheRoot })).reason, 'not_executable');
  }
});

test('prepare arguments require an explicit source and distinguish final output from cacheRoot', () => {
  assert.deepEqual(parsePrepareArguments(['--source', '/checkout', '--output', '/installed']), { source: '/checkout', output: '/installed' });
  assert.deepEqual(parsePrepareArguments(['--help']), { help: true });
  for (const args of [[], ['--output', '/tmp'], ['--source'], ['--source', '/one', '--source', '/two'], ['--source', '/one', '--output', 'relative'], ['--source', '/one', '--download'], ['--help', '--source', '/one']]) {
    assert.throws(() => parsePrepareArguments(args));
  }
});

test('invalid preparation fails before creating an installation or invoking a build', async t => {
  const directory = await fixture(t), output = path.join(directory, 'install');
  await assert.rejects(prepareLeselang({ source: path.join(directory, 'missing'), output }), { code: 'ENOENT' });
  await assert.rejects(fs.stat(output), { code: 'ENOENT' });
  const entry = fileURLToPath(new URL('../prepare-leselang.mjs', import.meta.url));
  const failure = await runBuildProcess(process.execPath, [entry], { timeoutMs: 10000 });
  assert.equal(failure.exitCode, 1);
  assert.equal(failure.status, 'failed');
  const help = await runBuildProcess(process.execPath, [entry, '--help'], { timeoutMs: 10000 });
  assert.equal(help.exitCode, 0);
  assert.equal(help.status, 'succeeded');
  assert.ok(help.stdout.includes(LESELANG_VERSION));
  assert.ok(help.stdout.includes(LESELANG_SOURCE_REVISION));
});

test('vendored official SDK runtime matches its fixed-revision provenance and public entries import', async () => {
  const directory = fileURLToPath(new URL('../vendor/leselang/', import.meta.url));
  const provenance = JSON.parse(await fs.readFile(path.join(directory, 'provenance.json'), 'utf8'));
  assert.equal(provenance.sourceRevision, LESELANG_SOURCE_REVISION);
  assert.equal(provenance.projectVersion, LESELANG_VERSION);
  assert.equal(provenance.packageVersion, LESELANG_VERSION);
  assert.match(provenance.registration.revision, /^[a-f0-9]{40}$/);
  assert.equal(provenance.registration.path, 'project/version.json');
  assert.notEqual(provenance.registration.revision, LESELANG_SOURCE_REVISION);
  const registered = JSON.stringify({
    schema_version: 1, project_version: LESELANG_VERSION, source_revision: LESELANG_SOURCE_REVISION,
  }, null, 2) + '\n';
  assert.equal(provenance.registration.sha256, createHash('sha256').update(registered).digest('hex'));
  assert.equal(provenance.generatedBy.typescript, '5.9.3');
  assert.ok(Object.keys(provenance.inputSha256).includes('packages/javascript/package-lock.json'));
  const modules = (await fs.readdir(directory, { recursive: true }))
    .filter(file => file.endsWith('.js')).map(file => file.split(path.sep).join('/')).sort();
  assert.deepEqual(modules, Object.keys(provenance.outputSha256).sort());
  assert.equal(modules.length, 39);
  for (const [file, expected] of Object.entries(provenance.outputSha256)) {
    const bytes = await fs.readFile(path.join(directory, file));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, file);
    assert.ok(!bytes.includes(Buffer.from('sourceMappingURL=')), file);
  }
  const license = await fs.readFile(path.join(directory, 'LICENSE'), 'utf8');
  assert.match(license, /MIT License/);
  assert.equal(createHash('sha256').update(license).digest('hex'), provenance.inputSha256['packages/javascript/LICENSE']);
  const root = await import('../vendor/leselang/index.js');
  const node = await import('../vendor/leselang/node/index.js');
  const operations = await import('../vendor/leselang/operations/index.js');
  const dom = await import('../vendor/leselang/dom/index.js');
  const wasm = await import('../vendor/leselang/wasm/index.js');
  assert.equal(typeof dom.createDomTextControl, 'function');
  assert.equal(typeof wasm.createWasmTransport, 'function');
  assert.equal(typeof node.createNodeTaskHost, 'function');
  assert.equal(typeof operations.prepareOperationInterface, 'function');
  assert.equal(typeof root.AgentSession, 'function');
  assert.equal(typeof node.createNodeOperationHost, 'function');
  assert.equal(typeof operations.defineOperation, 'function');
  assert.equal(typeof operations.createOperationRegistry, 'function');
});
