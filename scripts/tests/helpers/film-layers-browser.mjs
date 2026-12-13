// Work on a separately restored C004 and drive the episode editor. Observe
// decoded media, layer geometry, real pointer events and the Web Audio clock.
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

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < .005, actual + ' differs from ' + expected);
const el = id => 'document.getElementById(' + JSON.stringify(id) + ')';
const layer = key => '#filmCutLayer' + key;
const service = "(await import('/web/modules/app-doc-service.js')).requestLeselangControl";

// Read CSS layout against the actual canvas rather than comparing inline styles.
function composite() {
  const canvas = document.querySelector('#filmPlayMonitor > #filmPlayCanvas');
  const box = canvas.getBoundingClientRect();
  const movie = video => video && { muted:video.muted, paused:video.paused, time:video.currentTime,
    ready:video.readyState >= 2 && !video.seeking, width:video.videoWidth };
  const base = canvas.querySelector('#filmPlayBase');
  const layers = Array.from(canvas.querySelectorAll('.film-layer'), node => {
    const rect = node.getBoundingClientRect(), style = getComputedStyle(node);
    const media = node.querySelector('video, img'), label = node.querySelector('span');
    const type = label && getComputedStyle(label);
    return { id:node.dataset.layerId, kind:node.dataset.kind, text:node.textContent, opacity:Number(style.opacity),
      x:(rect.x - box.x) / box.width, y:(rect.y - box.y) / box.height, width:rect.width / box.width, height:rect.height / box.height,
      fit:media && getComputedStyle(media).objectFit, video:movie(node.querySelector('video')), image:node.querySelector('img')?.naturalWidth,
      fontSize:type && parseFloat(type.fontSize) / box.width, color:type && type.color, backdrop:type && type.backgroundColor,
      visible:node.checkVisibility(), aboveBase:Boolean(base.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) };
  });
  return { width:box.width, height:box.height, base:movie(base.querySelector('video')), layers };
}

