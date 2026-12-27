// Verify a prepared tree without loading application code or opening a project.
// Both local staging and desktop acceptance use this exact manifest format.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { isRuntimeInput } from './runtime-files.mjs';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

const hex = bytes => createHash('sha256').update(bytes).digest('hex');
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));

export async function checksum(file) {
  const hash = createHash('sha256');
  for await (const bytes of createReadStream(file)) hash.update(bytes);
  return hash.digest('hex');
}

export async function readEditorManifest(source, runtime, node, version) {
  const pins = await read(path.join(source, 'desktop/node-runtime.json'));
  assert.equal(version, pins.version, 'Run this test with the prepared Node sidecar');
  assert.ok(path.isAbsolute(runtime) && path.resolve(runtime) !== path.resolve(source));
  assert.equal(await fs.realpath(runtime), path.resolve(runtime));
  const rows = [];
  let bytes = 0;
  async function list(dir) {
    for (const entry of await fs.readdir(path.join(runtime, dir), { withFileTypes: true })) {
      const name = dir ? dir + '/' + entry.name : entry.name;
      assert.ok(entry.isDirectory() || entry.isFile(), 'Unexpected entry in runtime: ' + name);
      if (entry.isDirectory()) { await list(name); continue; }
      const data = await fs.readFile(path.join(runtime, name));
      const digest = hex(data);
      if (name === 'package.json') {
        const manifest = JSON.parse(data);
        const display = (await fs.readFile(path.join(source, 'VERSION'), 'utf8')).trim();
        assert.equal(manifest.displayVersion, display);
        assert.equal(manifest.type, 'module');
      } else if (name === 'NODE-LICENSE') {
        assert.equal(digest, pins.licenseSha256);
      } else {
        assert.match(name, /^(engine\/|web\/|scripts\/|schemas\/|node_modules\/|VERSION$|favicon\.ico$)/);
        if (/^(engine|web|scripts|schemas)\//.test(name)) {
          assert.ok(isRuntimeInput(name), 'Unexpected source-only desktop resource: ' + name);
        }
        assert.doesNotMatch(name, /^(scripts\/tests\/|web\/data\/)|\.(?:viento|viento-build)\.zip$|\.viento-progress\.json$|(?:^|\/)progress\.json$/);
        assert.equal(digest, hex(await fs.readFile(path.join(source, name))), 'Mismatched desktop file: ' + name);
      }
      bytes += data.length;
      rows.push([name, digest]);
    }
  }
  await list('');
  rows.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const files = new Map(rows);
  for (const name of ['VERSION', 'package.json', 'NODE-LICENSE', 'web/app.js', 'scripts/desktop-server.mjs',
    'scripts/doc-site-server.mjs', 'scripts/source-folder.mjs', 'scripts/godot-preview.mjs', 'scripts/ops/rebuild.mjs',
    'scripts/standardize-docs.mjs', 'scripts/build-static-doc-site.mjs', 'engine/studio-core.wasm']) {
    assert.ok(files.has(name), 'Missing desktop resource: ' + name);
  }
  const wasm = files.get('engine/studio-core.wasm');
  assert.equal((await read(path.join(runtime, 'engine/studio-core.build.json'))).wasmSha256, wasm);
  const receipt = { format: 'viento-prepared-editor-check', schemaVersion: 1, files: rows.length, bytes,
    manifestSha256: hex(JSON.stringify(rows)), nodeVersion: version, nodeSha256: await checksum(node), wasmSha256: wasm };
  return { files, receipt };
}

export async function inspectEditorRuntime(source, runtime, node, version) {
  return (await readEditorManifest(source, runtime, node, version)).receipt;
}
