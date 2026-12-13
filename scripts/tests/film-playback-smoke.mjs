// Open a restored copy of the timeline fixture. Observe the actual browser
// player and Web Audio scheduling, without substituting frames or clocks.
// --mix appends C003 to the two-cut sample. --tracks starts from the saved
// C003 workspace and appends C004 with independently positioned audio.
// --layers opens C004 and appends C005 with captions and visual overlays.
// --motion opens C005 and appends C006 with animated layers and two transitions.
// --render restores C006, cancels a job and downloads a finished local MP4.
// --delivery renders C006 and C007 and reviews and packages a saved master.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import '../adapters/node-studio-core.mjs';
import { readRegistry } from '../lib/workspace.mjs';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { editorPorts } from './helpers/platformer-editor.mjs';

function observePlayback() {
  const events = [], transitions = [], contexts = new Set();
  const nodeIds = new WeakMap(), gains = [], taps = [], envelopes = [];
  // Observe PCM after the real gain without routing a second copy to the device.
  const samples = new Float32Array(256);
  function peak() {
    let level = 0;
    for (const tap of taps) {
      if (tap.context.state !== 'running') continue;
      tap.getFloatTimeDomainData(samples);
      for (const v of samples) level = Math.max(level, Math.abs(v));
    }
    return level;
  }
  const createGain = AudioContext.prototype.createGain;
  AudioContext.prototype.createGain = function (...args) {
    const node = Reflect.apply(createGain, this, args);
    // Only the first gain in this context feeds the output. Tapping the cue
    // gains too would count a muted signal that never reached the master.
    if (gains.some(master => master.context === this)) {
      const points = [];
      envelopes.push(points);
      for (const method of ['setValueAtTime', 'linearRampToValueAtTime']) {
        const native = node.gain[method];
        node.gain[method] = function (value, time) {
          const result = Reflect.apply(native, this, [value, time]);
          points.push({ method, value, time });
          return result;
        };
      }
      return node;
    }
    const tap = this.createAnalyser();
    tap.fftSize = samples.length;
    node.connect(tap);
    taps.push(tap);
    gains.push(node);
    return node;
  };
  let id = 0;
  for (const type of ['start', 'stop']) {
    const proto = AudioBufferSourceNode.prototype;
    const native = proto[type];
    proto[type] = function (...args) {
      const time = this.context.currentTime;
      const result = Reflect.apply(native, this, args);
      if (type === 'start') {
        contexts.add(this.context);
        nodeIds.set(this, ++id);
        this.addEventListener('ended', () => events.push({ id: nodeIds.get(this), type: 'ended' }), { once: true });
      }
      events.push({ id: nodeIds.get(this), type, time, args, length: this.buffer?.duration, state: this.context.state });
      return result;
    };
  }
  const snapshot = () => {
    const bar = document.querySelector('#filmPlayBar');
    if (!bar) return null;
    const { state, frame, clipId, sourceFrame, audioCount } = bar.dataset;
    const canvas = document.querySelector('#filmPlayCanvas');
    const media = document.querySelector(canvas ? '#filmPlayBase :is(img,video)' : '#filmPlayMonitor :is(img,video)');
    const composite = canvas ? { layerCount: Number(bar.dataset.layerCount),
      layers: Array.from(canvas.querySelectorAll('.film-layer'), layer => layer.dataset.layerId),
      ...window.playbackProbe?.motion?.(bar, canvas) } : {};
    return { ...composite, state, peak: peak(), audioClock: taps.at(-1)?.context.currentTime, frame: Number(frame), clipId, sourceFrame: Number(sourceFrame), audioCount: Number(audioCount),
      kind: media?.tagName, loaded: media?.naturalWidth > 0 || media?.readyState >= 2, muted: media?.muted };
  };
  function sample() {
    const now = snapshot(), last = transitions.at(-1);
    if (now && (now.frame !== last?.frame || now.state !== last?.state || now.clipId !== last?.clipId)) transitions.push(now);
  }
  // Inspect the just-updated playhead. A second animation loop can run
  // before the player callback and pair the old picture with a newer sound.
  new MutationObserver(sample).observe(document.body, {
    subtree: true, attributes: true, attributeFilter: ['data-state', 'data-frame'],
  });
  window.playbackProbe = { snapshot, events, transitions, envelopes,
    contexts: () => [...contexts].map(c => c.state),
    levels: () => gains.filter(node => node.context.state === 'running').map(node => node.gain.value) };
}

