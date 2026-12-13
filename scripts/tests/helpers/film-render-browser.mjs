// Use the restored six-cut episode with the real local service, its real
// download and the native Lese worker. Nothing in the project is saved.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { transactionHash as hash } from '../../lib/world-transaction-state.mjs';
import { wait } from './world-build-browser.mjs';

export async function exerciseFilmRender({ browser, report, record, read, original, output,
  open, leaveEditor, dispatch, seek, play, playback, version, locale }) {
  const { click, call, capture, evaluate, ready, authors, lese } = browser;
  const evidence = report.render = { desktop: {}, progress: [] };
  const el = id => 'document.getElementById(' + JSON.stringify('filmEpisode' + id) + ')';
  const button = id => click('#filmEpisode' + id);
  const status = () => evaluate(el('Status') + '.textContent');
  const jobId = () => evaluate(el('RenderId') + '.textContent');
  const disabled = async (...ids) => {
    for (const id of ids) assert.equal(await evaluate(el(id) + '.disabled'), true, id);
  };
  const service = "(await import('/web/modules/app-doc-service.js'))";
  const scope = 'film-motion';
  const { world } = await evaluate(service + ".requestLeselangControl({action:'catalog',scope:'film-motion'})");
  const query = id => lese({ scope, expectedWorldId: world.id, expectedRevision: world.revision,
    source: id ? 'fn main(id: string, job: string) = studio.film.render.status(episode_object_id: id, job_id: job)'
      : 'fn main(id: string) = studio.film.render.plan(episode_object_id: id)',
    arguments: id ? { id: record.id, job: id } : { id: record.id } });
  const plan = evidence.plan = await query();
  assert.equal(plan.sourceRevision, hash(original));
  assert.equal(plan.cutId, 'C006');
  assert.equal(plan.totalFrames, 68);
  await open();
  await ready('#filmEpisodeRender');
  const requestCount = () => evaluate("performance.getEntriesByType('resource').filter(e=>new URL(e.name).pathname==='/api/film-render').length");
  for (const cut of JSON.parse(original).cuts) {
    await version(cut.id);
    await disabled('Render', 'Check', 'Apply', 'CutExport');
    await evaluate(el('Render') + '.click()');
  }
  await version('current');
  await dispatch('#filmCutOut', 23, 'input');
  await disabled('Render', 'Check', 'Apply', 'CutExport');
  await click('#filmCutTrim');
  await disabled('Render');
  await button('Check');
  await ready('#filmEpisodeApply');
  await disabled('Render');
  await click('#filmCutUndo');
  await ready('#filmEpisodeRender');
  assert.equal(await requestCount(), 0);
  report.checks.push('All six historical selections, an unapplied trim and a checked unsaved draft blocked rendering. Undo returned to the saved C006 without starting a job.');

  await play();
  await button('Render');
  await ready('#filmEpisodeRenderCancel');
  await playback('paused');
  const cancelled = evidence.cancelledJobId = await jobId();
  assert.ok(cancelled);
  await disabled('Render', 'Check', 'Apply', 'CutExport', 'TimelineToggle');
  assert.ok(await evaluate(el('Timeline') + '.inert && document.getElementById("docSourceEditor").readOnly'
    + ' && document.getElementById("docSaveBtn").disabled && ' + el('Dialog') + '.getAttribute("aria-busy")==="true"'));
  await button('RenderCancel');
  await ready('#filmEpisodeRender');
  evidence.cancelled = await query(cancelled);
  assert.equal(evidence.cancelled.status, 'cancelled');
  assert.equal(evidence.cancelled.fingerprint, plan.fingerprint);
  assert.equal(await evaluate(el('RenderDownload') + '.hidden'), true);
  assert.deepEqual(await authors(), report.before);
  report.checks.push('Starting paused playback and locked timeline and source edits. Cancellation restored editing with no download. Lese confirmed cancellation for the same cut.');

  await seek(23);
  await locale('en');
  const monitor = () => evaluate("document.getElementById('filmPlayBar').scrollIntoView({block:'start',behavior:'instant'})");
  await monitor();
  await button('Render');
  await ready('#filmEpisodeRenderCancel');
  const id = evidence.jobId = await jobId();
  assert.ok(id && id !== cancelled);
  await capture('render-running.png');
  const until = Date.now() + 180000;
  while (await evaluate('!' + el('RenderProgress') + '.hidden')) {
    assert.ok(Date.now() < until, 'Video job exceeded three minutes.');
    const { frame, max } = await evaluate('((p)=>({frame:p.value,max:p.max}))(' + el('RenderProgress') + ')');
    assert.equal(max, plan.totalFrames);
    assert.ok(frame >= (evidence.progress.at(-1) ?? 0) && frame <= max);
    if (frame !== evidence.progress.at(-1)) evidence.progress.push(frame);
    await delay(100);
  }
  assert.equal(await evaluate(el('RenderDownload') + '.hidden'), false, await status());
  const done = evidence.completed = await query(id);
  assert.equal(done.status, 'completed');
  for (const key of ['cutId','fingerprint','sourceRevision','totalFrames']) assert.equal(done[key], plan[key]);
  assert.equal(done.completedFrames, plan.totalFrames);
  assert.equal(await evaluate('document.getElementById("docSourceEditor").readOnly'), false);
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: output });
  await button('RenderDownload');
  await ready('#filmEpisodeRenderDownload');
  const filename = 'viento-C006-' + id + '.mp4';
  await wait(async () => (await fs.readdir(output)).includes(filename), filename);
  const bytes = await fs.readFile(path.join(output, filename));
  evidence.download = { file: filename, bytes: bytes.length, sha256: hash(bytes) };
  assert.equal(bytes.length, done.bytes);
  assert.equal(hash(bytes), 'sha256:' + done.sha256);
  assert.equal(bytes.toString('ascii', 4, 8), 'ftyp');
  assert.deepEqual(await query(id), done);
  report.checks.push('The downloaded MP4 matched the native Lese report by SHA-256 and size. Download left the result accessible.');

  for (const narrow of [false, true]) {
    if (narrow) await call('Emulation.setDeviceMetricsOverride', { width:390, height:844, mobile:true, deviceScaleFactor:1 });
    for (const lang of ['en','ja','zh-CN']) {
      await locale(lang);
      await monitor();
      const layout = await evaluate('(() => {const d=' + el('Dialog') + ', b=' + el('Body') + ', f=d.querySelector("footer");'
        + 'return { width:innerWidth, body:b.clientWidth, content:b.scrollWidth, dialog:d.clientWidth, scroll:d.scrollWidth,'
        + 'footer:f.clientWidth, actions:f.scrollWidth, label:' + el('RenderDownload') + '.textContent, status:' + el('Status') + '.textContent };})()');
      assert.ok(layout.content <= layout.body && layout.scroll <= layout.dialog && layout.actions <= layout.footer, JSON.stringify(layout));
      if (narrow) assert.equal(layout.width, 390);
      (narrow ? report.narrow : evidence.desktop)[lang] = layout;
      assert.equal(await jobId(), id);
      assert.equal(await evaluate("document.getElementById('filmPlaySeek').value"), '23');
      await capture('render-' + lang + (narrow ? '-390' : '') + '.png');
    }
  }
  await call('Emulation.clearDeviceMetricsOverride');
  for (const key of ['label','status']) assert.equal(new Set(Object.values(report.narrow).map(v => v[key])).size, 3);
  await version('C005');
  await disabled('RenderDownload','Render');
  await version('current');
  await ready('#filmEpisodeRenderDownload');
  await button('RenderClear');
  await ready('#filmEpisodeRender');
  await wait(() => evaluate("(await import('/web/modules/app-film-service.js')).requestFilmRender(" + JSON.stringify({ action:'status', jobId:id })
    + ').then(()=>false,e=>e.code==="film_render_missing")'), 'release of temporary MP4');
  await button('Cancel');
  await leaveEditor();
  await open();
  await ready('#filmEpisodeRender');
  assert.equal(await jobId(), '');
  await button('Cancel');
  await leaveEditor();
  assert.equal(await read(record.sourcePath), original);
  assert.deepEqual(await authors(), report.before);
  assert.deepEqual(report.saves, []);
  report.checks.push('All three languages fit desktop and 390 px. Clearing the result revoked access. Reopening retained every saved version and all author files by hash.');
}
