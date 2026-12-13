// The same registered tone is the shot cue and both independent recordings.
// Observe real Web Audio starts to distinguish simultaneous uses from duplicate
// starts when the picture crosses a clip boundary.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { transactionHash as hash } from '../../lib/world-transaction-state.mjs';
import { wait } from './world-build-browser.mjs';
import { exportWorkspace } from './second-chance-export.mjs';
import { fingerprint } from './world-behavior-create-fixture.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < .005, actual + ' differs from ' + expected);
const el = id => 'document.getElementById(' + JSON.stringify(id) + ')';
const control = key => '#filmCutAudio' + key;
const service = "(await import('/web/modules/app-doc-service.js')).requestLeselangControl";

export async function exerciseAudioTracks({ browser, report, record, read, original, output, temporary, binary,
  open, savedIdle, leaveEditor, dispatch, seek, play, playback, version, probe, locale }) {
  const { call, capture, click, evaluate, authors, ready } = browser;
  const set = (key, value) => dispatch(control(key), value, key === 'Kind' ? 'change' : 'input');
  const value = key => evaluate(el('filmCutAudio' + key) + '.value');
  const source = () => evaluate(el('docSourceEditor') + '.value');
  const initial = JSON.parse(original), prior = initial.cuts.at(-1);
  const before = await authors();
  const audio = report.tracks = { narrow: {} };

  // Derive the pointer displacement from the real lane geometry. Both clips
  // fit inside the picture, so the ruler ends at the picture's exclusive out.
  async function drag(id, frames) {
    const selector = control('Clip' + id);
    await ready(selector);
    const { x, y, step } = await evaluate('(() => {const tile=' + el('filmCutAudioClip' + id)
      + ';tile.scrollIntoView({block:"center",behavior:"instant"});const box=tile.getBoundingClientRect();'
      + 'return {x:box.x+box.width/2,y:box.y+box.height/2,step:tile.parentElement.getBoundingClientRect().width/'
      + '(Number(' + el('filmPlaySeek') + '.max)+1)};})()');
    const end = x + step * frames;
    const mouse = (type, at, buttons) => call('Input.dispatchMouseEvent', {
      type, x: at, y, button: 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1,
    });
    await mouse('mouseMoved', x, 0);
    await mouse('mousePressed', x, 1);
    await mouse('mouseMoved', end, 1);
    await mouse('mouseReleased', end, 0);
    assert.equal(await value('List'), id);
    assert.equal(await evaluate(el('filmCutAudioApply') + '.disabled'), false);
    for (const key of ['filmCutUndo','filmCutVersion','filmPlayToggle','filmEpisodeCheck']) {
      assert.equal(await evaluate(el(key) + '.disabled'), true, key);
    }
    assert.equal(await source(), original);
    return { id, frames, pixels: end - x, pendingStart: Number(await value('Start')) };
  }

  // Compare scheduling relative to the first actual channel start, independent
  // of device time, animation frequency or the browser's chosen sample rate.
  async function run(from, expected) {
    await seek(from);
    const first = await probe('transitions.length'), n = await probe('events.length');
    const envelopeCount = await probe('envelopes.length');
    await play();
    await playback('ended');
    const starts = await probe('events.slice(' + n + ').filter(e => e.type === "start")');
    const frames = await probe('transitions.slice(' + first + ').filter(t => t.state === "playing")');
    assert.equal(starts.length, expected.length);
    const order = (a,b) => a.args[0] - b.args[0] || a.args[1] - b.args[1];
    starts.sort(order);
    expected.forEach(([delay, offset, length], i) => {
      const { args } = starts[i];
      near(args[0] - starts[0].args[0], delay / 24);
      near(args[1], offset / 24);
      near(args[2], length / 24);
    });
    assert.ok(frames.some(row => row.peak > .005));
    const envelopes = await probe('envelopes.slice(' + envelopeCount + ')');
    return { from, starts, envelopes, frames: frames.filter(row => row.frame >= 14 && row.frame <= 32) };
  }

  await open();
  await click(control('Open'));
  await click(control('Add'));
  await set('Kind', 'music');
  await set('Start', 15);
  await set('In', 0);
  await set('Out', 0);
  for (const id of ['filmCutAudioApply','filmCutVersion','filmPlayToggle','filmEpisodeApply','filmEpisodeCheck','filmEpisodeCutExport']) {
    assert.equal(await evaluate(el(id) + '.disabled'), true, id);
  }
  await set('Out', 9);
  await set('Gain', 70);
  await set('FadeIn', 30);
  await set('FadeOut', 40);
  await click(control('Apply'));
  assert.equal(await value('List'), 'A001');
  audio.drag = await drag('A001', 1);
  assert.equal(audio.drag.pendingStart, 16);
  await set('In', 1);
  await click(control('Apply'));
  await click('#filmCutUndo');
  assert.deepEqual([await value('Start'), await value('In')], ['15','0']);
  await click('#filmCutRedo');
  assert.deepEqual([await value('Start'), await value('In')], ['16','1']);
  report.checks.push('An empty source range blocked applying, checking, switching versions and playback. A one-frame pointer drag stayed pending until Apply. Undo and redo preserved the move and trim.');

  await click(control('Add'));
  await set('Kind', 'ambient');
  await set('Start', 22);
  await set('In', 1);
  await set('Out', 9);
  await set('Gain', 40);
  await set('FadeIn', 0);
  await set('FadeOut', 0);
  await click(control('Apply'));
  audio.cancelledDrag = await drag('A002', -3);
  assert.equal(audio.cancelledDrag.pendingStart, 19);
  await click(control('Cancel'));
  assert.equal(await value('Start'), '22');
  await click(control('Remove'));
  assert.equal(await evaluate(el('filmCutAudioClipA002') + ' === null'), true);
  await click('#filmCutUndo');
  await click(control('ClipA002'));
  assert.equal(await value('Start'), '22');
  const center = () => evaluate(el('filmCutAudioClipA002') + '.scrollIntoView({block:"center",behavior:"instant"})');
  await locale('en');
  await center();
  await capture('tracks-en.png');
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
  for (const lang of ['en','ja','zh-CN']) {
    await locale(lang);
    await center();
    const layout = await evaluate('(() => { const b=' + el('filmEpisodeBody') + ';return {width:innerWidth,body:b.clientWidth,scroll:b.scrollWidth,add:' + el('filmCutAudioAdd') + '.textContent};})()');
    assert.equal(layout.width, 390);
    assert.ok(layout.scroll <= layout.body, JSON.stringify(layout));
    assert.equal(await value('List'), 'A002');
    audio.narrow[lang] = layout;
    await capture('tracks-' + lang + '-390.png');
  }
  assert.equal(new Set(Object.values(audio.narrow).map(v => v.add)).size, 3);
  await call('Emulation.clearDeviceMetricsOverride');
  await click(control('Locate'));
  await playback('paused');
  assert.equal((await probe('snapshot()')).frame, 22);
  await click('#filmPlayEdit');
  report.checks.push('Cancelled a three-frame drag, then removed and restored the ambient clip. The editor kept A002 selected in three languages at 390 px and located its first frame at 22.');

  await click(control('MuteMusic'));
  audio.muted = await run(12, [[0,0,8], [2,1,8]]);
  assert.ok(audio.muted.frames.some(f => f.frame >= 16 && f.frame < 19 && f.audioCount === 1));
  assert.ok(audio.muted.frames.filter(f => f.frame < 19).every(f => f.peak < .001));
  await click('#filmPlayEdit');
  await click('#filmCutUndo');
  await click('#filmCutClip0');
  await click('#filmCutDown');
  await seek(23);
  const reordered = audio.reordered = await probe('snapshot()');
  assert.deepEqual([reordered.clipId, reordered.audioCount], ['V002', 2]);
  await click('#filmPlayEdit');
  await click('#filmCutUndo');
  report.checks.push('Lane mute removed only music from the Web Audio schedule. Moving the picture moved the shot cue while both independent clips still overlapped at frame 23.');

  audio.full = await run(12, [[0,1,8], [4,0,8], [6,1,8]]);
  assert.ok(audio.full.frames.some(f => f.frame >= 16 && f.frame < 20 && f.peak > .005));
  assert.ok(audio.full.frames.some(f => f.frame >= 28 && f.frame < 30 && f.peak > .005));
  for (const { frame, audioCount } of audio.full.frames) {
    const expected = [[16,24],[20,28],[22,30]].filter(([a,b]) => frame >= a && frame < b).length;
    assert.equal(audioCount, expected, 'active clips at ' + frame);
  }
  // The music envelope begins at the trimmed recording offset 1/24 s.
  // Fades must start at zero there, then continue across the first cut.
  const music = audio.full.envelopes[0];
  assert.equal(music.length, 4);
  [[0,0], [.03,.7], [8 / 24 - .04,.7], [8 / 24,0]].forEach(([time, gain], i) => {
    near(music[i].time - audio.full.starts[0].args[0], time);
    near(music[i].value, gain);
  });
  await seek(23);
  assert.equal((await probe('snapshot()')).audioCount, 3);
  await wait(() => evaluate("document.querySelector('#filmPlayMonitor video')?.readyState >= 2"), 'frame 23 video');
  const labels = await evaluate(el('filmPlayCues') + '.textContent');
  for (const id of ['C01', 'A001', 'A002']) assert.ok(labels.includes(id));
  audio.markers = await evaluate("Array.from(document.querySelectorAll('#filmCutAudioLanes .cut-audio-region'),"
    + "lane => parseFloat(getComputedStyle(lane,'::after').left) / lane.clientWidth)");
  assert.equal(audio.markers.length, 4);
  for (const marker of audio.markers) near(marker, 23 / 68);
  await evaluate(el('filmPlayBar') + '.scrollIntoView({block:"start",behavior:"instant"})');
  await capture('tracks-overlap.png');
  report.checks.push('At frame 23 all four lane playheads aligned with the preview. The loaded video and labels identified both recordings and the shot cue.');
  audio.resume = await run(23, [[0,2,7], [0,3,5], [0,8,1]]);
  report.checks.push('Web Audio started three sources once each across frames 20 and 28. Seeking to frame 23 resumed the ambient clip, shot cue and music at offsets of 2, 3 and 8 source frames.');

  assert.equal(await source(), original);
  await click('#filmEpisodeCheck');
  await click('#filmEpisodeApply');
  await wait(() => evaluate('!' + el('filmEpisodeDialog') + '.open'), 'reviewed source draft');
  const draft = await source();
  const next = JSON.parse(draft).cuts.at(-1);
  const { audioTracks, ...picture } = next;
  assert.deepEqual(picture, { ...prior, id: 'C004', parentId: 'C003' });
  assert.deepEqual(JSON.parse(draft), { ...initial, cuts: [...initial.cuts, next] });
  assert.equal(audioTracks.length, 2);
  const expected = [
    { kind:'music', id:'A001', startFrame:16, gainPercent:70, fadeInMs:30, fadeOutMs:40 },
    { kind:'ambient', id:'A002', startFrame:22, gainPercent:40, fadeInMs:0, fadeOutMs:0 },
  ];
  for (const { kind, ...fields } of expected) {
    const lane = audioTracks.find(row => row.kind === kind);
    assert.equal(lane.muted, false);
    assert.equal(lane.clips.length, 1);
    const [clip] = lane.clips;
    assert.match(clip.assetRevision, /^sha256:[a-f0-9]{64}$/);
    assert.deepEqual(clip, { ...fields, assetRevision: clip.assetRevision, assetId: initial.cues[0].assetId,
      sourceIn: 1, sourceOut: 9, muted: false });
  }
  assert.deepEqual(await authors(), before);
  await click('#docSaveBtn');
  await savedIdle();
  assert.equal(await read(record.sourcePath), draft);
  assert.deepEqual(report.saves.map(s => [s.status, s.guarded, s.forced]), [[200, true, false]]);
  await leaveEditor();
  const saved = await authors();
  assert.deepEqual(Object.keys(saved).filter(f => saved[f] !== before[f]), [record.sourcePath]);
  await open(draft);
  await click(control('Open'));
  await click(control('ClipA001'));
  assert.equal(await value('Start'), '16');
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: output });
  await click('#filmEpisodeCutExport');
  const file = 'EP01-C004-timeline.json';
  await wait(async () => (await fs.readdir(output)).includes(file), file);
  const data = await fs.readFile(path.join(output, file)), timeline = JSON.parse(data);
  assert.equal(timeline.schemaVersion, 3);
  assert.deepEqual(timeline.cut, next);
  assert.deepEqual(timeline.episode.cues, initial.cues);
  for (const lane of audioTracks) for (const clip of lane.clips) {
    assert.equal(timeline.references.find(r => r.id === clip.assetId).revision, clip.assetRevision);
  }
  const projection = timeline.audioProjection;
  assert.equal(projection.origin, 'sequence-start');
  assert.equal(projection.fadeOrigin, 'trimmed-clip');
  assert.deepEqual(projection.clips.map(c => [c.id, c.durationFrames, c.playedSourceOut]), [['A001',8,9], ['A002',8,9]]);
  audio.download = { file, sha256: hash(data), fingerprint: timeline.fingerprint, audioTracks };
  for (const id of ['C001','C002','C003','C004']) {
    await version(id);
    await seek(23);
    assert.equal((await probe('snapshot()')).audioCount, id === 'C004' ? 3 : 1);
    if (id === 'C004') {
      for (const key of ['Add','Gain','Remove','MuteMusic']) assert.ok(await evaluate(el('filmCutAudio' + key) + '.disabled'), key);
    }
  }
  await click('#filmEpisodeCancel');
  await leaveEditor();
  report.checks.push('One guarded Save appended C004. All prior cuts, cue mix and source content survived. The schema 3 timeline matched the saved cut. Historical playback remained read-only.');

  const catalog = await evaluate(service + "({action:'catalog',scope:'film'})");
  async function page(operation) {
    const input = { action: 'run', scope: 'film', expectedWorldId: catalog.world.id, expectedRevision: catalog.world.revision,
      source: 'fn main(id: string) = studio.film.' + operation, arguments: { id: record.id } };
    const result = await evaluate(service + '(' + JSON.stringify(input) + ')');
    assert.equal(result.status, 'verified');
    assert.deepEqual(result.proposals, []);
    return result.report.result.value.map(JSON.parse);
  }
  const args = 'episode_object_id: id, cut_id: "C004", ';
  audio.lese = await page('audio.page(' + args + 'offset: 0)');
  assert.equal(audio.lese.length, 2);
  for (const clip of expected) {
    const savedClip = audio.lese.find(c => c.id === clip.id);
    assert.equal(savedClip.sourceRevision, hash(draft));
    assert.equal(savedClip.kind, clip.kind);
    assert.equal(savedClip.startFrame, clip.startFrame);
    assert.equal(savedClip.endFrame, clip.startFrame + 8);
  }
  audio.at23 = await page('cut.audio.page(' + args + 'frame: 23, offset: 0)');
  assert.equal(audio.at23.length, 3);
  near(audio.at23.find(c => c.audioClipId === 'A001').offsetSeconds, 8 / 24);
  near(audio.at23.find(c => c.audioClipId === 'A002').offsetSeconds, 2 / 24);
  assert.deepEqual(await authors(), saved);
  const archive = await exportWorkspace({ ...browser, output, report, wait });
  const parent = path.join(temporary, 'relocated');
  await fs.mkdir(parent);
  const { stdout } = await promisify(execFile)(binary, ['import', archive, parent]);
  const restored = await fingerprint(JSON.parse(stdout).root);
  for (const [name, digest] of Object.entries(saved)) assert.equal(restored[name], digest, name);
  report.author = saved;
  report.checks.push('The native Lese worker agreed on both clips, source revision and three-way overlap. Archive restoration preserved all ' + Object.keys(saved).length + ' author files by hash.');
}
