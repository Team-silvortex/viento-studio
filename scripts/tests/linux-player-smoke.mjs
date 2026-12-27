// Opt-in Linux acceptance. The prepared kit and browser stay outside the
// application and author workspaces. Only the two pinned fixtures are run.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { playerKitPaths } from '../adapters/node-player-kit.mjs';
import { verifyPlayerDelivery } from '../adapters/node-player-delivery.mjs';
import { playerFileName } from '../../engine/standalone-player.mjs';
import { exerciseLinuxPlayer } from './helpers/exercise-linux-player.mjs';
import { selectEditorRuntime } from './helpers/prepared-editor-runtime.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';

const name = process.env.VIENTO_PLAYER_GAME;
assert.ok(['courtyard','crossing'].includes(name));
const courtyard = name === 'courtyard';
const config = playerKitPaths();
process.env.VIENTO_PLAYER_GODOT_BIN = config.editor;
process.env.VIENTO_PLAYER_KIT = config.kit;
const source = 'docs/test-results/portable-author-games';
const game = JSON.parse(await fs.readFile(path.join(source, 'results.json'))).games.find(g => g.name === name);
const archive = path.join(source, game.archive.file);
assert.equal(path.basename(archive), game.archive.file);
assert.equal('sha256:' + buildHash(await fs.readFile(archive)), game.archive.sha256);
const output = await fs.mkdtemp(path.join(os.tmpdir(), 'player-' + name + '-'));
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'studio-player-'));
const author = path.join(temporary, 'workspace');
const report = { errors: [], posts: [], screenshots: [] };
const cleanup = [], fixture = { after: fn => cleanup.push(fn) };
const evidence = { name, archive: game.archive.sha256, status: 'failed', languages: [], clean: [], cancelled: [] };
console.log('Evidence', output);

