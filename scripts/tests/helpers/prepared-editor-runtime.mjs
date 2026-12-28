import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inspectEditorRuntime } from '../../../desktop/runtime-check.mjs';

export { inspectEditorRuntime };

// Exercise the prepared desktop entry and its normal private browser session
// against a test project. Closing the owner pipe asks the sidecar to drain.
export async function preparedBrowserHost(report) {
  if (process.env.VIENTO_TEST_DESKTOP_RUNTIME === undefined) return;
  const runtime = await selectEditorRuntime(fileURLToPath(new URL('../../../', import.meta.url)), report);
  const session = randomUUID();
  async function start(fixture, _source, env) {
    const child = spawn(process.execPath, [path.join(runtime.root, 'scripts/desktop-server.mjs')], {
      cwd: env.VIENTO_WORKSPACE_ROOT, stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...env, VIENTO_APP_ROOT: runtime.root, VIENTO_SESSION_TOKEN: session,
        VIENTO_PREFERENCES_PATH: path.join(env.XDG_CONFIG_HOME, 'preferences.json'),
        PORT: '0', DOC_API_HOST: '127.0.0.1', DOC_API_TRUST_PROXY: '0', DOC_API_SECURITY_AUDIT: '0',
        DOC_API_TOKEN: '', DOC_API_WRITE_TOKEN: '', DOC_API_REQUIRE_WRITE_AUTH: '0',
        NODE_OPTIONS: '', NODE_PATH: '' },
    });
    fixture.after(async () => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const exit = once(child, 'exit');
      const timer = setTimeout(() => child.kill('SIGTERM'), 10000);
      child.stdin.end();
      try { assert.deepEqual(await exit, [0, null]); } finally { clearTimeout(timer); }
    });
    return new Promise((resolve, reject) => {
      let output = '';
      const timer = setTimeout(() => reject(Error('Prepared editor startup timed out')), 20000);
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('exit', code => { clearTimeout(timer); reject(Error('Prepared editor exited with code ' + code)); });
      child.stderr.resume();
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', chunk => {
        output = (output + chunk).slice(-4096);
        const ready = output.match(/VIENTO_EVENT (\{"type":"ready","port":\d+\})/);
        if (!ready) return;
        clearTimeout(timer);
        resolve('http://127.0.0.1:' + JSON.parse(ready[1]).port);
      });
    });
  }
  return { start, verify: runtime.verify, async open(ui) {
    await ui.call('Page.navigate', { url: ui.base + '/__desktop/session/' + session });
    await ui.ready('#docCreateBtn');
  } };
}

// The ordinary test keeps using the checkout. Selecting a staged runtime is
// explicit. Do not fall back to source after a failed package check.
export async function selectEditorRuntime(source, evidence) {
  const runtime = process.env.VIENTO_TEST_DESKTOP_RUNTIME;
  if (runtime === undefined) return { root: source, verify: async () => {} };
  assert.equal(process.platform, 'linux');
  assert.equal(process.arch, 'x64');
  assert.match(path.basename(process.execPath), /^viento-node(?:-x86_64-unknown-linux-gnu)?$/);
  const inspect = () => inspectEditorRuntime(source, runtime, process.execPath, process.version);
  const receipt = await inspect();
  evidence.preparedEditor = receipt;
  return { root: runtime, verify: async () => {
    assert.deepEqual(await inspect(), receipt, 'The prepared editor changed during the run');
  } };
}


// Keep browser fixtures and the driving code in the checkout. Only load the
// service (and its own assets and workers) from the selected application.
export async function editorSmokeHost() {
  const source = fileURLToPath(new URL('../../../', import.meta.url));
  const evidence = {};
  const runtime = await selectEditorRuntime(source, evidence);
  return {
    service(url) {
      const name = path.relative(source, fileURLToPath(url)).split(path.sep).join('/');
      assert.ok(name.startsWith('scripts/') && !name.startsWith('scripts/tests/') && name.endsWith('.mjs'), name);
      return import(pathToFileURL(path.join(runtime.root, name)));
    },
    async verified() {
      await runtime.verify();
      return evidence;
    },
  };
}
