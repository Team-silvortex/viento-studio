// Exercise the actual authoring surface, saved-World film controls and a
// relocated archive. The three test files are format fixtures, not a film.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import '../adapters/node-studio-core.mjs';
import { readRegistry } from '../lib/workspace.mjs';
import { newFilmEpisode, readFilmEpisode } from '../../engine/film-episode.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { editorPorts } from './helpers/platformer-editor.mjs';
import { exportWorkspace } from './helpers/second-chance-export.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';

const execute = promisify(execFile);
const binary = process.env.VIENTO_TEST_ARCHIVE_BINARY;
assert.ok(binary && path.isAbsolute(binary), 'Build the desktop archive tool with the Shorts catalog first.');
const native = async args => JSON.parse((await execute(binary, args)).stdout);
const hash = bytes => 'sha256:' + createHash('sha256').update(bytes).digest('hex');
const temporary = await fs.mkdtemp('/tmp/viento-shorts-editor-');
const output = await fs.mkdtemp('/tmp/viento-shorts-evidence-');
const report = { startedAt: new Date().toISOString(), status: 'running', node: process.version,
  errors: [], posts: [], saves: [], screenshots: [], checks: [] };
const cleanups = [], fixture = { after: fn => cleanups.push(fn) };
const sceneFile = 'documents/scenes/station.md', episodeFile = 'documents/episodes/platform.json';
const prefix = '#filmEpisode', form = '#filmEdit';
const state = "(await import('/web/modules/app-state.js')).appState";
const element = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
let browser;
try {
  const preset = 'org.viento.oc-film.shorts';
  const author = (await native(['create', temporary, 'Last Train', preset])).root;
  const read = file => fs.readFile(path.join(author, file), 'utf8');
  const workspace = JSON.parse(await read('workspace.json'));
  assert.equal(workspace.projectTemplate.packageId, preset);
  assert.equal(workspace.documentTypes.length, 9);
  const empty = await readRegistry(author);
  assert.deepEqual([empty.documents.length, empty.assets.length], [0, 0]);
  report.preset = workspace.projectTemplate;
  report.archiveToolSha256 = hash(await fs.readFile(binary));
  report.checks.push('Created an empty Film Shorts workspace with the native library and nine document types.');
  const media = ['station.png', 'bell.wav', 'proof.mp4'];
  const ffmpeg = args => execute(process.env.VIENTO_FFMPEG_BIN || '/usr/bin/ffmpeg',
    ['-hide_banner', '-loglevel', 'error', '-nostdin', ...args], { cwd: temporary });
  const card = ['-f', 'lavfi', '-i', 'color=c=0x88ccff:s=90x160:r=5'];
  await ffmpeg([...card, '-frames:v', '1', '-threads', '1', media[0]]);
  await ffmpeg(['-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.4', media[1]]);
  await ffmpeg([...card, '-t', '0.4', '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-threads', '1', '-movflags', '+faststart', media[2]]);
  for (const name of media) await ffmpeg(['-i', name, '-f', 'null', '-']);

  browser = await openBuildEditor({ fixture, temporary, author, output, report });
  const { call, ready, click, evaluate, authors, capture, lese } = browser;
  const value = id => evaluate(element(id) + '.value');
  const fill = async (selector, input) => {
    await ready(selector + ':enabled');
    const actual = await evaluate('(() => {const e = ' + element(selector) + '; e.value = ' + JSON.stringify(String(input))
      + '; e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", {bubbles:true})); return e.value;})()');
    assert.equal(actual, String(input), selector);
  };
  const { leaveEditor, savedIdle, openDocument } = editorPorts(browser, { wait, fill, read });
  async function create(type, file) {
    await leaveEditor();
    await click('#docCreateBtn');
    await wait(() => evaluate(state + '.isCreating && !' + state + '.isLoadingTemplate'), 'new draft');
    await fill('#docCreateTypeSelect', type);
    await wait(() => evaluate(state + '.activeCreateType === ' + JSON.stringify(type) + ' && !' + state + '.isLoadingTemplate'),
      'template for ' + type);
    await fill('#docCreatePathInput', file);
  }
  async function save(file) {
    const content = await value('#docSourceEditor');
    await click('#docSaveBtn');
    await savedIdle();
    assert.equal(await read(file), content);
    const record = (await readRegistry(author)).documents.find(row => row.sourcePath === file);
    assert.ok(record, file);
    return record;
  }
  const check = async () => { await click(prefix + 'Check'); await ready(prefix + 'Apply'); };
  const issueCount = () => evaluate(element(prefix + 'Issues') + '.querySelectorAll("li").length');
  const apply = async () => {
    await click(prefix + 'Apply');
    await wait(() => evaluate('!' + element(prefix + 'Dialog') + '.open && ' + state + '.editHasUnsavedChanges'), 'apply to source');
    return readFilmEpisode(await value('#docSourceEditor'));
  };
  const captureField = async (id, name) => {
    await evaluate(element(id) + '.scrollIntoView({block:"center",behavior:"instant"})');
    await capture(name);
  };

  await create('scene', sceneFile);
  const script = '# Station\n\nPlatform 4. The gate is closed.\n\nClerk: Wait.\nClerk: The train is here.\n\n';
  await fill('#docSourceEditor', script);
  const scene = await save(sceneFile);
  await openDocument(scene);
  await click('#docMediaInsertBtn');
  const { root } = await call('DOM.getDocument');
  const input = await call('DOM.querySelector', { nodeId: root.nodeId, selector: '#docMediaFileInput' });
  await call('DOM.setFileInputFiles', { nodeId: input.nodeId, files: media.map(file => path.join(temporary, file)) });
  await wait(() => evaluate("!document.querySelector('#docMediaDialog').open && " + state + '.editHasUnsavedChanges'), 'media import');
  await save(sceneFile);
  assert.ok((await read(sceneFile)).includes('Clerk: Wait.\nClerk: The train is here.'));
  const { assets } = await readRegistry(author);
  assert.equal(assets.length, 3);
  const ids = {};
  for (const asset of assets) {
    assert.ok(media.includes(asset.name));
    assert.deepEqual(await fs.readFile(path.join(temporary, asset.name)), await fs.readFile(path.join(author, 'assets', asset.location.path)));
    ids[asset.kind] = asset.id;
  }
  report.checks.push('Saved screenplay dialogue and imported the PNG, WAV and MP4 format fixtures through Studio. Their bytes matched.');

  await create('episode', episodeFile);
  const before = await authors(), initial = await value('#docSourceEditor');
  assert.deepEqual(readFilmEpisode(initial), newFilmEpisode());
  await click(prefix + 'Btn');
  await fill(form + 'Title', 'Last Train');
  await fill(form + 'Language', 'en');
  await fill(form + 'Goal', 'The gate opens just in time.');
  await click(form + 'ShotsTab');
  await click(form + 'AddShot');
  await fill(form + 'ShotSceneId', scene.id);
  await fill(form + 'ShotAssetId', ids.image);
  await check();
  assert.ok(await issueCount() >= 2, 'required action and outcome missing');
  assert.equal(await value('#docSourceEditor'), initial);
  await fill(form + 'ShotBefore', 'The bell sounds.');
  assert.equal(await evaluate(element(prefix + 'Apply') + '.disabled'), true, 'editing retires the check');
  await fill(form + 'ShotAction', 'The clerk opens the gate.');
  await fill(form + 'ShotResult', 'The passenger boards.');
  await click(form + 'AddShot');
  await fill(form + 'ShotSceneId', scene.id);
  await fill(form + 'ShotBefore', 'The gate is closed.');
  await fill(form + 'ShotAction', 'The train arrives.');
  await fill(form + 'ShotResult', 'The bell sounds.');
  await fill(form + 'ShotId', 'S01');
  await fill(form + 'ShotDurationMs', 30000);
  await check();
  const issues = await evaluate(element(prefix + 'Issues') + '.textContent');
  assert.match(issues, /\/shots\/1\/id/);
  assert.match(issues, /\/budgetMs/);
  assert.equal(await value('#docSourceEditor'), initial);
  await fill(form + 'ShotId', 'S02');
  await fill(form + 'ShotDurationMs', 3000);
  await click(form + 'ShotUp');
  assert.equal(await value(form + 'ShotId'), 'S02');
  assert.equal(await value(form + 'ShotList'), '0');
  await click(form + 'Jump1');
  assert.equal(await value(form + 'ShotId'), 'S01');
  assert.match(await evaluate(element(form + 'Jump1') + '.textContent'), /3s$/);
  await click(form + 'Jump0');
  assert.equal(await value(form + 'ShotId'), 'S02');
  const locale = language => evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(language) + ')');
  const top = () => evaluate(element(prefix + 'Body') + '.scrollTo({top:0,behavior:"instant"})');
  await top(); await capture('shots.png');
  await locale('en');
  await top(); await capture('shots-en.png');
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await ready(form + 'ShotAction');
  report.narrow = {};
  for (const language of ['en', 'ja', 'zh-CN']) {
    await locale(language);
    const layout = await evaluate('(() => {const d = ' + element(prefix + 'Dialog')
      + ', f = d.querySelector(".film-episode-form");return {width:innerWidth,dialog:d.clientWidth,scroll:d.scrollWidth,form:f.clientWidth,content:f.scrollWidth,heading:d.querySelector("h2").textContent};})()');
    assert.equal(layout.width, 390);
    assert.ok(layout.dialog >= layout.scroll && layout.form >= layout.content, JSON.stringify(layout));
    assert.equal(await value(form + 'ShotId'), 'S02');
    assert.equal(await value(form + 'ShotAction'), 'The train arrives.');
    report.narrow[language] = layout;
    await top();
    await capture(language === 'zh-CN' ? 'shots-390.png' : 'shots-' + language + '-390.png');
  }
  assert.equal(new Set(Object.values(report.narrow).map(row => row.heading)).size, 3);
  report.checks.push('Preflight detected a duplicate shot ID and an over-budget plan before correction. English, Japanese and Chinese at 390 px kept the selected shot and draft without horizontal overflow.');
  await call('Emulation.clearDeviceMetricsOverride');
  await click(form + 'CuesTab');
  await click(form + 'AddCue');
  assert.equal(await value(form + 'CueShotId'), 'S02');
  await fill(form + 'CueKind', 'foley');
  await fill(form + 'CueEndMs', '400');
  await fill(form + 'CueAssetId', ids.audio);
  await click(form + 'AssetsTab');
  for (const index of [0, 1]) {
    await fill(form + 'AssetList', index);
    await fill(form + 'AssetVersion', 'v1');
    await fill(form + 'AssetOrigin', 'Local test fixture');
    await fill(form + 'AssetUsage', 'Test only');
  }
  await check(); assert.equal(await issueCount(), 0);
  assert.deepEqual(await authors(), before);
  const draft = await apply();
  assert.deepEqual(draft.shots.map(shot => shot.id), ['S02', 'S01']);
  assert.equal(draft.shots[1].assetId, ids.image);
  assert.equal(draft.cues[0].assetId, ids.audio);
  assert.deepEqual(await authors(), before);
  const record = await save(episodeFile);
  report.checks.push('Created the episode without editing JSON. Missing required fields failed preflight and corrections retired the check. Reordered shots and linked a cue and two assets. Apply changed only the editor draft.');
  const saved = await read(episodeFile), baseline = await authors();
  // A reload can destroy the previous execution context during a probe.
  const url = await evaluate('location.href + "&reopen=shorts"');
  await call('Page.navigate', { url });
  await wait(async () => {
    try {
      return await evaluate("location.search.includes('reopen=shorts') && document.readyState==='complete' && " + state + '.editBackendAvailable');
    } catch (error) {
      if (/target navigated|context was destroyed|Cannot find context/i.test(error.message)) return false;
      throw error;
    }
  }, 'Studio reopened');
  await openDocument(record);
  assert.equal(await value('#docSourceEditor'), saved);

  const catalog = await evaluate("(await import('/web/modules/app-doc-service.js')).requestLeselangControl({action:'catalog',scope:'film'})");
  const run = command => lese({ scope: 'film', expectedWorldId: catalog.world.id, expectedRevision: catalog.world.revision,
    source: 'fn main(id: string) = studio.film.' + command, arguments: { id: record.id } });
  const summary = await run('episode.summary(episode_object_id: id)');
  assert.equal(summary.sourceRevision, hash(saved));
  assert.deepEqual([summary.shotCount, summary.totalMs, summary.cueCount, summary.assetCount, summary.issueCount], [2, 6000, 1, 2, 0]);
  const detail = await run('shot.summary(episode_object_id: id, shot_id: "S02")');
  assert.equal(detail.index, 0); assert.deepEqual(detail.cues, draft.cues);
  const moved = await run('shot.move(episode_object_id: id, shot_id: "S02", direction: "down")');
  assert.deepEqual(moved.shots.map(shot => shot.id), ['S01', 'S02']);
  assert.deepEqual(moved.cues, draft.cues);
  assert.deepEqual(await authors(), baseline);
  report.lese = summary;
  report.checks.push('Native Lese read the same saved episode and linked cue. Its pure inverse move preserved cue ownership and wrote no author files.');

  await click(prefix + 'Btn'); await click(form + 'ShotsTab');
  assert.equal(await value(form + 'ShotId'), 'S02');
  await check(); assert.equal(await issueCount(), 0);
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: output });
  for (const [button, ext] of [['Manifest', '.json'], ['Board', '.md']]) {
    await click(prefix + button);
    let name;
    await wait(async () => { name = (await fs.readdir(output)).find(file => file.endsWith(ext)); return Boolean(name); }, button);
    const content = await fs.readFile(path.join(output, name), 'utf8');
    assert.ok(content.includes('Last Train') && content.includes('S02') && content.includes('S01'));
    if (ext === '.json') {
      const manifest = JSON.parse(content);
      assert.equal(manifest.format, 'viento-film-handoff');
      assert.deepEqual(manifest.references.map(row => row.id).sort(), [scene.id, ids.image, ids.audio].sort());
      assert.deepEqual(manifest.timing.timeline, [
        { order: 1, shotId: 'S02', startMs: 0, endMs: 3000 },
        { order: 2, shotId: 'S01', startMs: 3000, endMs: 6000 },
      ]);
      assert.deepEqual(manifest.episode.cues, draft.cues);
      report.handoff = manifest.fingerprint;
    } else {
      assert.ok(content.indexOf('S02') < content.indexOf('S01'));
      assert.ok(content.includes(report.handoff));
    }
    report[button] = { name, sha256: hash(content) };
  }
  assert.deepEqual(await authors(), baseline);
  report.checks.push('Reopened the saved shot order, downloaded the Markdown storyboard and JSON handoff through the editor and verified registered media IDs.');
  await click(prefix + 'ReviewToggle');
  await fill(prefix + 'Video', ids.video);
  const player = element(prefix + 'Preview video');
  await wait(() => evaluate(player + '?.readyState >= 1'), 'MP4 metadata loaded from registered resource');
  report.video = await evaluate('({ width:' + player + '.videoWidth, height:' + player + '.videoHeight, duration:' + player + '.duration })');
  assert.equal(report.video.width, 90); assert.equal(report.video.height, 160);
  await evaluate('(async () => { const v = ' + player + '; v.muted = true; await v.play(); })()');
  await wait(() => evaluate(player + '.ended'), 'review clip played to the end');
  assert.equal(await evaluate(element(prefix + 'Apply') + '.disabled'), true);
  await captureField(prefix + 'Preview', 'video.png');
  report.checks.push('The planned ruler jumped to both shots. Chrome loaded the registered 90 × 160 H.264 MP4 and played the muted fixture to the end.');
  await fill(prefix + 'Silent', 'Fixture only. No narrative review.');
  await fill(prefix + 'Sound', 'Fixture only. No mix review.');
  await click(prefix + 'Record');
  await wait(() => evaluate(element(prefix + 'Apply') + '.disabled'), 'candidate requires fresh review');
  await check();
  await captureField(prefix + 'History', 'review.png');
  const updated = await apply();
  assert.equal(updated.reviews.length, 1);
  assert.equal(updated.reviews[0].decision, 'candidate');
  assert.equal(updated.reviews[0].assetId, ids.video);
  assert.equal(updated.reviews[0].fingerprint, report.handoff);
  assert.equal(updated.reviews[0].assetRevision, hash(await fs.readFile(path.join(temporary, media[2]))));
  assert.deepEqual(await authors(), baseline);
  await save(episodeFile);
  report.checks.push('Recorded a candidate linked to the imported MP4 and saved with a fresh check. No approval or publication was recorded.');
  await leaveEditor();
  await openDocument(record);
  assert.deepEqual(readFilmEpisode(await value('#docSourceEditor')), updated);
  await leaveEditor();
  assert.ok(report.saves.every(row => row.status === 200 && !row.forced));
  assert.deepEqual(report.saves.map(row => row.guarded), [false, true, false, true]);
  assert.equal(report.posts.length, 0, 'film planning made no engine request');
  const archive = await exportWorkspace({ ...browser, output, report, wait });
  const parent = path.join(temporary, 'imported'); await fs.mkdir(parent);
  const restored = (await native(['import', archive, parent])).root;
  const installed = await fingerprint(restored);
  report.author = await authors();
  for (const [file, digest] of Object.entries(report.author)) assert.equal(installed[file], digest, file);
  assert.deepEqual(readFilmEpisode(await fs.readFile(path.join(restored, episodeFile), 'utf8')), updated);
  report.checks.push('Restored the downloaded workspace with the desktop archive library at another root. All original author file hashes matched.');
  assert.deepEqual(report.errors, []);
  report.driverSha256 = hash(await fs.readFile(new URL(import.meta.url)));
  report.status = 'passed';
} catch (error) {
  report.status = 'failed'; report.failure = error.stack;
  await browser?.capture('failure.png').catch(() => {});
  report.page = await browser?.evaluate('document.body.innerText.slice(-2200)').catch(() => null);
  throw error;
} finally {
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
  for (const cleanup of cleanups.reverse()) await cleanup();
  await fs.rm(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  console.log(JSON.stringify({ output, status: report.status, checks: report.checks }, null, 2));
}
