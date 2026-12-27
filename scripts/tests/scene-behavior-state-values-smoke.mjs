// Exercise ordinary editor actions on an isolated copy of the registered
// reference project. The only simulated external edit targets that copy.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { readRegistry } from '../lib/workspace.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { GODOT_ACTION_SCENE_RESTART_SCRIPT } from '../../engine/godot-scene-restart-script.mjs';
import { GODOT_ACTION_SCENE_RETRY_SCRIPT } from '../../engine/godot-scene-retry-script.mjs';

const kind = process.env.VIENTO_STATE_VALUES_KIND || 'restart';
assert.ok(['restart', 'retry'].includes(kind));
const retry = kind === 'retry';
const sample = fileURLToPath(new URL('../../examples/topdown-collect/', import.meta.url));
const output = path.resolve(process.env.VIENTO_STATE_VALUES_OUTPUT || '/tmp/viento-behavior-state-' + Date.now());
assert.ok(output.startsWith('/tmp/') && path.basename(output) !== '.');
await fs.mkdir(output, { mode: 0o700 });
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-state-edit-'));
const author = path.join(temporary, 'author'), cleanups = [];
const fixture = { after(fn) { cleanups.push(fn); } };
const sha = value => createHash('sha256').update(value).digest('hex');
const report = { schemaVersion: 1, kind, ok: false, node: process.version, driverSha256: sha(await fs.readFile(fileURLToPath(import.meta.url))),
  startedAt: new Date().toISOString(), errors: [], posts: [], saves: [], screenshots: [], steps: [] };
