// Exercise the normal editor, registered media, native controls and ZIP
// downloads. All writes are confined to a restored disposable workspace.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import yauzl from 'yauzl';
import { transactionHash as hash } from '../../lib/world-transaction-state.mjs';
import { wait } from './world-build-browser.mjs';
import { exportWorkspace } from './second-chance-export.mjs';
import { fingerprint } from './world-behavior-create-fixture.mjs';

async function inspectPackage(file, content, trace) {
  const zip = await yauzl.openPromise(file, { lazyEntries:true, autoClose:false, strictFileNames:true });
  const entries = new Map();
  try {
    for await (const entry of zip.eachEntry()) {
      assert.ok(!entries.has(entry.fileName) && entry.uncompressedSize < 1024 * 1024);
      const chunks = [];
      for await (const part of await zip.openReadStreamPromise(entry)) chunks.push(part);
      entries.set(entry.fileName, Buffer.concat(chunks));
    }
  } finally { zip.close(); }
  assert.deepEqual([...entries.keys()].sort(), ['SHA256SUMS','manifest.json','movie.mp4','reviews.json','timeline.json']);
  const sums = entries.get('SHA256SUMS').toString().trim().split('\n');
  assert.equal(sums.length, 4);
  for (const [name, bytes] of entries) {
    if (name !== 'SHA256SUMS') assert.ok(sums.includes(hash(bytes).slice(7) + '  ' + name), name);
  }
  const manifest = JSON.parse(entries.get('manifest.json'));
  const timeline = JSON.parse(entries.get('timeline.json'));
  const rows = JSON.parse(entries.get('reviews.json'));
  assert.deepEqual(rows, JSON.parse(content).reviews.slice(-3));
  assert.deepEqual(rows.map(row => row.decision), ['candidate','approved','master']);
  assert.equal(manifest.assetRevision, hash(entries.get('movie.mp4')));
  assert.equal(manifest.assetRevision, trace.movies.C007.assetRevision);
  assert.equal(manifest.assetId, trace.movies.C007.assetId);
  assert.equal(manifest.sourceRevision, hash(content));
  assert.equal(manifest.fingerprint, timeline.fingerprint);
  assert.equal(manifest.fingerprint, trace.plan.fingerprint);
  assert.equal(manifest.reviewCount, 3);
  assert.equal(manifest.decision, 'master');
  assert.equal(manifest.cutId, 'C007');
  assert.deepEqual(timeline.cut, JSON.parse(content).cuts.at(-1));
  assert.equal(timeline.episode.reviews, undefined);
  return { file:path.basename(file), sha256:hash(await fs.readFile(file)), manifest, sums };
}

