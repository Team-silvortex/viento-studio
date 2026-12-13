// Use the normal editor export path. Chrome only redirects the download
// into the disposable run output, keeping the user's Downloads untouched.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { transactionHash as hash } from '../../lib/world-transaction-state.mjs';

export async function exportWorkspace({ click, call, evaluate, ready, capture, authors, output, report, wait }) {
  const before = await authors();
  const existing = new Set(await fs.readdir(output));
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: output });
  await click('#docExportBtn');
  await click('#docExportOptions input[name="exportKind"][value="workspace"]');
  await click('#docExportStartBtn');
  await ready('#docExportDownload');
  await capture('workspace-export.png');
  await click('#docExportDownload');
  let file;
  await wait(async () => {
    const completed = (await fs.readdir(output)).filter(name => name.endsWith('.viento.zip') && !existing.has(name));
    assert.ok(completed.length <= 1, 'Expected a single workspace download');
    [file] = completed;
    return Boolean(file);
  }, 'complete workspace archive downloaded by Chrome');
  const archive = path.join(output, file), bytes = await fs.readFile(archive);
  assert.equal(bytes.readUInt32LE(0), 0x04034b50, 'Expected a ZIP local file header');
  await click('#docExportCloseBtn');
  await wait(() => evaluate("!document.querySelector('#docExportDialog').open"), 'export closed');
  assert.deepEqual(await authors(), before);
  report.archive = { file, sha256: hash(bytes), bytes: bytes.length };
  report.checks.push('Exported the complete author workspace from Studio and downloaded its ZIP without changing any author files.');
  return archive;
}
