// Four assembly members report the same field. Two pairs even share a
// basename, revision and source range. Only the full path identifies each.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { write } from './helpers.mjs';
import { projectAssemblyAuthor } from './helpers/project-assembly-backend-fixture.mjs';
import { json } from './helpers/world-behavior-create-fixture.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';

const output = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-repair-cycle-'));
const report = { startedAt: new Date().toISOString(), status: 'running', node: process.version,
  checks: [], errors: [], posts: [], saves: [], screenshots: [], rounds: [] };
const cleanups = [], fixture = { after: fn => cleanups.push(fn) };
let browser;
try {
  const { temporary, author, assemblyId, sceneIds, entrySceneId } = await projectAssemblyAuthor(fixture, {
    entry: 'audio', title: 'Four-scene repair cycle',
  });
  const target = 'documents/projects/demo.json';
  const record = id => 'metadata/documents/' + id + '.json';
  const read = file => fs.readFile(path.join(author, file), 'utf8');
  const assembly = JSON.parse(await read(target)), registry = JSON.parse(await read(record(assemblyId)));
  const base = JSON.parse(await read(record(sceneIds[0])));
  const files = ['demo.json', 'audio.json', 'night/demo.json', 'night/audio.json'].map(file => 'documents/scenes/' + file);
  const clean = await Promise.all(files.slice(0, 2).map(read));
  clean.push(...clean);
  const texts = clean.map(text => text.replace('"speed": 0', '"speed": -17'));
  for (const [index, file] of files.entries()) {
    await write(author, file, texts[index]);
    if (index < 2) continue;
    const id = '12345678-1234-4234-8234-123456789ab' + index;
    await write(author, record(id), json({ ...base, id, sourcePath: file, relations: [base.relations[0]] }));
    assembly.sceneIds.push(id);
    registry.relations.push({ kind: 'reference', targetId: id, slot: 'scene' });
  }
  await write(author, target, json(assembly));
  await write(author, record(assemblyId), json(registry));

  browser = await openBuildEditor({ fixture, temporary, author, output, report });
  const { call, evaluate, ready, click, review, select, commandFor, state, authors, lese } = browser;
  const task = (job, source, args = {}) => lese({ scope: 'host-task', expectedJobId: job.id,
    arguments: { job: job.id, ...args }, source });
  await click('#worldBrowserBtn');
  let command = await select(assemblyId, target, 'project');
  await click(review);
  await ready('.project-problem-source');
  await evaluate("(() => {const e=document.querySelector('#projectBuildProblemsSearch');"
    + "e.value='/actors/0/';e.dispatchEvent(new Event('input',{bubbles:true}));})()");
  const filters = () => evaluate("['Search','Source','Severity','Change'].map(k=>document.getElementById('projectBuildProblems'+k).value)");
  const marked = () => evaluate("Array.from(document.querySelectorAll('#projectBuildDiagnostics li[data-continuation]'),"
    + "e=>[+e.dataset.index,e.dataset.continuation])");
  const speed = '/actors/0/speed', color = '/actors/0/color';
  const rows = files.map(sourcePath => ({ sourcePath, propertyPath: speed }));
  const route = [
    { index: 1, replacement: '-245' }, // still invalid in the entry scene
    { index: 1, reason: 'unresolved', replacement: '0' },
    { index: 1, reason: 'remaining', replacement: '0' },
    { index: 1, reason: 'remaining', replacement: '0' },
    { index: 0, reason: 'remaining', replacement: '0', introduceColor: true }, // wrap
    { index: 0, reason: 'added', replacement: '"#ffffff"' },
  ];
  let previous, delta, hashes = report.before;
  for (let round = 0; round <= route.length; round++) {
    const step = route[round];
    await ready(step ? '.project-problem-source' : '#projectBuildReviewContinue');
    const { job } = await state();
    assert.equal(job.status, step ? 'failed' : 'succeeded', json(job.diagnostics));
    assert.equal(job.targetId, assemblyId);
    assert.deepEqual(job.selection, command.selection);
    assert.equal(report.posts.length, round + 1);
    assert.deepEqual(report.posts.at(-1).payload, command);
    assert.deepEqual(job.diagnostics.map(({ sourcePath, propertyPath }) => ({ sourcePath, propertyPath })), rows);
    assert.ok(job.diagnostics.every(d => d.code === 'build_actor_value'));
    assert.deepEqual(await authors(), hashes);
    const outcome = { id: job.id, current: rows.length };
    report.rounds.push(outcome);
    if (previous) {
      assert.equal(job.previousPlanJobId, previous.id);
      const changes = await task(job, 'fn main(job: string, prior: string) = studio.task.diagnostic_changes(job_id: job, previous_job_id: prior)',
        { prior: previous.id });
      assert.equal(changes.previousCount, previous.diagnostics.length);
      assert.equal(changes.currentCount, rows.length);
      for (const key of ['resolved', 'remaining', 'added']) {
        assert.deepEqual(changes[key], delta[key]);
        assert.equal(await evaluate("Number(document.querySelector('#projectBuildProblemChanges').dataset." + key + ")"), delta[key].length);
      }
      outcome.changes = delta;
    } else {
      for (const i of [0, 1]) {
        assert.equal(job.diagnostics[i].sourceRevision, job.diagnostics[i + 2].sourceRevision);
        assert.deepEqual(job.diagnostics[i].sourceRange, job.diagnostics[i + 2].sourceRange);
      }
      report.checks.push('Four scene issues shared a code and property. Each pair of repeated filenames also shared its bytes and range.');
    }
    if (!step) {
      assert.equal(job.plan.sceneCount, files.length);
      assert.equal(job.plan.entrySceneId, entrySceneId);
      assert.deepEqual(await marked(), []);
      assert.deepEqual(await filters(), ['', '', 'all', 'all']);
      assert.equal(await evaluate("document.querySelectorAll('#projectBuildDiagnostics .project-problem-source').length"), 0);
      assert.deepEqual(await Promise.all(files.map(read)), clean);
      report.checks.push('The seventh plan was clean. No stale issue remained selectable and all four scenes matched the original valid bytes.');
      await click('#projectBuildReviewContinue');
      await ready('#projectBuildDialog[open]:not([data-review]) #projectBuildPlanSummary');
      assert.equal(await evaluate("document.querySelector('#projectBuildScene').value"), assemblyId);
      assert.equal(await evaluate("document.querySelector('#sourceReviewPanel').hidden"), true);
      assert.ok((await evaluate("document.querySelector('#projectBuildSnapshot').textContent")).includes(job.plan.snapshotId));
      assert.equal((await state()).job.id, job.id);
      assert.equal(report.posts.filter(row => !row.payload.action.endsWith('-list')).length, round + 1);
      assert.equal(report.saves.length, round);
      assert.deepEqual(await authors(), hashes);
      report.checks.push('Continuing from the repaired source transferred the same assembly and snapshot. No extra task or save was submitted.');
      break;
    }
    const { index, reason, replacement, introduceColor } = step;
    const { sourcePath, propertyPath } = rows[index];
    const file = files.indexOf(sourcePath);
    const native = await task(job, 'fn main(job: string) = studio.task.diagnostic(job_id: job, index: ' + index + ')');
    assert.equal(native.sourcePath, sourcePath);
    assert.equal(native.propertyPath, propertyPath);
    assert.equal(native.sourceRevision, job.diagnostics[index].sourceRevision);
    assert.deepEqual(native.sourceRange, job.diagnostics[index].sourceRange);
    assert.equal(native.sourceRange.exact, true);
    assert.deepEqual(await filters(), ['/actors/0/', '', 'all', 'all']);
    assert.deepEqual(await marked(), reason ? [[index, reason]] : []);
    const button = '#projectBuildDiagnostics li[data-index="' + index + '"] .project-problem-source';
    if (reason) {
      await ready(button + ':focus');
      if (round === 2 || introduceColor || reason === 'added') await browser.capture('round-' + round + '.png');
      for (const type of ['keyDown', 'keyUp']) {
        await call('Input.dispatchKeyEvent', { type, key: 'F8', code: 'F8', windowsVirtualKeyCode: 119 });
      }
    } else await click(button);
    await ready('#sourceDiagnosticPanel[data-status="exact"]');
    const { start, end } = native.sourceRange;
    // Closing a native dialog may collapse the selection until focus is restored.
    await wait(() => evaluate("(() => {const e=document.querySelector('#docSourceEditor');return document.activeElement===e"
      + " && !document.querySelector('dialog[open]') && e.selectionStart===" + start + " && e.selectionEnd===" + end + "})()"), 'native source range');
    const edited = await evaluate("(await import('/web/modules/app-state.js')).appState.activeEditSource");
    assert.equal(edited.replace(/^docs-standard\//, ''), sourcePath);
    assert.equal(await evaluate("document.querySelector('#docSourceEditor').value"), texts[file]);
    const text = texts[file];
    texts[file] = text.slice(0, start) + replacement + text.slice(end);
    await call('Input.insertText', { text: replacement });
    if (introduceColor) {
      const at = texts[file].indexOf('"#ffffff"');
      assert.ok(at > 0);
      await evaluate("document.querySelector('#docSourceEditor').setSelectionRange(" + at + ',' + (at + 9) + ')');
      await call('Input.insertText', { text: '"bad"' });
      texts[file] = texts[file].replace('"#ffffff"', '"bad"');
    }
    assert.equal(await evaluate("document.querySelector('#sourceReviewReturn').disabled"), true);
    await click('#docSaveBtn');
    await wait(async () => report.saves[round]?.finished && await read(sourcePath) === texts[file], 'guarded save ' + round);
    await ready('#sourceReviewReturn');
    assert.equal(report.saves.length, round + 1);
    const { guarded, forced, status } = report.saves[round];
    assert.deepEqual([guarded, forced, status], [true, false, 200]);
    const after = await authors();
    assert.notEqual(after[sourcePath], hashes[sourcePath]);
    assert.deepEqual(after, { ...hashes, [sourcePath]: after[sourcePath] });
    hashes = after;
    command = await commandFor(assemblyId, target, 'project');
    assert.notEqual(command.selection.revision, job.selection.revision);
    assert.equal(report.posts.length, round + 1);
    assert.equal((await state()).job.id, job.id);
    Object.assign(outcome, { index, reason: reason || 'manual', sourcePath, propertyPath, start, end });
    report.checks.push((reason || 'manual') + ' row ' + index + ' opened the native range for ' + sourcePath + propertyPath + '. Only that source changed.');
    previous = job;
    if (round) rows.splice(index, 1);
    delta = { resolved: round ? [index] : [], remaining: rows.map((_, i) => i), added: [] };
    if (introduceColor) { rows.push({ sourcePath, propertyPath: color }); delta.added.push(0); }
    await click('#sourceReviewReturn');
  }
  assert.deepEqual(report.errors, []);
  report.status = 'passed';
} catch (error) {
  report.status = 'failed'; report.failure = String(error.stack || error); process.exitCode = 1;
  await browser?.capture('failure.png').catch(() => {});
} finally {
  for (const cleanup of cleanups.reverse()) await cleanup();
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'browser.json'), json(report));
  console.log(json({ output, status: report.status, checks: report.checks, errors: report.errors, failure: report.failure }));
}