async function exercise(app) {
  await fs.mkdir(author);
  execFileSync('unzip', ['-q', archive, '-x', 'manifest.json', '-d', author]);
  const durable = async () => Object.fromEntries(Object.entries(await fingerprint(author)).filter(([p]) => !p.startsWith('.viento/cache/')));
  const before = await durable();
  const editor = await openBuildEditor({ app, fixture, temporary, author, output, report, generate: true });
  const { click, select, review, state, evaluate, capture, ready, lese, call } = editor;
  const downloads = path.join(temporary, 'downloads');
  await fs.mkdir(downloads);
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads, eventsEnabled: true });
  async function jobFor(kind, previous, observed) {
    for (const until = Date.now() + 180000; Date.now() < until; await delay(100)) {
      const { job } = await state();
      if (job?.kind !== kind || job.id === previous) continue;
      if (job.status === 'running') {
        if (observed === job.phase) return job;
        continue;
      }
      if (job.status !== (observed === 'cancelled' ? 'cancelled' : 'succeeded')) {
        throw Error(JSON.stringify({ status: job.status, diagnostics: job.diagnostics, player: job.player }));
      }
      return job;
    }
    throw Error('Timed out waiting for ' + kind);
  }
  const task = job => lese({ scope: 'host-task', expectedJobId: job.id, arguments: { job: job.id },
    source: 'fn main(job: string) = studio.task.standalone(job_id: job)' });
  try {
    await click('#worldBrowserBtn');
    const command = await select(game.selection.objectId, 'documents/projects/' + (courtyard ? 'game' : 'crossing') + '.json', 'project');
    await click(review);
    await ready('#projectBuildReviewContinue');
    const planned = await jobFor('plan');
    assert.deepEqual(planned.selection, command.selection);
    assert.equal(planned.plan.snapshotId, game.plan.snapshotId);
    await click('#projectBuildReviewContinue');
    await click('#projectBuildGenerate');
    const built = await jobFor('build');
    console.log('Built', built.buildId);
    await click('#backendProjectInspect');
    await ready('#backendProjectDeliver');
    await click('#backendProjectPlayer');
    await ready('#backendDeliveryPrepare');
    for (const [locale, label] of Object.entries({ 'zh-CN': '生成独立游戏包', en: 'Create standalone game', ja: '単体実行用パッケージを作成' })) {
      await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(locale) + ')');
      await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
      const layout = await evaluate("(() => {const d=document.querySelector('#backendDeliveryDialog'),p=document.querySelector('#backendDeliveryPrepare'),b=p.getBoundingClientRect();return [p.textContent,d.scrollWidth<=d.clientWidth,d.querySelector('.backend-delivery-body').scrollWidth<=d.querySelector('.backend-delivery-body').clientWidth,b.top>=0&&b.bottom<=innerHeight]})()");
      assert.deepEqual(layout, [label,true,true,true]);
      evidence.languages.push(locale);
      if (locale === 'ja') await capture('mobile-ja.png');
    }
    await call('Emulation.clearDeviceMetricsOverride');
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage('zh-CN')");
    let previous;
    const cancelPhase = courtyard ? 'export' : 'package';
    await click('#backendDeliveryPrepare');
    const preparing = await jobFor('standalone', previous, cancelPhase);
    assert.equal(preparing.status, 'running');
    const live = await task(preparing);
    assert.equal(live.buildId, built.buildId);
    assert.equal(live.source.assemblyId, game.selection.objectId);
    assert.equal(live.result, null);
    const cache = path.join(author, '.viento/cache/exports');
    const pendingFiles = async () => fs.readdir(cache).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
    if (cancelPhase === 'package') {
      await wait(async () => {
        const id = (await pendingFiles())[0];
        return id && (await fs.stat(path.join(cache, id, 'payload.zip')).catch(() => null))?.size > 0;
      }, 'partial ZIP before cancelling');
    }
    await click('#backendDeliveryCancel');
    const cancelled = await jobFor('standalone', previous, 'cancelled');
    const stopped = await task(cancelled);
    assert.equal(stopped.status, 'cancelled');
    assert.equal(stopped.result, null);
    assert.equal(cancelled.id, live.jobId);
    assert.equal(await evaluate("document.querySelector('#backendDeliveryDownload').hidden"), true);
    await wait(async () => !(await pendingFiles()).length, 'cancelled cache cleanup');
    evidence.cancelled.push({ phase: live.phase, errorCode: stopped.errorCode, expired: true });
    previous = cancelled.id;
    await click('#backendDeliveryPrepare');
    await wait(() => evaluate("['正在核对导出工具和工程…','正在导出 Linux 游戏…','正在打包游戏文件…','正在校验独立游戏包…'].includes(document.querySelector('#backendDeliveryStatus').textContent)"), 'live phase');
    const completed = await jobFor('standalone', previous);
    const readyTask = await task(completed);
    assert.equal(readyTask.status, 'succeeded');
    assert.equal(readyTask.buildId, built.buildId);
    assert.equal(readyTask.snapshotId, game.plan.snapshotId);
    assert.equal(readyTask.source.sourceRevision, command.selection.sourceRevision);
    assert.deepEqual(readyTask.result, completed.player.result);
    await ready('#backendDeliveryDownload');
    const text = await evaluate("document.querySelector('#backendDeliveryDialog').innerText");
    assert.ok(text.includes(readyTask.result.archiveSha256));
    await capture('ready.png');
    await click('#backendDeliveryDownload');
    await ready('#backendDeliveryDownload');
    await click('#backendDeliveryClose');
    const file = path.join(downloads, playerFileName(built.buildId));
    await wait(async () => (await fs.stat(file).catch(() => null))?.size === readyTask.result.bytes, 'browser ZIP');
    evidence.delivery = await verifyPlayerDelivery(file, { expectedSha256: readyTask.result.archiveSha256 });
    assert.deepEqual(evidence.delivery, readyTask.result);
    // Only damage the server's disposable copy, after a successful download.
    // A same-size replacement must not pass the next range admission.
    const ids = await pendingFiles();
    assert.equal(ids.length, 1);
    const cached = path.join(cache, ids[0], 'payload.zip');
    const handle = await fs.open(cached, 'r+');
    try {
      const byte = Buffer.alloc(1);
      await handle.read(byte, 0, 1, 512); byte[0] ^= 1;
      await handle.write(byte, 0, 1, 512);
    } finally { await handle.close(); }
    await assert.rejects(verifyPlayerDelivery(cached), { errorCode: 'player_archive_invalid' });
    const rejected = await evaluate("(async () => { try { await (await import('/web/modules/app-doc-service.js')).checkExport("
      + JSON.stringify(ids[0]) + ", new AbortController().signal); return 200; } catch (error) { return error.status; } })()");
    assert.equal(rejected, 410);
    await wait(async () => !(await pendingFiles()).length, 'damaged ZIP revoked');
    evidence.damagedDownload = rejected;
    evidence.workerSha256 = report.workerSha256;
    evidence.browser = report.browser;
    assert.deepEqual(report.errors, []);
    assert.deepEqual(await durable(), before);
    evidence.authorFiles = Object.keys(before).length;
    console.log('Downloaded and verified', evidence.delivery.archiveSha256);
    const result = path.join(output, path.basename(file));
    await fs.rename(file, result);
    return result;
  } catch (error) {
    await capture('failure.png').catch(() => {});
    console.error('Browser exceptions', report.errors.slice(0, 2));
    throw error;
  }
}

try {
  const runtime = await selectEditorRuntime(process.cwd(), evidence);
  let file;
  try { file = await exercise(runtime.root); }
  finally { for (const fn of cleanup.reverse()) await fn(); }
  await exerciseLinuxPlayer({ file, game, temporary, output, evidence });
  await runtime.verify();
  evidence.status = 'succeeded';
} finally {
  await fs.writeFile(path.join(output, 'result.json'), JSON.stringify(evidence, null, 2) + '\n');
  await fs.rm(temporary, { recursive: true, force: true, maxRetries: 3 });
}
