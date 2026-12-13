// Start from the retained first-motion workspace. Only the ordinary editor
// authors the new script, binding and registration. The worker remains read-only.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import yauzl from 'yauzl';
import '../../adapters/node-studio-core.mjs';
import { captureBuildSnapshot } from '../../adapters/node-build-snapshot.mjs';
import { readRegistry } from '../../lib/workspace.mjs';
import { transactionHash as hash } from '../../lib/world-transaction-state.mjs';
import { openBuildEditor, wait } from './world-build-browser.mjs';
import { fingerprint, json } from './world-behavior-create-fixture.mjs';

export async function verifyRunnerEditor(starter, driver) {
  const output = await fs.mkdtemp('/tmp/viento-' + starter.id.slice('godot-'.length) + '-');
  const temporary = await fs.mkdtemp('/tmp/viento-' + starter.name + '-browser-');
  const author = path.join(temporary, 'author');
  const report = { startedAt: new Date().toISOString(), status: 'running', node: process.version,
    errors: [], posts: [], screenshots: [], checks: [] };
  const cleanups = [], fixture = { after: fn => cleanups.push(fn) };
  const sceneFile = 'documents/scenes/crossing.json', assemblyFile = 'documents/projects/crossing.json';
  const scriptFile = 'documents/scripts/' + starter.name + '.txt', behaviorFile = 'documents/behaviors/' + starter.name + '.json';
  const read = file => fs.readFile(path.join(author, file), 'utf8');
  const meta = id => 'metadata/documents/' + id + '.json';
  const changes = (before, after) => [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(file => after[file] !== before[file]).sort();

  async function restoreCrossing() {
    const folder = fileURLToPath(new URL('../../../docs/test-results/from-blank-platformer/', import.meta.url));
    const base = JSON.parse(gunzipSync(await fs.readFile(path.join(folder, 'native.json.gz'))).toString());
    const file = path.join(folder, 'Sky Crossing.viento.zip');
    report.baseArchive = hash(await fs.readFile(file));
    assert.equal(report.baseArchive, base.archive.sha256);
    const archive = await yauzl.openPromise(file, { lazyEntries: true, autoClose: false, strictFileNames: true });
    try {
      for await (const entry of archive.eachEntry()) {
        const name = entry.fileName;
        if (name === 'manifest.json') continue;
        assert.ok(Object.hasOwn(base.author, name) && !path.isAbsolute(name) && !name.split('/').includes('..'));
        const chunks = [];
        for await (const chunk of await archive.openReadStreamPromise(entry)) chunks.push(chunk);
        const bytes = Buffer.concat(chunks);
        assert.equal(hash(bytes), base.author[name]);
        await fs.mkdir(path.dirname(path.join(author, name)), { recursive: true });
        await fs.writeFile(path.join(author, name), bytes, { flag: 'wx' });
      }
    } finally { archive.close(); }
    for (const folder of ['assets', 'metadata/assets']) await fs.mkdir(path.join(author, folder), { recursive: true });
    assert.deepEqual(await fingerprint(author), base.author);
    return base.author;
  }

  let browser;
  try {
    const before = await restoreCrossing();
    browser = await openBuildEditor({ fixture, temporary, author, output, report });
    const { call, click, capture, evaluate, ready, authors, select, review, state, lese, commandFor } = browser;
    assert.deepEqual(await authors(), before);
    const el = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
    const value = selector => evaluate(el(selector) + '.value');
    const fill = async (selector, input) => {
      await ready(selector + ':enabled');
      const actual = await evaluate('(() => {const e = ' + el(selector) + ';e.value = ' + JSON.stringify(String(input))
        + ';e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input",{bubbles:true}));return e.value;})()');
      assert.equal(actual, String(input), selector);
    };
    const editor = "(await import('/web/modules/app-state.js')).appState";
    const saved = async file => {
      let record;
      await wait(async () => {
        record = (await readRegistry(author)).documents.find(row => row.sourcePath === file);
        return Boolean(record);
      }, 'registration of ' + file);
      return record;
    };
    const scene = await saved(sceneFile), assembly = await saved(assemblyFile);
    const { actors } = JSON.parse(await read(sceneFile));
    const definition = await saved('documents/definitions/runner.md');
    const runner = actors.find(actor => actor.objectId === definition.id);
    assert.ok(runner);
    report.scene = { id: scene.id, file: sceneFile, instances: actors.map(actor => actor.instanceId) };
    report.assembly = { id: assembly.id, file: assemblyFile };

    await click('#scriptCreateBtn');
    await fill('#scriptCreateStarter', starter.id);
    await fill('#scriptCreateType', 'document'); await fill('#scriptCreatePath', scriptFile);
    await click('#scriptCreateApply');
    await wait(() => evaluate(editor + '.isCreating && !' + el('#scriptCreateDialog') + '.open'), 'starter source draft');
    assert.equal(await value('#docSourceEditor'), starter.content);
    assert.deepEqual(await authors(), before);
    await click('#docSaveBtn');
    const script = await saved(scriptFile);
    await wait(() => evaluate('((s) => !s.isSaving && !s.isRebuilding && !s.isLoadingSource && !s.editHasUnsavedChanges)(' + editor + ')'),
      'script save settled');
    assert.equal(await read(scriptFile), starter.content);
    const afterScript = await authors();
    assert.deepEqual(changes(before, afterScript), [scriptFile, meta(script.id)].sort());
    report.script = { id: script.id, file: scriptFile };
    report.checks.push('Saved the exact ' + starter.id + ' starter through the script dialog and source editor.');

    // Creation is only available before the scene has a behavior relation.
    const selection = (await commandFor(assembly.id, assemblyFile, 'project')).selection;
    const inspect = (source, args) => lese({ expectedWorldId: selection.worldId, expectedRevision: selection.revision,
      source, arguments: { scene: scene.id, ...args } });
    const instance = await inspect('fn main(scene: string, actor: string) = studio.behavior.creation.instance.summary(scene_object_id: scene, instance_id: actor)',
      { actor: runner.instanceId });
    assert.equal(instance.instanceId, runner.instanceId); assert.equal(instance.objectId, runner.objectId);
    const source = await inspect('fn main(scene: string, script: string) = studio.behavior.creation.source.summary(scene_object_id: scene, source_object_id: script)',
      { script: script.id });
    assert.equal(source.objectId, script.id); assert.equal(source.sourceRevision, afterScript[scriptFile]);
    assert.equal(source.parameterContract.status, 'ready');
    const defaults = Object.fromEntries(source.parameterContract.parameters.map(row => [row.name, row.defaultValue]));
    assert.deepEqual(defaults, starter.defaults);
    const prefix = '#sceneBehaviorCreate', scalars = prefix + 'Scalars', params = () => value(prefix + 'Parameters');
    await click('#projectBuildBtn');
    await wait(() => evaluate('Array.from(' + el('#projectBuildScene') + '.options).some(o=>o.value===' + JSON.stringify(scene.id) + ')'),
      'saved scene in catalog');
    await fill('#projectBuildScene', scene.id); await click('#projectBuildCreateBehavior');
    await fill(prefix + 'Type', 'document'); await fill(prefix + 'Path', behaviorFile);
    await fill(prefix + 'Source', script.id); await fill(prefix + 'Instance', runner.instanceId);
    assert.deepEqual(JSON.parse(await params()), {});
    await click(prefix + 'AddMissingParameters');
    const raw = await params();
    assert.deepEqual(JSON.parse(raw), defaults);
    await click(prefix + 'Check'); await ready(prefix + 'Save');
    await fill(scalars + 'Select', starter.field); await click(scalars + 'Load');
    assert.equal(await value(scalars + 'Type'), 'number'); assert.equal(await value(scalars + 'Value'), String(starter.defaults[starter.field]));
    await fill(scalars + 'Value', starter.value);
    assert.equal(await evaluate(el(prefix + 'Save') + '.disabled'), true);
    assert.equal(await params(), raw);
    await evaluate(el(scalars + 'Value') + '.scrollIntoView({block:"center",behavior:"instant"})');
    await capture(starter.screenshot);
    await click(scalars + 'Use');
    await wait(async () => JSON.parse(await params())[starter.field] === starter.value, 'numeric draft updated');
    assert.equal(await evaluate(el(prefix + 'Save') + '.disabled'), true);
    const parameters = { ...defaults, [starter.field]: starter.value };
    const action = { action: 'run', allowProposals: false, expectedWorldId: selection.worldId, expectedRevision: selection.revision,
      source: 'fn main(scene: string, parameters: string, field: string, value: string) = studio.behavior.creation.parameters.set(scene_object_id: scene, parameters: parameters, parameter: field, value_type: "number", value: value)',
      arguments: { scene: scene.id, parameters: raw, field: starter.field, value: String(starter.value) } };
    const edit = await evaluate("(await import('/web/modules/app-doc-service.js')).requestLeselangControl(" + JSON.stringify(action) + ')');
    assert.equal(edit.status, 'verified'); assert.deepEqual(edit.proposals, []); assert.equal(edit.report.effects, 1);
    assert.equal(edit.report.result.value, await params());
    const edited = JSON.parse(edit.report.result.value);
    assert.deepEqual(edited, parameters);
    report.checks.push('The native worker resolved the selected Runner and exact script revision. Filling defaults matched all declared parameters. Changing ' + starter.field + ' invalidated approval and matched the pure worker edit.');
    await click(prefix + 'Check'); await ready(prefix + 'Save');
    const reviewed = await evaluate(el(prefix + 'SourceText') + '.textContent'), declaration = JSON.parse(reviewed);
    assert.equal(declaration.sceneObjectId, scene.id); assert.equal(declaration.bindings.length, 1);
    const [binding] = declaration.bindings;
    assert.equal(binding.instanceId, runner.instanceId); assert.equal(binding.implementation.sourceObjectId, script.id);
    assert.deepEqual(binding.parameters, edited);
    assert.deepEqual(await authors(), afterScript);
    await evaluate(el(prefix + 'SourceText') + '.scrollIntoView({block:"center",behavior:"instant"})');
    await capture('reviewed.png');
    await click(prefix + 'Save'); await ready(prefix + 'Open');
    const manifest = await saved(behaviorFile);
    assert.equal(await read(behaviorFile), reviewed);
    const hashes = await authors();
    assert.deepEqual(changes(afterScript, hashes), [behaviorFile, meta(scene.id), meta(manifest.id)].sort());
    report.behavior = { objectId: manifest.id, file: behaviorFile, declaration };
    report.checks.push('One confirmed save wrote the reviewed behavior and the two registrations. All scene and physics source bytes remained unchanged.');
    await click(prefix + 'Open');
    await wait(() => evaluate(editor + '.isEditing && ' + editor + '.activeEditSource.endsWith(' + JSON.stringify(behaviorFile) + ')'),
      'saved behavior opened');

    await call('Page.reload');
    await wait(() => evaluate("document.readyState==='complete' && " + editor + '.editBackendAvailable'), 'Studio reopened');
    await wait(() => evaluate(editor + '.docs.some(row=>row.id===' + JSON.stringify(manifest.id) + ')'), 'saved behavior indexed');
    const indexPath = await evaluate(editor + '.docs.find(row=>row.id===' + JSON.stringify(manifest.id) + ').path');
    const button = 'Array.from(document.querySelectorAll("#docList button[data-path]")).find(row=>row.dataset.path===' + JSON.stringify(indexPath) + ')';
    await wait(() => evaluate('Boolean(' + button + ')'), 'saved binding in sidebar');
    await evaluate(button + '.click()');
    await wait(() => evaluate(editor + '.activePath===' + JSON.stringify(indexPath) + ' && !' + editor + '.isLoadingSource'), 'binding selected');
    if (!await evaluate(editor + '.isEditing')) await click('#docEditBtn');
    await wait(() => evaluate(editor + '.isEditing && ' + editor + '.activeEditSource.endsWith(' + JSON.stringify(behaviorFile) + ')'),
      'saved behavior reopened');
    await click('#docEditSourceModeBtn');
    assert.equal(await value('#docSourceEditor'), reviewed);
    await click('#worldBrowserBtn');
    const command = await select(assembly.id, assemblyFile, 'project');
    await click(review); await ready('#projectBuildReviewContinue');
    const { job, latestBuild } = await state();
    assert.equal(latestBuild, null); assert.equal(job.status, 'succeeded', json(job.diagnostics));
    assert.deepEqual(job.selection, command.selection); assert.equal(job.plan.sceneCount, 1);
    const task = await lese({ scope: 'host-task', expectedJobId: job.id, arguments: { job: job.id },
      source: 'fn main(job: string) = studio.task.summary(job_id: job)' });
    assert.equal(task.jobId, job.id); assert.equal(task.status, 'succeeded');
    const object = await lese({ source: 'fn main(id: string) = studio.object.summary(object_id: id)', arguments: { id: manifest.id },
      expectedWorldId: command.selection.worldId, expectedRevision: command.selection.revision });
    assert.equal(object.id, manifest.id); assert.equal(object.sourceRevision, hashes[behaviorFile]);
    const locations = [];
    for (const [propertyPath, expected] of [
      ['/bindings/0/instanceId', instance.instanceId],
      ['/bindings/0/implementation/sourceObjectId', source.objectId],
      ...Object.entries(edited).map(([key, value]) => ['/bindings/0/parameters/' + key, value]),
    ]) {
      const found = await lese({
        source: 'fn main(object: string, path: string) = studio.object.source_location(object_id: object, property_path: path)',
        arguments: { object: manifest.id, path: propertyPath },
        expectedWorldId: command.selection.worldId, expectedRevision: command.selection.revision,
      });
      assert.equal(found.objectId, manifest.id); assert.equal(found.objectRevision, object.revision);
      assert.equal(found.sourcePath, behaviorFile); assert.equal(found.sourceRevision, hashes[behaviorFile]);
      assert.equal(found.propertyPath, propertyPath); assert.equal(found.location.exact, true);
      assert.equal(found.location.propertyPath, propertyPath); assert.equal(found.location.encoding, 'utf-16');
      assert.equal(reviewed.slice(found.location.start, found.location.end), JSON.stringify(expected));
      locations.push(found);
    }
    report.checks.push('After reopening, native Lese locations selected the exact reviewed Runner ID, script ID and parameter literals in the saved source.');
    const captured = await captureBuildSnapshot(author, assembly.id);
    assert.ok(captured.ok, json(captured.diagnostics));
    assert.equal(captured.snapshotId, job.plan.snapshotId); assert.equal(captured.plan.entrySceneId, scene.id);
    const member = captured.plan.scenes[0];
    assert.deepEqual(member.behaviors.bindings[0].parameters, parameters);
    assert.equal(member.behaviors.bindings[0].instanceId, instance.instanceId);
    assert.equal(member.behaviors.sources[0].content, starter.content);
    for (const capability of starter.capabilities) assert.ok(captured.plan.requiredCapabilities.includes(capability), capability);
    const player = member.physics.document.bodies.find(body => body.instanceId === instance.instanceId);
    assert.equal(player.kind, 'character');
    assert.deepEqual(await authors(), hashes); assert.deepEqual(report.errors, []);
    report.review = { command, task, object, plan: job.plan, capabilities: captured.plan.requiredCapabilities };
    report.lese = { instance, source, edited, locations };
    report.checks.push('Reopened the saved behavior, verified its source hash and build task with Lese, and confirmed the assembly snapshot bound the same Runner and parameters.');
    await capture('plan.png');
    const portable = path.join(output, 'author');
    await fs.cp(author, portable, { recursive: true, filter: file => path.basename(file) !== '.viento' });
    assert.deepEqual(await fingerprint(portable), hashes);
    report.author = hashes;
    report.driverSha256 = hash(await fs.readFile(new URL(driver))).slice(7);
    report.helperSha256 = hash(await fs.readFile(new URL(import.meta.url))).slice(7);
    report.status = 'passed';
  } catch (error) {
    report.status = 'failed'; report.failure = error.stack;
    await browser?.capture('failure.png').catch(() => {});
    report.page = await browser?.evaluate('document.body.innerText.slice(-2200)').catch(() => null);
    throw error;
  } finally {
    report.finishedAt = new Date().toISOString();
    await fs.writeFile(path.join(output, 'browser.json'), json(report));
    for (const cleanup of cleanups.reverse()) await cleanup();
    await fs.rm(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    console.log(json({ output, status: report.status, checks: report.checks }));
  }
}
