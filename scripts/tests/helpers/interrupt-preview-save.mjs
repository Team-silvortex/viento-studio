// Stop a disposable writer on either side of publication. The production
// server has no fault switch. Only this test child owns the fault callback.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { createGameProgressStore } from '../../adapters/node-game-progress.mjs';

const child = `
  const { createGameProgressStore } = await import(process.argv[1]);
  const storage = { dataRoot: process.argv[2], profile: JSON.parse(process.argv[3]) };
  const store = createGameProgressStore({ ...storage,
    fault(phase) { if (phase === process.argv[5]) process.kill(process.pid, 'SIGKILL'); } });
  const current = await store.read();
  const proposal = await store.reviewSave({ expectedRevision: current.revision, entries: JSON.parse(process.argv[4]) });
  await store.applySave({ proposal });
`;

export async function interruptPreviewSave({ dataRoot, profile }, entries, phase) {
  assert.ok(['after-temp-sync', 'after-publish'].includes(phase));
  const root = await fs.realpath(dataRoot);
  assert.ok(root.startsWith('/tmp/') && root === path.resolve(dataRoot), 'disposable local slot root');
  const url = new URL('../../adapters/node-game-progress.mjs', import.meta.url);
  await assert.rejects(promisify(execFile)(process.execPath, ['--input-type=module', '-e', child,
    url.href, root, JSON.stringify(profile), JSON.stringify(entries), phase], { timeout: 15000 }),
    error => error.signal === 'SIGKILL' && !error.killed && !error.stderr);
  const store = createGameProgressStore({ dataRoot, profile });
  assert.equal((await store.read()).status, 'busy');
  const check = await store.reviewRecovery();
  assert.equal(check.recoverable, true);
  assert.equal(check.action, phase === 'after-temp-sync' ? 'publish' : 'acknowledge');
  return check;
}
