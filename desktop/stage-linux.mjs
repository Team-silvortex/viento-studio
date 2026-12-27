// Produce a new disposable Linux prefix from an incremental Tauri build.
// Only the current prepared manifest may select files from the Cargo cache.
import assert from 'node:assert/strict';
import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { APP_ROOT } from './version.mjs';
import { checksum, inspectEditorRuntime, readEditorManifest } from './runtime-check.mjs';
import { runtimeInputFiles } from './runtime-files.mjs';

const copy = (from, to) => fs.copyFile(from, to, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE);

async function regularFile(file) {
  assert.equal(await fs.realpath(file), file, 'Unexpected linked build input at ' + file);
  assert.ok((await fs.stat(file)).isFile(), 'Expected a file at ' + file);
  return file;
}

export async function stageLinuxEditor({ source, release, version, output }) {
  const prepared = path.join(source, 'desktop/resources');
  const node = await regularFile(path.join(release, 'viento-node'));
  const editor = await regularFile(path.join(release, 'viento-studio'));
  const pinned = await regularFile(path.join(source, 'src-tauri/binaries/viento-node-x86_64-unknown-linux-gnu'));
  const hostSha256 = await checksum(editor);
  const { receipt, files } = await readEditorManifest(source, prepared, node, version);
  assert.equal(receipt.nodeSha256, await checksum(pinned), 'Different Node sidecar in this build');
  for (const name of await runtimeInputFiles(source)) {
    assert.ok(files.has(name), 'Missing prepared input: ' + name);
  }

  // Work entirely within a new directory. Never clean or modify the Cargo
  // target, a previous prefix, the installed application or a user project.
  await fs.mkdir(output, { mode: 0o700 });
  const prefix = path.join(output, 'usr');
  let stage;
  try {
    stage = await fs.mkdtemp(path.join(output, '.stage-'));
    const bin = path.join(stage, 'bin');
    const runtime = path.join(stage, 'lib/Viento Studio/runtime');
    await fs.mkdir(bin);
    await fs.mkdir(runtime, { recursive: true });
    const targetNode = path.join(bin, 'viento-node'), targetEditor = path.join(bin, 'viento-studio');
    await copy(node, targetNode);
    await copy(editor, targetEditor);
    for (const name of files.keys()) {
      const file = await regularFile(path.join(release, 'runtime', name));
      const target = path.join(runtime, name);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await copy(file, target);
    }

    // Check every copied file against the checkout and compare the complete
    // inventory, including the generated package, licenses and binary hashes.
    assert.deepEqual(await inspectEditorRuntime(source, runtime, targetNode, version), receipt);
    assert.deepEqual(await inspectEditorRuntime(source, prepared, node, version), receipt);
    assert.equal(await checksum(targetEditor), hostSha256);
    assert.equal(await checksum(editor), hostSha256);
    await fs.rename(stage, prefix);
    return { prefix, hostSha256, runtime: receipt };
  } catch (error) {
    if (stage) await fs.rm(stage, { recursive: true, force: true });
    await fs.rmdir(output).catch(() => {}); // only if empty
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.platform !== 'linux' || process.arch !== 'x64' || path.basename(process.execPath) !== 'viento-node'
      || process.argv.length !== 3 || !path.isAbsolute(process.argv[2])) {
      throw Error('Usage on Linux x64: /path/to/release/viento-node desktop/stage-linux.mjs /new/absolute/directory');
    }
    const result = await stageLinuxEditor({
      source: APP_ROOT, release: path.dirname(process.execPath), version: process.version, output: process.argv[2],
    });
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