const binary = process.env.VIENTO_TEST_ARCHIVE_BINARY;
assert.ok(binary && path.isAbsolute(binary), 'Set VIENTO_TEST_ARCHIVE_BINARY to the desktop archive tool.');
const args = process.argv.slice(3);
const modes = ['--mix','--tracks','--layers','--motion','--render','--delivery'];
const [mix, tracks, layers, motion, render, delivery] = modes.map(mode => args.includes(mode));
assert.ok(modes.filter(mode => args.includes(mode)).length <= 1, 'Choose a single playback mode.');
const archive = args.find(arg => !modes.includes(arg));
const fixtureDir = render || delivery ? 'film-motion' : motion ? 'film-layers' : layers ? 'film-audio-tracks' : tracks ? 'film-mix' : 'film-timeline';
const sample = archive ? path.resolve(archive)
  : fileURLToPath(new URL('../../docs/test-results/' + fixtureDir + '/Last%20Train.viento.zip', import.meta.url));
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-play-project-'));
const output = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-play-evidence-'));
const cleanups = [], fixture = { after: fn => cleanups.push(fn) };
const report = { startedAt: new Date().toISOString(), node: process.version, status: 'running',
  checks: [], errors: [], posts: [], saves: [], screenshots: [], passes: {}, narrow: {} };
