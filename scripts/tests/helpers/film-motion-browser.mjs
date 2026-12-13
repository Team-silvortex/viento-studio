// Restore C005 in a temporary workspace, edit in Studio, then compare the
// measured browser composition with the handoff and native Lese projections.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { transactionHash as hash } from '../../lib/world-transaction-state.mjs';
import { wait } from './world-build-browser.mjs';
import { exportWorkspace } from './second-chance-export.mjs';
import { fingerprint } from './world-behavior-create-fixture.mjs';

const el = id => 'document.getElementById(' + JSON.stringify(id) + ')';
const near = (value, expected) => assert.ok(Math.abs(value - expected) < .005, value + ' differs from ' + expected);
const channels = ['x','y','width','height','opacity'];
const keyframes = [
  { layerId:'L002', offset:8, x:20, y:1, width:80, height:24, opacity:55, easing:'smooth' },
  { layerId:'L002', offset:12, x:0, y:6, width:100, height:16, opacity:95, easing:'hold' },
  { layerId:'L004', offset:6, x:17, y:25, width:75, height:56, opacity:55, easing:'linear' },
];
const transitions = [
  { clipId:'V001', kind:'dissolve', durationFrames:7, tail:'hold' },
  { clipId:'V003', kind:'wipe', durationFrames:5, tail:'hold' },
];
const incoming = [
  { ...transitions[0], fromClipId:'V002', startFrame:20, endFrame:27, sourceFrame:23 },
  { ...transitions[1], fromClipId:'V001', startFrame:28, endFrame:33, sourceFrame:7 },
];

// Run in Chrome, including during continuous playback. Use the actual CSS
// boxes, opacity, clipping and decoder clocks rather than the plan's values.
function measure(bar, canvas) {
  const area = canvas.getBoundingClientRect();
  if (!area.width) return {};
  const base = canvas.querySelector('#filmPlayBase'), out = canvas.querySelector('#filmPlayOutgoing');
  const indicator = document.querySelector('#filmPlayTransition');
  const style = getComputedStyle(base);
  function box(node) {
    const r = node.getBoundingClientRect();
    return { x:(r.x-area.x)/area.width, y:(r.y-area.y)/area.height, width:r.width/area.width, height:r.height/area.height };
  }
  function movie(node) {
    const v = node?.querySelector('video');
    return v && { ready:v.readyState >= 2 && !v.seeking, time:v.currentTime, muted:v.muted, paused:v.paused };
  }
  const poses = Array.from(canvas.querySelectorAll('.film-layer'), node => ({
    id:node.dataset.layerId, ...box(node), opacity:Number(getComputedStyle(node).opacity),
  }));
  const guides = Array.from(canvas.querySelectorAll('.film-layer-guide')).filter(node => node.checkVisibility())
    .map(node => ({ id:node.dataset.layerId, ...box(node) }));
  return { poses, guides, transition:bar.dataset.transition, progress:bar.dataset.progress,
    indicator:indicator?.checkVisibility() ? indicator.textContent : '',
    opacity:Number(style.opacity), mask:style.clipPath, base:movie(base), overlay:movie(canvas.querySelector('.film-layer[data-kind=video]')),
    outgoing:out?.checkVisibility() && out.firstElementChild ? {
      behind:Boolean(out.compareDocumentPosition(base) & Node.DOCUMENT_POSITION_FOLLOWING),
      still:out.querySelector('img')?.naturalWidth, video:movie(out),
    } : null };
}

// Independent expected poses for this fixture. The title holds its first
// target through 27, then steps back at 28. The video reaches its key at 25.
function expectedPose(layer, frame) {
  const row = { id:layer.id, kind:layer.kind };
  const u = Math.min(1, (frame-16)/8);
  const title = layer.id === 'L002' && frame < 28, video = layer.id === 'L004';
  const t = title ? u*u*(3-2*u) : video ? Math.min(1, (frame-19)/6) : 0;
  const target = title ? keyframes[0] : video ? keyframes[2] : layer;
  for (const field of channels) row[field] = layer[field] + t * (target[field] - layer[field]);
  if (video) row.sourceFrame = frame-18;
  if (layer.kind === 'image') row.sourceFrame = 0;
  return row;
}

