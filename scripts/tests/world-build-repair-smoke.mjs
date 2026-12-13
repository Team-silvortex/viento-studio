// Repair a non-entry member in the ordinary editor, then explicitly recheck
// the same assembly with a new World revision. This never launches an engine.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { projectAssemblyAuthor } from './helpers/project-assembly-backend-fixture.mjs';
import { json } from './helpers/world-behavior-create-fixture.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';

// --mixed changes field order, rechecks a filtered report without editing,
// then fixes both remaining fields. The default test still edits just -17.
const mixed = process.argv.includes('--mixed');
const output = path.resolve(process.env.VIENTO_WORLD_BUILD_REPAIR_REPORT || path.join(os.tmpdir(), 'viento-repair-' + Date.now()));
assert.ok(output.startsWith(os.tmpdir() + path.sep), 'Use a fresh temporary directory for browser results.');
await fs.mkdir(output, { recursive: true });
assert.deepEqual(await fs.readdir(output), []);
const report = { startedAt: new Date().toISOString(), status: 'running', node: process.version,
  mixed, checks: [], comparisons: [], posts: [], saves: [], screenshots: [], layouts: {}, errors: [],
  limitations: ['Local HTTP editor and Chrome with a temporary assembly. No installed, mobile or runtime execution acceptance.'] };
