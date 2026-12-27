// Disposable extension of the pinned, editor-authored platformer. Studio owns
// every author write. The harness only verifies files and prepares the caller's
// separate launch profile from the reviewed editor output.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { readRegistry } from '../lib/workspace.mjs';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { editorPorts } from './helpers/platformer-editor.mjs';
import { exportWorkspace } from './helpers/second-chance-export.mjs';
import { json } from './helpers/world-behavior-create-fixture.mjs';
import { GODOT_CHECKPOINT_PROGRESS_SCRIPT as starter } from '../../engine/godot-checkpoint-progress-script.mjs';

const output = process.argv[3];
assert.ok(output?.startsWith('/tmp/') && path.resolve(output) === output, 'Pass Chrome and a fresh /tmp output directory.');
await fs.mkdir(output, { mode: 0o700 });
assert.equal(await fs.realpath(output), output);
const temporary = await fs.mkdtemp(path.join(output, 'scratch-'));
const source = 'docs/test-results/portable-author-games';
const game = JSON.parse(await fs.readFile(path.join(source, 'results.json'))).games.find(g => g.name === 'crossing');
const archive = path.join(source, game.archive.file);
assert.equal(path.basename(archive), game.archive.file);
assert.equal(hash(await fs.readFile(archive)), game.archive.sha256);
const author = path.join(temporary, 'author');
await fs.mkdir(author);
execFileSync('unzip', ['-q', archive, '-x', 'manifest.json', '-d', author]);
const report = { initialArchive: game.archive.sha256, errors: [], posts: [], screenshots: [], checks: [], saves: [], locales: [] };
const cleanup = [], fixture = { after: fn => cleanup.push(fn) };
const read = file => fs.readFile(path.join(author, file), 'utf8');
const script = 'documents/scripts/checkpoint.txt', map = 'documents/inputs/checkpoint.json';
const behavior = 'documents/behaviors/course.json', project = 'documents/projects/crossing.json';
const el = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
const app = "(await import('/web/modules/app-state.js')).appState";
const metadata = id => 'metadata/documents/' + id + '.json';
const changes = (before, after) => [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(k => before[k] !== after[k]).sort();
let editor;
async function exercise() {
  editor = await openBuildEditor({ fixture, temporary, author, output, report, generate: true });
  const { evaluate, ready, click, capture, authors, commandFor, lese, call, state } = editor;
  const value = selector => evaluate(el(selector) + '.value');
  const fill = async (selector, input) => {
    await ready(selector + ':enabled');
    const actual = await evaluate('(() => {const e = ' + el(selector) + '; e.value = ' + JSON.stringify(input)
      + ';e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input", {bubbles:true}));return e.value;})()');
    assert.equal(actual, input, selector);
  };
  const saved = async file => {
    let record;
    await wait(async () => {
      try { record = (await readRegistry(author)).documents.find(row => row.sourcePath === file); }
      catch (error) {
        if (['world_recovery_required', 'world_read_conflict'].includes(error.errorCode)) return false;
        throw error;
      }
      return Boolean(record);
    }, 'save ' + file);
    return record;
  };
  const ports = editorPorts(editor, { wait, fill, read, saved, author, output, report });
  const { leaveEditor, savedIdle, selectScene, closeBuild } = ports;
  const check = text => { report.checks.push(text); console.log(text); };
  await ready('#docList button[data-path]'); await wait(editor.active, 'first document');
  const assembly = await saved(project), manifest = await saved(behavior), original = JSON.parse(await read(behavior));
  const scene = await saved('documents/scenes/crossing.json'), course = original.bindings[0];
  const prior = JSON.parse(await read(project));
  assert.equal(assembly.id, game.selection.objectId);
  assert.equal(scene.id, prior.entrySceneId);
  const vm = async () => {
    const { selection: { worldId, revision } } = await commandFor(assembly.id, project, 'project');
    const plan = await lese({ scope: 'menu-edit', expectedWorldId: worldId, expectedRevision: revision,
      source: 'fn main(s: string, a: string, p: string) = studio.behavior.checkpoint.plan(scene_object_id: s, assembly_object_id: a, instance_id: p)',
      arguments: { s: scene.id, a: assembly.id, p: course.instanceId } });
    assert.equal(plan.revision, revision); assert.equal(plan.worldId, worldId);
    assert.equal(plan.parameters.course_binding_id, course.bindingId);
    assert.equal(plan.profile.gameId, JSON.parse(await read('workspace.json')).id);
    return plan;
  };
  const initial = await vm();
  assert.deepEqual(initial.inputs.map(row => row.status), ['missing', 'missing']);
  assert.deepEqual(await authors(), report.before);
  check('The native VM identified the existing course and both missing actions without creating a slot.');
  await click('#scriptCreateBtn'); await fill('#scriptCreateStarter', 'godot-checkpoint-progress');
  await fill('#scriptCreateType', 'document'); await fill('#scriptCreatePath', script); await click('#scriptCreateApply');
  await wait(() => evaluate(app + '.isCreating && !' + el('#scriptCreateDialog') + '.open'), 'new progress script');
  assert.equal(await value('#docSourceEditor'), starter); assert.deepEqual(await authors(), report.before);
  await click('#docSaveBtn'); const sourceRecord = await saved(script); await leaveEditor();
  assert.equal(await read(script), starter);
  const afterScript = await authors();
  assert.deepEqual(changes(report.before, afterScript), [script, metadata(sourceRecord.id)].sort());
  check('New script and ordinary Save registered the exact checkpoint starter.');
  await click('#inputMapBtn'); await ready('#inputMapCheck'); await fill('#inputMapPath', map); await fill('#inputMapType', 'document');
  const actions = [{ name: 'save_checkpoint', keys: ['KeyS'] }, { name: 'continue_checkpoint', keys: ['KeyC'] }];
  for (const [i, action] of actions.entries()) {
    if (i) await click('#inputMapAddAction');
    await fill('#inputMapName', action.name); await fill('#inputMapKeyChoice', action.keys[0]);
    await click('#inputMapAddKey'); await fill('#inputMapKeys', 'KeyA'); await click('#inputMapRemoveKey');
  }
  await click('#inputMapCheck'); await click('#inputMapApply');
  await wait(() => evaluate(app + '.isCreating && !' + el('#inputMapDialog') + '.open'), 'new input map');
  assert.deepEqual(await authors(), afterScript);
  await click('#docSaveBtn'); const input = await saved(map); await leaveEditor();
  assert.deepEqual(JSON.parse(await read(map)).actions, actions);
  const afterMap = await authors();
  assert.deepEqual(changes(afterScript, afterMap), [map, metadata(input.id)].sort());
  check('The input editor saved two distinct physical keys.');
  await selectScene(scene); await click('#projectBuildAssembly'); await fill('#projectAssemblyDocuments', assembly.id);
  await click('#projectAssemblyLoad'); await wait(() => evaluate(el('#projectAssemblyEntry') + '.value === ' + JSON.stringify(scene.id)), 'saved assembly');
  await fill('#projectAssemblyInputMap', input.id); await click('#projectAssemblyCheck');
  const reviewed = await evaluate(el('#projectAssemblySource') + '.textContent');
  assert.deepEqual(JSON.parse(reviewed), { ...prior, schemaVersion: 2, inputMapId: input.id });
  assert.deepEqual(await authors(), afterMap);
  await click('#projectAssemblySave');
  await wait(() => evaluate(el('#projectAssemblyDialog') + '.getAttribute("aria-busy") === "false"'), 'assembly save');
  assert.equal(await read(project), reviewed);
  await click('#projectAssemblyCancel'); await closeBuild();
  const afterAssembly = await authors();
  assert.ok(changes(afterMap, afterAssembly).every(file => [metadata(assembly.id), project].includes(file)));
  const configured = await vm();
  assert.equal(configured.inputsReady, true); assert.deepEqual(configured.profile, initial.profile);
  check('Assembly review and Save connected the map while keeping the same two members and entry.');
  await selectScene(scene); await click('#projectBuildManageBehavior');
  await fill('#sceneBehaviorLinksSource', sourceRecord.id); await click('#sceneBehaviorLinksCheck');
  assert.deepEqual(await authors(), afterAssembly);
  await click('#sceneBehaviorLinksSave'); await ready('#sceneBehaviorLinksOpen');
  const afterLink = await authors();
  assert.deepEqual(changes(afterAssembly, afterLink), [metadata(manifest.id)]);
  const linked = JSON.parse(await read(metadata(manifest.id)));
  assert.ok(linked.relations.some(row => row.kind === 'references' && row.targetId === sourceRecord.id));
  check('The explicit reference transaction changed only the behavior registration.');
  await click('#sceneBehaviorLinksOpen'); await click('#sceneBehaviorsBtn'); await click('#sceneBehaviorsAddBinding');
  const bindingId = await value('#sceneBehaviorsBinding');
  assert.ok(!original.bindings.some(item => item.bindingId === bindingId));
  await fill('#sceneBehaviorsInstance', course.instanceId); await fill('#sceneBehaviorsSource', sourceRecord.id);
  await click('#sceneBehaviorsAddMissingParameters');
  assert.equal(await value('#sceneBehaviorsParam0Name'), 'course_binding_id');
  const refs = '#sceneBehaviorsReferences';
  await click(refs + 'Load'); await fill(refs + 'Assembly', assembly.id); await ready(refs + 'Kind');
  assert.equal(await value(refs + 'Kind'), 'checkpoint');
  assert.equal(await value(refs + 'Choice'), '');
  await fill(refs + 'Choice', course.bindingId);
  const row = await evaluate(el(refs + 'Parameter') + '.options[1].value');
  await fill(refs + 'Parameter', row);
  const profile = JSON.parse(await value(refs + 'Profile'));
  assert.deepEqual(profile, configured.profile);
  const labels = new Set();
  for (const language of ['zh-CN', 'ja', 'en']) {
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(language) + ')');
    await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    const layout = await evaluate("(() => { const d=document.querySelector('#sceneBehaviorsDialog'),p=document.querySelector('#sceneBehaviorsReferencesProfile');"
      + "return [d.scrollWidth<=d.clientWidth,p.readOnly,p.checkVisibility(),p.getAttribute('aria-label')]; })()");
    assert.deepEqual(layout.slice(0, 3), [true, true, true]); assert.ok(layout[3]);
    assert.deepEqual(JSON.parse(await value(refs + 'Profile')), profile);
    labels.add(layout[3]); report.locales.push({ language, layout });
  }
  assert.equal(labels.size, 3);
  await call('Emulation.clearDeviceMetricsOverride');
  assert.equal(await evaluate(el(refs + 'Download') + '.disabled'), true);
  await click(refs + 'Use');
  await wait(() => evaluate(el('#sceneBehaviorsParam0Value') + '.value === ' + JSON.stringify(course.bindingId)), 'named course inserted');
  await ready(refs + 'Download');
  await evaluate(el(refs + 'Title') + '.scrollIntoView({ block:"start" })');
  await capture('checkpoint-reference.png');
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: output });
  await click(refs + 'Download');
  const download = profile.slotId + '.profile.json';
  await wait(async () => (await fs.readdir(output)).includes(download), 'downloaded checkpoint profile');
  const bytes = await fs.readFile(path.join(output, download));
  assert.equal(bytes.toString('utf8'), json(profile)); assert.deepEqual(await authors(), afterLink);
  report.profile = { file: download, sha256: hash(bytes), bytes: bytes.length };
  check('The browser downloaded the same profile as the VM. No save file was created.');
  await click('#sceneBehaviorsCheck'); await ready('#sceneBehaviorsApply');
  assert.deepEqual(await authors(), afterLink);
  await click('#sceneBehaviorsApply'); await wait(() => evaluate('!' + el('#sceneBehaviorsDialog') + '.open'), 'review applied');
  assert.deepEqual(await authors(), afterLink);
  await click('#docSaveBtn'); await savedIdle(); await leaveEditor();
  const result = JSON.parse(await read(behavior));
  assert.deepEqual(result.bindings.slice(0, -1), original.bindings);
  assert.deepEqual(result.bindings.at(-1), { bindingId, instanceId: course.instanceId,
    implementation: { ...course.implementation, sourceObjectId: sourceRecord.id }, parameters: configured.parameters, events: [] });
  const after = await authors();
  assert.deepEqual(changes(afterLink, after), [behavior]);
  report.plan = await vm();
  assert.deepEqual(report.plan.profile, profile); assert.notEqual(report.plan.revision, configured.revision);
  report.bindingId = bindingId; report.changed = changes(report.before, after);
  check('Named references, review, draft and ordinary Save appended one binding. The six earlier bindings stayed intact.');
  await exportWorkspace(ports);
  await click('#worldBrowserBtn'); const command = await editor.select(assembly.id, project, 'project');
  await click(editor.review); await ready('#projectBuildReviewContinue');
  const { job } = await state();
  assert.equal(job.status, 'succeeded'); assert.equal(job.kind, 'plan');
  assert.deepEqual(job.selection, command.selection); assert.equal(job.plan.entrySceneId, scene.id);
  report.snapshotId = job.plan.snapshotId;
  assert.deepEqual(await authors(), after);
  assert.equal(hash(await fs.readFile(archive)), game.archive.sha256);
  assert.deepEqual(report.errors, []);
  check('The exported workspace and separate profile match the target reviewed from World.');
  report.status = 'succeeded';
}
try { await exercise(); }
catch (error) {
  if (editor) {
    await editor.capture('failure.png').catch(() => {});
    console.error(await editor.evaluate("Array.from(document.querySelectorAll('dialog[open] [role=status],dialog[open] [role=alert]')).filter(e=>e.checkVisibility()).map(e=>e.textContent.slice(0,180))").catch(() => []));
  }
  throw error;
} finally {
  for (const close of cleanup.reverse()) await close();
  await fs.writeFile(path.join(output, 'editor.json'), json(report));
  await fs.rm(temporary, { recursive: true, force: true, maxRetries: 3 });
}
