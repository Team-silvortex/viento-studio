import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';

export const linux = { skip: process.platform !== 'linux' && 'Source edits use Linux directory handles' };
export const review = ({ reviewId, snapshotId }) => ({ reviewId, snapshotId });
export const ticket = ({ editId, digest }) => ({ editId, digest });
export const query = { text: 'SignalLoop', path: '', wholeWord: true, matchCase: true };

// Only the disposable three-file fixture may be used here. Stop the
// independent test writer just after the first of two renames.
export function interruptFolderWrite(folder) {
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', [
    'import fs from "node:fs/promises";',
    'import { createSourceFolderService } from ' + JSON.stringify(new URL('../../lib/source-folder-service.mjs', import.meta.url).href) + ';',
    'const service = createSourceFolderService({ folder: process.argv[1] });',
    'const { reviewId, snapshotId, project } = await service.inspect();',
    'if (project.files.map(file => file.path).join("|") !== "README.md|core/dispatch.rs|settings/app.toml") throw Error("Wrong test fixture");',
    'const edits = [1, 2].map(index => ({ index, content: "during" }));',
    'const { editId, digest } = await service.reviewBatch({ reviewId, snapshotId, edits });',
    'const rename = fs.rename;',
    'fs.rename = async (...args) => { await rename(...args); process.exit(73); };',
    'await service.applyEdit({ editId, digest });',
  ].join('\n'), folder], { encoding: 'utf8', timeout: 15000 });
  assert.equal(child.status, 73, child.stderr);
}

export async function sourceFixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-folder-'));
  t.after(() => fs.rm(root, { recursive: true, force: true, maxRetries: 5 }));
  const folder = path.join(root, 'North wind');
  const write = async (file, contents) => {
    const target = path.join(folder, file);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, contents);
  };
  const read = name => fs.readFile(path.join(folder, name), 'utf8');
  const texts = {
    'README.md': '# North wind\n\nKeep this SignalLoop reference.\n',
    'core/dispatch.rs': 'pub struct SignalLoop {\n    pub enabled: bool,\n}\n',
    'settings/app.toml': '\ufeff[workspace]\r\nname = "北風"\r\nchannel = "SignalLoop"',
  };
  for (const [file, text] of Object.entries(texts)) await write(file, text);
  for (const skip of ['.git/hidden.rs', 'target/debug/out.rs', 'dist/bundle.js', 'image.png', 'lib.bin']) await write(skip, 'SignalLoop');
  return { folder, root, write, read, texts };
}