const step = text => { report.steps.push(text); console.log(text); };
let page;
try {
  report.sampleBefore = await fingerprint(sample);
  await fs.cp(sample, author, { recursive: true });
  const level = 'documents/behaviors/level.json';
  const file = retry ? 'documents/behaviors/fail.json' : level, script = 'documents/scripts/' + kind + '.txt';
  const location = path.join(author, file), scriptFile = path.join(author, script);
  const scriptBody = await fs.readFile(scriptFile, 'utf8');
  assert.equal(scriptBody, retry ? GODOT_ACTION_SCENE_RETRY_SCRIPT : GODOT_ACTION_SCENE_RESTART_SCRIPT);
  const registry = await readRegistry(author), record = registry.documents.find(row => row.sourcePath === file);
  const id = registry.documents.find(row => row.sourcePath === script).id;
  let correct = await fs.readFile(location, 'utf8');
  if (retry) {
    // Only the isolated copy swaps the failure menu for a key-driven retry.
    // Use its registered script, existing player action and the same destination.
    const fail = JSON.parse(correct), row = fail.bindings[0];
    const button = JSON.parse(row.parameters.items_json).find(b => b.command === 'retry');
    const target = JSON.parse(await fs.readFile(path.join(author, level), 'utf8')).sceneObjectId;
    assert.equal(button.targetSceneId, target); assert.notEqual(target, fail.sceneObjectId);
    row.implementation.sourceObjectId = id;
    row.parameters = { action_name: 'restart_game', target_scene_id: target, state_values_json: JSON.stringify(button.values) };
    correct = JSON.stringify(fail, null, 2) + '\n';
    report.targetScene = target;
  }
  const binding = JSON.parse(correct).bindings.find(row => row.implementation.sourceObjectId === id);
  const original = binding.parameters.state_values_json;
  assert.deepEqual(JSON.parse(original), { score: 0, health: 3, door_open: false });
  const wrong = original.replace('"health":3', '"health":100');
  const initial = correct.replace(JSON.stringify(original), JSON.stringify(wrong));
  assert.notEqual(correct, initial);
  await fs.writeFile(location, initial);
  report.bindingId = binding.bindingId; report.scriptId = id;
  report.dialogs = [];
  page = await openBuildEditor({ fixture, temporary, author, output, report, confirmDialog({ type, message }) {
    const accept = type === 'confirm' && message === 'Loading an example replaces your current source and arguments draft. Continue?';
    report.dialogs.push({ type, message, accept });
    return accept;
  } });
  const { evaluate, ready, click, capture, authors } = page;
  const selector = name => 'document.querySelector(' + JSON.stringify(name) + ')';
  const text = name => evaluate(selector(name) + '.textContent');
  const value = name => evaluate(selector(name) + '.value');
  const fill = async (name, next, event = 'input') => {
    await ready(name);
    await evaluate('(()=>{const e=' + selector(name) + '; e.value=' + JSON.stringify(next)
      + ';e.dispatchEvent(new Event(' + JSON.stringify(event) + ',{bubbles:true}));})()');
  };
  const state = '(await import("/web/modules/app-state.js")).appState';
  const prefix = '#sceneBehaviors', table = prefix + 'StateValues';
  const source = '#docSourceEditor';
  const indexPath = async () => evaluate(state + '.docs.find(row => row.id===' + JSON.stringify(record.id) + ')?.path');
  async function edit() {
    await wait(indexPath, 'registered behavior');
    const target = JSON.stringify(await indexPath());
    const link = "Array.from(document.querySelectorAll('#docList button[data-path]')).find(row=>row.dataset.path===" + target + ")";
    await wait(() => evaluate('Boolean(' + link + ')'), 'sidebar behavior');
    await evaluate(link + '.click()');
    await wait(() => evaluate(state + '.activePath===' + target + '&&!' + state + '.isLoadingSource'), 'behavior loaded');
    if (!await evaluate(state + '.isEditing')) await click('#docEditBtn');
    await wait(async () => (await evaluate(state + '.activeEditSource'))?.endsWith(file), 'author source loaded');
    await click('#docEditSourceModeBtn');
    await ready(prefix + 'Btn');
  }
  async function openBinding() {
    await click(prefix + 'Btn');
    await fill(prefix + 'Binding', binding.bindingId, 'change');
    await ready(table + 'Add');
  }
  async function input(key) {
    const name = await evaluate('Array.from(' + selector(table + 'Rows') + ".querySelectorAll('input')).find(row=>row.id.endsWith('Key')&&row.value==="
      + JSON.stringify(key) + ')?.id');
    assert.ok(name?.endsWith('Key'));
    return '#' + name.slice(0, -3) + 'Value';
  }
  await wait(() => evaluate(state + '.docs?.length > 0'), 'complete reference project');
  await evaluate("(await import('/web/i18n/index.js')).applyLanguage('en')");
  await edit(); assert.equal(await value(source), initial);
  await openBinding();
  assert.equal(await value(await input('health')), '100');
  await fill(await input('health'), '1e');
  assert.ok(await evaluate(selector(table + 'Apply') + '.disabled'));
  await click(table + 'Discard');
  assert.equal(await value(await input('health')), '100');
  await fill(await input('health'), '3');
  for (const name of ['Check','Apply','Binding','AddParameter','AddBinding']) assert.ok(await evaluate(selector(prefix + name) + '.disabled'), name);
  await evaluate(selector(table) + ".scrollIntoView({block:'center'})");
  await capture('saved-state-edit.png');
  await evaluate(selector(table + 'Apply') + '.focus()');
  await click(table + 'Apply');
  report.focusAfterApply = await evaluate('document.activeElement.id');
  assert.match(report.focusAfterApply, /^sceneBehaviorsParam[0-9]+Value$/);
  assert.equal(await evaluate('JSON.parse(document.activeElement.value).health'), 3);
  await click(prefix + 'Check'); await ready(prefix + 'Apply');
  assert.equal(await text(prefix + 'After'), correct, 'only one nested number changes');
  assert.deepEqual(await authors(), report.before);
  await click(prefix + 'Apply');
  await wait(() => evaluate('!' + selector(prefix + 'Dialog') + '.open'), 'applied to the source editor');
  assert.equal(await value(source), correct); assert.equal(report.saves.length, 0);
  assert.deepEqual(await authors(), report.before);
  await click('#docSaveBtn');
  await wait(() => report.saves.length === 1 && report.saves[0].finished, 'ordinary Save response');
  await wait(() => evaluate('![' + ['isSaving','isRebuilding','isLoadingSource','editHasUnsavedChanges']
    .map(k => state + '.' + k).join(',') + '].some(Boolean)'), 'completed Save');
  assert.deepEqual(report.saves, [{ source: 'docs-standard/' + file, guarded: true, forced: false, status: 200, finished: true }]);
  assert.equal(await fs.readFile(location,'utf8'), correct);
  report.afterSave = await authors();
  assert.deepEqual(Object.keys(report.afterSave).filter(k => report.before[k] !== report.afterSave[k]), [file]);
  assert.deepEqual(Object.keys(report.afterSave).sort(), Object.keys(report.before).sort());
  await edit(); await openBinding();
  assert.equal(await value(await input('health')), '3');
  await click(prefix + 'Close');
  step('First discard kept 100. One ordinary, version-checked save restored 3 and all unrelated source bytes. Reopened the saved binding.');

  const ui = suffix => '#leselangControl' + suffix;
  await click(ui('Btn')); await ready(ui('Run'));
  await fill(ui('Scope'), 'behavior-state', 'change'); await ready(ui('Run'));
  report.console = [];
  const supplied = JSON.stringify({ ...binding.parameters, state_values_json: wrong });
  const expected = JSON.stringify(binding.parameters);
  for (const [example, inputs, result] of [
    ['stateRead', {}, wrong],
    ['stateSet', { key: 'health', value_type: 'number', value: '3' }, expected],
    ['stateRemove', { key: 'door_open' }, JSON.stringify({ ...binding.parameters, state_values_json: '{"score":0,"health":100}' })],
    ['stateReplace', { values_json: original }, expected],
  ]) {
    await fill(ui('Example'), example, 'change'); await click(ui('LoadExample'));
    const program = await value(ui('Source'));
    const args = { source_object_id: id, parameters: supplied, ...inputs };
    assert.deepEqual(Object.keys(JSON.parse(await value(ui('Arguments')))).sort(), Object.keys(args).sort());
    await fill(ui('Arguments'), JSON.stringify(args, null, 2));
    await click(ui('Run'));
    await wait(() => evaluate(selector(ui('Dialog')) + ".getAttribute('aria-busy')==='false'"), example);
    assert.equal(await evaluate(selector(ui('Report')) + '.hidden'), false, await text(ui('Diagnostic')));
    const run = JSON.parse(await text(ui('Result')));
    assert.equal(run.effects, 1); assert.equal(await evaluate(selector(ui('Apply')) + '.hidden'), true);
    assert.equal(run.result.value, result);
    report.console.push({ example, program, args, run });
  }
  await capture('saved-state-console.png'); await click(ui('Close'));
  assert.deepEqual(await authors(), report.afterSave);
  step('The four console examples returned the exact expected text with one read each and no proposal or save.');

  // Keep the source draft distinct from both disk and the candidate. The
  // external change occurs only after explicit review of that candidate.
  const draft = correct.replace('"action_name": "restart_game"', '"action_name":  "restart_game"');
  assert.notEqual(draft, correct);
  await fill(source, draft);
  await wait(() => evaluate(state + '.editHasUnsavedChanges'), 'unsaved manual draft');
  await openBinding();
  await fill(await input('health'), '2'); await click(table + 'Apply');
  await click(prefix + 'Check'); await ready(prefix + 'Apply');
  const reviewed = await text(prefix + 'After');
  assert.notEqual(reviewed, correct); assert.notEqual(reviewed, draft);
  const external = scriptBody + '\n# changed after review in an external editor\n';
  await fs.writeFile(scriptFile, external);
  await click(prefix + 'Apply');
  await wait(() => evaluate(selector(prefix + 'Dialog') + ".getAttribute('aria-busy')==='false' && " +
    selector(prefix + 'Dialog') + '.open && ' + selector(prefix + 'Apply') + '.disabled'), 'stale approval retired');
  assert.equal(await value(source), draft);
  assert.equal(await value(await input('health')), '2');
  assert.ok(await evaluate(selector(prefix + 'Review') + '.hidden'));
  assert.equal(await fs.readFile(location, 'utf8'), correct);
  assert.equal(await fs.readFile(scriptFile, 'utf8'), external);
  assert.equal(report.saves.length, 1);
  report.conflict = { status: await text(prefix + 'Status'), diagnostic: await text(prefix + 'Diagnostic'),
    reviewed: sha(reviewed), draft: sha(draft), retained: sha(await value(source)), disk: sha(correct), external: sha(external) };
  await evaluate(selector(table) + ".scrollIntoView({block:'center'})");
  await capture('saved-state-conflict.png');
  report.afterConflict = await authors();
  assert.deepEqual(Object.keys(report.afterConflict).filter(k => report.afterSave[k] !== report.afterConflict[k]), [script]);
  assert.ok(report.dialogs.length >= 3 && report.dialogs.every(entry => entry.accept));
  assert.deepEqual(report.errors, []); assert.deepEqual(report.posts, []);
  step('A changed dependency blocked stale application and retained the manual source draft, typed form and externally edited script.');
  report.ok = true;
} catch (error) {
  report.failure = String(error?.stack || error);
  if (page) {
    await page.capture('failure.png').catch(() => {});
    report.visible = await page.evaluate('document.body.innerText.slice(-1500)').catch(() => '');
  }
  throw error;
} finally {
  for (const fn of cleanups.reverse()) await fn();
  await fs.rm(temporary, { recursive: true, force: true, maxRetries: 12, retryDelay: 80 });
  report.sampleAfter = await fingerprint(sample);
  if (JSON.stringify(report.sampleAfter) !== JSON.stringify(report.sampleBefore)) report.ok = false;
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
  assert.deepEqual(report.sampleAfter, report.sampleBefore);
}