const cleanups = [], fixture = { after: fn => cleanups.push(fn) };
let browser;
try {
  const { temporary, author, assemblyId, sceneIds, entrySceneId } = await projectAssemblyAuthor(fixture, { entry: 'audio' });
  const sourcePath = 'documents/scenes/demo.json', sourceFile = path.join(author, sourcePath);
  const targetPath = 'documents/projects/demo.json', memberId = sceneIds[0];
  assert.notEqual(memberId, entrySceneId);
  const scene = JSON.parse(await fs.readFile(sourceFile, 'utf8'));
  scene.title = '风车 🎡';
  const encode = () => '\uFEFF' + json(scene).replaceAll('\n', '\r\n');
  const repaired = encode(), actor = scene.actors[0];
  assert.equal(actor.speed, 0);
  if (mixed) actor.color = 'invalid';
  actor.speed = -17;
  const broken = encode();
  actor.speed = 0;
  const speedFixed = encode();
  if (mixed) actor.size[0] = -111;
  const firstSave = encode();
  await fs.writeFile(sourceFile, broken);
  browser = await openBuildEditor({ fixture, temporary, author, output, report });
  const { call, evaluate, ready, click, capture, review, posts, lese, state, authors, select, commandFor } = browser;
  const editor = () => evaluate("import('/web/modules/app-state.js').then(({appState:s})=>({dirty:s.editHasUnsavedChanges,"
    + "saving:s.isSaving,rebuilding:s.isRebuilding,loading:s.isLoadingSource,path:s.activePath}))");
  const shown = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ')?.checkVisibility()');
  const sourceText = () => evaluate("document.querySelector('#docSourceEditor').value");
  const normalized = raw => raw.replaceAll('\r\n', '\n');
  async function replaceFieldToken(field, token, replacement) {
    const text = await sourceText();
    const at = text.indexOf('"' + field + '":');
    const index = text.indexOf(token, at);
    assert.ok(at >= 0 && index > at);
    await evaluate("document.querySelector('#docSourceEditor').setSelectionRange(" + index + ',' + (index + token.length) + ')');
    await call('Input.insertText', { text: replacement });
    assert.equal(await sourceText(), text.slice(0, index) + replacement + text.slice(index + token.length));
  }
  async function saveAndWait(expected, count, planCount) {
    assert.equal(await sourceText(), normalized(expected));
    await click('#docSaveBtn');
    await wait(async () => report.saves[count - 1]?.finished && await fs.readFile(sourceFile, 'utf8') === expected, 'saved member bytes');
    await wait(async () => {
      const s = await editor();
      return !s.dirty && !s.saving && !s.rebuilding && !s.loading;
    }, 'index refresh after save');
    await ready('#sourceReviewReturn');
    assert.equal(report.saves.length, count);
    const save = report.saves[count - 1];
    assert.equal(save.guarded, true); assert.equal(save.forced, false); assert.equal(save.status, 200);
    assert.equal(posts().length, planCount);
  }
  async function verifyChanges(previous, current, expected) {
    const changes = await lese({ scope: 'host-task', expectedJobId: current.id,
      arguments: { job: current.id, previous: previous.id },
      source: 'fn main(job: string, previous: string) = studio.task.diagnostic_changes(job_id: job, previous_job_id: previous)' });
    assert.deepEqual(changes, { previousJobId: previous.id, jobId: current.id, backendId: current.backendId,
      targetId: assemblyId, targetKind: 'project', previousCount: previous.diagnostics.length, currentCount: current.diagnostics.length, ...expected });
    await ready('#projectBuildProblemChanges[data-resolved]');
    const summary = await evaluate("(() => { const s = document.querySelector('#projectBuildProblemChanges');"
      + "return {resolved:+s.dataset.resolved,remaining:+s.dataset.remaining,added:+s.dataset.added,text:s.innerText}; })()");
    assert.ok(summary.text);
    for (const group of ['resolved', 'remaining', 'added']) assert.equal(summary[group], changes[group].length, group);
    for (const group of ['remaining', 'added']) {
      const indices = await evaluate("Array.from(document.querySelectorAll('#projectBuildDiagnostics li[data-change=" + group
        + "]')).filter(row => row.checkVisibility()).map(row => +row.dataset.index)");
      assert.deepEqual(indices, changes[group]);
    }
    const bySource = await lese({ scope: 'host-task', expectedJobId: current.id,
      arguments: { job: current.id, prior: previous.id },
      source: 'fn main(job: string, prior: string) = studio.task.diagnostic_sources(job_id: job, previous_job_id: prior, offset: 0)' });
    assert.deepEqual(bySource, { jobId: current.id, previousJobId: previous.id, backendId: current.backendId,
      targetId: assemblyId, targetKind: 'project', offset: 0, total: 1, nextOffset: null,
      sources: [{ sourcePath, resolved: expected.resolved.length, remaining: expected.remaining.length, added: expected.added.length }] });
    await ready('details#projectBuildProblemsBySource > summary');
    if (!await evaluate("document.getElementById('projectBuildProblemsBySource').open")) {
      await click('#projectBuildProblemsBySource > summary');
    }
    await ready('#projectBuildProblemsSourceRows > tr');
    const rows = await evaluate("Array.from(document.querySelectorAll('tbody#projectBuildProblemsSourceRows > tr'),"
      + "({dataset:d})=>({sourcePath:d.sourcePath,resolved:+d.resolved,remaining:+d.remaining,added:+d.added}))");
    assert.deepEqual(rows, bySource.sources);
    const buttons = await evaluate("Array.from(document.querySelectorAll('#projectBuildProblemsSourceRows td button'),"
      + "b=>[b.dataset.change,Number(b.innerText)])");
    assert.deepEqual(buttons, ['remaining', 'added'].filter(group => expected[group].length)
      .map(group => [group, expected[group].length]));
    if (!current.diagnostics.length) {
      assert.equal(await shown('#projectBuildProblemsRestoreFilters'), false);
      assert.equal(await shown('#projectBuildProblemsSteps'), false);
      assert.equal(await shown('#projectBuildProblemsFilters'), false);
      assert.equal(await evaluate("document.querySelectorAll('#projectBuildProblemsSourceRows :is(button:enabled,a[href])').length"), 0);
      await evaluate("document.querySelector('#projectBuildProblemsBySource > summary').focus()");
      await pressProblemKey(); await pressProblemKey(true);
      assert.equal(await shown('#projectBuildDialog[open][data-review]'), true);
      assert.deepEqual(await visible(), []);
    }
    const resolved = '#projectBuildProblemsResolved';
    if (!await evaluate("document.querySelector('#projectBuildProblemsResolved').open")) await click(resolved + ' summary');
    await ready(resolved + ' li');
    const oldRows = await evaluate("Array.from(document.querySelectorAll('#projectBuildProblemsResolved li'), row => row.innerText)");
    assert.equal(oldRows.length, changes.resolved.length);
    changes.resolved.forEach((index, i) => {
      const old = previous.diagnostics[index];
      for (const field of [old.code, old.sourcePath, old.propertyPath]) assert.ok(oldRows[i].includes(field), oldRows[i]);
    });
    assert.equal(await evaluate("document.querySelectorAll('#projectBuildProblemsResolved button').length"), 0);
    await evaluate("document.querySelector('#projectBuildProblemChanges').scrollIntoView({block:'center'})");
    await capture('diagnostic-changes-' + (report.comparisons.length + 1) + '.png');
    const labels = {}, sourceLayouts = {};
    for (const locale of ['en', 'zh-CN', 'ja']) {
      await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(locale) + ')');
      const layout = await evaluate("(() => {const s=document.querySelector('#projectBuildProblemChanges'), r=s.getBoundingClientRect();"
        + "return {text:s.innerText, fits:r.left>=0 && r.right<=innerWidth && s.scrollWidth<=s.clientWidth+1,"
        + "expanded:document.querySelector('#projectBuildProblemsResolved').open};})()");
      assert.ok(layout.fits && layout.expanded, json(layout)); labels[locale] = layout.text;
      const detail = await evaluate("(() => {const e=document.getElementById('projectBuildProblemsBySource');"
        + "e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {open:e.open,viewport:innerWidth,"
        + "label:e.querySelector('summary').innerText,columns:e.querySelector('thead').innerText,"
        + "fits:r.left>=0 && r.right<=innerWidth && e.scrollWidth<=e.clientWidth+1"
        + " && Array.from(e.querySelectorAll('table,th,td')).every(c=>c.scrollWidth<=c.clientWidth+1)};})()");
      assert.ok(detail.open && detail.viewport === 390 && detail.fits && detail.label && detail.columns, json(detail));
      sourceLayouts[locale] = detail;
      await capture('diagnostic-sources-' + (report.comparisons.length + 1) + '-' + locale + '-390.png');
      const heading = await evaluate("['projectBuildTitle','projectBuildClose'].map(id=>document.getElementById(id).textContent)");
      assert.deepEqual(heading, { en: ['Build review', 'Back to source'], 'zh-CN': ['构建审查', '返回原文'],
        ja: ['ビルドの確認', '原文に戻る'] }[locale]);
      if (locale === 'zh-CN' && changes.added.length) {
        await call('Emulation.setDeviceMetricsOverride', { width: 1180, height: 1050, deviceScaleFactor: 1, mobile: false });
        await evaluate("document.querySelector('#projectBuildProblems').scrollIntoView({block:'start'})");
        await capture('diagnostic-changes-zh-CN.png');
        await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
      }
    }
    assert.equal(new Set(Object.values(labels)).size, 3);
    for (const key of ['label', 'columns']) assert.equal(new Set(Object.values(sourceLayouts).map(layout => layout[key])).size, 3);
    report.comparisons.push({ changes, summary, oldRows, labels, bySource, sourceLayouts });
    report.checks.push(current.diagnostics.length
      ? 'The file summary matched all three native counts for one member with a resolved, remaining and new issue. Its localized title and columns fit at 390 px.'
      : 'After all repairs the localized file summary stayed readable at 390 px, matched native counts and offered no stale source buttons or F8 steps.');
  }
  const pressProblemKey = async (previous = false) => {
    for (const type of ['keyDown', 'keyUp']) {
      await call('Input.dispatchKeyEvent', { type, key: 'F8', code: 'F8', windowsVirtualKeyCode: 119, modifiers: previous ? 8 : 0 });
    }
  };
  const cursor = () => evaluate("(() => {const e=document.querySelector('#docSourceEditor');"
    + "return {start:e.selectionStart,end:e.selectionEnd,focused:document.activeElement===e};})()");
  async function checkNavigationLayout(ids) {
    const layout = await evaluate(JSON.stringify(ids) + ".map(id=>{const e=document.getElementById(id);"
      + "e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();"
      + "return {id,visible:e.checkVisibility(),fits:innerWidth===390 && r.left>=0 && r.right<=innerWidth && e.scrollWidth<=e.clientWidth+1};})");
    assert.ok(layout.every(e => e.visible && e.fits), json(layout));
    return layout;
  }
  const fill = (suffix, value) => evaluate("(() => {const e=document.getElementById('projectBuildProblems" + suffix + "');"
    + "e.value=" + JSON.stringify(value) + ";e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));})()");
  const visible = () => evaluate("Array.from(document.querySelectorAll('#projectBuildDiagnostics li'))"
    + ".filter(e=>e.checkVisibility()).map(e=>+e.dataset.index)");

  const continuations = () => evaluate("Array.from(document.querySelectorAll('#projectBuildDiagnostics li[data-continuation]'),"
    + "row=>[Number(row.dataset.index),row.dataset.continuation])");
  const filters = () => evaluate("['Change','Severity','Search'].map(id=>document.getElementById('projectBuildProblems'+id).value)");
  const defaults = ['all', 'all', ''];
  const clearFilters = '#projectBuildProblemsClearFilters';
  const indicesRequest = (job, previous, group, level) => ({
    scope: 'host-task', expectedJobId: job.id, arguments: { job: job.id, previous, group, level },
    source: 'fn main(job: string, previous: string, group: string, level: string) = studio.task.diagnostic_indices('
      + 'job_id: job, previous_job_id: previous, change: group, severity: level)',
  });
  async function followContinuation(current) {
    const row = '#projectBuildDiagnostics li[data-index="1"]';
    const button = row + '[data-continuation="remaining"] .project-problem-source:focus';
    await ready('#projectBuildDialog[open][data-review] ' + button);
    assert.deepEqual(await continuations(), [[1, 'remaining']]);
    assert.deepEqual(await visible(), [0, 1]);
    const layouts = report.continuation = {};
    // The recheck finished in Japanese. Verify the automatic scroll before
    // doing anything that could move focus or scroll the list for the user.
    for (const locale of ['ja', 'en', 'zh-CN']) {
      if (locale !== 'ja') await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(locale) + ')');
      assert.equal(await shown(button), true);
      const layout = await evaluate("(() => {const b=document.activeElement,r=b.getBoundingClientRect();"
        + "const reason=b.closest('li').querySelector('.project-problem-continuation'),s=reason.getBoundingClientRect();"
        + "return {label:reason.innerText,visible:reason.checkVisibility(),viewport:innerWidth,"
        + "fits:r.left>=0 && r.right<=innerWidth && s.left>=0 && s.right<=innerWidth,"
        + "hit:b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};})()");
      assert.ok(layout.label && layout.visible && layout.viewport === 390 && layout.fits && layout.hit, json(layout));
      layouts[locale] = layout;
      await capture('continuation-remaining-' + locale + '-390.png');
    }
    assert.equal(new Set(Object.values(layouts).map(layout => layout.label)).size, 3);
    report.checks.push('After speed was repaired, the review focused remaining color ahead of new size. The reason was localized and the focused button reachable at 390 px in all three languages.');

    // A generic jump to the first visible row would select size instead.
    const { sourceRange, propertyPath } = current.diagnostics[1];
    assert.equal(propertyPath, '/actors/0/color');
    const start = normalized(firstSave.slice(0, sourceRange.start)).length;
    const end = normalized(firstSave.slice(0, sourceRange.end)).length;
    await pressProblemKey();
    await wait(async () => {
      const c = await cursor();
      return c.focused && c.start === start && c.end === end && !(await editor()).loading;
    }, 'F8 from the automatically focused color row');
    assert.equal(await sourceText(), normalized(firstSave));
    assert.match((await sourceText()).slice(start, end), /invalid/);
    await click('#sourceReviewBack');
    await ready('#projectBuildDialog[open][data-review] ' + row + ' .project-problem-source:focus');
    assert.equal((await state()).job.id, current.id);
    assert.deepEqual(await filters(), ['all', 'error', '/actors/0/']);
    assert.equal(report.posts.length, 2); assert.equal(report.saves.length, 1);
    assert.deepEqual(await authors(), report.after);
    await fill('Search', '/color');
    assert.deepEqual(await continuations(), []); assert.deepEqual(await visible(), [1]);
    await fill('Search', '/actors/0/');
    assert.deepEqual(await continuations(), []); assert.deepEqual(await visible(), [0, 1]);
    report.checks.push('F8 selected the exact color range. Returning focused the same row without another plan or save. Manual filtering left no automatic marker.');
  }
  async function followCounts(previous, current) {
    const button = group => '#projectBuildProblemsSourceRows td button[data-change="' + group + '"]';
    const restore = '#projectBuildProblemsRestoreFilters';
    const choices = async () => [...await filters(), await evaluate("document.getElementById('projectBuildProblemsSource').value")];
    const original = await choices();
    assert.deepEqual(original, ['all', 'error', '/actors/0/', '']);
    assert.equal(await shown(restore), false);
    const counts = report.countNavigation = { steps: [], layouts: {} };
    for (const [group, index] of [['added', 0], ['remaining', 1]]) {
      const result = await lese({ scope: 'host-task', expectedJobId: current.id,
        arguments: { job: current.id, prior: previous.id, group, path: sourcePath },
        source: 'fn main(job: string, prior: string, group: string, path: string) = studio.task.source_diagnostic_indices('
          + 'job_id: job, previous_job_id: prior, change: group, severity: "all", source_path: path)' });
      assert.deepEqual(result, { jobId: current.id, previousJobId: previous.id, backendId: current.backendId,
        targetId: assemblyId, targetKind: 'project', severity: 'all', change: group, sourcePath, indices: [index] });
      await click(button(group));
      assert.equal(await evaluate('document.activeElement.id'), 'projectBuildProblemsSummary');
      const selected = [group, 'all', '', sourcePath];
      assert.deepEqual(await choices(), selected);
      assert.deepEqual(await visible(), result.indices);
      await ready(restore);

      // Use the keyboard from the results summary. The filtered list has one
      // item but the remaining diagnostic is still row 1 in the full report.
      await pressProblemKey();
      const { sourceRange, propertyPath } = current.diagnostics[index];
      const start = normalized(firstSave.slice(0, sourceRange.start)).length;
      const end = normalized(firstSave.slice(0, sourceRange.end)).length;
      await wait(async () => {
        const c = await cursor();
        return c.focused && c.start === start && c.end === end && !(await editor()).loading;
      }, 'F8 from ' + group + ' count to ' + propertyPath);
      assert.equal(await sourceText(), normalized(firstSave));
      await click('#sourceReviewBack');
      await ready('#projectBuildDialog[open][data-review]');
      await ready('#projectBuildDiagnostics li[data-index="' + index + '"] .project-problem-source:focus');
      assert.deepEqual(await choices(), selected);
      assert.deepEqual(await visible(), result.indices);
      await ready(restore);
      assert.equal((await state()).job.id, current.id);
      counts.steps.push({ result, start, end, propertyPath });
    }
    report.checks.push('F8 from Added and Remaining opened the exact native size and color ranges. Returning kept the count filter and focused the original row each time.');

    for (const locale of ['zh-CN', 'en', 'ja']) {
      await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(locale) + ')');
      const layout = await evaluate("Array.from(document.querySelectorAll('#projectBuildProblemsSourceRows td button,#projectBuildProblemsRestoreFilters'),"
        + "b=>{b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();"
        + "return {key:b.dataset.change||'restore',label:b.getAttribute('aria-label')||b.innerText,"
        + "fits:innerWidth===390 && r.left>=0 && r.right<=innerWidth && b.scrollWidth<=b.clientWidth+1,"
        + "hit:b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};})");
      assert.deepEqual(layout.map(item => item.key), ['remaining', 'added', 'restore']);
      assert.ok(layout.every(item => item.label && item.fits && item.hit), json(layout));
      counts.layouts[locale] = layout;
      await capture('restore-count-filters-' + locale + '-390.png');
    }
    for (const i of [0, 1, 2]) assert.equal(new Set(Object.values(counts.layouts).map(layout => layout[i].label)).size, 3);
    await click(restore);
    assert.ok(await evaluate("document.activeElement.matches(" + JSON.stringify(button('added')) + ")"));
    assert.deepEqual(await choices(), original);
    assert.deepEqual(await visible(), [0, 1]);
    assert.equal(await shown(restore), false);
    assert.equal(posts().length, 2); assert.equal(report.saves.length, 1);
    assert.deepEqual(await authors(), report.after);
    report.checks.push('The localized count and restore controls were reachable at 390 px. Restore returned to the first count and recovered the original filters without another plan or save.');
  }
  async function recheckFiltered(earlier, middle) {
    // Size is new only once. The same filter must yield no matches on the
    // next report, even though the field and its index are still present.
    await fill('Search', '/size'); await fill('Severity', 'error'); await fill('Change', 'added');
    const active = ['added', 'error', '/size'];
    const original = indicesRequest(middle, earlier.id, 'added', 'error');
    const before = await lese(original);
    assert.deepEqual(before.indices, [0]); assert.deepEqual(await visible(), before.indices);
    await click('#projectBuildProblemsNext');
    await wait(() => evaluate("!document.querySelector('dialog[open]') && document.activeElement === document.querySelector('#docSourceEditor')"),
      'filtered source focus before recheck');
    await ready('#sourceReviewReturn');
    await click('#sourceReviewReturn');
    await ready('#projectBuildProblemChanges[data-remaining="2"]');
    const { job } = await state();
    assert.notEqual(job.id, middle.id); assert.equal(job.previousPlanJobId, middle.id);
    assert.deepEqual(await continuations(), []);
    assert.deepEqual(job.selection, middle.selection);
    assert.equal(posts().length, 3); assert.deepEqual(posts()[2].payload, posts()[1].payload);
    assert.deepEqual(await filters(), active);
    const after = await lese(indicesRequest(job, middle.id, 'added', 'error'));
    assert.equal(after.jobId, job.id); assert.equal(after.previousJobId, middle.id);
    assert.deepEqual(after.indices, []); assert.deepEqual(await visible(), after.indices);
    const stale = await evaluate("(await import('/web/modules/app-doc-service.js')).requestLeselangControl("
      + JSON.stringify({ action: 'run', ...original }) + ").catch(e=>({status:e.status,code:e.code}))");
    assert.deepEqual(stale, { status: 409, code: 'leselang_task_changed' });
    assert.equal(await shown('#projectBuildProblemsEmpty'), true);
    assert.ok(await evaluate("['Previous','Next'].every(id=>document.getElementById('projectBuildProblems'+id).disabled)"));
    await evaluate("document.querySelector('#projectBuildProblemsSearch').focus()");
    await pressProblemKey(); await pressProblemKey(true);
    assert.equal(await shown('#projectBuildDialog[open]'), true);
    await checkNavigationLayout(['projectBuildProblemsClearFilters']);
    await capture('retained-no-match-zh-CN-390.png');
    report.checks.push('A repeated review retained change, severity and search with zero matching rows. Both F8 directions stayed idle. Native indices used the new pair of jobs and the stale request was rejected.');

    await click(clearFilters);
    assert.deepEqual(await filters(), defaults); assert.equal(await shown(clearFilters), false);
    assert.deepEqual(await visible(), [0, 1]);
    await fill('Change', 'remaining'); await fill('Severity', 'error'); await fill('Search', '/actors/0/');
    const remaining = await lese(indicesRequest(job, middle.id, 'remaining', 'error'));
    assert.deepEqual(remaining.indices, [0, 1]); assert.deepEqual(await visible(), remaining.indices);
    assert.equal(posts().length, 3); assert.equal(report.saves.length, 1);
    assert.deepEqual(await authors(), report.after);
    report.retainedFilters = { active, before, after, stale, remaining };
    report.checks.push('Clear filters revealed both problems without another plan. The next filtered order matched the native remaining indices.');
    return job;
  }
  async function navigateProblems(earlier, middle) {
    const navigation = report.navigation = { filters: [], steps: [] };
    await ready('#projectBuildProblemsChange');
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage('zh-CN')");
    for (const [change, indices] of [['added', [0]], ['remaining', [1]], ['all', [0, 1]]]) {
      const previousJobId = change === 'all' ? '' : earlier.id;
      const result = await lese(indicesRequest(middle, previousJobId, change, 'all'));
      assert.deepEqual(result, { jobId: middle.id, previousJobId, backendId: middle.backendId, targetId: assemblyId,
        targetKind: 'project', severity: 'all', change, indices });
      await fill('Change', change);
      assert.deepEqual(await visible(), result.indices);
      navigation.filters.push(result);
      if (change !== 'remaining') continue;
      await fill('Search', '/size'); assert.deepEqual(await visible(), []);
      await fill('Search', '/color'); assert.deepEqual(await visible(), [1]);
      await fill('Severity', 'warning'); assert.deepEqual(await visible(), []);
      assert.ok(await evaluate("['Previous','Next'].every(id=>document.getElementById('projectBuildProblems'+id).disabled)"));
      await fill('Severity', 'error'); assert.deepEqual(await visible(), [1]);
      assert.equal(await evaluate("document.querySelector('#projectBuildProblemChanges').innerText"), report.comparisons[0].labels['zh-CN']);
      navigation.panel = await checkNavigationLayout(['projectBuildProblemsChange', 'projectBuildProblemsPrevious', 'projectBuildProblemsNext']);
      await evaluate("document.querySelector('#projectBuildProblemsFilters').scrollIntoView({block:'center'})");
      await capture('diagnostic-navigation-zh-CN-390.png');
      await fill('Search', ''); await fill('Severity', 'all');
    }
    report.checks.push('Native diagnostic indices matched the visible new, remaining and all source rows. Search and severity intersected without changing global totals.');

    const rechecked = await recheckFiltered(earlier, middle);
    await evaluate("document.querySelector('#projectBuildProblemsSearch').focus()");
    for (const [key, index] of [['F8', 0], ['Shift+F8', 1], ['F8', 0]]) {
      await pressProblemKey(key === 'Shift+F8');
      const { sourceRange, propertyPath } = rechecked.diagnostics[index];
      const start = normalized(firstSave.slice(0, sourceRange.start)).length;
      const end = normalized(firstSave.slice(0, sourceRange.end)).length;
      await wait(async () => {
        const c = await cursor();
        return c.focused && c.start === start && c.end === end && !(await editor()).loading;
      }, key + ' to ' + propertyPath);
      await ready('#sourceDiagnosticPanel[data-status="exact"]');
      await ready('#sourceProblemNext'); await ready('#sourceProblemPrevious');
      const position = await evaluate("document.querySelector('#sourceProblemPosition').innerText");
      assert.ok(position.replace(/\s/g, '').includes((index + 1) + '/2'), position);
      navigation.steps.push({ key, index, propertyPath, position, start, end });
      if (index === 1) {
        await capture('diagnostic-source-navigation-zh-CN-390.png');
        navigation.source = await checkNavigationLayout(['sourceProblemPrevious', 'sourceProblemPosition', 'sourceProblemNext']);
      }
    }
    assert.equal(await sourceText(), normalized(firstSave)); assert.equal(report.saves.length, 1); assert.equal(posts().length, 3);
    assert.deepEqual(await authors(), report.after);
    report.checks.push('F8 from the search field selected size. Shift+F8 and F8 wrapped between exact current color and size ranges at 390 pixels without a save or plan.');
    for (const [button, expected] of [['Previous', 1], ['Next', 0]]) {
      await click('#sourceProblem' + button);
      const position = navigation.steps[expected];
      await wait(async () => {
        const c = await cursor();
        return c.focused && c.start === position.start && c.end === position.end;
      }, 'source button to ' + position.propertyPath);
    }
    assert.equal((await state()).job.id, rechecked.id); assert.equal(posts().length, 3);
    report.checks.push('Both source buttons navigated the same filtered order without starting any job.');
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage('ja')");
    return rechecked;
  }
  await click('#docList button[data-path*="scripts/checkpoint"]');
  await wait(async () => (await editor()).path?.includes('scripts/checkpoint'), 'unrelated source active');
  await click('#worldBrowserBtn');
  const original = await select(assemblyId, targetPath, 'project');
  await click(review);
  await ready('#projectBuildDialog[open][data-review] .project-problem-source');
  assert.deepEqual(await continuations(), []);
  assert.equal(posts().length, 1); assert.deepEqual(posts()[0].payload, original);
  const { job } = await state();
  assert.equal(job.targetId, assemblyId); assert.equal(job.kind, 'plan'); assert.equal(job.status, 'failed');
  assert.deepEqual(job.diagnostics.map(d => d.propertyPath), mixed ? ['/actors/0/color', '/actors/0/speed'] : ['/actors/0/speed']);
  const index = job.diagnostics.length - 1, diagnostic = job.diagnostics[index];
  assert.equal(diagnostic.code, 'build_actor_value'); assert.equal(diagnostic.objectId, memberId);
  assert.equal(diagnostic.sourcePath, sourcePath); assert.equal(diagnostic.propertyPath, '/actors/0/speed');
  assert.equal(diagnostic.sourceRange.exact, true); assert.equal(diagnostic.sourceRange.encoding, 'utf-16');
  assert.equal(broken.slice(diagnostic.sourceRange.start, diagnostic.sourceRange.end), '-17');
  const native = await lese({ scope: 'host-task', expectedJobId: job.id, arguments: { job: job.id },
    source: 'fn main(job: string) = studio.task.diagnostic(job_id: job, index: ' + index + ')' });
  assert.equal(native.jobId, job.id); assert.equal(native.targetId, assemblyId); assert.equal(native.targetKind, 'project');
  assert.equal(native.index, index); assert.equal(native.count, job.diagnostics.length);
  for (const field of ['sourcePath', 'propertyPath', 'sourceRevision', 'sourceRange', 'code', 'severity']) {
    assert.deepEqual(native[field], diagnostic[field], field);
  }
  report.diagnostic = native;
  report.checks.push('A failed plan identified the non-entry member. The native task read matched its exact saved source range and assembly target.');
  await capture('failed-plan.png');
  if (mixed) {
    await fill('Search', '/actors/0/'); await fill('Severity', 'error');
    assert.deepEqual(await visible(), [0, 1]);
  }

  await click('#projectBuildDiagnostics li[data-index="' + index + '"] .project-problem-source');
  await ready('#sourceDiagnosticPanel[data-status="exact"]');
  await wait(() => evaluate("document.activeElement === document.querySelector('#docSourceEditor') && !document.querySelector('dialog[open]')"),
    'source focus after closing both dialogs');
  const selection = await evaluate("(() => {const e = document.querySelector('#docSourceEditor');"
    + "return {start:e.selectionStart,end:e.selectionEnd,text:e.value.slice(e.selectionStart,e.selectionEnd)};})()");
  const offset = broken.replaceAll('\r\n', '\n').indexOf('-17');
  assert.deepEqual(selection, { start: offset, end: offset + 3, text: '-17' });
  report.selection = selection;
  assert.ok((await editor()).path.includes('scenes/demo'));
  assert.deepEqual(await authors(), report.before);
  report.checks.push('The editor selected only -17 after the Unicode title, BOM and CRLF conversion. Navigation changed no files.');
  await capture('source-location.png');
  await call('Input.insertText', { text: '0' });
  await wait(async () => (await editor()).dirty, 'ordinary source edit');
  assert.equal(await sourceText(), normalized(speedFixed));
  if (mixed) await replaceFieldToken('size', '80', '-111');
  assert.ok(await shown('#sourceReviewReturn'));
  assert.equal(await evaluate("document.querySelector('#sourceReviewReturn').disabled"), true);
  await evaluate("document.querySelector('#sourceReviewReturn').click()");
  assert.equal(report.saves.length, 0); assert.equal(posts().length, 1);
  assert.deepEqual(await authors(), report.before);
  report.checks.push('The return action stayed disabled for the unsaved draft. No plan or save was dispatched by editing.');

  await saveAndWait(firstSave, 1, 1);
  report.after = await authors();
  assert.notEqual(report.before[sourcePath], report.after[sourcePath]);
  assert.deepEqual(report.after, { ...report.before, [sourcePath]: report.after[sourcePath] });
  assert.equal((await state()).job.id, job.id); assert.equal(posts().length, 1);
  if (mixed) report.checks.push('The first ordinary Save fixed speed, retained invalid color and introduced a size error. All three share one diagnostic code.');
  else report.checks.push('One revision-checked Save changed only the member speed. Its BOM, CRLF, the registry and assembly stayed intact. No automatic recheck occurred.');

  // Issue both gestures in one turn so the World response cannot win a timing race.
  const superseded = await evaluate(`(() => {
    const button = document.querySelector('#sourceReviewReturn');
    button.click();
    const pending = button.disabled && document.querySelector('#sourceReviewPanel').getAttribute('aria-busy') === 'true';
    const editor = document.querySelector('#docSourceEditor');
    editor.focus(); editor.click(); editor.setSelectionRange(1, 4);
    return pending;
  })()`);
  assert.equal(superseded, true);
  await ready('#sourceReviewReturn');
  assert.equal(await evaluate(`(() => {
    const editor = document.querySelector('#docSourceEditor');
    return !document.querySelector('dialog[open]') && document.activeElement === editor
      && editor.selectionStart === 1 && editor.selectionEnd === 4;
  })()`), true);
  assert.equal(posts().length, 1); assert.equal((await state()).job.id, job.id);
  assert.deepEqual(await authors(), report.after);
  report.checks.push('A source click during the pending lookup kept the new selection and focus. No plan started or author bytes changed.');

  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await wait(() => evaluate("document.querySelector('#docSourceEditor').closest('.is-sidebar-collapsed') !== null"), 'sidebar collapsed after resize');
  for (const language of ['zh-CN', 'en', 'ja']) {
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(language) + ')');
    await ready('#sourceReviewReturn');
    const layout = await evaluate("(() => {const b=document.querySelector('#sourceReviewReturn');b.scrollIntoView({block:'center'});"
      + "const r=b.getBoundingClientRect(), x=r.left+r.width/2,y=r.top+r.height/2;return {label:b.textContent,viewport:innerWidth,left:r.left,right:r.right,"
      + "x,y,hit:b.contains(document.elementFromPoint(x,y)),"
      + "fits:r.left>=0 && r.right<=innerWidth && b.scrollWidth<=b.clientWidth+1};})()");
    assert.ok(layout.viewport === 390 && layout.fits && layout.hit, json(layout));
    report.layouts[language] = layout;
    await capture('repair-return-' + language + '-390.png');
  }
  assert.equal(new Set(Object.values(report.layouts).map(layout => layout.label)).size, 3);
  report.checks.push('The return action survived the index refresh and language changes at 390 pixels in Chinese, English and Japanese.');
  let fresh = await commandFor(assemblyId, targetPath, 'project');
  assert.notEqual(fresh.selection.revision, original.selection.revision);
  assert.equal(fresh.selection.sourceRevision, original.selection.sourceRevision);
  assert.equal(posts().length, 1);
  const { x, y } = report.layouts.ja;
  for (const type of ['mousePressed', 'mouseReleased']) {
    await call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  }
  let previous = job;
  if (mixed) {
    await ready('#projectBuildDiagnostics li[data-change=added] .project-problem-source');
    assert.equal(posts().length, 2); assert.deepEqual(posts()[1].payload, fresh);
    const { job: middle } = await state();
    assert.equal(middle.status, 'failed'); assert.equal(middle.targetId, assemblyId);
    assert.deepEqual(middle.diagnostics.map(d => d.propertyPath), ['/actors/0/size', '/actors/0/color']);
    assert.ok([...job.diagnostics, ...middle.diagnostics].every(d => d.code === 'build_actor_value'));
    assert.notEqual(job.diagnostics[0].sourceRevision, middle.diagnostics[1].sourceRevision);
    assert.notEqual(job.diagnostics[0].sourceRange.start, middle.diagnostics[1].sourceRange.start);
    assert.deepEqual(await filters(), ['all', 'error', '/actors/0/']);
    await followContinuation(middle);
    await verifyChanges(job, middle, { resolved: [1], remaining: [1], added: [0] });
    await followCounts(job, middle);
    report.checks.push('The browser and VM matched color across changed indices and offsets, reported speed resolved and marked size new.');
    assert.deepEqual(await filters(), ['all', 'error', '/actors/0/']);
    report.checks.push('Search and severity survived Save, recheck and language changes as the reported fields moved.');
    await click(clearFilters);
    previous = await navigateProblems(job, middle);
    await ready('#sourceDiagnosticPanel[data-status="exact"]');
    await wait(() => evaluate("document.activeElement === document.querySelector('#docSourceEditor') && !document.querySelector('dialog[open]')"),
      'open the newly reported field');
    const selected = await evaluate("(() => {const e = document.querySelector('#docSourceEditor'); return e.value.slice(e.selectionStart,e.selectionEnd);})()");
    assert.deepEqual(JSON.parse(selected), [-111, 80]);
    await replaceFieldToken('size', '-111', '80');
    const draft = await sourceText(), beforeKeys = await cursor();
    assert.equal((await editor()).dirty, true);
    assert.ok(await evaluate("['Previous','Next'].every(id=>document.getElementById('sourceProblem'+id).disabled)"));
    await pressProblemKey(); await pressProblemKey(true);
    assert.deepEqual(await cursor(), beforeKeys);
    assert.equal(await sourceText(), draft); assert.equal((await editor()).dirty, true);
    assert.deepEqual(await authors(), report.after);
    assert.equal(report.saves.length, 1); assert.equal(posts().length, 3);
    await replaceFieldToken('color', 'invalid', '#ffffff');
    await saveAndWait(repaired, 2, 3);
    assert.equal(await shown('#sourceProblemNext'), false);
    assert.equal(await shown('#sourceProblemPrevious'), false);
    report.checks.push('Dirty-source shortcuts protected the draft and caret. Save retired the previous navigation list before the next explicit review.');
    report.after = await authors();
    assert.deepEqual(report.after, { ...report.before, [sourcePath]: report.after[sourcePath] });
    assert.equal((await state()).job.id, previous.id);
    fresh = await commandFor(assemblyId, targetPath, 'project');
    assert.notEqual(fresh.selection.revision, previous.selection.revision);
    await click('#sourceReviewReturn');
  }
  const saves = mixed ? 2 : 1, plans = mixed ? 4 : 2;
  await ready('#projectBuildDialog[open][data-review] #projectBuildPlanSummary');
  await ready('#projectBuildReviewContinue');
  assert.equal(posts().length, plans); assert.deepEqual(posts().at(-1).payload, fresh);
  const { job: current, latestBuild, projects } = await state();
  assert.notEqual(current.id, job.id); assert.equal(current.status, 'succeeded', json(current.diagnostics));
  assert.equal(current.targetId, assemblyId); assert.deepEqual(current.selection, fresh.selection);
  assert.equal(current.plan.kind, 'project'); assert.equal(current.plan.entrySceneId, entrySceneId);
  assert.equal(current.plan.sceneCount, 2); assert.deepEqual(current.diagnostics, []);
  assert.deepEqual(await continuations(), []);
  assert.equal(await evaluate("document.querySelector('#projectBuildScene').value"), assemblyId);
  assert.equal(await shown('#projectBuildProblems'), true);
  assert.deepEqual(await filters(), defaults);
  assert.equal(await shown(clearFilters), false);
  await verifyChanges(previous, current, { resolved: previous.diagnostics.map((_, i) => i), remaining: [], added: [] });
  report.checks.push('The clean review listed the immediately preceding problems as resolved, without stale navigation. The native task read agreed.');
  assert.deepEqual(projects, []); assert.equal(latestBuild, null);
  assert.deepEqual(report.posts.map(row => row.payload.action), Array(plans).fill('plan'));
  report.rechecked = { jobId: current.id, targetId: current.targetId, selection: current.selection, plan: current.plan };
  assert.equal(await evaluate("document.querySelector('#projectBuildClose').textContent"), '原文に戻る');
  await call('Emulation.clearDeviceMetricsOverride');
  await evaluate("(await import('/web/i18n/index.js')).applyLanguage('zh-CN')");
  await capture('rechecked-assembly.png');
  report.checks.push('Each return click matched a fresh native build-review request. The original assembly passed with both members and its distinct entry scene.');
  await click('#projectBuildClose');
  await wait(() => evaluate("!document.querySelector('dialog[open]')"), 'return to repaired editor');
  assert.ok((await editor()).path.includes('scenes/demo'));
  assert.equal(await shown('#sourceDiagnosticPanel'), false);
  assert.match(await evaluate("document.querySelector('#sourceReviewStatus').textContent"), /已重新审查/);
  assert.equal(report.saves.length, saves);
  assert.deepEqual(await authors(), report.after);
  assert.deepEqual(report.errors, []);
  report.checks.push('Closing the successful review returned to the repaired source. No generation, execution or additional write occurred.');
  // Change only the saved bytes behind the editor. The new World must not
  // silently bind this session to somebody else's revision.
  try {
    await fs.writeFile(sourceFile, repaired + '\n');
    await click('#sourceReviewReturn');
    await wait(() => evaluate("document.querySelector('#sourceReviewStatus').textContent.includes('修复文件已变化')"), 'stale saved source');
    assert.equal(posts().length, plans); assert.equal(report.saves.length, saves);
    assert.equal((await state()).job.id, current.id);
    assert.equal(await evaluate("document.querySelector('#docSourceEditor').value"), repaired.replaceAll('\r\n', '\n'));
    assert.equal(await fs.readFile(sourceFile, 'utf8'), repaired + '\n');
    assert.deepEqual(report.errors, []);
    await capture('repair-source-conflict.png');
  } finally {
    await fs.writeFile(sourceFile, repaired);
  }
  assert.deepEqual(await authors(), report.after);
  report.checks.push('A subsequent external edit blocked another review. The editor, disk change and last accepted job were preserved.');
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
