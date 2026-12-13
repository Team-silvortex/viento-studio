// Start from the saved Shorts fixture. All timeline writes must go through
// the source editor's normal review and version-checked Save button.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import '../adapters/node-studio-core.mjs';
import { readRegistry } from '../lib/workspace.mjs';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { readFilmEpisode } from '../../engine/film-episode.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { editorPorts } from './helpers/platformer-editor.mjs';
import { exportWorkspace } from './helpers/second-chance-export.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';

const binary = process.env.VIENTO_TEST_ARCHIVE_BINARY;
assert.ok(binary && path.isAbsolute(binary), 'Set VIENTO_TEST_ARCHIVE_BINARY to the desktop archive tool.');
const sample = process.argv[3] ? path.resolve(process.argv[3])
  : fileURLToPath(new URL('../../docs/test-results/film-shorts/Last%20Train.viento.zip', import.meta.url));
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-cut-project-'));
const output = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-cut-evidence-'));
const cleanups = [], fixture = { after: fn => cleanups.push(fn) };
const report = { startedAt: new Date().toISOString(), node: process.version, status: 'running',
  checks: [], errors: [], posts: [], saves: [], screenshots: [], downloads: [], narrow: {} };
const restore = async (zip, name) => {
  const parent = path.join(temporary, name);
  await fs.mkdir(parent);
  const { stdout } = await promisify(execFile)(binary, ['import', zip, parent]);
  return JSON.parse(stdout).root;
};
const source = 'documents/episodes/platform.json';
const el = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
const state = "(await import('/web/modules/app-state.js')).appState";
let browser;
try {
  report.sampleSha256 = hash(await fs.readFile(sample));
  report.archiveToolSha256 = hash(await fs.readFile(binary));
  const author = await restore(sample, 'source');
  const read = file => fs.readFile(path.join(author, file), 'utf8');
  const { documents, assets } = await readRegistry(author);
  const record = documents.find(doc => doc.sourcePath === source);
  const original = readFilmEpisode(await read(source));
  assert.deepEqual(original.shots.map(s => s.id), ['S02', 'S01']);
  assert.equal(original.cuts, undefined);
  const image = assets.find(asset => asset.kind === 'image');
  const video = assets.find(asset => asset.kind === 'video');
  assert.equal(original.reviews[0].assetId, video.id);
  browser = await openBuildEditor({ fixture, temporary, author, output, report });
  const { click, call, ready, evaluate, capture, authors, lese } = browser;
  const value = selector => evaluate(el(selector) + '.value');
  async function fill(selector, input) {
    await ready(selector);
    await evaluate('(() => {const f=' + el(selector) + '; f.value=' + JSON.stringify(String(input))
      + '; f.dispatchEvent(new Event(f.tagName === "SELECT" ? "change" : "input",{bubbles:true}));})()');
    assert.equal(await value(selector), String(input), selector);
  }
  const { openDocument, leaveEditor, savedIdle } = editorPorts(browser, { wait, fill, read });
  const locale = lang => evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(lang) + ')');
  const top = () => evaluate(el('#filmEpisodeBody') + '.scrollTo({top:0,behavior:"instant"})');
  const clip = index => click('#filmCutClip' + index);
  const range = async () => [Number(await value('#filmCutIn')), Number(await value('#filmCutOut'))];
  const check = async () => {
    await click('#filmEpisodeCheck');
    await ready('#filmEpisodeApply');
    assert.equal(await evaluate(el('#filmEpisodeIssues') + '.textContent'), '');
  };
  async function openTimeline() {
    await openDocument(record);
    assert.equal(await value('#docSourceEditor'), await read(source));
    await click('#filmEpisodeBtn');
    await check();
    await click('#filmEpisodeTimelineToggle');
    await ready('#filmCutRate');
    return authors();
  }
  async function saveCut(before, count) {
    assert.equal(await evaluate(el('#filmEpisodeApply') + '.disabled'), true);
    assert.equal(await value('#docSourceEditor'), await read(source));
    await check();
    await click('#filmEpisodeApply');
    await wait(() => evaluate('!' + el('#filmEpisodeDialog') + '.open && ' + state + '.editHasUnsavedChanges'), 'source draft');
    const draft = await value('#docSourceEditor');
    const { cuts, ...plan } = readFilmEpisode(draft);
    assert.equal(cuts.length, count);
    assert.deepEqual(plan, original, 'preserve the storyboard, cues, credits and review history');
    assert.deepEqual(await authors(), before, 'only the source draft changed');
    await click('#docSaveBtn');
    await savedIdle();
    assert.equal(await read(source), draft);
    await leaveEditor();
    return cuts;
  }
  async function download(cut, expected, cueEnd) {
    const file = 'EP01-' + cut.id + '-timeline.json';
    await click('#filmEpisodeCutExport');
    await wait(async () => (await fs.readdir(output)).includes(file), file);
    const data = await fs.readFile(path.join(output, file));
    const timeline = JSON.parse(data);
    assert.equal(timeline.format, 'viento-film-timeline');
    assert.deepEqual(timeline.cut, cut);
    assert.deepEqual(timeline.timing.clips.map(c => [c.startFrame, c.endFrame]), expected);
    assert.equal(timeline.timing.totalFrames, expected.at(-1)[1]);
    assert.equal(timeline.timing.endExclusive, true);
    assert.notEqual(timeline.fingerprint, original.reviews[0].fingerprint);
    assert.ok(!report.downloads.some(previous => previous.fingerprint === timeline.fingerprint));
    assert.deepEqual(timeline.episode.cues, original.cues);
    assert.deepEqual(timeline.cueProjection, { spans: [{ cueId: 'C01', clipId: cut.clips[1].id,
      startFrame: 20, endFrame: cueEnd }], omittedCueIds: [] });
    assert.equal(timeline.references.some(item => item.id === video.id), cut.id === 'C002');
    report.downloads.push({ file, sha256: hash(data), totalFrames: timeline.timing.totalFrames,
      fingerprint: timeline.fingerprint, cue: timeline.cueProjection.spans[0] });
  }
  await wait(() => evaluate("document.readyState==='complete' && " + state + '.editBackendAvailable'), 'editor');
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: output });
  const baseline = await openTimeline();
  const requestSource = await evaluate(state + '.activeEditSource');
  assert.ok(requestSource.endsWith(source));
  await fill('#filmCutRate', '24/1');
  await click('#filmCutGenerate');
  await clip(0);
  assert.deepEqual(await range(), [0, 72]);
  assert.equal(await value('#filmCutAssetId'), '');
  await fill('#filmCutAssetId', image.id);
  await clip(1);
  assert.deepEqual(await range(), [0, 72]);
  assert.equal(await value('#filmCutAssetId'), image.id);
  report.checks.push('Restored the saved episode, generated two 72-frame clips at 24 fps and filled the empty visual with a registered still.');

  await fill('#filmCutIn', 4);
  await fill('#filmCutOut', 64);
  await click('#filmCutTrim');
  await fill('#filmCutAt', 24);
  await click('#filmCutSplit');
  assert.deepEqual(await range(), [24, 64]);
  await clip(0);
  await click('#filmCutDown');
  await clip(0);
  assert.deepEqual(await range(), [4, 24]);
  await click('#filmCutUndo');
  await clip(0);
  assert.deepEqual(await range(), [0, 72]);
  await click('#filmCutRedo');
  await clip(0);
  assert.deepEqual(await range(), [4, 24]);
  await locale('en');
  await top();
  await capture('timeline-en.png');
  const [first] = await saveCut(baseline, 1);
  assert.deepEqual([first.id, first.parentId, first.planFingerprint], ['C001', '', original.reviews[0].fingerprint]);
  assert.deepEqual(first.rate, { numerator: 24, denominator: 1 });
  assert.deepEqual(first.clips.map(c => [c.shotId, c.sourceIn, c.sourceOut]), [['S01', 4, 24], ['S02', 0, 72], ['S01', 24, 64]]);
  assert.equal(new Set(first.clips.map(c => c.id)).size, 3);
  assert.ok(first.clips.every(c => c.assetId === image.id && c.assetRevision === 'sha256:' + image.content.sha256));
  report.checks.push('Trim, split, move, undo and redo produced three distinct clip IDs. Apply only changed the draft. Save appended C001 and preserved the original plan and review.');

  const firstFiles = await openTimeline();
  await download(first, [[0, 20], [20, 92], [92, 132]], 30);
  await clip(1);
  await fill('#filmCutOut', 0);
  assert.ok(await evaluate(el('#filmCutTrim') + '.disabled'));
  await click('#filmCutReset');
  assert.deepEqual(await range(), [0, 72]);
  await fill('#filmCutScrub', 7);
  await click('#filmCutSetLast');
  assert.deepEqual(await range(), [0, 8]);
  for (const id of ['Check','Apply','CutExport','TimelineToggle']) {
    assert.ok(await evaluate(el('#filmEpisode' + id) + '.disabled'), 'pending trim blocks ' + id);
  }
  await click('#filmCutTrim');
  await fill('#filmCutAssetId', video.id);
  await wait(() => evaluate(el('#filmCutPreview video') + '?.readyState >= 1'), 'preview of registered replacement video');
  await fill('#filmCutScrub', 5);
  assert.equal(await value('#filmCutAt'), '5');
  await wait(() => evaluate('Math.abs(' + el('#filmCutPreview video') + '.currentTime - 5 / 24) < 0.01'), 'source video seek');
  assert.match(await evaluate(el('#filmCutPosition') + '.textContent'), /25/);
  report.clipWidths = await evaluate('Array.from(' + el('#filmCutTrack') + '.children,c=>c.getBoundingClientRect().width)');
  assert.equal(report.clipWidths.length, 3);
  const [left, middle, right] = report.clipWidths;
  assert.ok(middle < left && left < right, 'Picture widths should represent 20, 8 and 40 frames, got ' + report.clipWidths);
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
  for (const lang of ['en', 'ja', 'zh-CN']) {
    await locale(lang);
    await top();
    const layout = await evaluate('(() => { const d=' + el('#filmEpisodeDialog') + ', b=' + el('#filmEpisodeBody')
      + '; return {width:innerWidth,dialog:d.clientWidth,scroll:d.scrollWidth,body:b.clientWidth,content:b.scrollWidth,heading:d.querySelector("h2").textContent};})()');
    assert.equal(layout.width, 390);
    assert.ok(layout.scroll <= layout.dialog && layout.content <= layout.body, JSON.stringify(layout));
    assert.deepEqual(await range(), [0, 8]);
    assert.equal(await value('#filmCutAssetId'), video.id);
    report.narrow[lang] = layout;
    await capture('timeline-' + lang + '-390.png');
  }
  assert.equal(new Set(Object.values(report.narrow).map(row => row.heading)).size, 3);
  await call('Emulation.clearDeviceMetricsOverride');
  await top();
  await capture('timeline.png');
  const [prior, second] = await saveCut(firstFiles, 2);
  assert.deepEqual(prior, first);
  assert.deepEqual([second.id, second.parentId, second.planFingerprint], ['C002', 'C001', first.planFingerprint]);
  assert.deepEqual(second.clips, first.clips.map((clip, i) => i === 1
    ? { ...clip, sourceOut: 8, assetId: video.id, assetRevision: 'sha256:' + video.content.sha256 } : clip));
  report.checks.push('The second cut changed only the middle clip. Chrome sought the replacement MP4 to source frame 5 on the project time base, corresponding to sequence frame 25. All three locales retained the selection and draft at 390 px without page overflow.');

  const finalFiles = await openTimeline();
  await download(second, [[0, 20], [20, 28], [28, 68]], 28);
  await fill('#filmCutVersion', first.id);
  await clip(1);
  assert.deepEqual(await range(), [0, 72]);
  assert.equal(await value('#filmCutAssetId'), image.id);
  for (const id of ['#filmCutTrim','#filmEpisodeCheck','#filmEpisodeApply','#filmEpisodeCutExport']) {
    assert.ok(await evaluate(el(id) + '.disabled'), 'read-only history blocks ' + id);
  }
  await fill('#filmCutVersion', 'current');
  await clip(1);
  assert.deepEqual(await range(), [0, 8]);
  assert.equal(await value('#filmCutAssetId'), video.id);
  await fill('#filmCutRate', '30000/1001');
  await click('#filmCutGenerate');
  await click('#filmCutConfirmGenerate');
  assert.deepEqual(await range(), [0, 90]);
  assert.equal(await value('#filmCutAssetId'), '');
  await click('#filmCutUndo');
  await ready('#filmEpisodeCutExport');
  assert.deepEqual(await range(), [0, 8]);
  assert.equal(await value('#filmCutAssetId'), video.id);
  report.checks.push('Rebuilding from the original at 30000/1001 fps gave the first shot 90 frames. Undo returned to the current saved version.');
  await click('#filmEpisodeTimelineToggle');
  await click('#filmEpisodeReviewToggle');
  await fill('#filmEpisodeVideo', video.id);
  assert.deepEqual(await evaluate('Array.from(' + el('#filmEpisodeDecision') + '.options,o=>o.value)'), ['candidate']);
  await click('#filmEpisodeClear');
  await click('#filmEpisodeCancel');
  await leaveEditor();
  assert.deepEqual(await authors(), finalFiles);
  report.checks.push('Both downloads projected the Foley cue at frame 20 and shortened it when trimmed. C001 stayed read-only and its original plan review could not approve C002.');

  const catalog = await evaluate("(await import('/web/modules/app-doc-service.js')).requestLeselangControl({action:'catalog',scope:'film'})");
  const run = operation => lese({ scope: 'film', expectedWorldId: catalog.world.id, expectedRevision: catalog.world.revision,
    source: 'fn main(id: string) = studio.film.' + operation, arguments: { id: record.id } });
  report.lese = await run('cut.summary(episode_object_id: id, cut_id: "")');
  assert.equal(report.lese.sourceRevision, hash(await read(source)));
  assert.deepEqual([report.lese.id, report.lese.parentId, report.lese.totalFrames, report.lese.planStatus], ['C002', 'C001', 68, 'current']);
  const old = await run('cut.summary(episode_object_id: id, cut_id: "C001")');
  assert.deepEqual([old.id, old.totalFrames, old.active], ['C001', 132, false]);
  const preview = await run('clip.split(episode_object_id: id, clip_id: "V001", at: 4)');
  assert.deepEqual([preview.id, preview.parentId, preview.preview, preview.totalFrames, preview.clipCount], ['C003','C002',true,68,4]);
  assert.deepEqual(preview.clips.map(c => [c.startFrame, c.endFrame]), [[20, 24], [24, 28]]);
  assert.deepEqual(await authors(), finalFiles);
  report.checks.push('The native Lese worker reported 132 frames for C001 and 68 frames for the active C002. Its preview of a third split changed no files.');

  assert.deepEqual(report.saves.map(row => [row.source, row.status, row.guarded, row.forced]),
    [[requestSource, 200, true, false], [requestSource, 200, true, false]]);
  assert.deepEqual(report.posts, []);
  const archive = await exportWorkspace({ ...browser, output, report, wait });
  const restored = await restore(archive, 'relocated');
  const installed = await fingerprint(restored);
  for (const [file, digest] of Object.entries(finalFiles)) assert.equal(installed[file], digest, file);
  const reopened = readFilmEpisode(await fs.readFile(path.join(restored, source), 'utf8'));
  assert.deepEqual(reopened, { ...original, cuts: [first, second] });
  assert.equal(hash(await fs.readFile(sample)), report.sampleSha256);
  report.author = finalFiles;
  report.checks.push('The relocated archive retained all ' + Object.keys(finalFiles).length + ' author files by hash, including both cuts and unchanged source shots, cues and review.');
  assert.deepEqual(report.errors, []);
  report.driverSha256 = hash(await fs.readFile(new URL(import.meta.url)));
  report.status = 'passed';
} catch (error) {
  report.status = 'failed'; report.failure = error.stack;
  await browser?.capture('failure.png').catch(() => {});
  report.page = await browser?.evaluate('document.body.innerText.slice(-2100)').catch(() => null);
  throw error;
} finally {
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
  for (const cleanup of cleanups.reverse()) await cleanup();
  await fs.rm(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  console.log(JSON.stringify({ output, status: report.status, checks: report.checks }, null, 2));
}
