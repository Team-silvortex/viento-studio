// Exercise the local editor, native Lese worker and real planning endpoint.
// A host without an engine executable can review both targets without generating anything.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { projectAssemblyAuthor } from './helpers/project-assembly-backend-fixture.mjs';
import { json } from './helpers/world-behavior-create-fixture.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';

const output = path.resolve(process.env.VIENTO_WORLD_BUILD_REVIEW_REPORT || path.join(os.tmpdir(), 'viento-review-' + Date.now()));
assert.ok(output.startsWith(os.tmpdir() + path.sep), 'Use a fresh temporary directory for browser results.');
await fs.mkdir(output, { recursive: true });
assert.deepEqual(await fs.readdir(output), []);
const generate = process.argv.includes('--generate');
if (generate) assert.ok(process.env.VIENTO_GODOT_BIN, 'Set VIENTO_GODOT_BIN to verify explicit project generation.');
const report = { generate, startedAt: new Date().toISOString(), status: 'running', node: process.version,
  checks: [], layouts: {}, screenshots: [], posts: [], plans: [], errors: [],
  limitations: ['Temporary local project and Chrome. No gameplay, installed desktop or mobile acceptance.'] };
const cleanups = [], fixture = { after: fn => cleanups.push(fn) };

let browser;
try {
  const { temporary, author, assemblyId, sceneIds, entrySceneId } = await projectAssemblyAuthor(fixture, { entry: 'audio' });
  const sceneId = sceneIds[0], scenePath = 'documents/scenes/demo.json', assemblyPath = 'documents/projects/demo.json';
  assert.notEqual(sceneId, entrySceneId);
  browser = await openBuildEditor({ fixture, temporary, author, output, report, generate });
  const { call, evaluate, ready, click, capture, active, review, posts, lese, state, authors, select } = browser;
  await click('#docList button[data-path*="scripts/checkpoint"]');
  await wait(async () => (await active())?.includes('scripts/checkpoint'), 'unrelated script in the editor');
  report.active = await active();
  await click('#worldBrowserBtn');
  async function open(command, expectedStatus = 200) {
    const index = posts().length;
    await click(review);
    await wait(() => posts()[index]?.finished, 'selected review POST');
    const { payload, status, requestId } = posts()[index];
    assert.deepEqual(payload, command); assert.equal(status, expectedStatus); assert.equal(posts().length, index + 1);
    const response = JSON.parse((await call('Network.getResponseBody', { requestId })).body);
    await ready('#projectBuildDialog[open][data-review]');
    assert.equal(await evaluate("document.querySelector('#projectBuildTabBuild').getAttribute('aria-selected')"), 'true');
    assert.equal(await active(), report.active);
    if (expectedStatus === 409) {
      assert.equal(response.errorCode || response.data?.errorCode, 'build_selection_conflict');
      return;
    }
    const submitted = (response.data || response).job;
    assert.equal(submitted.kind, 'plan'); assert.deepEqual(submitted.selection, command.selection);
    await ready('#projectBuildPlanSummary');
    await ready('#projectBuildReviewContinue');
    assert.equal(await evaluate("document.querySelector('#projectBuildGenerate').checkVisibility()"), false);
    assert.equal(await evaluate("document.querySelector('#projectBuildHeadless').checkVisibility()"), false);
    assert.equal(await evaluate("document.querySelector('#projectBuildScene').value"), command.targetId);
    const { job, projects, latestBuild } = await state();
    assert.deepEqual(projects, []); assert.equal(latestBuild, null);
    assert.equal(job.id, submitted.id); assert.equal(job.status, 'succeeded', json(job.diagnostics));
    assert.deepEqual(job.selection, command.selection); assert.equal(job.sceneId, command.targetId);
    if (command.targetId === assemblyId) {
      assert.equal(job.targetId, assemblyId); assert.equal(job.plan.kind, 'project');
      assert.equal(job.plan.sceneCount, 2); assert.equal(job.plan.entrySceneId, entrySceneId);
    } else assert.equal(job.plan.kind, undefined);
    assert.ok((await evaluate("document.querySelector('#projectBuildPlanCounts').textContent")).includes(job.plan.title));
    assert.ok((await evaluate("document.querySelector('#projectBuildSnapshot').textContent")).includes(job.plan.snapshotId));
    const task = await lese({ scope: 'host-task', expectedJobId: job.id, arguments: { job: job.id },
      source: 'fn main(job: string) = studio.task.summary(job_id: job)' });
    assert.equal(task.jobId, job.id); assert.equal(task.kind, 'plan'); assert.equal(task.status, 'succeeded');
    assert.equal(posts().length, index + 1);
    report.plans.push({ jobId: job.id, targetId: job.sceneId, selection: job.selection, plan: job.plan, task });
    return job;
  }
  async function back() {
    await click('#projectBuildClose');
    await ready('#worldBrowserDialog[open]');
    assert.ok(!await evaluate("document.querySelector('#projectBuildDialog').open"));
    assert.equal(await active(), report.active);
  }

  const scene = await select(sceneId, scenePath, 'scene2d');
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  for (const language of ['zh-CN', 'en', 'ja']) {
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(language) + ')');
    await ready(review);
    const layout = await evaluate("(() => { const b = document.querySelector(" + JSON.stringify(review)
      + "); b.scrollIntoView({block:'center'}); const panel = b.closest('#worldObjectActionList'), rect = b.getBoundingClientRect();"
      + "return {label:b.textContent, viewport:innerWidth, width:panel.clientWidth, content:panel.scrollWidth,"
      + "fits:rect.left>=0 && rect.right<=innerWidth && b.scrollWidth<=b.clientWidth+1}; })()");
    assert.ok(layout.viewport === 390 && layout.fits && layout.content <= layout.width + 1, json(layout));
    report.layouts[language] = layout;
    await capture('world-review-' + language + '-390.png');
  }
  assert.equal(new Set(Object.values(report.layouts).map(row => row.label)).size, 3);
  assert.equal(posts().length, 0);
  report.checks.push('World offered the review action in three languages at 390 px. Selection and Lese reads started no job.');
  await evaluate("(await import('/web/i18n/index.js')).applyLanguage('zh-CN')");
  await open(scene);
  const dialogLayout = await evaluate("(() => { const d = document.querySelector('#projectBuildDialog');"
    + "return { width:d.clientWidth, content:d.scrollWidth, right:d.getBoundingClientRect().right }; })()");
  report.dialogLayout = dialogLayout;
  assert.ok(dialogLayout.content <= dialogLayout.width + 1 && dialogLayout.right <= 390, json(dialogLayout));
  await capture('scene-review-390.png'); await back();
  report.checks.push('One scene plan matched the native request and task summary. Close returned to World.');
  await call('Emulation.clearDeviceMetricsOverride');
  const assembly = await select(assemblyId, assemblyPath, 'project');
  const previous = await open(assembly);
  await capture('assembly-review.png');
  assert.deepEqual(await authors(), report.before);
  report.checks.push('Assembly review kept the assembly ID, separate from its audio entry scene and the previous target.');
  await fs.appendFile(path.join(author, scenePath), '\n');
  const changed = await authors();
  assert.notEqual(changed[scenePath], report.before[scenePath]);
  await evaluate("document.querySelector('#projectBuildReviewContinue').focus()");
  await click('#projectBuildReviewContinue');
  await ready('#projectBuildError');
  assert.match(await evaluate("document.querySelector('#projectBuildError').textContent"), /已变化/);
  assert.equal(await evaluate("document.querySelector('#projectBuildStatus').textContent"), '');
  assert.equal(await evaluate('document.activeElement.id'), 'projectBuildClose');
  for (const id of ['projectBuildReviewContinue', 'projectBuildPlanSummary', 'projectBuildReviewEntry']) {
    assert.equal(await evaluate("document.getElementById('" + id + "').checkVisibility()"), false);
  }
  assert.equal((await state()).job.id, previous.id);
  assert.equal(posts().length, 2);
  await capture('expired-assembly.png'); await back();
  report.checks.push('Continuing after a member edit retired the assembly plan, entry and handoff without posting a task.');
  await ready(review);
  await open(assembly, 409);
  await ready('#projectBuildError');
  report.staleMessage = await evaluate("document.querySelector('#projectBuildError').textContent");
  assert.ok(report.staleMessage);
  assert.equal(await evaluate("document.querySelector('#projectBuildPlanSummary').checkVisibility()"), false);
  assert.equal((await state()).job.id, previous.id);
  await capture('stale-review.png'); await back();
  report.checks.push('An external member edit caused HTTP 409 before job allocation. The prior plan was not shown.');
  await click('#worldRefresh');
  const fresh = await select(assemblyId, assemblyPath, 'project');
  assert.notEqual(fresh.selection.revision, assembly.selection.revision);
  assert.equal(fresh.selection.sourceRevision, assembly.selection.sourceRevision);
  const current = await open(fresh);
  assert.notEqual(current.id, previous.id);
  await click('#projectBuildReviewContinue');
  await ready('#projectBuildDialog[open]:not([data-review])');
  await ready('#projectBuildPlanSummary');
  assert.equal(await evaluate("document.querySelector('#worldBrowserDialog').open"), false);
  assert.equal(await evaluate("document.querySelector('#projectBuildScene').value"), assemblyId);
  assert.ok((await evaluate("document.querySelector('#projectBuildSnapshot').textContent")).includes(current.plan.snapshotId));
  assert.equal(await evaluate("document.querySelector('#projectBuildGenerate').disabled"), !generate);
  await capture('ordinary-build.png');
  assert.equal((await state()).job.id, current.id); assert.equal(await active(), report.active);
  assert.deepEqual(posts().map(row => row.status), [200, 200, 409, 200]);
  assert.ok(report.posts.every(row => row.payload.action === 'plan' || row.payload.action.endsWith('-list')), json(report.posts));
  if (generate) {
    // The only generation request in the whole run is this explicit click.
    await click('#projectBuildGenerate');
    await wait(async () => {
      const { job } = await state();
      return job?.kind === 'build' && job.status !== 'running';
    }, 'Godot project generation');
    const { job, latestBuild } = await state();
    assert.equal(job.status, 'succeeded', json(job.diagnostics));
    assert.equal(latestBuild.targetId, assemblyId);
    assert.equal(latestBuild.snapshotId, current.plan.snapshotId);
    assert.equal(latestBuild.entrySceneId, entrySceneId);
    assert.deepEqual(report.posts.filter(row => !row.payload.action.endsWith('-list')).slice(4).map(row => row.payload),
      [{ action: 'build', targetId: assemblyId, expectedSnapshotId: current.plan.snapshotId }]);
    report.generated = { buildId: latestBuild.id, snapshotId: latestBuild.snapshotId,
      targetId: latestBuild.targetId, entrySceneId: latestBuild.entrySceneId, backendId: latestBuild.backendId };
    report.checks.push('One explicit Generate click used the reviewed snapshot and preserved the assembly and entry scene.');
  }
  await click('#projectBuildClose'); await ready('#worldBrowserBtn');
  report.after = await authors();
  assert.deepEqual(report.after, changed);
  assert.deepEqual({ ...report.after, [scenePath]: report.before[scenePath] }, report.before);
  assert.deepEqual(report.errors, []);
  report.checks.push('Refreshing and continuing retained the new assembly snapshot in Build with no duplicate POST.',
    'Native reads matched all plan jobs. Review and handoff started no tool check, generation or execution.',
    'The unrelated editor script stayed active throughout. Only the external fixture edit changed any author bytes.');
  report.status = 'passed';
} catch (error) {
  report.status = 'failed'; report.failure = String(error.stack || error); process.exitCode = 1;
  await browser?.capture('failure.png').catch(() => {});
} finally {
  for (const cleanup of cleanups.reverse()) await cleanup();
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'browser.json'), json(report));
  console.log(json({ status: report.status, checks: report.checks, failure: report.failure, errors: report.errors }));
}