export async function exerciseFilmDelivery({ browser, report, record, read, original, output, temporary, binary,
  open, savedIdle, leaveEditor, dispatch, locale }) {
  const { click, ready, call, capture, evaluate, authors } = browser;
  const trace = report.delivery = { movies:{}, stages:[] };
  const id = name => '#filmEpisode' + name;
  const el = name => 'document.querySelector(' + JSON.stringify(id(name)) + ')';
  const button = name => click(id(name));
  const value = name => evaluate(el(name) + '.value');
  const disabled = async name => assert.ok(await evaluate(el(name) + '.disabled'), name);
  const source = () => evaluate("document.querySelector('#docSourceEditor').value");
  const current = () => read(record.sourcePath);
  const show = name => evaluate(el(name) + ".scrollIntoView({block:'start',behavior:'instant'})");
  const initial = JSON.parse(original);
  assert.equal(initial.reviews.length, 1);
  let saved = original;

  async function saveDraft(check) {
    const before = await authors();
    await button('Check');
    await button('Apply');
    await wait(() => evaluate('!' + el('Dialog') + '.open'), 'apply draft');
    const draft = await source();
    check(JSON.parse(draft), JSON.parse(saved));
    assert.deepEqual(await authors(), before);
    await click('#docSaveBtn');
    await savedIdle();
    assert.equal(await current(), draft);
    saved = draft;
    await leaveEditor();
  }
  async function review() {
    await open(saved);
    await button('TimelineToggle');
    await button('ReviewToggle');
    await ready(id('Video'));
  }
  async function render(cut) {
    const before = await authors();
    await button('Render');
    await ready(id('RenderImport'));
    if (cut === 'C006') await capture('return-movie.png');
    await button('RenderImport');
    await ready(id('Video'));
    await wait(() => evaluate(el('Preview video') + '?.readyState >= 2'), 'returned movie');
    const assetId = await value('Video');
    assert.ok(assetId);
    assert.equal(await value('Decision'), 'candidate');
    assert.equal(await current(), saved);
    assert.equal(await source(), saved);
    await disabled('Apply');
    await disabled('Delivery');
    const after = await authors();
    const added = Object.keys(after).filter(f => !Object.hasOwn(before, f));
    const asset = 'assets/media/videos/' + assetId + '.mp4';
    assert.deepEqual(added.sort(), [asset, 'metadata/assets/' + assetId + '.json']);
    for (const [file, digest] of Object.entries(before)) assert.equal(after[file], digest, file);
    trace.movies[cut] = { assetId, assetRevision:after[asset], duration:await evaluate(el('Preview video') + '.duration') };
  }
  async function sign(stage, cut = 'C007') {
    const { assetId, assetRevision } = trace.movies[cut];
    if (stage !== 'candidate') await button('ReviewNext');
    assert.equal(await value('Video'), assetId);
    assert.equal(await value('Decision'), stage);
    await disabled('Delivery');
    await dispatch(id('Silent'), cut + ' / ' + stage + ' / synthetic title and two caption lines', 'input');
    await dispatch(id('Sound'), cut + ' / ' + stage + ' / test tone and silence', 'input');
    await button('Record');
    await wait(() => evaluate(el('History') + '.children.length === ' + (JSON.parse(saved).reviews.length + 1)), 'new receipt');
    await disabled('Apply');
    await saveDraft((data, prior) => {
      assert.deepEqual({ ...data, reviews:data.reviews.slice(0, -1) }, prior);
      const row = data.reviews.at(-1);
      assert.deepEqual([row.decision, row.assetId, row.assetRevision], [stage, assetId, assetRevision]);
      trace.stages.push({ cut, stage, fingerprint:row.fingerprint });
    });
  }
  async function query(operation) {
    const service = "(await import('/web/modules/app-doc-service.js')).requestLeselangControl";
    const { world } = await evaluate(service + "({action:'catalog',scope:'film-motion'})");
    const payload = { action:'run', scope:'film-motion', expectedWorldId:world.id, expectedRevision:world.revision,
      source:'fn main(id: string) = studio.film.' + operation, arguments:{ id:record.id } };
    const reply = await evaluate(service + '(' + JSON.stringify(payload) + ')');
    assert.equal(reply.status, 'verified');
    assert.deepEqual(reply.proposals, []);
    const result = reply.report.result.value;
    return Array.isArray(result) ? result.map(JSON.parse) : JSON.parse(result);
  }

  await open();
  await locale('zh-CN');
  await render('C006');
  await sign('candidate', 'C006');
  report.checks.push('The editor rendered C006 and returned it directly to review. Import added one MP4 and one registration. Only a checked source save appended its candidate.');

  await open(saved);
  await click('#filmCutClip0');
  await dispatch('#filmCutOut', 20, 'input');
  await click('#filmCutTrim');
  await click('#filmCutLayerOpen');
  await click('#filmCutLayerClipL002');
  await dispatch('#filmCutLayerText', 'NEXT STOP', 'input');
  await click('#filmCutLayerApply');
  await saveDraft((data, prior) => {
    assert.deepEqual({ ...data, cuts:data.cuts.slice(0, -1) }, prior);
    const cut = data.cuts.at(-1);
    assert.deepEqual([cut.id, cut.parentId, cut.clips[0].sourceOut], ['C007','C006',20]);
    assert.equal(cut.layers.find(row => row.id === 'L002').text, 'NEXT STOP');
  });
  await open(saved);
  await render('C007');
  const { C006, C007 } = trace.movies;
  assert.notEqual(C006.assetRevision, C007.assetRevision);
  assert.ok(Math.abs(C006.duration - 68 / 24) < .002 && Math.abs(C007.duration - 64 / 24) < .002);
  await dispatch(id('CompareRight'), '1', 'change');
  await ready(id('CompareSeek'));
  const frames = () => evaluate("Array.from(document.querySelectorAll('#filmEpisodePreview video'),v=>({t:v.currentTime, muted:v.muted, paused:v.paused, seek:v.seeking, ready:v.readyState, src:v.src.split('/').at(-1)}))");
  const seek = async n => {
    await dispatch(id('CompareSeek'), n, 'input');
    await wait(async () => {
      const pair = await frames();
      return pair.length === 2 && pair.every(v => !v.seek && v.ready >= 2 && Math.abs(v.t - n) < .02);
    }, 'synchronized video seek');
  };
  await seek(.96);
  trace.seek = await frames();
  assert.deepEqual(trace.seek.map(v => v.src), [C007.assetId,C006.assetId]);
  assert.ok(trace.seek.every(v => v.muted));
  await show('Compare');
  await capture('compare-zh-CN.png');
  const play = () => call('Runtime.evaluate', { expression:el('ComparePlay') + '.click()', userGesture:true });
  await dispatch(id('CompareAudio'), 'left', 'change');
  await play();
  await wait(async () => (await frames()).every(v => !v.paused && v.t > 1.12), 'paired playback');
  trace.play = await frames();
  assert.ok(Math.abs(trace.play[0].t - trace.play[1].t) < .12);
  assert.deepEqual(trace.play.map(v => v.muted), [false,true]);
  await dispatch(id('CompareAudio'), 'right', 'change');
  assert.deepEqual((await frames()).map(v => v.muted), [true,false]);
  await play();
  await wait(async () => (await frames()).every(v => v.paused), 'paired pause');
  await seek(2.38);
  await play();
  await wait(async () => (await frames()).every(v => v.paused && v.t >= 2.6), 'common end');
  trace.end = await frames();
  assert.ok(trace.end.every(v => Math.abs(v.t - C007.duration) < .1));
  await seek(.96);
  await call('Emulation.setDeviceMetricsOverride', { width:390, height:844, mobile:true, deviceScaleFactor:1 });
  for (const lang of ['en','ja','zh-CN']) {
    await locale(lang);
    await show('Compare');
    const layout = await evaluate('((d,b)=>({width:d.clientWidth,scroll:d.scrollWidth,body:b.clientWidth,content:b.scrollWidth}))(' + el('Dialog') + ',' + el('Body') + ')');
    assert.ok(layout.scroll <= layout.width && layout.content <= layout.body, JSON.stringify(layout));
    assert.equal(await value('Video'), C007.assetId);
    assert.equal(await value('CompareRight'), '1');
    report.narrow[lang] = layout;
    await capture('compare-' + lang + '-390.png');
  }
  await call('Emulation.clearDeviceMetricsOverride');
  await sign('candidate');
  report.checks.push('A shorter first shot and a new title created C007. Both actual movies sought, played, switched sound, paused and stopped at the shorter end. Three locales fit a narrow window.');

  await review();
  await disabled('Delivery');
  await sign('approved');
  trace.beforeMaster = await query('delivery.plan(episode_object_id: id)');
  assert.equal(trace.beforeMaster.eligible, false);
  await review();
  await disabled('Delivery');
  await sign('master');
  const final = await authors();
  trace.plan = await query('delivery.plan(episode_object_id: id)');
  assert.equal(trace.plan.eligible, true);
  assert.equal(trace.plan.sourceRevision, hash(saved));
  trace.history = await query('reviews.page(episode_object_id: id, offset: 0)');
  assert.deepEqual(trace.history.map(row => row.cutId), ['', 'C006','C007','C007','C007']);
  trace.pair = await query('review.compare(episode_object_id: id, left_index: 1, right_index: 2)');
  assert.equal(trace.pair.sameMovie, false);
  assert.equal(trace.pair.sameEdit, false);
  report.checks.push('The Rust worker rejected eligibility after director approval, then read the saved master, five receipts and the C006/C007 comparison. No publication or external upload occurred.');

  await review();
  await ready(id('Delivery'));
  await dispatch(id('CompareLeft'), '2', 'change');
  await dispatch(id('CompareRight'), '1', 'change');
  await ready(id('CompareSeek'));
  await seek(.96);
  await locale('en');
  await show('Compare');
  await capture('master-en.png');
  await call('Browser.setDownloadBehavior', { behavior:'allow', downloadPath:output });
  await button('Delivery');
  const file = 'EP01-C007-delivery.zip';
  await wait(async () => (await fs.readdir(output)).includes(file), 'delivery ZIP');
  trace.package = await inspectPackage(path.join(output,file), saved, trace);
  await button('Cancel');
  await leaveEditor();
  assert.deepEqual(await authors(), final);
  report.checks.push('Downloaded the master ZIP from the review panel. The four embedded checksums matched. Only the three C007 receipts and its selected movie and plan were included.');

  const archive = await exportWorkspace({ ...browser, output, report, wait });
  const parent = path.join(temporary, 'relocated');
  await fs.mkdir(parent);
  const { stdout } = await promisify(execFile)(binary, ['import', archive, parent]);
  const restored = await fingerprint(JSON.parse(stdout).root);
  for (const [name, digest] of Object.entries(final)) assert.equal(restored[name], digest, name);
  assert.deepEqual(report.saves.map(s => [s.status, s.guarded, s.forced]), Array(5).fill([200,true,false]));
  report.author = final;
  report.checks.push('Five explicit guarded saves. A separate author archive restored both movies, all seven cuts and the complete five-receipt history byte for byte.');
}
