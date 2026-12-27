import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inspectEditorRuntime } from '../../../desktop/runtime-check.mjs';

export { inspectEditorRuntime };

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
