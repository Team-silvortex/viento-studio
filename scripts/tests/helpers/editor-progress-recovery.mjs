// Exercise the host's ordinary recovery path. Only the disposable child
// writing into this game's isolated Studio root has a fault injection hook.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { gameProgressIdentity } from '../../../engine/game-progress.mjs';
import { leselangRecoverySummary } from '../../../engine/leselang-progress-control.mjs';
import { parseGameProgressTransfer } from '../../../engine/game-progress-transfer.mjs';
import { createGameProgressStore } from '../../adapters/node-game-progress.mjs';
import { inspectEditorProgress } from './editor-progress-inspection.mjs';
import { interruptPreviewSave } from './interrupt-preview-save.mjs';
import { wait } from './world-build-browser.mjs';

export const recoverySources = [
  'engine/project-progress-recovery.mjs', 'engine/game-progress.mjs', 'scripts/adapters/node-game-progress.mjs',
  'scripts/lib/project-progress-recovery.mjs', 'web/modules/app-project-progress-recovery.js',
  'scripts/tests/helpers/interrupt-preview-save.mjs', 'scripts/tests/helpers/editor-progress-recovery.mjs',
];
const digest = value => createHash('sha256').update(value).digest('hex');

export async function recoverInEditor({ sky, directory, result, report, store, profile, previewRoot,
  run, editor, checked, capturePanel, text, panel, key, start, save, back, collect }) {
  const { click, ready, call, evaluate, lese } = editor;
  const { latest, element, response } = inspectEditorProgress(editor, panel, report);
  const storage = { dataRoot: previewRoot, profile };
  const slot = path.join(previewRoot, 'game-progress', profile.gameId, profile.assemblyId, profile.slotId);
  const inventory = async () => Promise.all((await fs.readdir(slot)).sort().map(async name => {
    const file = path.join(slot, name);
    return { name, inode: (await fs.stat(file)).ino, revision: 'sha256:' + digest(await fs.readFile(file)) };
  }));
  const action = suffix => panel('Recovery' + suffix);
  result.recoveries = []; result.languages = [];
  async function inspect() {
    const before = report.posts.length;
    await click(panel('Review'));
    await wait(async () => report.posts.length === before + 1 && latest('progress-review').finished
      && !await element('Review','disabled'), 'completed recovery review');
    const selected = await response('progress-review');
    assert.equal(selected.status, 'busy');
    assert.equal(selected.reviewId, null);
    assert.equal(await element('Transfer','hidden'), true);
    assert.equal(await element('Run','disabled'), true);
    assert.equal(await element('Recovery','hidden'), !selected.recovery);
    assert.equal(await element('RecoveryApply','disabled'), true);
    assert.equal(await element('RecoveryCheck','checked'), false);
    // The selected profile includes the game and assembly IDs. All the
    // project's IDs share a prefix, including the private collected items.
    const { profile: visible, ...receipt } = selected;
    assert.deepEqual(visible, profile);
    assert.doesNotMatch(JSON.stringify(receipt), /entries|\.tmp|progress\.json|\/tmp\/|c011ec70-/);
    assert.deepEqual(Object.keys(receipt).sort(), ['buildId', 'format', 'generation', 'keyCount',
      ...selected.recovery ? ['recovery'] : [], 'reviewId', 'revision', 'schemaVersion', 'snapshotId', 'status']);
    if (selected.recovery) assert.deepEqual(Object.keys(selected.recovery).sort(),
      ['action', 'candidateRevision', 'commitId', 'evidence', 'generation', 'recoveryReviewId']);
    return selected.recovery;
  }
  async function review(expected) {
    const candidate = await inspect();
    const summary = await lese({ scope: 'preview-recovery', expectedIdentity: gameProgressIdentity(profile),
      expectedStatus: 'busy', expectedRevision: null, expectedReviewId: candidate.recoveryReviewId,
      expectedEvidence: candidate.evidence, source: 'fn main() = studio.progress.recovery.review()', arguments: {} });
    assert.deepEqual(summary, leselangRecoverySummary(expected));
    assert.equal(candidate.action, summary.action);
    assert.equal(candidate.evidence, summary.evidence);
    assert.equal(candidate.commitId, summary.commitId);
    assert.equal(candidate.candidateRevision, summary.candidateRevision);
    assert.equal(candidate.generation, summary.generation);
    assert.ok((await text('RecoveryDetail')).includes(expected.revision.slice(7,19)));
    await click(action('Info > summary'));
    assert.ok((await text('RecoveryCommit')).includes(expected.commitId));
    assert.ok((await text('RecoveryRevision')).includes(expected.revision));
    assert.ok((await text('RecoveryEvidence')).includes(expected.evidence));
    const row = { summary }; result.recoveries.push(row);
    return { candidate, row };
  }
  async function checkLayout(kind) {
    const count = report.posts.length;
    const labels = kind === 'publish' ? ['この保存内容を復旧', 'Restore this save', '恢复这次保存']
      : ['保存の確認を完了', 'Acknowledge save', '补确认'];
    for (const [i, lang] of ['ja','en','zh-CN'].entries()) {
      const width = [390, 1120, 1440][i];
      await call('Emulation.setDeviceMetricsOverride', { width, height: width === 390 ? 844 : 960, deviceScaleFactor: 1, mobile: false });
      await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(lang) + ")");
      const metrics = await evaluate(`(() => {
        const box = document.getElementById('projectBuildProgressRecovery');
        const rect = box.getBoundingClientRect();
        return { language: document.documentElement.lang, width: innerWidth, overflow: box.scrollWidth - box.clientWidth,
          left: rect.left, right: rect.right, button: document.getElementById('projectBuildProgressRecoveryApply').innerText };
      })()`);
      assert.equal(metrics.language, lang);
      assert.equal(metrics.button, labels[i]);
      assert.ok(metrics.left >= 0 && metrics.right <= width + 1 && metrics.overflow <= 1, JSON.stringify(metrics));
      assert.equal(await element('RecoveryApply','disabled'), true);
      assert.equal(report.posts.length, count);
      result.languages.push({ kind, ...metrics });
      await capturePanel(kind + '-' + lang + '.png', action(''));
    }
    await call('Emulation.clearDeviceMetricsOverride');
  }
  async function apply({ candidate, row }, conflict = false) {
    const count = report.posts.length;
    await click(action('Check'));
    assert.equal(report.posts.length, count);
    await click(action('Apply'));
    await wait(() => element('Recovery','hidden'), 'recovery completion');
    assert.equal(report.posts.length, count + 1);
    assert.equal(await element('Run','disabled'), true);
    assert.equal(await element('RecoveryCheck','checked'), false);
    assert.equal(await element('RecoveryApply','disabled'), true);
    const request = latest('progress-recovery-apply').payload;
    assert.deepEqual(request, { action: 'progress-recovery-apply', buildId: result.build.id,
      recoveryReviewId: candidate.recoveryReviewId, expectedAction: candidate.action,
      expectedEvidence: candidate.evidence, expectedRevision: candidate.candidateRevision });
    const reply = await response(request.action, conflict ? 409 : 200);
    if (conflict) {
      assert.ok(['game_progress_recovery_unavailable', 'game_progress_recovery_changed'].includes(reply.errorCode));
      assert.match(await text('Message'), /恢复依据已改变/);
      row.result = reply.errorCode;
      return;
    }
    assert.deepEqual(reply, { format: 'viento-project-progress-recovery', schemaVersion: 1, outcome: 'recovered',
      action: candidate.action, generation: candidate.generation, revision: candidate.candidateRevision, commitId: candidate.commitId });
    assert.ok((await text('Message')).includes(reply.revision.slice(7,19)));
    assert.equal((await store.read()).revision, candidate.candidateRevision);
    row.result = reply;
  }

  // Earn both states in actual game windows before testing the writer.
  await run({ stage: 'first', cancel: true, actions: sky ? [key('Right', 790), ...save]
    : [...start, ...collect, key('Right', 1150), key('Down', 240), ...save] });
  const first = await store.read();
  assert.equal(first.generation, 1);
  await checked();
  await run({ stage: 'earned', cancel: true, actions: sky
    ? [...back, key('Right', 510), { wait: 960 }, ...save]
    : [...start, key('Down', 385), key('Right', 1650), key('Right', 1270), key('Up', 920), ...save] });
  const earned = await store.read();
  assert.equal(earned.generation, 2);
  assert.equal(result.reads.at(-1).initialRevision, first.revision);
  if (sky) {
    assert.deepEqual(first.entries, [{ key: profile.keys[0], value: true }]);
    assert.deepEqual(earned.entries, [...first.entries, { key: profile.keys[1], value: 1 }]);
  } else {
    assert.equal(first.entries[0].value.split(',').length, 1);
    assert.equal(earned.entries[0].value.split(',').length, 3);
    assert.equal(earned.entries[1].value, 2);
  }

  // While a cooperating writer is alive, Studio leaves its lock alone.
  const gate = Promise.withResolvers(), arrived = Promise.withResolvers();
  const writer = createGameProgressStore({ ...storage, fault: async phase => {
    if (phase === 'after-temp-sync') { arrived.resolve(); await gate.promise; }
  } });
  const proposal = await writer.reviewSave({ expectedRevision: earned.revision, entries: earned.entries });
  const writing = writer.applySave({ proposal });
  try {
    await Promise.race([arrived.promise, writing.then(() => assert.fail('missing writer pause'))]);
    const activeFiles = await inventory();
    assert.equal(await inspect(), undefined);
    await capturePanel('busy.png');
    assert.deepEqual(await inventory(), activeFiles);
    result.liveWriterPreserved = true;
  } finally {
    gate.resolve();
    assert.equal((await writing).outcome, 'saved');
  }

  async function interrupt(entries, phase, stage) {
    const expected = await interruptPreviewSave(storage, entries, phase);
    const before = await inventory();
    const candidate = before.find(file => file.revision === expected.revision);
    assert.ok(candidate);
    if (phase === 'after-temp-sync') assert.ok(candidate.name.endsWith('.tmp'));
    else assert.equal(candidate.name, 'progress.json');
    const selected = await review(expected);
    assert.deepEqual(await inventory(), before);
    const row = selected.row;
    row.stage = stage;
    row.candidate = candidate.revision;
    return { selected, before, expected, candidate };
  }

  const pending = await interrupt(first.entries, 'after-temp-sync', 'defer');
  await click(action('Cancel'));
  await wait(() => element('Recovery','hidden'), 'dismissed recovery proposal');
  assert.deepEqual(await response('progress-recovery-discard'), { discarded: true });
  assert.deepEqual(await inventory(), pending.before);
  pending.selected.row.result = 'deferred';
  const again = await review(pending.expected);
  assert.notEqual(again.candidate.recoveryReviewId, pending.selected.candidate.recoveryReviewId);
  again.row.stage = 'publish';
  await checkLayout('publish');
  assert.deepEqual(await inventory(), pending.before);
  await apply(again);
  assert.deepEqual(await inventory(), [{ ...pending.candidate, name: 'progress.json' }]);
  assert.deepEqual((await store.read()).entries, first.entries);
  again.row.fileIdentityPreserved = true;
  await checked();
  const resumed = await run({ stage: 'published', actions: sky ? back : start });
  assert.equal(result.reads.at(-1).initialRevision, pending.expected.revision);
  if (sky) {
    assert.equal(resumed.position[0], 296);
    assert.ok(Math.abs(resumed.position[1] - 420) < 1);
    assert.equal(resumed.state[profile.keys[0]], true);
    // The saved entry is absent until the first fall. Continue initializes the live counter.
    assert.equal(resumed.state[profile.keys[1]], 0);
  } else {
    assert.equal(resumed.state.score, 1); assert.equal(resumed.state.health, 2);
    assert.equal(resumed.state.door_open, false);
  }

  // A separate owner confirms first. The visible decision is stale even
  // though both reviewers saw the exact same already-published candidate.
  const race = await interrupt(earned.entries, 'after-publish', 'other-owner');
  const rival = await store.applyRecovery({ review: await store.reviewRecovery() });
  assert.equal(rival.outcome, 'recovered');
  const concurrent = await inventory();
  await apply(race.selected, true);
  await capturePanel('changed.png');
  assert.deepEqual(await inventory(), concurrent);
  const ack = await interrupt(earned.entries, 'after-publish', 'acknowledge');
  await checkLayout('acknowledge');
  assert.deepEqual(await inventory(), ack.before);
  await apply(ack.selected);
  assert.deepEqual(await inventory(), [{ ...ack.candidate, name: 'progress.json' }]);
  assert.deepEqual((await store.read()).entries, earned.entries);
  ack.selected.row.fileIdentityPreserved = true;
  await checked();

  // Re-export the recovered revision through the real browser, then play.
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: directory });
  await click(panel('Transfer > summary'));
  await click(panel('Export'));
  await wait(async () => (await text('TransferMessage')).includes('已请求下载'), 'download requested');
  const { summary } = await response('progress-export');
  const output = 'viento-' + profile.slotId + '-' + summary.transferRevision.slice(7,19) + '.viento-progress.json';
  await wait(async () => (await fs.readdir(directory)).includes(output), 'recovered download');
  const file = await parseGameProgressTransfer(await fs.readFile(path.join(directory, output), 'utf8'), { digest });
  assert.deepEqual(file.transfer.entries, earned.entries);
  assert.deepEqual(file.summary, summary);
  assert.equal(summary.sourceRevision, ack.expected.revision);
  result.download = summary;
  const restored = await run({ stage: 'acknowledged', actions: sky ? back : start });
  assert.equal(result.reads.at(-1).initialRevision, ack.expected.revision);
  if (sky) {
    assert.equal(restored.position[0], 296);
    assert.ok(Math.abs(restored.position[1] - 420) < 1);
    assert.equal(restored.state[profile.keys[1]], 1);
  } else {
    assert.equal(restored.state.score, 3); assert.equal(restored.state.health, 2);
    assert.equal(restored.state.door_open, true);
  }
  assert.equal((await store.read()).revision, ack.expected.revision);
  assert.equal((await store.read()).generation, 6);
  console.log(result.name, 'recovered both interrupted states and resumed verified gameplay');
}
