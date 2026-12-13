// Deliberately break one menu initializer in a disposable copy. Verify the
// source selection, ordinary guarded save and return to the same assembly.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { assembleHealthCourse } from './helpers/sky-crossing-health.mjs';
import { fingerprint, json } from './helpers/world-behavior-create-fixture.mjs';

const output = await fs.mkdtemp('/tmp/viento-health-repair-');
const temporary = await fs.mkdtemp('/tmp/viento-health-copy-');
const cleanups = [], fixture = { after: fn => cleanups.push(fn) };
const report = { status: 'running', errors: [], posts: [], saves: [], screenshots: [],
  driver: hash(await fs.readFile(new URL(import.meta.url))) };
try {
  const { root: author, targetId, menu } = await assembleHealthCourse(await fs.realpath(process.argv[3]), process.argv[4], temporary);
  const original = await fingerprint(author);
  const sourcePath = 'documents/behaviors/retry.json', file = path.join(author, sourcePath);
  const text = await fs.readFile(file, 'utf8'), replacement = JSON.stringify(menu.parameters.items_json);
  const items = JSON.parse(menu.parameters.items_json);
  items[0].values.health = 100;
  const invalid = JSON.stringify(JSON.stringify(items));
  assert.ok(text.includes(replacement));
  await fs.writeFile(file, text.replace(replacement, invalid));

  const { select, click, review, ready, state, lese, evaluate, call, authors, commandFor } =
    await openBuildEditor({ fixture, temporary, author, output, report });
  const target = 'documents/projects/crossing.json';
  const task = (job, source, args = {}) => lese({ scope: 'host-task', expectedJobId: job.id,
    arguments: { job: job.id, ...args }, source });
  await click('#worldBrowserBtn');
  const first = await select(targetId, target, 'project');
  await click(review);
  await ready('.project-problem-source');
  const { job } = await state();
  assert.deepEqual(job.selection, first.selection);
  assert.equal(job.status, 'failed');
  assert.equal(job.diagnostics.length, 1);
  const [issue] = job.diagnostics;
  assert.equal(issue.code, 'build_character_health_reset');
  assert.equal(issue.sourcePath, sourcePath);
  assert.equal(issue.propertyPath, '/bindings/0/parameters/items_json');
  const native = await task(job, 'fn main(job: string) = studio.task.diagnostic(job_id: job, index: 0)');
  for (const key of ['sourcePath', 'propertyPath', 'sourceRange', 'sourceRevision']) assert.deepEqual(native[key], issue[key]);
  report.issue = issue;
  const { start, end, exact } = issue.sourceRange;
  assert.ok(exact);
  await click('.project-problem-source');
  await ready('#sourceDiagnosticPanel[data-status="exact"]');
  await wait(() => evaluate("(() => {const e=document.querySelector('#docSourceEditor');return document.activeElement===e"
    + " && e.selectionStart===" + start + " && e.selectionEnd===" + end + "})()"), 'menu items selected');
  assert.equal(await evaluate("document.querySelector('#docSourceEditor').value.slice(" + start + ',' + end + ')'), invalid);
  await call('Input.insertText', { text: replacement });
  assert.equal(await evaluate("document.querySelector('#sourceReviewReturn').disabled"), true);
  await click('#docSaveBtn');
  await wait(() => report.saves[0]?.finished, 'guarded save');
  await ready('#sourceReviewReturn');
  assert.deepEqual(report.saves.map(s => [s.guarded, s.forced, s.status]), [[true, false, 200]]);
  assert.deepEqual(await authors(), original);
  const second = await commandFor(targetId, target, 'project');
  assert.notEqual(first.selection.revision, second.selection.revision);
  await click('#sourceReviewReturn');
  await ready('#projectBuildReviewContinue');
  const { job: clean } = await state();
  assert.equal(clean.status, 'succeeded', json(clean.diagnostics));
  assert.equal(clean.previousPlanJobId, job.id);
  assert.equal(clean.targetId, targetId);
  assert.deepEqual(report.posts.map(p => p.payload), [first, second]);
  assert.deepEqual(clean.diagnostics, []);
  report.changes = await task(clean, 'fn main(job: string, prior: string) = studio.task.diagnostic_changes(job_id: job, previous_job_id: prior)',
    { prior: job.id });
  assert.deepEqual(report.changes.resolved, [0]);
  assert.equal(report.changes.currentCount, 0);
  assert.deepEqual(await authors(), original);
  assert.deepEqual(report.errors, []);
  report.status = 'passed';
} finally {
  for (const cleanup of cleanups.reverse()) await cleanup();
  await fs.rm(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  await fs.writeFile(path.join(output, 'repair.json'), json(report));
  console.log(json({ output, status: report.status }));
}
