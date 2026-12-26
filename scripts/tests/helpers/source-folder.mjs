import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

export const linux = { skip: process.platform !== 'linux' && 'Source edits use Linux directory handles' };
export const review = ({ reviewId, snapshotId }) => ({ reviewId, snapshotId });
export const ticket = ({ editId, digest }) => ({ editId, digest });
export const query = { text: 'SignalLoop', path: '', wholeWord: true, matchCase: true };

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