function checkFrame(hit, layers, guides = false) {
  const frame = hit.frame;
  const clip = frame < 20 ? ['V002',frame+4] : frame < 28 ? ['V001',frame-20] : ['V003',frame-4];
  assert.deepEqual([hit.clipId, hit.sourceFrame], clip);
  const active = layers.filter(row => row.startFrame <= frame && frame < row.endFrame);
  assert.deepEqual(hit.layers, active.map(row => row.id));
  assert.deepEqual(hit.guides.map(row => row.id), guides ? hit.layers : []);
  active.forEach((row, i) => {
    const expected = expectedPose(row, frame);
    for (const field of channels) {
      near(hit.poses[i][field], expected[field]/100);
      if (guides && field !== 'opacity') near(hit.guides[i][field], expected[field]/100);
    }
  });
  const effect = incoming.find(row => row.startFrame <= frame && frame < row.endFrame);
  const fraction = effect && (frame-effect.startFrame+1)/(effect.durationFrames+1);
  assert.equal(hit.transition, effect?.kind ?? '', 'transition at frame ' + frame);
  if (effect) {
    assert.ok(hit.outgoing?.behind);
    near(Number(hit.progress), fraction);
    assert.ok(hit.indicator.includes(effect.fromClipId + ' → ' + effect.clipId));
    assert.ok(hit.indicator.endsWith(Math.round(fraction * 100) + '%'));
  } else {
    assert.equal(hit.indicator, '');
    assert.equal(hit.progress, '');
    assert.equal(hit.outgoing, null);
  }
  near(hit.opacity, effect?.kind === 'dissolve' ? fraction : 1);
  if (effect?.kind === 'wipe') {
    const inset = hit.mask.match(/^inset\(0px ([0-9.]+)%/);
    assert.ok(inset, hit.mask);
    near(Number(inset[1])/100, 1-fraction);
  } else assert.equal(hit.mask, 'none');
  assert.equal(hit.audioCount, [[16,24],[20,28],[22,30]].filter(([a,b]) => a <= frame && frame < b).length);
}

// Synthetic sources are both solid blue. With a temporary blank middle
// shot, sample the actual screenshot away from captions and picture layers.
async function samplePixels(data) {
  const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), ch => ch.charCodeAt(0))], { type:'image/png' }));
  const context = new OffscreenCanvas(bitmap.width,bitmap.height).getContext('2d');
  context.drawImage(bitmap,0,0);
  const area = document.getElementById('filmPlayCanvas').getBoundingClientRect();
  const scale = bitmap.width / innerWidth;
  return [.25,.75].map(x => Array.from(context.getImageData((area.x + area.width*x)*scale, (area.y + area.height*.97)*scale, 1,1).data));
}