const el = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
const state = "(await import('/web/modules/app-state.js')).appState";
const near = (value, expected) => assert.ok(Math.abs(value - expected) < 0.005, value + ' differs from ' + expected);
let browser;
async function exercise() {
  report.sampleSha256 = hash(await fs.readFile(sample));
  report.archiveToolSha256 = hash(await fs.readFile(binary));
  const { stdout } = await promisify(execFile)(binary, ['import', sample, temporary]);
  const author = JSON.parse(stdout).root;
  const read = file => fs.readFile(path.join(author, file), 'utf8');
  const { documents, assets } = await readRegistry(author);
  const record = documents.find(doc => doc.sourcePath === 'documents/episodes/platform.json');
  const original = await read(record.sourcePath);
  const cuts = JSON.parse(original).cuts;
  const expectedCuts = ['C001','C002','C003','C004','C005','C006'].slice(0, render || delivery ? 6 : motion ? 5 : layers ? 4 : tracks ? 3 : 2);
  assert.deepEqual(cuts.map(c => c.id), expectedCuts);
  browser = await openBuildEditor({ fixture, temporary, author, output, report });
  const { click, call, ready, evaluate, capture, authors } = browser;
  const value = selector => evaluate(el(selector) + '.value');
  const dispatch = async (selector, input, type) => {
    await ready(selector);
    await evaluate('(() => {const f=' + el(selector) + '; f.value=' + JSON.stringify(String(input))
      + '; f.dispatchEvent(new Event(' + JSON.stringify(type) + ',{bubbles:true}));})()');
  };
  const version = input => dispatch('#filmCutVersion', input, 'change');
  const seek = async frame => {
    await dispatch('#filmPlaySeek', frame, 'input');
    await dispatch('#filmPlaySeek', frame, 'change');
  };
  const { openDocument, leaveEditor, savedIdle } = editorPorts(browser, { wait, read });
  const probe = expr => evaluate('window.playbackProbe.' + expr);
  const snapshot = () => probe('snapshot()');
  const at = async (frame, clipId, sourceFrame) => {
    await wait(async () => (await snapshot())?.frame === frame, 'sequence frame ' + frame);
    const hit = await snapshot();
    assert.deepEqual([hit.clipId, hit.sourceFrame], [clipId, sourceFrame]);
    assert.equal(await value('#filmPlaySeek'), String(frame));
    return hit;
  };
  const playback = mode => wait(async () => (await snapshot())?.state === mode, 'playback ' + mode);
  async function toggle() {
    await ready('#filmPlayToggle');
    // A user gesture lets the real AudioContext enter its running state.
    const result = await call('Runtime.evaluate', { expression: el('#filmPlayToggle') + '.click()', userGesture: true });
    assert.ifError(result.exceptionDetails);
  }
  const play = async () => { await toggle(); await playback('playing'); };
  const pause = async () => { await toggle(); await playback('paused'); };
  const open = async (expected = original) => {
    await openDocument(record);
    assert.equal(await value('#docSourceEditor'), expected);
    await click('#filmEpisodeBtn');
    await click('#filmEpisodeCheck');
    await ready('#filmEpisodeApply');
    await click('#filmEpisodeTimelineToggle');
    await ready('#filmPlayToggle');
    assert.equal(await value('#filmPlaySeek'), '0');
  };
  const starts = () => probe('events.filter(e => e.type === "start")');
  async function fullPass(id, end) {
    const from = await probe('transitions.length');
    const count = (await starts()).length;
    await play();
    await playback('ended');
    const final = await at(end - 1, 'V003', 63);
    const frames = (await probe('transitions.slice(' + from + ')')).filter(row => row.state === 'playing');
    const clips = [...new Set(frames.map(row => row.clipId))];
    assert.deepEqual(clips, ['V002','V001','V003']);
    assert.ok(frames.every((row, i) => !i || row.frame >= frames[i - 1].frame));
    const middle = frames.filter(row => row.clipId === 'V001');
    assert.ok(middle.some(row => row.loaded && row.kind === (id === 'C002' ? 'VIDEO' : 'IMG')));
    if (id === 'C002') assert.ok(middle.every(row => row.muted));
    for (const { clipId, frame, sourceFrame, audioCount } of frames) {
      const boundary = end - 40;
      const expected = frame < 20 ? ['V002', frame + 4] : frame < boundary ? ['V001', frame - 20] : ['V003', frame - boundary + 24];
      assert.deepEqual([clipId, sourceFrame], expected);
      assert.equal(audioCount, frame >= 20 && frame < (id === 'C002' ? 28 : 30) ? 1 : 0);
    }
    const audio = (await starts()).slice(count);
    assert.equal(audio.length, 1);
    near(audio[0].args[1], 0);
    near(audio[0].args[2], id === 'C002' ? 8 / 24 : 0.4);
    const sounding = frames.filter(row => row.peak > .01);
    const [when,, length] = audio[0].args;
    // Account for the analyser window and the browser's render quantum.
    assert.ok(sounding.every(row => row.audioClock >= when - .016 && row.audioClock <= when + length + .020));
    const lastCue = id === 'C002' ? 28 : 30;
    assert.ok(sounding.some(row => row.frame >= 20 && row.frame < lastCue), 'actual PCM during the cue');
    assert.ok(frames.filter(row => row.frame < 17 || row.frame > lastCue + 2).every(row => row.peak < .001),
      'no signal far from the cue');
    report.passes[id] = { final, frames, audio, detectedFrames: sounding.map(row => row.frame) };
  }

  await wait(() => evaluate("document.readyState==='complete' && " + state + '.editBackendAvailable'), 'editor');
  await evaluate('(' + observePlayback.toString() + ')()');
  const locale = language => evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(language) + ')');
  if (delivery) {
    const { exerciseFilmDelivery } = await import('./helpers/film-delivery-browser.mjs');
    await exerciseFilmDelivery({ browser, report, record, read, original, output, temporary, binary,
      open, savedIdle, leaveEditor, dispatch, locale });
    report.deliveryDriverSha256 = hash(await fs.readFile(new URL('./helpers/film-delivery-browser.mjs', import.meta.url)));
    return;
  }
  if (render) {
    const { exerciseFilmRender } = await import('./helpers/film-render-browser.mjs');
    await exerciseFilmRender({ browser, report, record, read, original, output,
      open, leaveEditor, dispatch, seek, play, playback, version, locale });
    report.renderDriverSha256 = hash(await fs.readFile(new URL('./helpers/film-render-browser.mjs', import.meta.url)));
    return;
  }
  if (motion) {
    const { exerciseFilmMotion } = await import('./helpers/film-motion-browser.mjs');
    await exerciseFilmMotion({ browser, report, record, read, original, output, temporary, binary,
      open, savedIdle, leaveEditor, dispatch, seek, play, pause, playback, version, probe, locale });
    report.motionDriverSha256 = hash(await fs.readFile(new URL('./helpers/film-motion-browser.mjs', import.meta.url)));
    return;
  }
  if (layers) {
    const { exerciseFilmLayers } = await import('./helpers/film-layers-browser.mjs');
    await exerciseFilmLayers({ browser, report, record, read, original, output, temporary, binary,
      open, savedIdle, leaveEditor, dispatch, seek, play, pause, playback, version, probe, locale });
    report.layersDriverSha256 = hash(await fs.readFile(new URL('./helpers/film-layers-browser.mjs', import.meta.url)));
    return;
  }
  if (tracks) {
    const { exerciseAudioTracks } = await import('./helpers/film-audio-tracks-browser.mjs');
    await exerciseAudioTracks({ browser, report, record, read, original, output, temporary, binary,
      open, savedIdle, leaveEditor, dispatch, seek, play, playback, version, probe, locale });
    report.tracksDriverSha256 = hash(await fs.readFile(new URL('./helpers/film-audio-tracks-browser.mjs', import.meta.url)));
    return;
  }
  await open();
  const baseline = await authors();
  await play();
  await wait(async () => (await snapshot()).frame >= 3, 'advancing playhead');
  await pause();
  const paused = await snapshot();
  await delay(240);
  assert.equal((await snapshot()).frame, paused.frame);
  await seek(19);
  await at(19, 'V002', 23);
  await seek(20);
  await at(20, 'V001', 0);
  await seek(28);
  await at(28, 'V003', 24);
  await seek(25);
  report.seek = await at(25, 'V001', 5);
  const movie = el('#filmPlayMonitor video');
  await wait(() => evaluate(movie + '?.readyState >= 2 && Math.abs(' + movie + '.currentTime - 5/24) < .01'), 'registered video seek');
  assert.equal(await evaluate(movie + '.muted'), true);
  assert.equal(report.seek.audioCount, 1);
  const top = () => evaluate(el('#filmEpisodeBody') + '.scrollTo({top:0,behavior:"instant"})');
  await top();
  await capture('playhead.png');
  await locale('en');
  await top();
  await capture('playhead-en.png');
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
  for (const language of ['en','ja','zh-CN']) {
    await locale(language);
    await top();
    const layout = await evaluate('(() => { const d=' + el('#filmEpisodeDialog') + ', b=' + el('#filmEpisodeBody')
      + ';return {width:innerWidth,dialog:d.clientWidth,scroll:d.scrollWidth,body:b.clientWidth,content:b.scrollWidth,button:' + el('#filmPlayToggle') + '.textContent};})()');
    assert.equal(layout.width, 390);
    assert.ok(layout.scroll <= layout.dialog && layout.content <= layout.body, JSON.stringify(layout));
    report.narrow[language] = layout;
    await at(25, 'V001', 5);
    await capture('playhead-' + language + '-390.png');
  }
  assert.equal(new Set(Object.values(report.narrow).map(row => row.button)).size, 3);
  await call('Emulation.clearDeviceMetricsOverride');
  report.checks.push('Pause kept the playhead still. Seeking across both boundaries mapped the trimmed sources correctly. Sequence frame 25 located source frame 5 in the muted MP4.');

  const initial = (await starts()).length;
  await play();
  await playback('ended');
  const resumed = (await starts()).slice(initial);
  assert.equal(resumed.length, 1);
  near(resumed[0].args[1], 5 / 24);
  near(resumed[0].args[2], 3 / 24);
  report.resumed = resumed[0];
  report.checks.push('The native Web Audio source resumed 5/24 seconds into the tone and scheduled only the remaining 3/24 seconds of the clip.');
  await fullPass('C002', 68);
  report.checks.push('Restart after completion crossed the still, silent video and trimmed still in sequence and held frame 67.');

  const mutedFrom = await probe('transitions.length');
  await click('#filmPlayMute');
  await play();
  await dispatch('#filmPlaySeek', 17, 'input');
  await playback('seeking');
  await dispatch('#filmPlaySeek', 17, 'change');
  await playback('playing');
  await wait(async () => (await snapshot()).frame >= 30, 'resumed after dragging');
  const quiet = (await probe('transitions.slice(' + mutedFrom + ')'))
    .filter(r => r.state === 'playing' && r.frame >= 20 && r.frame < 28);
  assert.ok(quiet.length && quiet.every(r => r.peak < .001), 'actual silence during muted passage');
  report.muted = await probe('levels()');
  assert.ok(report.muted.includes(0), 'muted master gain');
  await click('#filmPlayMute');
  report.audible = await probe('levels()');
  assert.ok(report.audible.includes(1) && !report.audible.includes(0), 'restored master gain');
  await pause();
  await seek(25);
  await click('#filmPlayEdit');
  assert.equal(await value('#filmCutAt'), '5');
  assert.equal(await value('#filmCutClipList'), '1');
  report.checks.push('Dragging during playback resumed from the selected range. Muting and restoring changed the master gain from zero to one. Edit returned to the correct source frame.');

  await seek(0);
  await play();
  await version('C001');
  await playback('idle');
  assert.equal(await value('#filmPlaySeek'), '0');
  assert.equal(await evaluate(el('#filmPlaySeek') + '.max'), '131');
  await seek(25);
  await at(25, 'V001', 5);
  await wait(() => evaluate(el('#filmPlayMonitor img') + '?.naturalWidth > 0'), 'historical image');
  await seek(0);
  await fullPass('C001', 132);
  report.checks.push('Audio samples after the master gain contained the tone during both cue intervals. The muted pass was silent.');
  report.checks.push('Selecting history stopped the active player. The read-only cut displayed the earlier image and reached frame 131.');

  await version('current');
  await play();
  await click('#filmEpisodeTimelineToggle');
  assert.equal(await snapshot(), null);
  await click('#filmEpisodeTimelineToggle');
  await playback('idle');
  await play();
  await click('#filmEpisodeCancel');
  await leaveEditor();
  await delay(150);
  report.audioEvents = await probe('events');
  report.contexts = await probe('contexts()');
  assert.ok(report.audioEvents.some(e => e.type === 'stop'));
  assert.ok(report.contexts.every(state => state === 'closed'));
  await open();
  await playback('idle');
  await click('#filmEpisodeCancel');
  await leaveEditor();
  report.checks.push('Leaving the timeline and closing the dialog stopped playback. Audio contexts closed and reopening began at frame zero.');

  const service = "(await import('/web/modules/app-doc-service.js')).requestLeselangControl";
  const catalog = await evaluate(service + "({action:'catalog',scope:'film'})");
  async function run(operation) {
    const input = { action: 'run', scope: 'film', expectedWorldId: catalog.world.id, expectedRevision: catalog.world.revision,
      source: 'fn main(id: string) = studio.film.cut.' + operation, arguments: { id: record.id } };
    const response = await evaluate(service + '(' + JSON.stringify(input) + ')');
    assert.equal(response.status, 'verified');
    assert.deepEqual(response.proposals, []);
    const data = response.report.result.value;
    return Array.isArray(data) ? data.map(JSON.parse) : JSON.parse(data);
  }
  report.lese = {};
  for (const id of ['C001','C002']) {
    const query = 'episode_object_id: id, cut_id: "' + id + '", frame: 25';
    const frame = await run('frame(' + query + ')');
    const audio = await run('audio.page(' + query + ', offset: 0)');
    assert.equal(frame.sourceRevision, hash(original));
    assert.deepEqual([frame.cutId, frame.frame, frame.clipId, frame.sourceFrame, frame.audioCount], [id, 25, 'V001', 5, 1]);
    assert.equal(frame.assetId, assets.find(asset => asset.kind === (id === 'C002' ? 'video' : 'image')).id);
    assert.equal(audio.length, 1);
    assert.equal(audio[0].assetId, assets.find(asset => asset.kind === 'audio').id);
    near(audio[0].offsetSeconds, 5 / 24);
    near(audio[0].remainingSeconds, id === 'C002' ? 3 / 24 : 0.4 - 5 / 24);
    report.lese[id] = { frame, audio };
  }
  assert.deepEqual(await run('audio.page(episode_object_id: id, cut_id: "", frame: 28, offset: 0)'), []);
  report.checks.push('The native Lese worker agreed on the saved cuts, source frame, audio identity, offset and exclusive cue boundary.');
  assert.deepEqual(await authors(), baseline);
  assert.deepEqual(await authors(), report.before);
  assert.equal(hash(await fs.readFile(sample)), report.sampleSha256);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.posts, []);
  assert.deepEqual(report.saves, []);
  report.checks.push('The read-only passes issued no saves or game builds and raised no browser exceptions. All ' + Object.keys(baseline).length + ' author files and the original archive retained their hashes.');
  if (mix) {
    const { exerciseFilmMix } = await import('./helpers/film-mix-browser.mjs');
    await exerciseFilmMix({ browser, report, record, read, original, output, temporary, binary,
      open, savedIdle, leaveEditor, dispatch, seek, play, playback, version, probe, locale });
    report.mixDriverSha256 = hash(await fs.readFile(new URL('./helpers/film-mix-browser.mjs', import.meta.url)));
  }
}
try {
  await exercise();
  assert.equal(hash(await fs.readFile(sample)), report.sampleSha256);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.posts, []);
  report.driverSha256 = hash(await fs.readFile(new URL(import.meta.url)));
  report.status = 'passed';
} catch (error) {
  report.status = 'failed'; report.failure = error.stack;
  await browser?.capture('failure.png').catch(() => {});
  report.page = await browser?.evaluate('document.body.innerText.slice(-2100)').catch(() => null);
  report.debug = await browser?.evaluate('({last:window.playbackProbe?.transitions.slice(-6),events:window.playbackProbe?.events})').catch(() => null);
  throw error;
} finally {
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
  for (const cleanup of cleanups.reverse()) await cleanup();
  await fs.rm(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  console.log(JSON.stringify({ output, status: report.status, checks: report.checks }, null, 2));
}
