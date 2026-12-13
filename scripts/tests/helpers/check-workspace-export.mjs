// The caller supplies a disposable copy of a real author project. Keep each
// failure inside the ordinary export dialog, then retry on the same server.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { readWorldProjection } from '../../adapters/node-world-projection.mjs';
import { readRegistry } from '../../lib/workspace.mjs';
import { readTransactionStatus } from '../../lib/world-transaction-state.mjs';
import { crashBehavior as interruptTransaction } from './world-behavior-create-fixture.mjs';
import { wait } from './world-build-browser.mjs';

async function interruptCreate(root) {
  const { world } = await readWorldProjection(root);
  const objectId = randomUUID(), sourcePath = 'documents/' + objectId + '.md';
  const input = { command: 'object.create', mode: 'apply', objectId, documentType: 'document',
    sourcePath, content: '# Interrupted creation\n', worldId: world.id, baseRevision: world.revision,
    actorRef: { kind: 'tool', id: 'archive-recovery-check' } };
  // Stop after publishing the text but before publishing its registration.
  await interruptTransaction({ root, input }, 'data', 0);
  assert.equal((await readTransactionStatus(root)).pending, true);
  assert.equal(await fs.readFile(path.join(root, sourcePath), 'utf8'), input.content);
  await assert.rejects(fs.stat(path.join(root, 'metadata/documents', objectId + '.json')), { code: 'ENOENT' });
}

export async function checkWorkspaceExport(editor, author, output) {
  const { ready, click, evaluate, authors } = editor;
  const before = await authors();
  const asset = (await readRegistry(author)).assets.find(item => item.kind === 'audio');
  const file = path.join(author, 'assets', asset.location.path);
  const original = await fs.readFile(file), changed = Buffer.from(original);
  assert.ok(changed.length);
  changed[changed.length - 1] ^= 1;
  const cache = path.join(author, '.viento/cache/exports');
  const empty = async () => (await fs.readdir(cache).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  })).length === 0;
  async function blocked(expected) {
    await ready('#docExportStartBtn');
    const message = await evaluate("document.querySelector('#docExportMessage').textContent");
    assert.match(message, expected);
    assert.equal(await evaluate("document.querySelector('#docExportDownload').hidden && document.querySelector('#docExportSaveBtn').hidden"), true);
    await wait(empty, 'no staged export left over');
    assert.ok(!(await fs.readdir(output)).some(name => name.endsWith('.zip')));
    return message;
  }
  await click('#docExportBtn');
  await click('#docExportOptions input[value="workspace"]');
  await ready('#docExportStartBtn');
  // Cancel at submission, independently of the machine's ZIP speed.
  await evaluate("(() => { document.querySelector('#docExportStartBtn').click(); document.querySelector('#docExportCancelBtn').click(); })()");
  const cancelled = await blocked(/已取消导出|Export cancelled|キャンセルしました/);
  assert.deepEqual(await authors(), before);

  const removed = path.join(output, 'temporarily-removed.wav');
  await fs.rename(file, removed);
  try {
    await click('#docExportStartBtn');
    const message = await blocked(/素材缺失|Media is missing|素材が見つかりません/);
    assert.ok(message.includes(asset.name), message);
  } finally { await fs.rename(removed, file); }
  try {
    await fs.writeFile(file, changed);
    await click('#docExportStartBtn');
    const message = await blocked(/登记不一致|registered version|登録情報と一致しません/);
    assert.ok(message.includes(asset.location.path), message);
    assert.deepEqual(await fs.readFile(file), changed);
  } finally { await fs.writeFile(file, original); }
  assert.deepEqual(await authors(), before);

  await interruptCreate(author);
  await click('#docExportStartBtn');
  const interrupted = await blocked(/世界与对象|World and objects|ワールドとオブジェクト/);
  assert.equal((await readTransactionStatus(author)).pending, true);
  await click('#docExportRecoveryBtn');
  await ready('#worldRecover');
  assert.equal(await evaluate("document.querySelector('#docExportDialog').open"), false);
  assert.equal((await readTransactionStatus(author)).pending, true);
  await click('#worldRecover');
  await ready('#worldRefresh');
  const status = await readTransactionStatus(author);
  assert.equal(status.pending, false);
  assert.equal(status.receipt.state, 'rolled-back');
  await click('#worldClose');
  assert.deepEqual(await authors(), before);
  return { cancelled, missingMedia: asset.name, rejectedChangedBytes: asset.location.path,
    interrupted, recovery: status.receipt.state, sourceBytesPreserved: true };
}