export async function exerciseFilmMotion({ browser, report, record, read, original, output, temporary, binary,
  open, savedIdle, leaveEditor, dispatch, seek, play, pause, playback, version, probe, locale }) {
  const { call, capture, click, evaluate, authors } = browser;
  const before = await authors(), initial = JSON.parse(original), prior = initial.cuts.at(-1);
  const evidence = report.motion = {};
  const source = () => evaluate(el('docSourceEditor') + '.value');
  const snapshot = () => probe('snapshot()');
  const scroll = id => evaluate(el(id) + '.scrollIntoView({block:"start",behavior:"instant"})');
  const control = name => '#filmCut' + name;
  const value = name => evaluate(el('filmCut' + name) + '.value');
  const set = (name, value) => dispatch(control(name), value, /Layer|Keys|Easing|Clip|Kind|Tail/.test(name) ? 'change' : 'input');
  async function locked(ids) {
    for (const id of ids) assert.equal(await evaluate(el(id) + '.disabled'), true, id);
  }
  async function pixelsAtMonitor() {
    // A seeked video can have current data before Chrome has painted it.
    await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
    const { data } = await call('Page.captureScreenshot', { format:'png' });
    return evaluate('(' + samplePixels.toString() + ')(' + JSON.stringify(data) + ')');
  }
  async function captureBlueSources(name) {
    await wait(async () => (await pixelsAtMonitor()).every(pixel => pixel[2] > 210), 'composited blue sources');
    await capture(name);
  }

  await evaluate('void (window.playbackProbe.motion = ' + measure.toString() + ')');
  await open();
  await click(control('MotionOpen'));
  await set('MotionLayer', 'L002');
  await seek(24);
  await click(control('MotionAtPlayhead'));
  assert.equal(await value('MotionFrame'), '24');
  await set('MotionFrame', 32);
  const locks = ['filmCutUndo','filmCutVersion','filmCutLayerAddCaption','filmCutIn','filmPlayToggle',
    'filmPlaySeek','filmEpisodeApply','filmEpisodeCheck','filmEpisodeCutExport'];
  await locked([...locks,'filmCutMotionApply','filmCutTransitionClip']);
  evidence.invalidFrame = await evaluate(el('filmCutMotionHint') + '.textContent');
  assert.ok(evidence.invalidFrame);
  await click(control('MotionCancel'));
  await set('TransitionClip', 'V001');
  await set('TransitionDuration', 9);
  await locked([...locks,'filmCutTransitionApply','filmCutMotionLayer']);
  evidence.invalidDuration = await evaluate(el('filmCutTransitionHint') + '.textContent');
  assert.ok(evidence.invalidDuration);
  await click(control('TransitionCancel'));
  assert.equal(await evaluate(el('filmCutUndo') + '.disabled'), true);

  for (const key of keyframes) {
    const frame = prior.layers.find(layer => layer.id === key.layerId).startFrame + key.offset;
    await set('MotionLayer', key.layerId);
    await seek(frame);
    await click(control('MotionAtPlayhead'));
    assert.equal(await value('MotionFrame'), String(frame));
    for (const field of ['Width','Height','X','Y','Opacity','Easing']) await set('Motion' + field, key[field.toLowerCase()]);
    await click(control('MotionApply'));
    assert.equal(await value('MotionKeys'), String(key.offset));
  }
  await set('MotionLayer', 'L002');
  await click(control('MotionMark8'));
  assert.equal((await snapshot()).frame, 24);
  await set('MotionOpacity', 90);
  await click(control('MotionApply'));
  await seek(24);
  near((await snapshot()).poses[0].opacity, .90);
  await click(control('Undo'));
  await seek(24);
  near((await snapshot()).poses[0].opacity, .55);
  await set('MotionKeys', 12);
  await click(control('MotionLocate'));
  assert.equal((await snapshot()).frame, 28);
  await click(control('MotionRemove'));
  const hasKey = () => evaluate('Boolean(' + el('filmCutMotionMark12') + ')');
  assert.equal(await hasKey(), false);
  await click(control('Undo'));
  assert.equal(await hasKey(), true);
  await click(control('Redo'));
  assert.equal(await hasKey(), false);
  await click(control('Undo'));
  for (const row of transitions) {
    await set('TransitionClip', row.clipId);
    await set('TransitionKind', row.kind);
    await set('TransitionDuration', row.durationFrames);
    assert.equal(await value('TransitionTail'), row.tail);
    await click(control('TransitionApply'));
    await click(control('TransitionLocate'));
    assert.equal((await snapshot()).frame, row.kind === 'dissolve' ? 20 : 28);
  }
  await click(control('TransitionRemove'));
  await seek(30);
  assert.equal((await snapshot()).transition, '');
  await click(control('Undo'));
  await seek(30);
  assert.equal((await snapshot()).transition, 'wipe');
  // This MP4 only lasts 0.4 s. Its two remaining source positions fit
  // after the trim, but extending it for the whole five-frame wipe would not.
  await set('TransitionDuration', 2);
  await set('TransitionTail', 'continue');
  await click(control('TransitionApply'));
  evidence.continued = [];
  for (const frame of [28,29]) {
    await seek(frame);
    await wait(async () => (await snapshot()).outgoing?.video?.ready, 'continued MP4 at ' + frame);
    const hit = await snapshot();
    assert.equal(hit.transition, 'wipe');
    near(Number(hit.progress), (frame-27)/3);
    const video = hit.outgoing.video;
    assert.ok(video.paused && video.muted);
    near(video.time, (frame-20)/24);
    evidence.continued.push({ frame, ...video });
  }
  await click(control('Undo'));
  assert.equal(await value('TransitionTail'), 'hold');
  assert.equal(await value('TransitionDuration'), '5');
  assert.equal(await source(), original);
  report.checks.push('A key outside the layer and a dissolve longer than its incoming shot blocked playback and review. Cancel, locate, remove, undo and redo kept the source intact.');

  async function inspect(frame, guides = false) {
    await wait(async () => {
      const hit = await snapshot();
      return hit.frame === frame && (frame < 20 || frame >= 28 || hit.base?.ready)
        && (frame < 19 || frame >= 27 || hit.overlay?.ready)
        && (frame < 20 || frame >= 27 || hit.outgoing?.still)
        && (frame < 28 || frame >= 33 || hit.outgoing?.video?.ready);
    }, 'decoded pictures at ' + frame);
    const hit = await snapshot();
    checkFrame(hit, prior.layers, guides);
    for (const [video, sourceFrame] of [[hit.base,frame-20],[hit.overlay,frame-18],[hit.outgoing?.video,7]]) {
      if (!video) continue;
      assert.ok(video.muted && video.paused);
      near(video.time, sourceFrame/24);
    }
    return hit;
  }
  await set('MotionKeys', 8);
  await set('TransitionClip', 'V001');
  await seek(23);
  await click('#filmPlayGuides');
  evidence.seeks = [];
  for (const frame of [15,16,19,20,22,23,24,25,26,27,28,30,32,33,31,23]) {
    await seek(frame);
    evidence.seeks.push(await inspect(frame, true));
  }
  await scroll('filmPlayBar');
  await captureBlueSources('motion-guides.png');
  await click('#filmPlayGuides');
  report.checks.push('Forward and reverse seeks matched the smooth title, held step, linear inset and static layers. Guides followed the measured bounds. The wipe held the outgoing MP4 at 7/24 seconds through frame 32.');
  report.checks.push('A temporary two-frame wipe continued the outgoing MP4 at 8/24 and 9/24 seconds. Undo restored the five-frame hold.');

  for (const narrow of [false,true]) {
    if (narrow) await call('Emulation.setDeviceMetricsOverride', { width:390, height:844, mobile:true, deviceScaleFactor:1 });
    for (const lang of ['en','ja','zh-CN']) {
      await locale(lang);
      await scroll('filmPlayBar');
      const layout = await evaluate('(() => { const b=' + el('filmEpisodeBody') + ', p=' + el('filmCutMotionPanel')
        + ';return { width:innerWidth, body:b.clientWidth, content:b.scrollWidth, panel:p.clientWidth, scroll:p.scrollWidth, '
        + 'title:' + el('filmCutMotionOpen') + '.textContent, transition:' + el('filmCutTransitionApply') + '.textContent }; })()');
      assert.ok(layout.panel && layout.scroll <= layout.panel && layout.content <= layout.body, JSON.stringify(layout));
      assert.equal(await value('MotionKeys'), '8');
      assert.equal(await value('MotionEasing'), 'smooth');
      layout.indicator = (await inspect(23)).indicator;
      if (narrow) {
        assert.equal(layout.width, 390);
        report.narrow[lang] = layout;
      }
      const suffix = lang + (narrow ? '-390' : '') + '.png';
      await capture('motion-' + suffix);
      await scroll('filmCutMotionPanel');
      await capture('motion-editor-' + suffix);
      if (narrow) {
        await scroll('filmCutTransitionClip');
        await capture('motion-transition-' + suffix);
      }
    }
  }
  await call('Emulation.clearDeviceMetricsOverride');
  for (const field of ['title','transition','indicator']) assert.equal(new Set(Object.values(report.narrow).map(row => row[field])).size, 3);
  report.checks.push('English, Japanese and Chinese preserved the selected key and the half dissolve. The panel and dialog fit at desktop width and 390 px.');

  await click('#filmPlayEdit');
  await dispatch('#filmCutAssetId', '', 'change');
  const pixels = evidence.pixels = {};
  for (const frame of [19,20,23,26,27,30]) {
    await seek(frame);
    await scroll('filmPlayBar');
    await wait(() => evaluate("Array.from(document.querySelectorAll('#filmPlayCanvas img')).every(img => img.naturalWidth > 0)"), 'decoded still');
    pixels[frame] = await pixelsAtMonitor();
    if (frame === 23 || frame === 30) await capture('motion-contrast-' + frame + '.png');
  }
  const blue = pixels[19][0][2];
  assert.ok(blue > 80);
  for (const frame of [20,23,26,27]) {
    assert.ok(Math.abs(pixels[frame][0][2] - blue*(27-frame)/8) <= 2, JSON.stringify(pixels));
  }
  assert.deepEqual(pixels[30], [pixels[19][0],pixels[27][0]]);
  await click(control('Undo'));
  await set('TransitionClip', 'V003');
  await seek(30);
  await inspect(30);
  await scroll('filmPlayBar');
  await captureBlueSources('motion-wipe.png');
  report.checks.push('With a temporary blank middle shot, screenshot pixels verified the 1/8, 1/2 and 7/8 dissolves and opposite halves of the wipe. Undo restored the video before saving.');

  // Drag Chrome's range input through the blend. Release before the music
  // and check the Web Audio schedule against the continuing picture clock.
  await seek(0);
  await play();
  await wait(async () => (await snapshot()).frame >= 3, 'advancing playhead');
  await pause();
  const held = await snapshot();
  await delay(160);
  assert.equal((await snapshot()).frame, held.frame);
  const range = await evaluate('(() => {const s=' + el('filmPlaySeek')
    + ';const r=s.getBoundingClientRect();return {x:r.x+8, y:r.y+r.height/2, step:(r.width-16)/Number(s.max)};})()');
  const mouse = (type, frame, buttons) => call('Input.dispatchMouseEvent', {
    type, x:range.x + range.step * frame, y:range.y, button:'left', buttons, clickCount:type === 'mouseMoved' ? 0 : 1,
  });
  await play();
  await mouse('mousePressed', 20, 1);
  await mouse('mouseMoved', 23, 1);
  await playback('seeking');
  evidence.drag = await inspect(23);
  await mouse('mouseMoved', 12, 1);
  assert.equal((await snapshot()).frame, 12);
  const first = await probe('transitions.length'), n = await probe('events.length');
  await mouse('mouseReleased', 12, 0);
  await playback('playing');
  await playback('ended');
  assert.equal((await snapshot()).frame, 67);
  const frames = await probe('transitions.slice(' + first + ').filter(row => row.state === "playing")');
  assert.deepEqual([...new Set(frames.map(row => row.clipId))], ['V002','V001','V003']);
  assert.deepEqual([...new Set(frames.map(row => row.transition).filter(Boolean))], ['dissolve','wipe']);
  evidence.frames = frames.filter(row => row.frame >= 15 && row.frame <= 34);
  for (const hit of frames) {
    checkFrame(hit, prior.layers);
    if (hit.transition === 'wipe') assert.ok(hit.outgoing.video.paused && hit.outgoing.video.muted);
  }
  for (const [a,b] of [[16,20],[20,27],[28,30]]) {
    assert.ok(frames.some(row => row.frame >= a && row.frame < b && row.peak > .005), 'PCM in ' + a + '–' + b);
  }
  const sounds = evidence.starts = await probe('events.slice(' + n + ').filter(e => e.type === "start")');
  assert.equal(sounds.length, 3);
  sounds.sort((a,b) => a.args[0] - b.args[0]);
  [[0,1],[4,0],[6,1]].forEach(([delay, offset], i) => {
    near(sounds[i].args[0] - sounds[0].args[0], delay / 24);
    near(sounds[i].args[1], offset / 24);
    near(sounds[i].args[2], 8 / 24);
  });
  assert.equal(await evaluate(el('filmPlayWarning') + '.hidden'), true);
  report.checks.push('Pause held and dragging stopped at frame 23. Releasing at 12 animated the overlays across both transitions through frame 67. Three audio sources started once apiece at their original offsets, with PCM in all three shots.');

  assert.equal(await source(), original);
  await click('#filmEpisodeCheck');
  await click('#filmEpisodeApply');
  await wait(() => evaluate('!' + el('filmEpisodeDialog') + '.open'), 'reviewed C006 draft');
  const draft = await source();
  const next = { ...prior, id:'C006', parentId:'C005', keyframes, transitions };
  assert.deepEqual(JSON.parse(draft), { ...initial, cuts:[...initial.cuts,next] });
  assert.deepEqual(await authors(), before);
  await click('#docSaveBtn');
  await savedIdle();
  assert.equal(await read(record.sourcePath), draft);
  await leaveEditor();
  const saved = await authors();
  assert.deepEqual(Object.keys(saved).filter(f => saved[f] !== before[f]), [record.sourcePath]);
  await open(draft);
  await click(control('MotionOpen'));
  await seek(23);
  await inspect(23);
  await call('Browser.setDownloadBehavior', { behavior:'allow', downloadPath:output });
  await click('#filmEpisodeCutExport');
  const file = 'EP01-C006-timeline.json';
  await wait(async () => (await fs.readdir(output)).includes(file), file);
  const data = await fs.readFile(path.join(output,file)), timeline = JSON.parse(data);
  assert.equal(timeline.schemaVersion, 5);
  assert.deepEqual(timeline.cut, next);
  assert.deepEqual(timeline.episode.cues, initial.cues);
  assert.equal(timeline.timing.totalFrames, 68);
  assert.deepEqual(timeline.motionProjection, { keyframeOrigin:'layer-start', easing:'to-key', smooth:'smoothstep',
    transitionOrigin:'incoming-start', progress:'(index+1)/(durationFrames+1)', audio:'unchanged',
    keyframes:keyframes.map((key,i) => ({ ...key, frame:[24,28,25][i] })), transitions:incoming });
  evidence.download = { file, sha256:hash(data), fingerprint:timeline.fingerprint, projection:timeline.motionProjection };
  for (const cut of [...initial.cuts,next]) {
    await version(cut.id);
    await seek(23);
    const hit = await snapshot();
    assert.equal(hit.audioCount, cut.audioTracks ? 3 : 1);
    assert.equal(hit.clipId, 'V001');
    await locked(['filmCutTransitionKind','filmCutTransitionApply','filmCutTransitionRemove','filmEpisodeCheck','filmEpisodeApply']);
    if (cut.layers) {
      await locked(['filmCutMotionFrame','filmCutMotionApply','filmCutMotionRemove']);
      if (cut.keyframes) await inspect(23);
      else {
        assert.equal(hit.transition, '');
        assert.equal(hit.outgoing, null);
        near(hit.poses[0].x, 0);
        near(hit.poses[1].x, .47);
      }
    } else assert.equal(await evaluate(el('filmPlayCanvas') + ' === null'), true);
  }
  await click('#filmEpisodeCancel');
  await leaveEditor();
  report.checks.push('One guarded Save appended C006 without altering C001–C005. All six cuts reopened read-only. The v5 timeline retained 68 frames, original clips, cues, layers, mix and absolute motion timing.');

  const service = "(await import('/web/modules/app-doc-service.js')).requestLeselangControl";
  const catalog = await evaluate(service + "({action:'catalog',scope:'film-motion'})");
  async function query(name, extra = '') {
    const args = 'episode_object_id: id, cut_id: "C006"' + extra + (name.endsWith('.page') ? ', offset: 0' : '');
    const input = { action:'run', scope:'film-motion', expectedWorldId:catalog.world.id, expectedRevision:catalog.world.revision,
      source:'fn main(id: string) = studio.film.' + name + '(' + args + ')', arguments:{ id:record.id } };
    const result = await evaluate(service + '(' + JSON.stringify(input) + ')');
    assert.equal(result.status, 'verified');
    assert.deepEqual(result.proposals, []);
    const rows = result.report.result.value;
    return Array.isArray(rows) ? rows.map(JSON.parse) : JSON.parse(rows);
  }
  const identity = { cutId:'C006', sourceRevision:hash(draft) };
  const lese = evidence.lese = { keys:await query('keyframes.page'), transitions:await query('transitions.page') };
  assert.deepEqual(lese.keys, keyframes.map(row => ({ ...row, ...identity })));
  assert.deepEqual(lese.transitions, transitions.map(row => ({ ...row, ...identity })));
  for (const [frame,index] of [[23,0],[30,1]]) {
    const location = ', frame: ' + frame;
    const hit = await query('cut.frame', location);
    const poses = await query('poses.page', location);
    const { fromClipId, sourceFrame } = incoming[index];
    assert.deepEqual(hit.transition, { ...transitions[index], fromClipId, sourceFrame, progress:.5 });
    assert.equal(hit.sourceRevision, identity.sourceRevision);
    assert.equal(hit.audioCount, frame === 23 ? 3 : 0);
    const active = prior.layers.filter(row => row.startFrame <= frame && frame < row.endFrame);
    assert.deepEqual(poses, active.map(row => ({ ...identity, frame, ...expectedPose(row,frame) })));
    lese[frame] = { hit, poses };
  }
  assert.deepEqual(await authors(), saved);
  const archive = await exportWorkspace({ ...browser, output, report, wait });
  const parent = path.join(temporary, 'relocated');
  await fs.mkdir(parent);
  const { stdout } = await promisify(execFile)(binary, ['import', archive, parent]);
  const restored = await fingerprint(JSON.parse(stdout).root);
  for (const [name, digest] of Object.entries(saved)) assert.equal(restored[name], digest, name);
  assert.deepEqual(report.saves.map(s => [s.status, s.guarded, s.forced]), [[200,true,false]]);
  report.author = saved;
  report.checks.push('The native Lese worker agreed on all keys, both transitions, poses and source revision. Restoring the ZIP verified all ' + Object.keys(saved).length + ' author files by hash.');
}
