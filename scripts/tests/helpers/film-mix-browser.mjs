// Optional --mix continuation of the two-cut playback smoke. Keep the saved
// episode, exported timeline, real Web Audio and native VM on the same cue.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { transactionHash as hash } from '../../lib/world-transaction-state.mjs';
import { wait } from './world-build-browser.mjs';
import { exportWorkspace } from './second-chance-export.mjs';
import { fingerprint } from './world-behavior-create-fixture.mjs';

const defaults = { cueId: 'C01', gainPercent: 100, muted: false, fadeInMs: 0, fadeOutMs: 0 };
const mix = { ...defaults, gainPercent: 50, fadeInMs: 100, fadeOutMs: 150 };
const el = id => 'document.getElementById(' + JSON.stringify(id) + ')';
const near = (x, y) => assert.ok(Math.abs(x - y) < .005, x + ' differs from ' + y);

export async function exerciseFilmMix({ browser, report, record, read, original, output, temporary, binary,
  open, savedIdle, leaveEditor, dispatch, seek, play, playback, version, probe, locale }) {
  const { call, capture, click, evaluate, ready, authors, lese } = browser;
  const control = name => '#filmCutMix' + name;
  const set = (name, value) => dispatch(control(name), value, 'input');
  const fields = () => evaluate('(() => {const input = name => document.getElementById("filmCutMix" + name);'
    + 'return {cueId: input("Cue").value, gainPercent: +input("Gain").value, muted: input("Muted").checked,'
    + 'fadeInMs: +input("In").value, fadeOutMs: +input("Out").value};})()');
  const details = report.mix = { narrow: {} };
  const before = await authors();
  const source = () => evaluate(el('docSourceEditor') + '.value');
  const measurePlayback = async (frame, mute = false) => {
    await seek(frame);
    const first = await probe('transitions.length'), n = await probe('events.length');
    const envelopeCount = await probe('envelopes.length');
    await play();
    await playback('ended');
    const starts = await probe('events.slice(' + n + ').filter(e => e.type === "start")');
    const points = await probe('envelopes.slice(' + envelopeCount + ')');
    const frames = await probe('transitions.slice(' + first + ').filter(t => t.state === "playing")');
    assert.ok(frames.some(t => t.frame >= Math.max(20, frame) && t.frame < 28));
    const peak = Math.max(...frames.map(t => t.peak));
    assert.equal(starts.length, mute ? 0 : 1);
    assert.equal(points.length, starts.length);
    if (mute) { assert.equal(peak, 0); return { peak, frames: frames.length, starts }; }
    const [when, offset, length] = starts[0].args;
    near(offset, Math.max(0, frame - 20) / 24);
    near(length, 8 / 24 - offset);
    // The source cue lasts 400 ms, but the picture cuts it off at 8/24 s.
    // The final point therefore sits partway down the original fade.
    const expected = [[0, 0], [.1, .5], [.25, .5], [8 / 24, .5 * (.4 - 8 / 24) / .15]];
    const curve = offset ? [[offset, .5], ...expected.slice(2)] : expected;
    assert.equal(points[0].length, curve.length);
    points[0].forEach(({ method, time, value }, i) => {
      assert.equal(method, i ? 'linearRampToValueAtTime' : 'setValueAtTime');
      near(time - when, curve[i][0] - offset);
      near(value, curve[i][1]);
    });
    const unedited = Math.max(...report.passes.C002.frames.map(t => t.peak));
    if (!offset) near(peak, unedited / 2);
    return { frame, starts, points, peak, unedited, samples: frames.filter(t => t.peak > .001) };
  };

  await open();
  await click(control('Open'));
  assert.deepEqual(await fields(), defaults);
  await set('In', 100);
  await set('Out', 301);
  for (const id of ['filmCutMixApply','filmCutVersion','filmPlayToggle','filmEpisodeApply','filmEpisodeCheck','filmEpisodeCutExport']) {
    assert.ok(await evaluate(el(id) + '.disabled'), 'invalid fade must block ' + id);
  }
  assert.ok(await evaluate(el('filmCutMixHint') + '.checkVisibility()'));
  await click(control('Cancel'));
  assert.deepEqual(await fields(), defaults);
  await click(control('Muted'));
  await click(control('Apply'));
  details.muted = await measurePlayback(17, true);
  await click('#filmPlayEdit');
  await click('#filmCutUndo');
  assert.deepEqual(await fields(), defaults);
  report.checks.push('A 401 ms fade pair on the 400 ms cue blocked playback and review. Cancel restored the draft. Muting the cue started no sources. Undo restored the original.');

  await set('Gain', 50);
  await set('In', 100);
  await set('Out', 150);
  const center = () => evaluate(el('filmCutMixGain') + '.scrollIntoView({block:"center",behavior:"instant"})');
  await locale('en');
  await center();
  await capture('mix-en.png');
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, mobile: true, deviceScaleFactor: 1 });
  for (const lang of ['en','ja','zh-CN']) {
    await locale(lang);
    await center();
    const layout = await evaluate('(() => { const b=' + el('filmEpisodeBody') + ';return {width:innerWidth,body:b.clientWidth,scroll:b.scrollWidth,apply:' + el('filmCutMixApply') + '.textContent};})()');
    assert.equal(layout.width, 390);
    assert.ok(layout.scroll <= layout.body, JSON.stringify(layout));
    assert.deepEqual(await fields(), mix);
    details.narrow[lang] = layout;
    await capture('mix-' + lang + '-390.png');
  }
  assert.equal(new Set(Object.values(details.narrow).map(v => v.apply)).size, 3);
  await call('Emulation.clearDeviceMetricsOverride');
  await click(control('Apply'));
  await click('#filmCutUndo');
  assert.deepEqual(await fields(), defaults);
  await click('#filmCutRedo');
  assert.deepEqual(await fields(), mix);
  await click(control('Reset'));
  assert.deepEqual(await fields(), defaults);
  await click(control('Cancel'));
  assert.deepEqual(await fields(), mix);
  report.checks.push('The gain and both fades survived three languages at 390 px, undo, redo and cancellation of a reset.');
  await click(control('Locate'));
  await playback('paused');
  assert.equal(await evaluate(el('filmPlayBar') + '.dataset.frame'), '20');
  assert.equal(await evaluate(el('filmPlayBar') + '.dataset.sourceFrame'), '0');
  assert.ok(await evaluate(el('filmCutMixEnvelope') + '.checkVisibility()'));
  report.checks.push('The cue locator paused on sequence frame 20 at source frame zero and kept the mix envelope in view.');
  details.full = await measurePlayback(17);
  details.resume = await measurePlayback(25);
  report.checks.push('Master PCM reached half the unedited peak. Real gain ramps respected the 400 ms cue across the 8-frame trim and resumed at source frame 5.');

  assert.equal(await source(), original);
  await click('#filmEpisodeCheck');
  await click('#filmEpisodeApply');
  await wait(() => evaluate('!' + el('filmEpisodeDialog') + '.open'), 'reviewed source draft');
  const draft = await source();
  const initial = JSON.parse(original), prior = initial.cuts.at(-1);
  const next = { ...prior, id: 'C003', parentId: 'C002', mix: [mix] };
  assert.deepEqual(JSON.parse(draft), { ...initial, cuts: [...initial.cuts, next] });
  assert.deepEqual(await authors(), before);
  await click('#docSaveBtn');
  await savedIdle();
  assert.equal(await read(record.sourcePath), draft);
  assert.deepEqual(report.saves.map(s => [s.status, s.guarded, s.forced]), [[200, true, false]]);
  await leaveEditor();
  const saved = await authors();
  await open(draft);
  await click(control('Open'));
  assert.deepEqual(await fields(), mix);
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: output });
  await click('#filmEpisodeCutExport');
  const file = 'EP01-C003-timeline.json';
  await wait(async () => (await fs.readdir(output)).includes(file), file);
  const data = await fs.readFile(path.join(output, file)), timeline = JSON.parse(data);
  assert.equal(timeline.schemaVersion, 2);
  assert.deepEqual(timeline.cut, next);
  assert.deepEqual(timeline.episode.cues, initial.cues);
  details.download = { file, sha256: hash(data), fingerprint: timeline.fingerprint, mix: timeline.cut.mix };
  for (const id of ['C001','C002','C003']) {
    await version(id);
    assert.deepEqual(await fields(), id === 'C003' ? mix : defaults);
    for (const key of ['Gain','In','Out','Muted','Apply','Reset']) assert.ok(await evaluate(el('filmCutMix' + key) + '.disabled'));
  }
  await click('#filmEpisodeCancel');
  await leaveEditor();
  report.checks.push('One guarded Save appended C003. The reopened mix and exported timeline agreed. C001, C002, the storyboard, cue and review stayed intact and all history was read-only.');

  const catalog = await evaluate("(await import('/web/modules/app-doc-service.js')).requestLeselangControl({action:'catalog',scope:'film'})");
  details.lese = await lese({ scope: 'film', expectedWorldId: catalog.world.id, expectedRevision: catalog.world.revision,
    source: 'fn main(id: string) = studio.film.cue.summary(episode_object_id: id, cut_id: "C003", cue_id: "C01")', arguments: { id: record.id } });
  assert.equal(details.lese.sourceRevision, hash(draft));
  assert.deepEqual(details.lese.mix, mix);
  assert.deepEqual(await authors(), saved);
  const archive = await exportWorkspace({ ...browser, output, report, wait });
  const parent = path.join(temporary, 'relocated');
  await fs.mkdir(parent);
  const { stdout } = await promisify(execFile)(binary, ['import', archive, parent]);
  const restored = await fingerprint(JSON.parse(stdout).root);
  for (const [file, digest] of Object.entries(saved)) assert.equal(restored[file], digest, file);
  report.author = saved;
  report.checks.push('Native Lese agreed on the saved mix and exact source revision. Archive restoration preserved all ' + Object.keys(saved).length + ' author files by hash.');
}
