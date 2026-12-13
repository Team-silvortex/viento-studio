// The same property can occur in several assembly members. Recheck after a
// Save shifts both row indices, then walk the new order across actual files.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { projectAssemblyAuthor } from './helpers/project-assembly-backend-fixture.mjs';
import { json } from './helpers/world-behavior-create-fixture.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';

const output = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-cross-source-'));
const report = { startedAt: new Date().toISOString(), status: 'running', node: process.version,
  checks: [], errors: [], posts: [], saves: [], screenshots: [], steps: [], returns: [], sourceSummaries: [] };
const cleanups = [], fixture = { after: fn => cleanups.push(fn) };
let browser;
try {
  const { temporary, author, assemblyId } = await projectAssemblyAuthor(fixture, { entry: 'audio' });
  const members = ['documents/scenes/demo.json', 'documents/scenes/audio.json'];
  const files = members.map(name => path.join(author, name));
  const speeds = [-17, -253];
  const sources = [];
  for (const [index, file] of files.entries()) {
    const scene = JSON.parse(await fs.readFile(file, 'utf8'));
    scene.actors[0].speed = speeds[index];
    if (!index) scene.actors[0].color = 'invalid';
    const text = json(scene);
    await fs.writeFile(file, text);
    sources.push(text);
  }
  browser = await openBuildEditor({ fixture, temporary, author, output, report, checkIndexStartup: true });
  const { call, evaluate, ready, click, review, state, select, active, authors, lese } = browser;
  const cursor = () => evaluate("(() => { const e=document.getElementById('docSourceEditor');"
    + "return {focus:document.activeElement===e,start:e.selectionStart,end:e.selectionEnd,text:e.value}; })()");
  async function openSpeed(index, backwards = false) {
    for (const type of ['keyDown', 'keyUp']) {
      await call('Input.dispatchKeyEvent', { type, key: 'F8', code: 'F8', windowsVirtualKeyCode: 119, modifiers: backwards ? 8 : 0 });
    }
    await waitForSpeed(index);
  }
  async function waitForSpeed(index) {
    await wait(async () => {
      const c = await cursor();
      return c.focus && c.text === sources[index] && c.text.slice(c.start, c.end) === String(speeds[index]);
    }, 'source range in ' + members[index]);
  }
  async function step(index, backwards = false) {
    await openSpeed(index, backwards);
    const position = await evaluate("document.getElementById('sourceProblemPosition').textContent");
    assert.ok(position.includes((index + 1) + ' / 2'), position);
    report.steps.push({ path: await active(), position, start: (await cursor()).start });
  }
  report.editorFiles = [];
  async function moveEditorFile(direction, job, index, singleFile, point) {
    const selector = '#sourceFile' + direction;
    await ready(selector);
    const target = await evaluate('document.querySelector(' + JSON.stringify(selector) + ').title');
    assert.ok(target.includes(members[index]), target);
    const posts = report.posts.length, saves = report.saves.length;
    if (point) {
      for (const type of ['mousePressed', 'mouseReleased']) {
        await call('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button: 'left', clickCount: 1 });
      }
    } else await click(selector);
    await waitForSpeed(index);
    await ready('#sourceFileNext');
    const edited = await evaluate("(await import('/web/modules/app-state.js')).appState.activeEditSource");
    assert.equal(edited.replace(/^docs-standard\//, ''), members[index]);
    const row = job.diagnostics.findIndex(d => d.sourcePath === members[index] && d.propertyPath === '/actors/0/speed');
    assert.ok(row >= 0);
    const { start, end } = await cursor();
    const range = job.diagnostics[row].sourceRange;
    assert.deepEqual([start, end], [range.start, range.end]);
    const position = await evaluate("document.getElementById('sourceFilePosition').innerText");
    assert.ok(position.includes((index + 1) + ' / 2'), position);
    assert.equal(await evaluate("document.getElementById('sourceProblemSteps').hidden"), singleFile);
    if (!singleFile) {
      const ordinal = await evaluate("document.getElementById('sourceProblemPosition').textContent");
      assert.ok(ordinal.includes((index + 1) + ' / 2'), ordinal);
    }
    assert.equal(await evaluate("!document.querySelector('dialog[open]')"), true);
    assert.equal(report.posts.length, posts); assert.equal(report.saves.length, saves);
    report.editorFiles.push({ direction, target, path: edited, job: job.id, row, position, start, end, singleFile });
  }
  const back = '#sourceReviewBack';
  const backState = () => evaluate("(() => {const b=document.querySelector('#sourceReviewBack');return {hidden:b.hidden,disabled:b.disabled};})()");
  const fill = (suffix, value) => evaluate("(() => {const e=document.getElementById('projectBuildProblems" + suffix + "');"
    + "e.value=" + JSON.stringify(value) + ";e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));})()");
  const choices = () => evaluate("['Severity','Change','Search','Source'].map(key=>document.getElementById('projectBuildProblems'+key).value)");
  const visibleRows = () => evaluate("Array.from(document.querySelectorAll('#projectBuildDiagnostics li'))"
    + ".filter(e=>e.checkVisibility()).map(e=>Number(e.dataset.index))");
  const continuations = () => evaluate("Array.from(document.querySelectorAll('#projectBuildDiagnostics li[data-continuation]'),"
    + "row=>[Number(row.dataset.index),row.dataset.continuation])");
  const filePosition = () => evaluate("document.getElementById('projectBuildProblemsSourcePosition').innerText");
  const fileStepsDisabled = () => evaluate("['Previous','Next'].every(key=>document.getElementById('projectBuildProblems'+key+'Source').disabled)");
  report.fileSteps = [];
  async function moveFile(direction, index, rows, twoMatches = true) {
    const selector = '#projectBuildProblems' + direction + 'Source';
    const previous = await active(), filters = (await choices()).slice(0, 3);
    await ready(selector);
    const target = await evaluate('document.querySelector(' + JSON.stringify(selector) + ').title');
    assert.ok(target.includes(members[index]), target);
    await click(selector);
    assert.ok(await evaluate("document.querySelector('#projectBuildDialog[open][data-review]')?.checkVisibility()"));
    assert.equal(await active(), previous);
    assert.deepEqual(await choices(), [...filters, members[index]]);
    assert.deepEqual(await visibleRows(), rows);
    const position = await filePosition();
    if (twoMatches) assert.ok(position.includes((index + 1) + ' / 2'), position);
    report.fileSteps.push({ direction, target, filters, rows, position });
  }
  async function assertSources() {
    const paths = await evaluate("Array.from(document.getElementById('projectBuildProblemsSource').options,option=>option.value)");
    assert.deepEqual(paths.toSorted(), ['', ...members].toSorted());
  }
  const sourceRows = () => evaluate("Array.from(document.querySelectorAll('tbody#projectBuildProblemsSourceRows > tr'),"
    + "({dataset:d})=>({sourcePath:d.sourcePath,resolved:+d.resolved,remaining:+d.remaining,added:+d.added}))");
  async function verifySourceSummary(previous, job, expected) {
    const native = await lese({ scope: 'host-task', expectedJobId: job.id, arguments: { job: job.id, prior: previous.id },
      source: 'fn main(job: string, prior: string) = studio.task.diagnostic_sources(job_id: job, previous_job_id: prior, offset: 0)' });
    assert.deepEqual(native, { jobId: job.id, previousJobId: previous.id, backendId: job.backendId,
      targetId: assemblyId, targetKind: 'project', offset: 0, total: expected.length, nextOffset: null, sources: expected });
    if (!await evaluate("document.getElementById('projectBuildProblemsBySource').open")) {
      await click('details#projectBuildProblemsBySource > summary');
    }
    await ready('#projectBuildProblemsSourceRows > tr');
    assert.deepEqual(await sourceRows(), native.sources);
    const buttons = await evaluate("Array.from(document.querySelectorAll('#projectBuildProblemsSourceRows td button'),"
      + "b=>[b.closest('tr').dataset.sourcePath,b.dataset.change,Number(b.innerText)])");
    assert.deepEqual(buttons, expected.flatMap(row => ['remaining', 'added']
      .filter(group => row.sourcePath && row[group]).map(group => [row.sourcePath, group, row[group]])));
    report.sourceSummaries.push(native);
    return native.sources;
  }
  async function toggleSource(rows, index, expectedPath, indices) {
    const otherFilters = (await choices()).slice(0, 3);
    await click('#projectBuildProblemsSourceRows > tr:nth-child(' + (index + 1) + ') th button');
    assert.deepEqual(await choices(), [...otherFilters, expectedPath]);
    assert.deepEqual(await visibleRows(), indices);
    assert.deepEqual(await sourceRows(), rows);
  }
  async function returnToReport(job, visible, index, change, sourcePath = '', editFilters) {
    const before = await cursor(), source = await active(), hashes = await authors();
    const posts = report.posts.length, saves = report.saves.length;
    await click(back);
    await ready('#projectBuildDialog[open][data-review]');
    const target = '#projectBuildDiagnostics li[data-index="' + index + '"] .project-problem-source';
    await wait(() => evaluate("document.activeElement.matches(" + JSON.stringify(target) + ")"), 'restored issue focus');
    const filters = await choices();
    assert.deepEqual(filters, ['error', change, '/speed', sourcePath]);
    await assertSources();
    const rows = await visibleRows();
    assert.deepEqual(rows, visible);
    assert.equal(await evaluate("document.getElementById('projectBuildScene').value"), assemblyId);
    const native = await lese({ scope: 'host-task', expectedJobId: job.id, arguments: { job: job.id },
      source: 'fn main(job: string) = studio.task.diagnostic(job_id: job, index: ' + index + ')' });
    assert.equal(native.jobId, job.id); assert.equal(native.index, index);
    assert.equal(native.targetId, assemblyId); assert.deepEqual(native.selection, job.selection);
    assert.equal(native.sourcePath, job.diagnostics[index].sourcePath);
    assert.deepEqual(native.sourceRange, job.diagnostics[index].sourceRange);
    assert.equal(native.sourceRevision, job.diagnostics[index].sourceRevision);
    await editFilters?.();
    await click('#projectBuildClose');
    await wait(() => evaluate("!document.querySelector('dialog[open]') && "
      + "(document.activeElement.matches('#docSourceEditor') || document.activeElement.closest('#sourceReviewPanel') !== null)"),
      'return to inspected source');
    assert.equal(await active(), source);
    const after = await cursor();
    assert.deepEqual([after.text, after.start, after.end], [before.text, before.start, before.end]);
    assert.equal((await state()).job.id, job.id);
    assert.equal(report.posts.length, posts); assert.equal(report.saves.length, saves);
    assert.deepEqual(await authors(), hashes);
    report.returns.push({ source, filters, rows, native, posts, saves });
  }
  await click('#worldBrowserBtn');
  await select(assemblyId, 'documents/projects/demo.json', 'project');
  await click(review); await ready('.project-problem-source');
  const first = (await state()).job;
  assert.deepEqual(await continuations(), []);
  assert.deepEqual(first.diagnostics.map(row => row.sourcePath), [members[0], ...members]);
  await fill('Severity', 'error'); await fill('Search', '/speed');
  await evaluate("document.getElementById('projectBuildProblemsSearch').focus()");
  await step(0);
  report.checks.push('Search matched the same speed field in two files and skipped a different property in the first file.');

  await ready(back);
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await wait(() => evaluate("document.querySelector('#docSourceEditor').closest('.is-sidebar-collapsed') !== null"), 'narrow editor');
  report.layout = await evaluate("(() => {const b=document.getElementById('sourceReviewBack');b.scrollIntoView({block:'center'});"
    + "const r=b.getBoundingClientRect();return {label:b.textContent,width:innerWidth,left:r.left,right:r.right,"
    + "fits:b.scrollWidth<=b.clientWidth+1,hit:b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};})()");
  const { width, left, right, hit, fits } = report.layout;
  assert.ok(width === 390 && left >= 0 && right <= width && hit && fits, json(report.layout));
  await browser.capture('return-to-report-390.png');
  await ready('#sourceFilePrevious'); await ready('#sourceFileNext');
  report.editorFileLayouts = {};
  for (const locale of ['en', 'ja', 'zh-CN']) {
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(locale) + ')');
    const layout = await evaluate("(() => {const e=document.getElementById('sourceFileSteps');"
      + "e.scrollIntoView({block:'center'});return ['Previous','Position','Next'].map(key=>{"
      + "const b=document.getElementById('sourceFile'+key),r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;"
      + "return {key,x,y,label:b.innerText,title:b.title,fits:e.contains(b) && b.checkVisibility() && innerWidth===390"
      + " && r.left>=0 && r.right<=innerWidth && b.scrollWidth<=b.clientWidth+1,"
      + "hit:b.contains(document.elementFromPoint(x,y))};});})()");
    assert.ok(layout.every(item => item.fits && item.label), json(layout));
    for (const i of [0, 2]) assert.ok(layout[i].hit && layout[i].title.includes(members[1]), json(layout[i]));
    assert.ok(layout[1].label.includes('1 / 2'), layout[1].label);
    report.editorFileLayouts[locale] = layout;
    await browser.capture('editor-file-steps-' + locale + '-390.png');
  }
  for (const index of [0, 2]) assert.equal(new Set(Object.values(report.editorFileLayouts).map(layout => layout[index].label)).size, 3);
  await moveEditorFile('Next', first, 1, false, report.editorFileLayouts['zh-CN'][2]);
  report.checks.push('The editor file buttons were reachable in three languages at 390 px. A mouse click opened the second member at its exact speed.');
  const diagnostic = () => evaluate("document.querySelector('#sourceDiagnosticPanel[data-status=exact]')?.innerText");
  const previousDiagnostic = await diagnostic();
  assert.ok(previousDiagnostic?.includes(members[1]) && previousDiagnostic.includes('/actors/0/speed'));
  await returnToReport(first, [1, 2], 2, 'all', '', async () => {
    // Hold one real source reply after the server responds. Tabbing away
    // should unlock the row without needing that reply to reach the editor.
    const row = '#projectBuildDiagnostics li[data-index="2"] .project-problem-source';
    await evaluate(`(() => {
      const fetch = window.fetch;
      window.fetch = async (...args) => {
        const response = await fetch(...args);
        const url = new URL(response.url);
        if (url.pathname === '/api/doc' && url.searchParams.get('path')?.endsWith(${JSON.stringify(members[1])})) {
          window.fetch = fetch;
          await new Promise(resolve => { window.__resumeDiagnostic = resolve; });
        }
        return response;
      };
    })()`);
    await click(row);
    await wait(() => evaluate("typeof window.__resumeDiagnostic === 'function'"), 'held diagnostic source reply');
    try {
      assert.equal(await evaluate('document.querySelector(' + JSON.stringify(row) + ').disabled'), true);
      for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
      await ready(row);
    } finally {
      await evaluate('(() => { window.__resumeDiagnostic(); delete window.__resumeDiagnostic; })()');
    }
  });
  assert.equal(await diagnostic(), previousDiagnostic);
  await moveEditorFile('Previous', first, 0, false);
  report.checks.push('Tab cancelled a delayed same-file lookup. The original diagnosis and selection survived the late reply, and Previous file still worked.');
  assert.deepEqual(await authors(), report.before);
  report.checks.push('Moving back to the first file skipped its unrelated color and selected speed. The report kept both files and the original row indices.');
  await returnToReport(first, [1, 2], 1, 'all', '', async () => {
    // Source options come from the full report, even with no visible rows.
    await ready('#projectBuildProblemsSource');
    await fill('Source', members[1]);
    assert.deepEqual(await visibleRows(), [2]);
    await fill('Search', '/color');
    assert.deepEqual(await visibleRows(), []);
    await assertSources();
    await fill('Source', members[0]);
    assert.deepEqual(await visibleRows(), [0]);
    assert.ok(await fileStepsDisabled(), 'Color has no other matching file');
    await fill('Search', '/speed');
    assert.deepEqual(await visibleRows(), [1]);
    report.sourceLayout = await evaluate("(() => {const e=document.getElementById('projectBuildProblemsSource');"
      + "e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {width:innerWidth,left:r.left,right:r.right,"
      + "hit:e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),path:e.value};})()");
    const layout = report.sourceLayout;
    assert.ok(layout.width === 390 && layout.left >= 0 && layout.right <= layout.width && layout.hit, json(layout));
    assert.equal(layout.path, members[0]);
    await browser.capture('source-filter-390.png');
  });
  assert.equal(await evaluate("document.getElementById('sourceProblemSteps').hidden"), true);
  await returnToReport(first, [1], 1, 'all', members[0]);
  report.checks.push('At 390 px the source selector kept both file choices even with zero matches. Search and file filters kept the original indices and survived a return to the report.');
  await call('Emulation.clearDeviceMetricsOverride');
  report.checks.push('At 390 px the unchanged source returned to the same filtered report and focused the original row. Native Lese confirmed its identity. No plan or save was dispatched.');

  await ready('#sourceFileNext');
  // Fix a different property in the same source, retiring both old indices.
  const color = sources[0].indexOf('"invalid"');
  assert.ok(color > 0);
  await evaluate("document.getElementById('docSourceEditor').focus()");
  await evaluate("document.getElementById('docSourceEditor').setSelectionRange(" + color + "," + (color + 9) + ")");
  await call('Input.insertText', { text: '"#ffffff"' });
  sources[0] = sources[0].replace('"invalid"', '"#ffffff"');
  assert.equal((await cursor()).text, sources[0]);
  assert.equal((await backState()).disabled, true);
  const draft = await cursor();
  assert.ok(await evaluate("['Previous','Next'].every(key=>document.getElementById('sourceFile'+key).disabled)"));
  await evaluate("['Previous','Next'].forEach(key=>document.getElementById('sourceFile'+key).click())");
  assert.deepEqual(await cursor(), draft);
  await evaluate("document.getElementById('sourceReviewBack').click()");
  assert.equal((await cursor()).text, sources[0]); assert.equal(await active(), report.steps[0].path);
  assert.equal(await evaluate("!document.querySelector('dialog[open]')"), true);
  assert.equal(report.posts.length, 1); assert.equal(report.saves.length, 0);
  await click('#docSaveBtn');
  await wait(async () => report.saves[0]?.finished && await fs.readFile(files[0], 'utf8') === sources[0], 'one saved field');
  await ready('#sourceReviewReturn');
  assert.equal((await backState()).hidden, true);
  assert.equal(await evaluate("document.getElementById('sourceFileSteps').hidden"), true);
  report.checks.push('Both editor file controls protected the dirty draft and caret. Save retired the old file order.');
  report.checks.push('An edited draft and the subsequent saved revision both prevented returning to the earlier report. Rechecking stayed explicit.');
  assert.equal(report.saves[0].guarded, true); assert.equal(report.saves[0].forced, false);
  assert.equal(report.posts.length, 1);
  await click('#sourceReviewReturn');
  await ready('#projectBuildProblemChanges[data-remaining="2"]');
  const current = (await state()).job;
  assert.equal(current.targetId, assemblyId); assert.equal(current.previousPlanJobId, first.id);
  assert.equal(await evaluate("document.getElementById('projectBuildProblemsSearch').value"), '/speed');
  const order = await lese({ scope: 'host-task', expectedJobId: current.id, arguments: { job: current.id, prior: first.id },
    source: 'fn main(job: string, prior: string) = studio.task.diagnostic_indices(job_id: job, previous_job_id: prior, change: "remaining", severity: "error")' });
  assert.deepEqual(order.indices, [0, 1]);
  assert.deepEqual(order.indices.map(i => current.diagnostics[i].sourcePath), members);
  report.order = order;
  report.checks.push('Recheck retained the assembly and search. Native Lese matched the new source order after indices shifted from 1,2 to 0,1.');

  assert.deepEqual(await choices(), ['error', 'all', '/speed', members[0]]);
  assert.deepEqual(await visibleRows(), [0]);
  await ready('#projectBuildDialog[open][data-review] li[data-index="0"][data-continuation="unresolved"] .project-problem-source:focus');
  assert.deepEqual(await continuations(), [[0, 'unresolved']]);
  assert.equal(current.diagnostics[0].propertyPath, first.diagnostics[1].propertyPath);
  assert.equal(current.diagnostics[0].sourcePath, members[0]);
  report.unresolved = await evaluate("(() => {const b=document.activeElement,r=b.getBoundingClientRect();"
    + "const reason=b.closest('li').querySelector('.project-problem-continuation');"
    + "return {label:reason.innerText,visible:reason.checkVisibility(),hit:b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};})()");
  assert.ok(report.unresolved.visible && report.unresolved.label && report.unresolved.hit, json(report.unresolved));
  await browser.capture('continuation-unresolved.png');
  await fill('Change', 'remaining');
  assert.deepEqual(await continuations(), []);
  assert.deepEqual(await visibleRows(), [0]);
  report.checks.push('Saving color left the original speed unresolved. The review focused its new row 0 without opening it, and changing a filter removed the marker.');
  report.sourceOrders = [];
  for (const [index, sourcePath] of members.entries()) {
    if (index) await fill('Source', sourcePath);
    await assertSources();
    const result = await lese({ scope: 'host-task', expectedJobId: current.id,
      arguments: { job: current.id, prior: first.id, path: sourcePath },
      source: 'fn main(job: string, prior: string, path: string) = studio.task.source_diagnostic_indices('
        + 'job_id: job, previous_job_id: prior, change: "remaining", severity: "error", source_path: path)' });
    assert.deepEqual(result, { ...order, sourcePath, indices: [index] });
    assert.deepEqual(await visibleRows(), result.indices);
    report.sourceOrders.push(result);
  }
  assert.equal(await evaluate("document.getElementById('projectBuildProblemChanges').dataset.remaining"), '2');
  report.checks.push('Rechecking kept the selected file as its matching speed moved from row 1 to 0. Native Lese and the editor agreed on both exact file filters without changing global totals.');

  const both = await verifySourceSummary(first, current, [
    { sourcePath: members[0], resolved: 1, remaining: 1, added: 0 },
    { sourcePath: members[1], resolved: 0, remaining: 1, added: 0 },
  ]);
  assert.deepEqual(await choices(), ['error', 'remaining', '/speed', members[1]]);
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await wait(() => evaluate("innerWidth === 390"), 'narrow report');
  report.summaryLayout = await evaluate("Array.from(document.querySelectorAll('#projectBuildProblemsSourceRows > tr th button'),b=>{"
    + "b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();return {text:b.innerText,"
    + "fits:r.left>=0 && r.right<=innerWidth && b.scrollWidth<=b.clientWidth+1,"
    + "hit:b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};})");
  assert.equal(report.summaryLayout.length, 2);
  assert.ok(report.summaryLayout.every((b, i) => b.fits && b.hit && b.text.includes(path.basename(members[i]))), json(report.summaryLayout));
  await browser.capture('source-summary-390.png');
  await toggleSource(both, 0, members[0], [0]);
  await toggleSource(both, 0, '', [0, 1]);
  await toggleSource(both, 1, members[1], [1]);
  await fill('Source', '');
  await ready('#projectBuildProblemsSourceSteps');
  report.fileLayouts = {};
  for (const locale of ['en', 'ja', 'zh-CN']) {
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(locale) + ')');
    const layout = await evaluate("(() => {const e=document.getElementById('projectBuildProblemsSourceSteps');"
      + "e.scrollIntoView({block:'center'});return ['PreviousSource','SourcePosition','NextSource'].map(key=>{"
      + "const b=document.getElementById('projectBuildProblems'+key),r=b.getBoundingClientRect();"
      + "return {key,label:b.innerText,title:b.title,fits:e.contains(b) && b.checkVisibility() && innerWidth===390"
      + " && r.left>=0 && r.right<=innerWidth && b.scrollWidth<=b.clientWidth+1,"
      + "hit:b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))};});})()");
    assert.ok(layout.every(item => item.fits && item.label), json(layout));
    assert.ok(layout[0].hit && layout[0].title.includes(members[1]), json(layout[0]));
    assert.ok(layout[2].hit && layout[2].title.includes(members[0]), json(layout[2]));
    assert.deepEqual(layout[1].label.match(/[0-9]+/g), ['2']);
    report.fileLayouts[locale] = layout;
    await browser.capture('source-steps-' + locale + '-390.png');
  }
  for (const index of [0, 2]) assert.equal(new Set(Object.values(report.fileLayouts).map(layout => layout[index].label)).size, 3);
  report.checks.push('At 390 px both file controls were reachable in English, Japanese and Chinese. All files showed only the match count and each title identified the destination.');

  // File order comes from the report, not from alphabetical path order.
  await moveFile('Next', 0, report.sourceOrders[0].indices);
  await moveFile('Previous', 1, report.sourceOrders[1].indices);
  await moveFile('Next', 0, report.sourceOrders[0].indices);
  await fill('Source', '');
  await moveFile('Previous', 1, report.sourceOrders[1].indices);
  assert.deepEqual(await choices(), ['error', 'remaining', '/speed', members[1]]);
  assert.deepEqual(await sourceRows(), both);
  await browser.capture('source-steps-selected-zh-CN-390.png');
  report.checks.push('Next and Previous started at opposite ends and wrapped in report order. Only the file filter changed and each list matched native indices.');
  await call('Emulation.clearDeviceMetricsOverride');
  report.checks.push('At 390 px both file buttons were reachable. Selecting and clearing a file kept severity, change, search and the full native counts.');

  const count = index => '#projectBuildProblemsSourceRows > tr:nth-child(' + (index + 1) + ') td button[data-change="remaining"]';
  const restore = '#projectBuildProblemsRestoreFilters';
  const canRestore = () => evaluate("document.getElementById('projectBuildProblemsRestoreFilters').checkVisibility()");
  // Start with no matches. Every condition, including the exact file, must
  // survive following more than one count and returning to the first.
  await fill('Change', 'added'); await fill('Severity', 'warning'); await fill('Search', '/color');
  const original = ['warning', 'added', '/color', members[1]];
  assert.deepEqual(await choices(), original); assert.deepEqual(await visibleRows(), []);
  assert.ok(await fileStepsDisabled(), 'No matching files');
  assert.equal(await canRestore(), false);
  report.countOrders = [];
  for (const [index, sourcePath] of members.entries()) {
    await click(count(index));
    assert.equal(await evaluate('document.activeElement.id'), 'projectBuildProblemsSummary');
    assert.deepEqual(await choices(), ['all', 'remaining', '', sourcePath]);
    const result = await lese({ scope: 'host-task', expectedJobId: current.id,
      arguments: { job: current.id, prior: first.id, path: sourcePath },
      source: 'fn main(job: string, prior: string, path: string) = studio.task.source_diagnostic_indices('
        + 'job_id: job, previous_job_id: prior, change: "remaining", severity: "all", source_path: path)' });
    assert.deepEqual(result, { ...order, severity: 'all', sourcePath, indices: [index] });
    assert.deepEqual(await visibleRows(), result.indices);
    assert.deepEqual(await sourceRows(), both);
    assert.equal(await canRestore(), true);
    report.countOrders.push(result);
  }
  await click(restore);
  assert.ok(await evaluate("document.activeElement.matches(" + JSON.stringify(count(0)) + ")"));
  assert.deepEqual(await choices(), original); assert.deepEqual(await visibleRows(), []);
  assert.equal(await canRestore(), false);
  report.checks.push('Both Remaining counts matched native indices across files. Restore returned the original four filters, empty results and focus to the first count.');

  for (const [key, value] of [['Source', members[1]], ['Severity', 'warning'], ['Search', '/color'], ['Change', 'added']]) {
    await click(count(0)); await ready(restore);
    await fill(key, value);
    assert.equal(await canRestore(), false, key);
    if (key === 'Source') {
      // The second count already describes this exact list.
      assert.deepEqual(await choices(), ['all', 'remaining', '', members[1]]);
      await click(count(1));
      assert.equal(await canRestore(), false);
    }
  }
  await click(count(0)); await ready(restore);
  await click('#projectBuildProblemsClearFilters');
  assert.equal(await canRestore(), false);
  report.checks.push('An identical count offered no restore. Editing any filter or clearing filters discarded the saved choices.');
  assert.deepEqual(await choices(), ['all', 'all', '', '']);
  assert.deepEqual(await visibleRows(), [0, 1]);
  await fill('Change', 'remaining'); await fill('Severity', 'error'); await fill('Search', '/speed');
  assert.deepEqual(await visibleRows(), order.indices);
  assert.equal(report.posts.length, 2); assert.equal(report.saves.length, 1);
  report.checks.push('Clear filters restored both files. Search, severity and change alone retained the full native order without another save or plan.');
  const beforeFileWalk = await authors();
  await moveFile('Previous', 1, report.sourceOrders[1].indices);
  await openSpeed(1);
  await ready(back);
  assert.equal(await evaluate("document.getElementById('sourceProblemSteps').hidden"), true);
  // A single matching row has no issue steps. File steps still wrap, and
  // returning to the report must follow the new file and its original row.
  await moveEditorFile('Next', current, 0, true);
  await returnToReport(current, [0], 0, 'remaining', members[0]);
  await moveEditorFile('Previous', current, 1, true);
  report.checks.push('A single-row file still offered both file directions. Returning followed the selected file and original row while preserving severity, change and search.');
  await click(back);
  await ready('#projectBuildDialog[open][data-review] #projectBuildDiagnostics li[data-index="1"] .project-problem-source:focus');
  assert.deepEqual(await choices(), ['error', 'remaining', '/speed', members[1]]);
  assert.deepEqual(await visibleRows(), report.sourceOrders[1].indices);
  assert.ok((await filePosition()).includes('2 / 2'));
  assert.equal((await state()).job.id, current.id);
  assert.equal(report.posts.length, 2); assert.equal(report.saves.length, 1);
  assert.deepEqual(await authors(), beforeFileWalk);
  report.checks.push('F8 after choosing the last file selected its exact speed. Returning focused the same diagnostic and retained file 2 of 2 without a write or plan.');
  await fill('Source', '');
  assert.deepEqual(await visibleRows(), order.indices);
  await evaluate("document.getElementById('projectBuildProblemsSearch').focus()");
  await step(0);
  await moveEditorFile('Previous', current, 1, false);
  await returnToReport(current, [0, 1], 1, 'remaining');
  await moveEditorFile('Next', current, 0, false);
  await step(1);
  await returnToReport(current, [0, 1], 1, 'remaining');
  await step(0, true);
  report.checks.push('Returning from the second member retained the new task, Remaining filter and row order. Closing restored the source selection and Shift+F8 still worked.');
  assert.notEqual(report.steps[1].path, report.steps[2].path);
  assert.equal(report.steps[1].path, report.steps[3].path);
  assert.deepEqual(await authors(), beforeFileWalk);
  assert.equal(report.posts.length, 2); assert.equal(report.saves.length, 1);
  report.checks.push('All-files navigation stayed global after both editor file buttons. F8 and Shift+F8 continued in the filtered order with no write or review.');
  report.checks.push('F8 and Shift+F8 selected the correct value in each member and returned to the original file.');

  const before = await cursor();
  // Change the list without opening a new row. The source still belongs to
  // this report even when its current row has been filtered out.
  report.filterChanges = [];
  for (const [query, count] of [['absent-field', 0], ['demo.json', 1], ['/speed', 2]]) {
    await click(back);
    await ready('#projectBuildDialog[open][data-review]');
    const focus = await evaluate("document.activeElement.id || document.activeElement.closest('li')?.dataset.index");
    assert.equal(focus, query === 'demo.json' ? 'projectBuildProblemsSearch' : '0');
    await fill('Search', query);
    const visible = (await visibleRows()).length;
    assert.equal(visible, count);
    await click('#projectBuildClose');
    await wait(() => evaluate("document.activeElement.id === 'sourceReviewBack'"), 'source return button regained focus');
    const canStep = await evaluate("!document.getElementById('sourceProblemSteps').hidden");
    assert.equal(canStep, count > 1);
    assert.equal(await evaluate("!document.getElementById('sourceFileSteps').hidden"), count > 1);
    const currentSource = await cursor();
    assert.deepEqual([currentSource.text, currentSource.start, currentSource.end], [before.text, before.start, before.end]);
    report.filterChanges.push({ query, visible, focus, canStep });
  }
  assert.equal((await state()).job.id, current.id);
  report.checks.push('Closing after filter edits disabled stepping at zero or one match and restored it at two. A hidden row returned focus to search.');

  await fs.writeFile(files[1], sources[1] + '\n');
  await click('#sourceFileNext');
  await wait(() => evaluate("document.getElementById('sourceFileSteps').hidden && document.getElementById('sourceProblemSteps').hidden"),
    'changed destination rejected for both file and issue navigation');
  assert.equal(await evaluate("document.getElementById('sourceProblemNext').disabled"), true);
  await evaluate("document.getElementById('sourceProblemNext').click()");
  const after = await cursor();
  assert.deepEqual([after.text, after.start, after.end], [before.text, before.start, before.end]);
  assert.equal(await active(), report.steps[3].path);
  assert.equal(await fs.readFile(files[1], 'utf8'), sources[1] + '\n');
  const status = () => evaluate("document.getElementById('sourceReviewStatus').textContent");
  await click(back);
  await wait(async () => (await backState()).hidden
    && await evaluate("document.getElementById('sourceReviewPanel').getAttribute('aria-busy') === 'false'"), 'stale report rejected');
  assert.equal(await evaluate("!document.querySelector('dialog[open]')"), true);
  assert.equal((await state()).job.id, current.id);
  assert.equal(await active(), report.steps[3].path);
  const unchanged = await cursor();
  assert.deepEqual([unchanged.text, unchanged.start, unchanged.end], [before.text, before.start, before.end]);
  assert.equal(await fs.readFile(files[1], 'utf8'), sources[1] + '\n');
  report.staleMessage = await status();
  assert.match(report.staleMessage, /原文.*变化.*重新审查/);
  report.checks.push('A changed sibling source prevented reuse of the original report despite an unchanged active task. The draft and external edit stayed intact.');
  await fs.writeFile(files[1], sources[1]);
  const afterFirstSave = await authors();
  assert.deepEqual(afterFirstSave, { ...report.before, [members[0]]: afterFirstSave[members[0]] });
  assert.equal(report.saves.length, 1); assert.deepEqual(report.posts.map(item => item.payload.action), ['plan', 'plan']);
  assert.deepEqual(report.errors, []);
  report.checks.push('An external destination edit stopped the next step without changing the current source, range, save count or task count.');
  // Recover from the rejected return with an explicit review. Finish the
  // current file while the other member still has an unresolved speed.
  await click('#sourceReviewReturn');
  await ready('#projectBuildProblemChanges[data-remaining="2"]');
  const third = (await state()).job;
  assert.equal(third.previousPlanJobId, current.id);
  assert.deepEqual(await continuations(), []);
  await fill('Source', members[0]);
  assert.deepEqual(await visibleRows(), [0]);
  await click('#projectBuildDiagnostics li[data-index="0"] .project-problem-source');
  await ready(back);
  await wait(async () => {
    const c = await cursor();
    return c.focus && c.text.slice(c.start, c.end) === '-17';
  }, 'saved speed selected again');
  await call('Input.insertText', { text: '17' });
  sources[0] = sources[0].replace('-17', '17');
  assert.equal((await cursor()).text, sources[0]);
  await click('#docSaveBtn');
  await wait(async () => report.saves[1]?.finished && await fs.readFile(files[0], 'utf8') === sources[0], 'second guarded save');
  await click('#sourceReviewReturn');
  await ready('#projectBuildProblemChanges[data-remaining="1"]');
  const last = (await state()).job;
  assert.equal(last.previousPlanJobId, third.id);
  assert.deepEqual(last.diagnostics.map(row => row.sourcePath), [members[1]]);
  assert.deepEqual(await choices(), ['error', 'remaining', '/speed', members[0]]);
  assert.deepEqual(await visibleRows(), []); await assertSources();
  await ready('#projectBuildDialog[open][data-review] #projectBuildProblemsNextSource:focus');
  assert.deepEqual(await continuations(), []);
  assert.ok(await evaluate("document.activeElement.title.includes(" + JSON.stringify(members[1]) + ")"));
  await browser.capture('continuation-next-file.png');
  report.checks.push('Rechecking without a save produced no marker. After the selected file was repaired, the review kept its zero-match scope and focused Next file.');
  report.finishedSource = await evaluate("document.getElementById('projectBuildProblemsEmpty').textContent");
  assert.ok(report.finishedSource.includes(members[0]));
  assert.match(report.finishedSource, /下一个文件/);
  assert.equal(await evaluate("document.getElementById('projectBuildProblemsNext').disabled"), true);
  const none = await lese({ scope: 'host-task', expectedJobId: last.id,
    arguments: { job: last.id, prior: third.id, path: members[0] },
    source: 'fn main(job: string, prior: string, path: string) = studio.task.source_diagnostic_indices('
      + 'job_id: job, previous_job_id: prior, change: "remaining", severity: "error", source_path: path)' });
  assert.deepEqual(none.indices, []); report.sourceOrders.push(none);
  await moveFile('Next', 1, [0], false);
  assert.deepEqual(await choices(), ['error', 'remaining', '/speed', members[1]]);
  assert.ok(await fileStepsDisabled(), 'Only the current file still matches');
  report.checks.push('Next file left the repaired zero-match file for the other member without clearing filters. With only that member matching, both directions stopped.');
  await click('#projectBuildProblemsClearFilters');
  assert.deepEqual(await visibleRows(), [0]);
  assert.deepEqual(await evaluate("Array.from(document.getElementById('projectBuildProblemsSource').options,o=>o.value)"), ['', members[1]]);
  const finished = await verifySourceSummary(third, last, [
    { sourcePath: members[1], resolved: 0, remaining: 1, added: 0 },
    { sourcePath: members[0], resolved: 1, remaining: 0, added: 0 },
  ]);
  await toggleSource(finished, 1, members[0], []);
  assert.ok(await evaluate("['Previous','Next'].every(key=>document.getElementById('projectBuildProblems'+key).disabled)"));
  if (!await evaluate("document.getElementById('projectBuildProblemsResolved').open")) {
    await click('#projectBuildProblemsResolved > summary');
  }
  await ready('#projectBuildProblemsResolved li');
  const history = await evaluate("Array.from(document.querySelectorAll('#projectBuildProblemsResolved li'),li=>li.innerText)");
  assert.equal(history.length, 1);
  assert.ok(history[0].includes(members[0]) && history[0].includes('/actors/0/speed'), json(history));
  assert.equal(await evaluate("document.querySelectorAll('#projectBuildProblemsResolved :is(a,button)').length"), 0);
  await toggleSource(finished, 1, '', [0]);
  assert.deepEqual(await choices(), ['all', 'all', '', '']);
  report.checks.push('After Clear filters the repaired file followed the current file in the summary. Its read-only speed history was reachable without enabling navigation to obsolete locations.');
  assert.equal((await state()).job.id, last.id);
  assert.equal(report.saves.length, 2); assert.ok(report.saves.every(save => save.guarded && !save.forced));
  assert.deepEqual(report.posts.map(item => item.payload.action), ['plan', 'plan', 'plan', 'plan']);
  report.after = await authors();
  assert.deepEqual(report.after, { ...report.before, [members[0]]: report.after[members[0]] });
  assert.deepEqual(report.errors, []);
  report.checks.push('After repairing the selected file, the editor retained its zero count and Lese returned no indices. Clearing filters exposed the other member without another plan.');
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
