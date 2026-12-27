// Browser evidence for the playtest slot UI. Invoked by the regular preview
// driver with VIENTO_PREVIEW_TRANSFER=1 in isolated, disposable applications.
import { editorHostInputs } from './editor-host-inputs.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { gameProgressIdentity } from '../../../engine/game-progress.mjs';
import { parseGameProgressTransfer } from '../../../engine/game-progress-transfer.mjs';
import { inspectEditorProgress } from './editor-progress-inspection.mjs';
import { wait } from './world-build-browser.mjs';

export const transferSources = editorHostInputs([
  'engine/game-progress-transfer.mjs', 'engine/project-progress-transfer.mjs', 'engine/leselang-progress-control.mjs',
  'scripts/adapters/node-game-progress-transfer.mjs', 'scripts/lib/project-progress-transfer.mjs',
  'scripts/lib/leselang-service.mjs', 'scripts/lib/leselang-progress-service.mjs', 'scripts/lib/doc-server-routes.mjs',
  'scripts/tests/helpers/editor-progress-inspection.mjs',
  'web/modules/app-doc-service.js', 'web/modules/app-project-progress-transfer.js', 'scripts/tests/helpers/editor-progress-transfer.mjs',
]);
const digest = data => createHash('sha256').update(data).digest('hex');
const crystal = n => 'c011ec70-2026-4113-8113-' + String(n).padStart(12, '0');

