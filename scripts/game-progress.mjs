// Explicit local CLI, independent of author workspaces/builds/runtime sessions.
import fs from 'node:fs/promises';
import path from 'node:path';
import { constants } from 'node:fs';
import { parseJsonSource } from '../engine/json-source.mjs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { canonicalJson } from '../engine/canonical-json.mjs';
import { validateGameProgressSaveProposal } from '../engine/game-progress.mjs';
import { createGameProgressTransferHost } from './adapters/node-game-progress-transfer.mjs';
import { createGameProgressStore } from './adapters/node-game-progress.mjs';
import { createHash } from 'node:crypto';
const digest = text => createHash('sha256').update(text).digest('hex');
const invalid = () => Object.assign(new Error('Use inspect, review, apply, review-recovery, apply-recovery, export, review-import or apply-import with its documented inputs.'), { errorCode: 'game_progress_cli_invalid' });
async function jsonFile(file, maximum) {
  if (typeof file !== 'string' || !path.isAbsolute(file)) throw invalid();
  const handle = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
  try {
    const before = await handle.stat(); if (!before.isFile() || before.size > maximum) throw invalid();
    const bytes = Buffer.alloc(before.size + 1); let offset = 0;
    while (offset < bytes.length) { const result = await handle.read(bytes, offset, bytes.length - offset, null); if (!result.bytesRead) break; offset += result.bytesRead; }
    const after = await handle.stat(); if (offset !== before.size || before.ino !== after.ino || before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) throw invalid();
    const parsed = parseJsonSource(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes.subarray(0, offset)));
    if (!parsed.ok) throw invalid();
    return parsed.value;
  } finally { await handle.close(); }
}
export async function runGameProgressCommand(argv, { signal } = {}) {
  const { values, tokens } = parseArgs({ args: argv, strict: true, allowPositionals: false, tokens: true, options: {
    command: { type: 'string' }, profile: { type: 'string' }, 'data-root': { type: 'string' },
    output: { type: 'string' }, transfer: { type: 'string' }, 'replace-revision': { type: 'string' },
    entries: { type: 'string' }, 'expected-revision': { type: 'string' }, 'commit-id': { type: 'string' }, review: { type: 'string' },
  } });
  const seen = new Set();
  for (const token of tokens) if (token.kind === 'option') { if (seen.has(token.name)) throw invalid(); seen.add(token.name); }
  const allowed = {
    inspect: ['command', 'profile', 'data-root'],
    export: ['command', 'profile', 'data-root', 'output', 'expected-revision'],
    'review-import': ['command', 'profile', 'data-root', 'transfer'],
    'apply-import': ['command', 'profile', 'data-root', 'transfer', 'review', 'replace-revision'],
    'review-recovery': ['command', 'profile', 'data-root'],
    'apply-recovery': ['command', 'profile', 'data-root', 'review'],
    review: ['command', 'profile', 'data-root', 'entries', 'expected-revision', 'commit-id'],
    apply: ['command', 'profile', 'data-root', 'review'],
  }[values.command];
  if (!Array.isArray(allowed) || Object.keys(values).some(key => !allowed.includes(key)) || !values.profile) throw invalid();
  if (values.command === 'review' && (!values.entries || values['expected-revision'] === undefined) || ['apply', 'apply-recovery'].includes(values.command) && !values.review) throw invalid();
  const profile = await jsonFile(values.profile, 65536);
  const options = { profile, ...(values['data-root'] !== undefined ? { dataRoot: values['data-root'] } : {}) };
  if (['export', 'review-import', 'apply-import'].includes(values.command)) {
    const host = createGameProgressTransferHost(options), file = values.transfer;
    if (values.command === 'export') {
      if (!values.output || !/^sha256:[a-f0-9]{64}$/.test(values['expected-revision'])) throw invalid();
      const result = await host.exportSlot({ output: values.output, expectedRevision: values['expected-revision'], signal });
      return { ok: result.outcome === 'exported', ...result };
    }
    if (!file) throw invalid();
    if (values.command === 'review-import') return { ok: true, review: await host.reviewImport({ file, signal }) };
    const receipt = await jsonFile(values.review, 196608);
    if (!receipt || Object.keys(receipt).sort().join(',') !== 'ok,review' || receipt.ok !== true) throw invalid();
    const result = await host.applyImport({ file, review: receipt.review, signal,
      ...(values['replace-revision'] !== undefined ? { replaceRevision: values['replace-revision'] } : {}) });
    return { ok: ['saved', 'unchanged'].includes(result.outcome), ...result };
  }
  const store = createGameProgressStore(options);
  if (values.command === 'inspect') return { ok: true, snapshot: await store.read({ signal }) };
  if (values.command === 'review-recovery') return { ok: true, review: await store.reviewRecovery({ signal }) };
  if (values.command === 'apply-recovery') {
    const receipt = await jsonFile(values.review, 196608);
    if (!receipt || Object.keys(receipt).sort().join(',') !== 'ok,review' || receipt.ok !== true || receipt.review?.recoverable !== true) throw invalid();
    const review = await store.reviewRecovery({ signal });
    if (!review.recoverable || canonicalJson(review) !== canonicalJson(receipt.review)) {
      throw Object.assign(new Error('The recovery review no longer matches this slot. Inspect it again.'), { errorCode: 'game_progress_recovery_changed' });
    }
    const result = await store.applyRecovery({ review, signal });
    return { ok: result.outcome === 'recovered', ...result };
  }
  if (values.command === 'review') {
    const entries = await jsonFile(values.entries, 65536), expectedRevision = values['expected-revision'] === 'missing' ? null : values['expected-revision'];
    const proposal = await store.reviewSave({ expectedRevision, entries, ...(values['commit-id'] ? { commitId: values['commit-id'] } : {}), signal });
    return { ok: true, proposal };
  }
  const reviewed = await jsonFile(values.review, 196608);
  if (!reviewed || Object.getPrototypeOf(reviewed) !== Object.prototype || Object.keys(reviewed).sort().join(',') !== 'ok,proposal' || reviewed.ok !== true) throw invalid();
  const proposal = await validateGameProgressSaveProposal(reviewed.proposal, { digest });
  if (canonicalJson(profile) !== canonicalJson(proposal.profile)) throw invalid();
  // Cross-process review JSON is data, never a private host apply capability.
  // Reconstruct from the current store, then require exact reviewed equality.
  const local = await store.reviewSave({ expectedRevision: proposal.expectedRevision, entries: proposal.next.record.entries, commitId: proposal.next.record.commitId, signal });
  if (canonicalJson(local) !== canonicalJson(proposal)) throw invalid();
  const result = await store.applySave({ proposal: local, signal });
  return { ok: result.outcome === 'saved', ...result };
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const controller = new AbortController();
  const abort = () => controller.abort(); process.once('SIGINT', abort); process.once('SIGTERM', abort);
  try {
    const result = await runGameProgressCommand(process.argv.slice(2), { signal: controller.signal });
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    if (!result.ok) process.exitCode = 1;
  } catch (error) {
    process.stderr.write(JSON.stringify({ ok: false, error: { code: error.errorCode || 'game_progress_cli_failed', message: error.errorCode ? error.message : 'The progress command failed; no success is confirmed.' } }) + '\n');
    process.exitCode = 1;
  } finally { process.removeListener('SIGINT', abort); process.removeListener('SIGTERM', abort); }
}