export async function exerciseFilmLayers({ browser, report, record, read, original, output, temporary, binary,
  open, savedIdle, leaveEditor, dispatch, seek, play, pause, playback, version, probe, locale }) {
  const { call, capture, click, evaluate, authors } = browser;
  const set = (key, value) => dispatch(layer(key), value, ['Fit','List','Asset'].includes(key) ? 'change' : 'input');
  const value = key => evaluate(el('filmCutLayer' + key) + '.value');
  const source = () => evaluate(el('docSourceEditor') + '.value');
  const snapshot = () => probe('snapshot()');
  const initial = JSON.parse(original), prior = initial.cuts.at(-1);
  const before = await authors();
  const evidence = report.layers = {};
  const caption = { id:'L001', kind:'caption', startFrame:18, endFrame:30, x:5, y:74, width:90, height:21,
    opacity:100, text:'Gate <A>\nAll aboard!', fontSize:94, color:'#ffffff', backdrop:true };
  const text = { id:'L002', kind:'text', startFrame:16, endFrame:32, x:0, y:6, width:100, height:16,
    opacity:95, text:'LAST TRAIN', fontSize:106, color:'#ffda90', backdrop:true };
  const image = { id:'L003', kind:'image', startFrame:18, endFrame:28, x:9, y:30, width:44, height:42,
    opacity:80, fit:'cover', sourceIn:0, assetId:prior.clips[0].assetId, assetRevision:prior.clips[0].assetRevision };
  const video = { id:'L004', kind:'video', startFrame:19, endFrame:27, x:47, y:32, width:45, height:40,
    opacity:85, fit:'contain', sourceIn:1, assetId:prior.clips[1].assetId, assetRevision:prior.clips[1].assetRevision };
  const stack = [text, video, image, caption];
  const active = frame => stack.filter(item => frame >= item.startFrame && frame < item.endFrame).map(item => item.id);

  async function add(item) {
    await seek(item.startFrame);
    await click(layer('Add' + item.kind[0].toUpperCase() + item.kind.slice(1)));
    assert.equal(await value('Start'), String(item.startFrame));
    await set('End', item.endFrame);
    if (item.text) {
      await set('Text', item.text);
      await set('FontSize', item.fontSize);
      await set('Color', item.color);
      if (await evaluate(el('filmCutLayerBackdrop') + '.checked') !== item.backdrop) await click(layer('Backdrop'));
    } else {
      assert.equal(await value('Asset'), item.assetId);
      if (item.kind === 'video') await set('SourceIn', item.sourceIn);
      await set('Fit', item.fit);
    }
    for (const key of ['Width','Height','X','Y','Opacity']) await set(key, item[key.toLowerCase()]);
    await click(layer('Apply'));
    assert.equal(await value('List'), item.id);
  }

  await open();
  await click(layer('Open'));
  await add(caption);
  await click(layer('AddCaption'));
  await set('Text', 'Next stop');
  await set('Start', 29);
  await set('End', 32);
  for (const id of ['filmCutLayerApply','filmCutUndo','filmCutVersion','filmPlayToggle','filmEpisodeApply','filmEpisodeCheck','filmEpisodeCutExport']) {
    assert.equal(await evaluate(el(id) + '.disabled'), true, id);
  }
  evidence.overlap = await evaluate(el('filmCutLayerHint') + '.textContent');
  assert.ok(evidence.overlap);
  await set('Start', 30);
  assert.equal(await evaluate(el('filmCutLayerApply') + '.disabled'), false);
  await click(layer('Cancel'));
  await add(text);
  await add(image);
  await add(video);
  await click(layer('ClipL003'));
  await click(layer('Front'));
  await click('#filmCutUndo');
  await seek(23);
  assert.deepEqual((await snapshot()).layers, ['L002','L003','L004','L001']);
  await click('#filmCutRedo');
  await seek(23);
  assert.deepEqual((await snapshot()).layers, active(23));
  await set('List', video.id);
  await click(layer('Remove'));
  assert.equal(await evaluate(el('filmCutLayerClipL004') + ' === null'), true);
  await click('#filmCutUndo');
  await click(layer('ClipL004'));
  await click(layer('Locate'));
  await playback('paused');
  assert.equal((await snapshot()).frame, 19);
  assert.equal(await source(), original);
  report.checks.push('Overlapping subtitles blocked review and playback. An adjacent subtitle was allowed, then cancelled. Moving the image forward, undo, redo, removal and restoration left the source untouched.');

  const readComposite = () => evaluate('(' + composite.toString() + ')()');
  async function checkComposite() {
    await wait(async () => {
      const { base, layers } = await readComposite();
      return base?.ready && layers.find(row => row.id === video.id)?.video?.ready && layers.find(row => row.id === image.id)?.image;
    }, 'decoded base and visual layers');
    const result = await readComposite();
    near(result.width / result.height, 1080 / 1920);
    assert.deepEqual(result.layers.map(row => row.id), active(23));
    result.layers.forEach((row, index) => {
      const expected = stack[index];
      assert.ok(row.visible && row.aboveBase);
      assert.equal(row.kind, expected.kind);
      for (const field of ['x','y','width','height','opacity']) near(row[field], expected[field] / 100);
      if (expected.text) {
        assert.equal(row.text, expected.text);
        near(row.fontSize, expected.fontSize / 1080);
        assert.equal(row.color, expected === caption ? 'rgb(255, 255, 255)' : 'rgb(255, 218, 144)');
        assert.notEqual(row.backdrop, 'rgba(0, 0, 0, 0)');
      } else assert.equal(row.fit, expected.fit);
    });
    for (const [movie, offset] of [[result.base, 3], [result.layers[1].video, 5]]) {
      assert.ok(movie.muted && movie.paused && movie.width > 0);
      near(movie.time, offset / 24);
    }
    return result;
  }
  // Retain a reference for a single cut to detect decoder replacement.
  const overlay = "document.querySelector('#filmPlayCanvas .film-layer video')";
  for (const frame of [15,16,18,19,20,26,27,28,30,32,23]) {
    await seek(frame);
    const hit = await snapshot();
    assert.deepEqual(hit.layers, active(frame), 'DOM order at frame ' + frame);
    assert.equal(hit.layerCount, active(frame).length);
    if (frame === 19) await evaluate('void (window.playbackProbe.video = ' + overlay + ')');
    if (frame === 20) assert.equal(await evaluate('window.playbackProbe.video === ' + overlay), true);
    if (frame === 27) {
      assert.equal(await probe('video.paused && !window.playbackProbe.video.hasAttribute("src")'), true);
      await evaluate('delete window.playbackProbe.video');
    }
  }
  evidence.at23 = await checkComposite();
  report.checks.push('Frame 23 showed literal two-line subtitles over text, a still and a second muted MP4. CSS positions, sizes and opacity matched the canvas. The videos paused at 3/24 and 5/24 seconds. Each layer disappeared at its exclusive end.');

  await click(layer('ClipL001'));
  const scrollTo = id => evaluate(el(id) + '.scrollIntoView({block:"start",behavior:"instant"})');
  for (const narrow of [false,true]) {
    if (narrow) await call('Emulation.setDeviceMetricsOverride', { width:390, height:844, mobile:true, deviceScaleFactor:1 });
    for (const lang of ['en','ja','zh-CN']) {
      await locale(lang);
      await scrollTo('filmPlayBar');
      const layout = await evaluate('(() => {const b=' + el('filmEpisodeBody') + ';return {width:innerWidth, body:b.clientWidth, scroll:b.scrollWidth, add:' + el('filmCutLayerAddCaption') + '.textContent};})()');
      assert.ok(layout.scroll <= layout.body, JSON.stringify(layout));
      assert.equal(await value('List'), caption.id);
      assert.equal(await value('Text'), caption.text);
      await checkComposite();
      if (narrow) {
        assert.equal(layout.width, 390);
        report.narrow[lang] = layout;
      }
      await capture('layers-' + lang + (narrow ? '-390' : '') + '.png');
      if (!narrow && lang === 'zh-CN') {
        const pressed = () => evaluate(el('filmPlayGuides') + '.getAttribute("aria-pressed")');
        const guides = () => evaluate("Array.from(document.querySelectorAll('#filmPlayCanvas .film-layer-guide'))"
          + ".filter(node => node.checkVisibility({visibilityProperty:true,opacityProperty:true})).map(node => node.dataset.layerId)");
        assert.equal((await snapshot()).frame, 23);
        assert.equal(await pressed(), 'false');
        await click('#filmPlayGuides');
        assert.equal(await pressed(), 'true');
        evidence.guides = await guides();
        assert.deepEqual(evidence.guides, active(23));
        await capture('layers-guides.png');
        await click('#filmPlayGuides');
        assert.equal(await pressed(), 'false');
        assert.deepEqual(await guides(), []);
      }
      if (lang === (narrow ? 'zh-CN' : 'en')) {
        await scrollTo('filmCutLayerPanel');
        await capture('layers-editor-' + lang + (narrow ? '-390' : '') + '.png');
      }
    }
  }
  await call('Emulation.clearDeviceMetricsOverride');
  assert.equal(new Set(Object.values(report.narrow).map(row => row.add)).size, 3);
  report.checks.push('The selected subtitle, literal line break and canvas composition survived language switches on desktop and at 390 px. The dialog body fit in all six layouts.');

  // Both fixture pictures are solid light blue. Temporarily choose a blank
  // base in the editor to show their bounds, then restore the base via Undo.
  await click('#filmPlayEdit');
  await dispatch('#filmCutAssetId', '', 'change');
  await seek(23);
  await wait(() => evaluate(overlay + "?.readyState >= 2 && document.querySelector('#filmPlayCanvas img')?.naturalWidth > 0"), 'isolated overlays');
  assert.deepEqual((await snapshot()).layers, active(23));
  assert.equal(await evaluate(el('filmPlayBase') + '.querySelector("video,img")'), null);
  await scrollTo('filmPlayBar');
  await capture('layers-placeholder.png');
  await click('#filmCutUndo');
  await seek(23);
  await checkComposite();
  report.checks.push('The overlay decoder survived the base cut and was released at frame 27. Temporarily replacing the blue base with a placeholder showed both picture overlays. Undo restored the original MP4.');

  // Drag Chrome's native range input. Stop over the overlap to inspect both
  // decoders before dragging back and releasing ahead of all three sounds.
  await seek(0);
  await play();
  await wait(async () => (await snapshot()).frame >= 3, 'playing before pause');
  await pause();
  const stopped = await snapshot();
  await delay(180);
  assert.equal((await snapshot()).frame, stopped.frame);
  await scrollTo('filmPlayBar');
  const range = await evaluate('(() => {const s=' + el('filmPlaySeek')
    + ';const r=s.getBoundingClientRect();return {x:r.x+8, y:r.y+r.height/2, step:(r.width-16)/Number(s.max)};})()');
  const mouse = (type, frame, buttons) => call('Input.dispatchMouseEvent', {
    type, x:range.x + range.step * frame, y:range.y, button:'left', buttons, clickCount:type === 'mouseMoved' ? 0 : 1,
  });
  await play();
  await mouse('mousePressed', 17, 1);
  await mouse('mouseMoved', 23, 1);
  await playback('seeking');
  evidence.drag = await snapshot();
  assert.equal(evidence.drag.frame, 23);
  await checkComposite();
  await mouse('mouseMoved', 12, 1);
  assert.equal((await snapshot()).frame, 12);
  const first = await probe('transitions.length'), n = await probe('events.length');
  await mouse('mouseReleased', 12, 0);
  await playback('playing');
  await playback('ended');
  const frames = await probe('transitions.slice(' + first + ').filter(row => row.state === "playing")');
  assert.deepEqual([...new Set(frames.map(row => row.clipId))], ['V002','V001','V003']);
  evidence.frames = frames.filter(row => row.frame >= 14 && row.frame <= 34);
  for (const { frame, layers, layerCount, audioCount } of frames) {
    assert.deepEqual(layers, active(frame), 'playing DOM at frame ' + frame);
    assert.equal(layerCount, layers.length);
    assert.equal(audioCount, [[16,24],[20,28],[22,30]].filter(([a,b]) => frame >= a && frame < b).length);
  }
  for (const [a,b] of [[16,20],[20,28],[28,30]]) {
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
  report.checks.push('Pause held. Dragging during playback stopped both videos at frame 23. Releasing at 12 resumed across both picture cuts. The music, shot cue and ambience each started once with PCM on all three shots.');

  assert.equal(await source(), original);
  await click('#filmEpisodeCheck');
  await click('#filmEpisodeApply');
  await wait(() => evaluate('!' + el('filmEpisodeDialog') + '.open'), 'reviewed C005 draft');
  const draft = await source();
  const next = { ...prior, id:'C005', parentId:'C004', layers:stack };
  assert.deepEqual(JSON.parse(draft), { ...initial, cuts:[...initial.cuts,next] });
  assert.deepEqual(await authors(), before);
  await click('#docSaveBtn');
  await savedIdle();
  assert.equal(await read(record.sourcePath), draft);
  assert.deepEqual(report.saves.map(s => [s.status, s.guarded, s.forced]), [[200,true,false]]);
  await leaveEditor();
  const saved = await authors();
  assert.deepEqual(Object.keys(saved).filter(f => saved[f] !== before[f]), [record.sourcePath]);
  await open(draft);
  await click(layer('Open'));
  await seek(23);
  await checkComposite();
  await call('Browser.setDownloadBehavior', { behavior:'allow', downloadPath:output });
  await click('#filmEpisodeCutExport');
  const file = 'EP01-C005-timeline.json';
  await wait(async () => (await fs.readdir(output)).includes(file), file);
  const data = await fs.readFile(path.join(output,file)), timeline = JSON.parse(data);
  assert.equal(timeline.schemaVersion, 4);
  assert.deepEqual(timeline.cut, next);
  assert.deepEqual(timeline.episode.cues, initial.cues);
  assert.deepEqual(timeline.layerProjection, { origin:'sequence-start', coordinates:'top-left-percent', stack:'back-to-front',
    fontUnit:'canvas-pixel', width:1080, height:1920, videoAudio:'muted',
    clips:stack.map(row => ({ ...row, durationFrames:row.endFrame-row.startFrame, ...(row.kind === 'video' && { playedSourceOut:9 }) })) });
  for (const row of [image,video]) assert.equal(timeline.references.find(ref => ref.id === row.assetId).revision, row.assetRevision);
  evidence.download = { file, sha256:hash(data), fingerprint:timeline.fingerprint, projection:timeline.layerProjection };
  for (const cut of [...initial.cuts,next]) {
    await version(cut.id);
    await seek(23);
    const hit = await snapshot();
    assert.equal(hit.audioCount, cut.audioTracks ? 3 : 1);
    if (cut.layers) await checkComposite();
    else assert.equal(await evaluate(el('filmPlayCanvas') + ' === null'), true);
    for (const id of ['filmCutLayerAddCaption','filmCutLayerApply','filmCutLayerRemove','filmEpisodeApply','filmEpisodeCheck']) {
      assert.equal(await evaluate(el(id) + '.disabled'), true, id);
    }
  }
  await click('#filmEpisodeCancel');
  await leaveEditor();
  report.checks.push('One guarded Save appended C005 and left C001–C004 intact. All five saved cuts reopened read-only. The schema 4 export preserved the stack, trimmed video range, mute rule and asset revisions.');

  const catalog = await evaluate(service + "({action:'catalog',scope:'film'})");
  async function query(operation) {
    const input = { action:'run', scope:'film', expectedWorldId:catalog.world.id, expectedRevision:catalog.world.revision,
      source:'fn main(id: string) = studio.film.' + operation, arguments:{ id:record.id } };
    const result = await evaluate(service + '(' + JSON.stringify(input) + ')');
    assert.equal(result.status, 'verified');
    assert.deepEqual(result.proposals, []);
    return result.report.result.value;
  }
  const args = 'episode_object_id: id, cut_id: "C005", ';
  evidence.lese = (await query('layers.page(' + args + 'offset: 0)')).map(JSON.parse);
  assert.deepEqual(evidence.lese, timeline.layerProjection.clips.map((item,index) => ({ ...item, index, cutId:'C005', sourceRevision:hash(draft) })));
  evidence.frame = JSON.parse(await query('cut.frame(' + args + 'frame: 23)'));
  assert.deepEqual(evidence.frame.layerIds, active(23));
  assert.equal(evidence.frame.layerCount, 4);
  assert.equal(evidence.frame.audioCount, 3);
  assert.equal(evidence.frame.sourceRevision, hash(draft));
  assert.deepEqual(await authors(), saved);
  const archive = await exportWorkspace({ ...browser, output, report, wait });
  const parent = path.join(temporary, 'relocated');
  await fs.mkdir(parent);
  const { stdout } = await promisify(execFile)(binary, ['import', archive, parent]);
  const restored = await fingerprint(JSON.parse(stdout).root);
  for (const [name, digest] of Object.entries(saved)) assert.equal(restored[name], digest, name);
  report.author = saved;
  report.checks.push('The native Lese worker agreed on layer order, media, content, source revision and active layers at frame 23. Archive restoration preserved all ' + Object.keys(saved).length + ' author files by hash.');
}