export async function transferBetweenEditors({ step, input, sky, directory, result, report, store, profile,
  run, editor, checked, capturePanel, text, panel, key, start, save, back, collect }) {
  const { call, evaluate, ready, click, lese } = editor;
  const first = sky ? [{ key: profile.keys[0], value: true }] :
    [{ key: 'collected', value: crystal(302) }, { key: 'health', value: 2 }];
  const earned = sky ? [...first, { key: profile.keys[1], value: 1 }] :
    [{ key: 'collected', value: [302, 303, 304].map(crystal).join(',') }, { key: 'health', value: 2 }];
  const { element, latest, response } = inspectEditorProgress(editor, panel, report);
  const open = async () => {
    await ready(panel('Transfer > summary'));
    if (!await element('Transfer', 'open')) await click(panel('Transfer > summary'));
  };
  result.plans = []; result.receipts = [];
  async function observe(selection, expected, transferRevision) {
    const read = await lese({ scope: 'preview-transfer', expectedReviewId: selection.reviewId,
      expectedRevision: selection.revision, expectedIdentity: gameProgressIdentity(profile),
      ...(transferRevision ? {
        source: 'fn main(r: string) = studio.progress.transfer.import_plan(transfer_revision: r)',
        arguments: { r: transferRevision },
      } : { source: 'fn main() = studio.progress.transfer.export_plan()', arguments: {} }) });
    assert.deepEqual(read, expected);
    assert.doesNotMatch(JSON.stringify(read), /reviewId|entries|commitId|\.json|\/tmp\//);
    result.plans.push(read);
  }
  async function download(entries, generation) {
    const snapshot = await store.read();
    assert.deepEqual(snapshot.entries, entries);
    assert.equal(snapshot.generation, generation);
    await checked();
    const selected = await response('progress-review');
    assert.equal(selected.revision, snapshot.revision);
    await open();
    await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: directory });
    await click(panel('Export'));
    await wait(async () => (await text('TransferMessage')).includes('已请求下载'), 'requested export');
    const { summary } = await response('progress-export');
    await observe(selected, summary);
    const basename = 'viento-' + profile.slotId + '-' + summary.transferRevision.slice(7, 19) + '.viento-progress.json';
    const target = path.join(directory, basename);
    await wait(async () => (await fs.readdir(directory)).includes(basename), 'downloaded transfer file');
    const downloaded = await parseGameProgressTransfer(await fs.readFile(target, 'utf8'), { digest });
    assert.deepEqual(downloaded.summary, summary);
    assert.equal(await text('Hash'), summary.transferRevision.slice(7));
    assert.deepEqual(downloaded.transfer.entries, entries);
    assert.equal(summary.sourceRevision, snapshot.revision);
    assert.equal(await element('Run', 'disabled'), false);
    await capturePanel('export.png', panel('Transfer'));
    result.download = { name: basename, bytes: summary.bytes, revision: summary.transferRevision };
    assert.deepEqual(await store.read(), snapshot);
    return { file: target, revision: summary.transferRevision, first: input?.first ?? snapshot };
  }
  async function inspect(action) {
    const selected = await response('progress-review');
    await open();
    const count = report.posts.length, snapshot = await store.read();
    const nodeId = (await call('DOM.querySelector', { nodeId: (await call('DOM.getDocument')).root.nodeId, selector: panel('File') })).nodeId;
    await call('DOM.setFileInputFiles', { nodeId, files: [input.file] });
    await ready(panel('Inspect'));
    assert.equal(await element('Run', 'disabled'), true);
    assert.equal(report.posts.length, count);
    await click(panel('Inspect'));
    await ready(panel('Back'));
    assert.equal(await element('Diff', 'hidden'), false, await text('TransferMessage'));
    const decision = await response('progress-import-review');
    assert.equal(decision.plan.action, action);
    assert.equal(decision.plan.targetRevision, snapshot.revision);
    assert.equal(decision.plan.transferRevision, input.revision);
    assert.equal(await text('Hash'), input.revision.slice(7));
    assert.equal(decision.progressReviewId, selected.reviewId);
    assert.equal(await element('Apply', 'hidden'), action === 'unchanged');
    assert.equal(await element('Apply', 'disabled'), action !== 'create');
    assert.equal(await element('Confirmation', 'hidden'), action !== 'replace');
    assert.equal(await element('Confirm', 'checked'), false);
    assert.doesNotMatch(await text('Diff'), /c011ec70-|\/tmp\//);
    assert.ok((await text('Source')).includes(decision.plan.sourceRevision.slice(7, 19)));
    if (snapshot.revision) assert.ok((await text('Destination')).includes(snapshot.revision.slice(7, 19)));
    await observe(selected, decision.plan, input.revision);
    assert.deepEqual(await store.read(), snapshot);
    return decision;
  }
  async function apply(decision, conflict = false) {
    const before = report.posts.length, replace = decision.plan.action === 'replace';
    if (replace) {
      assert.equal(await element('Apply', 'disabled'), true);
      await click(panel('Confirm'));
      assert.equal(await element('Confirm', 'checked'), true);
    }
    await click(panel('Apply'));
    await wait(() => element('Transfer', 'hidden'), 'import response');
    assert.equal(await element('Run', 'disabled'), true);
    assert.equal(await element('Confirm', 'checked'), false);
    assert.equal(report.posts.length, before + 1);
    const post = latest('progress-import-apply'), data = post.payload;
    assert.equal(data.importReviewId, decision.importReviewId);
    assert.equal(data.progressReviewId, decision.progressReviewId);
    assert.equal(data.text, await fs.readFile(input.file, 'utf8'));
    if (replace) assert.equal(data.replaceRevision, decision.plan.targetRevision);
    else assert.equal(Object.hasOwn(data, 'replaceRevision'), false);
    const outcome = await response('progress-import-apply', conflict ? 409 : 200);
    if (conflict) {
      assert.match(await text('Message'), /已变化/);
      assert.equal(outcome.errorCode, 'game_progress_transfer_changed');
      result.receipts.push({ conflict: outcome.errorCode });
      return;
    }
    assert.equal(outcome.outcome, 'saved');
    assert.equal(outcome.revision, decision.nextRevision);
    assert.equal(outcome.transferRevision, decision.plan.transferRevision);
    assert.ok((await text('Message')).includes(outcome.revision.slice(7, 19)));
    const saved = await store.read();
    assert.equal(saved.revision, outcome.revision);
    assert.equal(saved.generation, outcome.generation);
    assert.notEqual(saved.revision, decision.plan.sourceRevision);
    result.receipts.push(outcome);
    return saved;
  }

  if (step === 'send') {
    await run({ stage: 'initial', cancel: true, actions: sky ? [key('Right', 790), ...save] :
      [...start, ...collect, key('Right', 1150), key('Down', 240), ...save] });
    return download(first, 1);
  }
  if (step === 'receive') {
    const create = await inspect('create');
    await capturePanel('create.png', panel('Transfer'));
    const imported = await apply(create);
    assert.deepEqual(imported.entries, first);
    assert.equal(imported.generation, 1);
    await checked();
    await inspect('unchanged');
    await capturePanel('unchanged.png', panel('Transfer'));
    await click(panel('Back'));
    await ready(panel('Run'));
    assert.deepEqual((await response('progress-discard')), { discarded: true });
    assert.deepEqual(await store.read(), imported);
    await run({ stage: 'earned', cancel: true, actions: sky ? [...back, key('Right', 510), { wait: 960 }, ...save] :
      [...start, key('Down', 385), key('Right', 1650), key('Right', 1270), key('Up', 920), ...save] });
    assert.equal(result.reads.at(-1).initialRevision, imported.revision);
    return download(earned, 2);
  }
  assert.equal(step, 'return');
  assert.deepEqual(await store.read(), input.first);
  // Another writer publishes the same field values but a new generation
  // while the confirmation is open. The previous approval must lose.
  const stale = await inspect('replace');
  const concurrent = await store.applySave({ proposal: await store.reviewSave({
    expectedRevision: input.first.revision, entries: input.first.entries,
  }) });
  assert.equal(concurrent.outcome, 'saved');
  await apply(stale, true);
  assert.deepEqual(await store.read(), concurrent.snapshot);
  await capturePanel('conflict.png');
  await checked();
  const change = await inspect('replace');
  const count = report.posts.length;
  result.languages = [];
  for (const [language, width, expected] of [['ja', 390, '置き換えを確定'], ['en', 1120, 'Replace save'], ['zh-CN', 1440, '确认替换']]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height: width === 390 ? 844 : 960, deviceScaleFactor: 1, mobile: false });
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(language) + ")");
    const layout = await evaluate(`(() => {
      const panel = document.getElementById('projectBuildProgressTransfer'), rect = panel.getBoundingClientRect();
      return { language: document.documentElement.lang, overflow: panel.scrollWidth - panel.clientWidth,
        width: innerWidth, left: rect.left, right: rect.right, title: document.getElementById('projectBuildProgressDecision').innerText,
        changes: document.getElementById('projectBuildProgressChanges').innerText,
        button: document.getElementById('projectBuildProgressApply').innerText };
    })()`);
    assert.equal(layout.language, language);
    assert.ok(layout.overflow <= 1 && layout.left >= 0 && layout.right <= width + 1, JSON.stringify(layout));
    assert.equal(layout.button, expected);
    assert.equal(await element('Apply', 'disabled'), true);
    assert.equal(await element('Confirm', 'checked'), false);
    assert.equal(report.posts.length, count);
    result.languages.push(layout);
    await capturePanel('replace-' + language + '.png', panel('Diff'));
  }
  await call('Emulation.clearDeviceMetricsOverride');
  const returned = await apply(change);
  assert.deepEqual(returned.entries, earned);
  assert.equal(returned.generation, 3);
  await checked();
  const restored = await run({ stage: 'returned', actions: sky ? back : start });
  assert.equal(result.reads.at(-1).initialRevision, returned.revision);
  if (sky) {
    assert.equal(restored.position[0], 296);
    assert.ok(Math.abs(restored.position[1] - 420) < 1);
    assert.equal(restored.state[profile.keys[0]], true);
    assert.equal(restored.state[profile.keys[1]], 1);
  } else {
    assert.equal(restored.state.score, 3);
    assert.equal(restored.state.health, 2);
    assert.equal(restored.state.door_open, true);
  }
  assert.deepEqual(await store.read(), returned);
}
