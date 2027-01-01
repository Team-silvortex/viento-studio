// Compare two clean, saved assemblies from World, open a member without
// inventing a diagnostic and hand an explicit source save back to that assembly.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectEditorRuntime } from './helpers/prepared-editor-runtime.mjs';
import { projectAssemblyAuthor } from './helpers/project-assembly-backend-fixture.mjs';
import { json } from './helpers/world-behavior-create-fixture.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';

const output = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-scene-changes-'));
const report = { startedAt: new Date().toISOString(), status: 'running', node: process.version,
  checks: [], errors: [], posts: [], saves: [], screenshots: [], reviews: [], layouts: {} };
const cleanups = [], fixture = { after: fn => cleanups.push(fn) };
let browser;
console.log('Evidence', output);
try {
  const { temporary, author, assemblyId, sceneIds, entrySceneId } = await projectAssemblyAuthor(fixture, { entry: 'audio' });
  const original = 'documents/projects/demo.json', target = 'documents/projects/moved.json';
  const files = ['documents/scenes/demo.json', 'documents/scenes/audio.json'];
  const read = name => fs.readFile(path.join(author, name), 'utf8');
  const write = (name, text) => fs.writeFile(path.join(author, name), text);
  const initial = await Promise.all(files.map(read));
  const runtime = await selectEditorRuntime(fileURLToPath(new URL('../../', import.meta.url)), report);
  browser = await openBuildEditor({ app: runtime.root, fixture, temporary, author, output, report });
  const { call, evaluate, ready, click, review, select, commandFor, state, posts, authors, lese, capture } = browser;
  const panel = '#projectBuildSceneChanges';
  const memberRow = index => panel + ' li[data-scene-id="' + sceneIds[index] + '"]';
  const button = index => memberRow(index) + ' button';
  const currentFile = () => evaluate("(await import('/web/modules/app-state.js')).appState.activeEditSource");
  const enter = async selector => {
    await call('Page.bringToFront');
    await ready(selector);
    const focus = await evaluate('(() => {const e = document.querySelector(' + JSON.stringify(selector)
      + '); e.focus(); return { focused: e === document.activeElement, active: document.activeElement?.id, connected: e.isConnected, disabled: e.disabled };})()');
    assert.ok(focus.focused, json(focus));
    const key = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
    await call('Input.dispatchKeyEvent', { type: 'keyDown', text: '\r', unmodifiedText: '\r', ...key });
    await call('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
  };
  const unchanged = [['unchanged'], ['unchanged']];
  const actorEdit = [['source', 'actors'], ['unchanged']];
  async function reviewed(command, expected) {
    await ready('#projectBuildReviewContinue');
    const previous = report.reviews.at(-1);
    const { job } = await state();
    assert.equal(job.status, 'succeeded', json(job.diagnostics));
    assert.equal(job.targetId, assemblyId); assert.deepEqual(job.selection, command.selection);
    assert.equal(job.plan.entrySceneId, entrySceneId);
    assert.deepEqual(job.diagnostics, []);
    assert.deepEqual(posts().at(-1).payload, command);
    assert.equal(posts().length, report.reviews.length + 1);
    assert.equal(await evaluate("document.querySelector('#projectBuildSceneChanges').hidden"), !previous);
    if (!previous) assert.equal(job.plan.sceneChanges, undefined);
    else {
      assert.equal(job.previousPlanJobId, previous.id);
      assert.deepEqual(job.plan.sceneChanges.scenes.map(row => [row.change, ...row.changedInputs]), expected);
      const native = await lese({ scope: 'host-task', expectedJobId: job.id, arguments: { job: job.id, prior: previous.id },
        source: 'fn main(job: string, prior: string) = studio.task.scene_changes(job_id: job, previous_job_id: prior, offset: 0)' });
      const { offset, total, nextOffset, ...receipt } = native;
      assert.deepEqual([offset, total, nextOffset], [0, 2, null]);
      assert.deepEqual(receipt, job.plan.sceneChanges);
      assert.deepEqual(receipt.scenes.map(row => row.sceneId), sceneIds);
      const rows = await evaluate("Array.from(document.querySelectorAll('#projectBuildSceneChanges li'), x => [x.dataset.sceneId, x.dataset.change])");
      assert.equal(rows.length, 2);
      assert.deepEqual(Object.fromEntries(rows), Object.fromEntries(sceneIds.map((id, i) => [id, expected[i][0]])));
    }
    report.reviews.push({ id: job.id, snapshotId: job.plan.snapshotId, comparison: job.plan.sceneChanges });
    return job;
  }

  await click('#worldBrowserBtn');
  const first = await select(assemblyId, original, 'project');
  await click(review); await reviewed(first);
  await click('#projectBuildClose'); await ready('#worldRefresh');
  assert.deepEqual(await authors(), report.before);

  async function assemblyOnly(moved, expectedLabel) {
    const inventory = await authors();
    await click('#worldRefresh');
    const request = await select(assemblyId, target, 'project');
    await click(review);
    const job = await reviewed(request, unchanged);
    assert.equal(job.plan.sceneChanges.assemblyMoved, moved);
    assert.equal(job.plan.sceneChanges.assemblyChanged, !moved);
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage('en')");
    await ready(panel + ' .build-scene-scope');
    assert.equal(await evaluate("document.querySelector('#projectBuildSceneChanges .build-scene-scope').textContent"), expectedLabel);
    await capture(moved ? 'assembly-move.png' : 'assembly-source.png');
    await click('#projectBuildClose'); await ready('#worldRefresh');
    assert.deepEqual(await authors(), inventory);
    assert.equal(report.saves.length, 0);
    return request;
  }
  // An external rename updates the registry but leaves the saved bytes alone.
  // A later newline changes only those bytes. Neither edit touches a member.
  const registry = 'metadata/documents/' + assemblyId + '.json';
  const registration = JSON.parse(await read(registry));
  assert.equal(registration.sourcePath, original);
  await fs.rename(path.join(author, original), path.join(author, target));
  await write(registry, json({ ...registration, sourcePath: target }));
  const moved = await assemblyOnly(true, 'Assembly file moved or renamed');
  assert.equal(moved.selection.sourceRevision, first.selection.sourceRevision);
  await fs.appendFile(path.join(author, target), '\n');
  const baseline = await assemblyOnly(false, 'Assembly source changed');
  assert.notEqual(baseline.selection.sourceRevision, first.selection.sourceRevision);
  report.checks.push('The assembly move and a later source-only edit had distinct labels, unchanged members and matching VM replies.');

  const modified = initial[0].replace('200,', '216,');
  assert.notEqual(initial[0], modified);
  await write(files[0], modified);
  const before = await authors();
  await click('#worldRefresh');
  let command = await select(assemblyId, target, 'project');
  assert.notEqual(command.selection.revision, baseline.selection.revision);
  assert.equal(command.selection.sourceRevision, baseline.selection.sourceRevision);
  await click(review); await reviewed(command, actorEdit);
  await ready(button(0));
  report.checks.push('A clean assembly review detected an edit to a non-entry member. DOM, task and native VM matched.');
  await capture('member-review.png');
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  for (const locale of ['en', 'ja', 'zh-CN']) {
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(locale) + ')');
    await ready(button(0));
    const layout = await evaluate("(() => { const section = document.getElementById('projectBuildSceneChanges');"
      + "const b = section.querySelector('button'), dialog = section.closest('dialog'); b.scrollIntoView({block:'center'});"
      + "const rect = b.getBoundingClientRect(); return {heading:section.querySelector('h4').textContent,"
      + "label:b.textContent,width:dialog.clientWidth,content:dialog.scrollWidth,viewport:innerWidth,"
      + "fits:rect.left>=0 && rect.right<=innerWidth && b.scrollWidth<=b.clientWidth+1}; })()");
    assert.ok(layout.viewport === 390 && layout.fits && layout.width + 1 >= layout.content, json(layout));
    report.layouts[locale] = layout;
    await capture('member-' + locale + '-390.png');
  }
  assert.equal(new Set(Object.values(report.layouts).map(x => x.heading)).size, 3);
  assert.equal(new Set(Object.values(report.layouts).map(x => x.label)).size, 3);
  report.checks.push('All three languages fit a 390 px Chrome viewport. The visible button and section title changed with the locale.');
  await enter(button(0));
  await ready('#sourceReviewReturn');
  await wait(() => evaluate("document.activeElement === document.querySelector('#docSourceEditor')"), 'focus in the member source');
  await call('Emulation.clearDeviceMetricsOverride');
  assert.equal((await currentFile()).replace(/^docs-standard\//, ''), files[0]);
  assert.equal(await evaluate("document.querySelector('#sourceDiagnosticPanel').hidden"), true);
  assert.equal(await evaluate("document.querySelector('#sourceReviewSteps').hidden"), true);
  assert.equal(await evaluate("document.querySelector('#docSourceEditor').value"), modified);
  assert.deepEqual(await authors(), before);
  const at = modified.indexOf('216,');
  await evaluate("document.querySelector('#docSourceEditor').setSelectionRange(" + at + ',' + (at + 3) + ')');
  await call('Input.insertText', { text: '224' });
  const saved = modified.replace('216,', '224,');
  assert.equal(await evaluate("document.querySelector('#sourceReviewReturn').disabled"), true);
  assert.equal(posts().length, 4);
  assert.deepEqual(await authors(), before);
  await click('#docSaveBtn');
  await wait(async () => report.saves[0]?.finished && await read(files[0]) === saved, 'saved member');
  await ready('#sourceReviewReturn');
  assert.equal(report.saves.length, 1);
  const { guarded, forced, status } = report.saves[0];
  assert.deepEqual([guarded, forced, status], [true, false, 200]);
  const after = await authors();
  assert.deepEqual({ ...after, [files[0]]: before[files[0]] }, before);
  command = await commandFor(assemblyId, target, 'project');
  assert.equal(posts().length, 4);
  await click('#sourceReviewReturn');
  await reviewed(command, actorEdit);
  report.checks.push('Enter opened the scene at the verified revision. One guarded save changed only that scene. Recheck kept the assembly target and entry without a fake diagnostic.');
  await enter(panel + ' details:not([open]) summary');
  await ready(button(1));
  await enter(button(1));
  await ready('#sourceReviewReturn');
  await wait(() => evaluate("document.activeElement === document.querySelector('#docSourceEditor')"), 'focus in the second source');
  assert.equal((await currentFile()).replace(/^docs-standard\//, ''), files[1]);
  assert.equal(await evaluate("document.querySelector('#docSourceEditor').value"), initial[1]);
  await capture('source-return.png');
  await click('#sourceReviewReturn');
  const same = await reviewed(command, unchanged);
  assert.equal(report.saves.length, 1);
  assert.deepEqual(await authors(), after);
  report.checks.push('Keyboard disclosure selected the unchanged entry scene. A second handback submitted one clean review and no save.');

  const actor = 'documents/characters/traveler.md';
  await fs.appendFile(path.join(author, actor), '\nTravel notes.\n');
  const external = await authors();
  await click(panel + ' details summary');
  await click(button(0));
  await ready('#projectBuildError');
  assert.equal(await evaluate("document.querySelector('#projectBuildPlanSummary').checkVisibility()"), false);
  assert.equal((await currentFile()).replace(/^docs-standard\//, ''), files[1]);
  assert.equal((await state()).job.id, same.id);
  assert.deepEqual(await authors(), external);
  await click('#projectBuildClose'); await ready('#sourceReviewReturn');
  command = await commandFor(assemblyId, target, 'project');
  await click('#sourceReviewReturn');
  const shared = await reviewed(command, [['inputs', 'actors'], ['inputs', 'actors']]);
  await capture('shared-inputs.png');
  report.checks.push('An external shared-character edit blocked the old jump. The source stayed selected and a fresh review identified both scenes.');
  // Let World finish checking the member, then change the file while the
  // response is still in flight. The editor must verify before selecting it.
  const late = saved.replace('224,', '232,');
  assert.notEqual(late, saved);
  await browser.duringMemberReply(sceneIds[0], () => click(button(0)), async () => {
    assert.equal(await evaluate("document.querySelector('#projectBuildReviewContinue').disabled"), true);
    await write(files[0], late);
  });
  await ready('#projectBuildError');
  assert.equal(await evaluate("document.querySelector('#projectBuildPlanSummary').checkVisibility()"), false);
  assert.equal((await currentFile()).replace(/^docs-standard\//, ''), files[1]);
  assert.equal((await state()).job.id, shared.id);
  await capture('stale-member.png');
  await click('#projectBuildClose'); await ready('#sourceReviewReturn');
  assert.equal(await evaluate("document.querySelector('#docSourceEditor').value"), initial[1]);
  report.checks.push('A later writer replaced the scene after the World action lookup. The pending jump left the current editor and newer bytes intact.');
  assert.equal(report.saves.length, 1);
  assert.equal(posts().length, 7);
  assert.ok(report.posts.every(row => row.payload.action === 'plan' || row.payload.action.endsWith('-list')));
  assert.equal(await read(files[0]), late);
  assert.equal(await read(files[1]), initial[1]);
  const final = await authors();
  assert.deepEqual({ ...final, [files[0]]: external[files[0]] }, external);

  // Review the later writer's content first. Only the registered path changes
  // between this review and the next one, with the editor still on scene two.
  await click('#sourceReviewDismiss');
  await click('#worldBrowserBtn');
  command = await select(assemblyId, target, 'project');
  await click(review);
  const beforeMove = await reviewed(command, actorEdit);
  const originalMember = await commandFor(sceneIds[0], files[0], 'scene2d');
  const memberRegistry = 'metadata/documents/' + sceneIds[0] + '.json';
  const record = JSON.parse(await read(memberRegistry));
  const relocated = 'documents/scenes/harbor.json';
  assert.equal(record.sourcePath, files[0]);
  await fs.rename(path.join(author, files[0]), path.join(author, relocated));
  await write(memberRegistry, json({ ...record, sourcePath: relocated }));
  const renamed = await authors();
  const { [relocated]: newDigest, ...others } = renamed;
  assert.equal(newDigest, final[files[0]]);
  assert.ok(!Object.hasOwn(renamed, files[0]));
  assert.deepEqual({ ...others, [files[0]]: newDigest, [memberRegistry]: final[memberRegistry] }, final);
  await click(button(0));
  await ready('#projectBuildError');
  assert.equal(await evaluate("document.querySelector('#projectBuildPlanSummary').checkVisibility()"), false);
  assert.equal((await currentFile()).replace(/^docs-standard\//, ''), files[1]);
  assert.equal((await state()).job.id, beforeMove.id);
  await click('#projectBuildClose');
  await click('#worldRefresh');
  const refreshed = await select(assemblyId, target, 'project');
  assert.notEqual(refreshed.selection.revision, command.selection.revision);
  assert.equal(refreshed.selection.sourceRevision, command.selection.sourceRevision);
  await click(review);
  const afterMove = await reviewed(refreshed, [['inputs', 'scenePath'], ['unchanged']]);
  assert.equal(afterMove.plan.sceneChanges.assemblyChanged, false);
  assert.equal(afterMove.plan.sceneChanges.assemblyMoved, false);
  assert.doesNotMatch(JSON.stringify(afterMove.plan.sceneChanges), /documents\/scenes|sourceRevision|sourcePath/);
  const movedMember = await commandFor(sceneIds[0], relocated, 'scene2d');
  assert.equal(movedMember.selection.revision, refreshed.selection.revision);
  assert.equal(movedMember.selection.sourceRevision, originalMember.selection.sourceRevision);
  const badge = memberRow(0) + ' .build-scene-change-info span';
  for (const [locale, label] of [['en', 'Scene file moved or renamed'], ['ja', 'シーンファイルを移動または名前変更'], ['zh-CN', '场景文件已移动或重命名']]) {
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(locale) + ')');
    await ready(button(0));
    assert.equal(await evaluate('document.querySelector(' + JSON.stringify(badge) + ').textContent'), label);
  }
  await capture('member-move.png');
  report.checks.push('Moving a member blocked the old jump. World refresh and review identified only the move in three languages and in the VM.');

  // Follow the author's normal shortcut without a separate preview rebuild.
  await enter(button(0));
  await wait(() => evaluate("document.querySelector('#sourceReviewReturn').checkVisibility() || document.querySelector('#projectBuildError').checkVisibility()"),
    'open the moved scene directly from the refreshed World review');
  assert.equal(await evaluate("document.querySelector('#projectBuildError').checkVisibility()"), false,
    'The refreshed review could not open the new member path ' + relocated);
  await ready('#sourceReviewReturn');
  await wait(() => evaluate("document.activeElement === document.querySelector('#docSourceEditor')"), 'focus in the moved source');
  assert.equal((await currentFile()).replace(/^docs-standard\//, ''), relocated);
  assert.equal(await evaluate("document.querySelector('#docSourceEditor').value"), late);
  assert.equal(await evaluate("document.querySelector('#sourceReviewTarget').title"), target);
  await capture('member-move-source.png');
  await click('#sourceReviewReturn');
  await reviewed(refreshed, unchanged);
  assert.deepEqual(await authors(), renamed);
  assert.equal(report.saves.length, 1);
  assert.equal(posts().length, 10);
  assert.ok(report.posts.every(row => row.payload.action === 'plan' || row.payload.action.endsWith('-list')));
  report.checks.push('Enter opened the renamed scene with its exact saved text. A direct recheck returned to the same assembly without another save.');
  await click(panel + ' details summary');
  await enter(button(0));
  await wait(() => evaluate("!document.querySelector('dialog[open]') && document.activeElement === document.querySelector('#docSourceEditor')"),
    'keyboard focus after reopening the renamed member');
  await ready('#sourceReviewReturn');
  // Locate the intended occurrence by its VM receipt. Both actors refer to
  // the same definition. Only the first occurrence in this member may move.
  const { actors } = JSON.parse(late);
  assert.equal(actors[0].objectId, actors[1].objectId);
  const position = async (selection, index) => {
    const { instanceId, objectId: definitionId } = actors[index];
    const result = await lese({ scope: 'object-actions', expectedWorldId: selection.worldId, expectedRevision: selection.revision,
      source: 'fn main(id: string, actor: string) = studio.scene.actor_field(scene_object_id: id, instance_id: actor, field: "position")',
      arguments: { id: selection.objectId, actor: instanceId } });
    const { value, location, ...identity } = result;
    assert.deepEqual(identity, { ...selection, instanceId, definitionId, field: 'position', origin: 'scene' });
    assert.equal(location.sourceRevision, selection.sourceRevision);
    assert.equal(location.sourcePath, relocated);
    assert.equal(location.propertyPath, '/actors/' + index + '/position');
    const { start, end, exact } = location.sourceRange;
    assert.equal(exact, true);
    assert.deepEqual(JSON.parse((await read(relocated)).slice(start, end)), value);
    return { value, start, end };
  };
  const { start, end, value } = await position(movedMember.selection, 0);
  assert.deepEqual(value, [232, 220]);
  const sibling = await position(movedMember.selection, 1);
  await evaluate("document.querySelector('#docSourceEditor').setSelectionRange(" + start + ',' + end + ')');
  await call('Input.insertText', { text: late.slice(start, end).replace('232,', '240,') });
  assert.equal(await evaluate("document.querySelector('#sourceReviewReturn').disabled"), true);
  assert.deepEqual(await authors(), renamed);
  await click('#docSaveBtn');
  const movedText = late.replace('232,', '240,');
  await wait(async () => report.saves[1]?.finished && await read(relocated) === movedText, 'guarded save at the new path');
  await ready('#sourceReviewReturn');
  const last = report.saves[1];
  assert.deepEqual([last.guarded, last.forced, last.status], [true, false, 200]);
  const movedSaved = await authors();
  assert.deepEqual({ ...movedSaved, [relocated]: newDigest }, renamed);
  const finalRequest = await commandFor(assemblyId, target, 'project');
  const edited = await commandFor(sceneIds[0], relocated, 'scene2d');
  assert.equal(edited.selection.revision, finalRequest.selection.revision);
  assert.notEqual(edited.selection.sourceRevision, movedMember.selection.sourceRevision);
  const updated = await position(edited.selection, 0);
  assert.deepEqual(updated.value, [240, 220]);
  assert.deepEqual(await position(edited.selection, 1), sibling);
  report.positionHandoff = { before: value, after: updated.value, sibling: sibling.value,
    oldRevision: movedMember.selection.revision, revision: edited.selection.revision };
  await click('#sourceReviewReturn');
  await reviewed(finalRequest, actorEdit);
  assert.deepEqual(await authors(), movedSaved);
  assert.equal(report.saves.length, 2);
  assert.equal(posts().length, 11);
  report.checks.push('A native Lese range selected one position in the moved scene. A guarded save changed that occurrence only. VM readback kept the sibling and recheck returned to the assembly without repeating the move.');

  // The missing catalog row needs a second World request. Delay that actual
  // registration response while another writer changes the moved document.
  await click('#projectBuildClose');
  await ready('#sourceReviewDismiss');
  await click('#sourceReviewDismiss');
  const otherPath = 'documents/scenes/echo.json', otherRecord = 'metadata/documents/' + sceneIds[1] + '.json';
  await fs.rename(path.join(author, files[1]), path.join(author, otherPath));
  await write(otherRecord, json({ ...JSON.parse(await read(otherRecord)), sourcePath: otherPath }));
  await click('#worldBrowserBtn');
  command = await select(assemblyId, target, 'project');
  await click(review);
  const lastPlan = await reviewed(command, [['unchanged'], ['inputs', 'scenePath']]);
  const otherText = initial[1] + '\n';
  await browser.duringRegistrationReply(sceneIds[1], () => click(button(1)), () => write(otherPath, otherText));
  await ready('#projectBuildError');
  assert.match(await evaluate("document.querySelector('#projectBuildError').textContent"), /刷新预览/);
  assert.equal((await state()).job.id, lastPlan.id);
  assert.equal((await currentFile()).replace(/^docs-standard\//, ''), relocated);
  assert.equal(await evaluate("document.querySelector('#docSourceEditor').value"), movedText);
  assert.equal(await read(otherPath), otherText);
  assert.equal(report.saves.length, 2);
  assert.equal(posts().length, 12);
  await capture('stale-registration.png');
  report.checks.push('An external edit during the moved scene registration response kept the current document selected and the later bytes intact.');
  assert.deepEqual(report.errors, []);
  await runtime.verify();
  report.status = 'passed';
} catch (error) {
  report.status = 'failed'; report.failure = String(error.stack || error); process.exitCode = 1;
  report.visible = await browser?.evaluate("({active: document.activeElement?.id, dialogs: [...document.querySelectorAll('dialog[open]')].map(x=>x.id),"
    + "error: document.querySelector('#projectBuildError')?.textContent, source: document.querySelector('#sourceReviewStatus')?.textContent})").catch(() => null);
  await browser?.capture('failure.png').catch(() => {});
} finally {
  for (const cleanup of cleanups.reverse()) await cleanup();
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'browser.json'), json(report));
  console.log(json({ status: report.status, checks: report.checks, failure: report.failure, errors: report.errors }));
}
