// Browser check for the first platformer physics setup. The harness only
// initializes Blank. Studio controls author every definition and declaration.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import '../adapters/node-studio-core.mjs';
import { captureBuildSnapshot } from '../adapters/node-build-snapshot.mjs';
import { PROJECT_TEMPLATE_CATALOG, WORKSPACE_LAYOUT } from '../lib/project-layout.mjs';
import { readRegistry, registerWorkspace } from '../lib/workspace.mjs';
import { write } from './helpers.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';
import { fingerprint, json } from './helpers/world-behavior-create-fixture.mjs';
import { editorPorts } from './helpers/platformer-editor.mjs';

const full = process.argv.includes('--second-chance');
const title = full ? 'Sky Crossing - Second Chance' : 'Sky Crossing';
const output = await fs.mkdtemp('/tmp/viento-blank-platformer-');
const temporary = await fs.mkdtemp('/tmp/viento-platformer-browser-');
const author = path.join(temporary, 'author');
const report = { startedAt: new Date().toISOString(), status: 'running', node: process.version,
  errors: [], posts: [], saves: [], screenshots: [], checks: [] };
const cleanups = [], fixture = { after: fn => cleanups.push(fn) };
const sceneFile = 'documents/scenes/crossing.json', physicsFile = 'documents/physics/crossing.json';
const assemblyFile = 'documents/projects/crossing.json';
const read = file => fs.readFile(path.join(author, file), 'utf8');
const meta = id => 'metadata/documents/' + id + '.json';
const actors = [
  { role: 'runner', position: [120, 388], size: [32, 40], color: '#ffd269',
    motion: { collisionResponse: 'slide', characterMotion: { kind: 'platformer', gravity: 980, jumpSpeed: 420, maxFallSpeed: 1100 } } },
  { role: 'platform', position: [180, 456], size: [360, 32], color: '#599b99', motion: {} },
  { role: 'platform', position: [460, 388], size: [144, 20], color: '#9cedcb',
    motion: { oneWay: { margin: 3 }, platformMotion: { kind: 'horizontal', offsetX: 128, speed: 64 } } },
  { role: 'platform', position: [760, 348], size: [156, 24], color: '#b294ee',
    motion: { platformMotion: { kind: 'vertical', offsetY: -96, speed: 48 } } },
];

async function initializeBlank() {
  const blank = PROJECT_TEMPLATE_CATALOG.templates.find(item => item.packageId === 'org.viento.blank');
  assert.ok(blank);
  await write(author, 'workspace.json', json({ format: 'viento-workspace', version: 3, id: randomUUID(),
    name: title, createdAt: 0, ...WORKSPACE_LAYOUT, documentTypes: blank.documentTypes }));
  for (const folder of ['documents', 'assets', 'templates', 'metadata/documents', 'metadata/assets']) {
    await fs.mkdir(path.join(author, folder), { recursive: true });
  }
  for (const [file, text] of Object.entries(blank.templates)) await write(author, 'templates/' + file, text);
  await registerWorkspace(author);
  const registry = await readRegistry(author);
  assert.deepEqual(registry.documents, []); assert.deepEqual(registry.assets, []);
  report.template = { packageId: blank.packageId, version: blank.version, documents: 0, assets: 0 };
}

let browser;
try {
  await initializeBlank();
  browser = await openBuildEditor({ fixture, temporary, author, output, report });
  const { call, click, capture, evaluate, ready, authors, select, review, state, lese } = browser;
  const element = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const value = selector => evaluate(element(selector) + '.value');
  const text = selector => evaluate(element(selector) + '.textContent');
  const captureField = async (field, name) => {
    await evaluate(element(field) + '.scrollIntoView({ block: "center", behavior: "instant" })');
    await capture(name);
  };
  const fill = async (selector, value) => {
    await ready(selector + ':enabled');
    const input = String(value);
    const actual = await evaluate('(() => {const e = ' + element(selector) + '; if (e.matches(":disabled")) throw Error(e.id);'
      + 'e.value = ' + JSON.stringify(input) + ';e.dispatchEvent(new Event(e.tagName === "SELECT" ? "change" : "input",'
      + '{bubbles:true}));return e.value;})()');
    assert.equal(actual, input, selector);
  };
  const close = async (dialog, button) => {
    await click(button); await wait(() => evaluate('!' + element(dialog) + '.open'), dialog + ' closed');
  };
  const editor = "(await import('/web/modules/app-state.js')).appState";
  const saved = async file => {
    let result;
    await wait(async () => {
      // The first poll may race the save click. Wait for a stable read within
      // the existing deadline. Never replay a save or alter a pending journal.
      try { result = (await readRegistry(author)).documents.find(row => row.sourcePath === file); }
      catch (error) {
        if (['world_recovery_required', 'world_read_conflict'].includes(error.errorCode)) return false;
        throw error;
      }
      return Boolean(result);
    }, 'registration of ' + file);
    return result;
  };
  const ports = editorPorts(browser, { wait, fill, read, saved, author, output, report });
  const stage = async label => {
    const hashes = await authors(), prior = report.stages.at(-1)?.hashes || {};
    const changed = Object.keys(hashes).filter(key => hashes[key] !== prior[key]);
    console.log(label, changed.length, 'changed files');
    report.stages.push({ label, changed, hashes });
  };
  report.stages = [];
  await stage('Blank');
  const definitions = {};
  for (const [role, content] of Object.entries({ runner: '# Runner\n\nCross the gap with a running jump.\n',
    platform: '# Platform\n\nA deck used for the ground, crossing and lift.\n',
    ...(full ? { spikes: '# Spikes\n\nJump over these to avoid damage. Each entry costs one point.\n' } : {}) })) {
    const before = await authors(), file = 'documents/definitions/' + role + '.md';
    if (await evaluate(editor + '.isEditing')) {
      await click('#docEditBtn'); await wait(() => evaluate('!' + editor + '.isEditing'), 'finish editing');
    }
    await click('#docCreateBtn');
    await wait(() => evaluate(editor + '.isCreating && !' + editor + '.isLoadingTemplate'), 'definition draft');
    await fill('#docCreateTypeSelect', 'document'); await fill('#docCreatePathInput', file);
    await fill('#docSourceEditor', content);
    assert.deepEqual(await authors(), before);
    await click('#docSaveBtn'); definitions[role] = await saved(file);
    await wait(() => evaluate('((s) => !s.isSaving && !s.isRebuilding && !s.isLoadingSource && !s.editHasUnsavedChanges)(' + editor + ')'),
      'save settled');
    assert.equal(await read(file), content);
  }
  report.checks.push('Created ordinary definitions through the source editor from the official empty template.');
  await ports.leaveEditor();
  await stage('Definitions');
  if (full) {
    const { createMedia } = await import('./helpers/second-chance-media.mjs');
    report.assets = await createMedia(ports);
    await stage('Imported media');
    Object.assign(actors[0], { color: '#ffffff', image: report.assets.player, bodySize: [32, 40], size: [48, 48] });
    actors.push({ role: 'spikes', position: [195, 418], size: [54, 48], color: '#ffffff', image: report.assets.hazard,
      bodySize: [32, 24], offset: [0, 4], layer: 2, motion: {} });
  }

  await click('#projectBuildBtn');
  async function createScene(sceneFile, sceneTitle, actors, background, menu = false) {
    const beforeScene = await authors();
    await click('#projectBuildCreateScene');
    await fill('#sceneCreateName', sceneTitle); await fill('#sceneCreatePath', sceneFile);
    await fill('#sceneCreateType', 'document'); await fill('#sceneCreateBackground', background);
    await fill('#sceneCreateViewport0', 960); await fill('#sceneCreateViewport1', 540);
    for (const [i, actor] of actors.entries()) {
      if (i) await click('#sceneCreateAdd');
      const field = '#sceneActor' + i;
      await fill(field + 'Object', definitions[actor.role].id);
      for (const axis of [0, 1]) {
        await fill(field + 'position' + axis, actor.position[axis]); await fill(field + 'size' + axis, actor.size[axis]);
      }
      await fill(field + 'Color', actor.color);
      await fill(field + 'Controls', i || menu ? 'none' : 'arrows'); await fill(field + 'Speed', i || menu ? 0 : 220);
      if (actor.image) await fill(field + 'Image', actor.image);
    }
    await click('#sceneCreateCheck'); await ready('#sceneCreateSave');
    assert.deepEqual(await authors(), beforeScene);
    const sceneSource = await text('#sceneCreateSource'), scene = JSON.parse(sceneSource);
    assert.deepEqual(scene.actors.map(a => a.objectId), actors.map(a => definitions[a.role].id));
    assert.deepEqual(scene.actors.map(a => a.position), actors.map(a => a.position));
    assert.deepEqual(scene.actors.map(a => a.size), actors.map(a => a.size));
    assert.deepEqual(scene.actors.map(a => a.controls), actors.map((_, i) => i || menu ? 'none' : 'arrows'));
    assert.deepEqual(scene.actors.map(a => a.speed), actors.map((_, i) => i || menu ? 0 : 220));
    assert.deepEqual(scene.actors.map(a => a.imageResourceId || null), actors.map(a => a.image || null));
    const instances = scene.actors.map(a => a.instanceId);
    assert.equal(new Set(instances).size, actors.length);
    await click('#sceneCreateSave'); await ready('#sceneCreateClose');
    const sceneRecord = await saved(sceneFile); assert.equal(await read(sceneFile), sceneSource);
    await close('#sceneCreateDialog', '#sceneCreateClose');
    return { sceneRecord, instances };
  }
  const { sceneRecord, instances } = await createScene(sceneFile, 'Sky Crossing', actors, '#14233b');
  let loss;
  if (full) {
    ({ sceneRecord: loss } = await createScene('documents/scenes/retry.json', 'Out of health',
      [{ ...actors[0], position: [480, 115] }], '#281c30', true));
    report.loss = { id: loss.id, file: loss.sourcePath };
  }
  await stage('Scene creation');
  report.scene = { id: sceneRecord.id, file: sceneFile, instances };
  report.checks.push('Saved distinct instances, including three uses of the same platform definition.');

  const bodyKind = actor => ({ runner: 'character', spikes: 'sensor', platform: 'static' })[actor.role];
  const physics = '#scenePhysics2DCreate';
  const selectScene = () => ports.selectScene(sceneRecord);
  await selectScene();
  await click('#projectBuildScenePhysics2D');
  const beforePhysics = await authors();
  await fill(physics + 'Type', 'document'); await fill(physics + 'Path', physicsFile);
  const ids = [];
  for (const [i, actor] of actors.entries()) {
    if (i) await click(physics + 'Add');
    await fill(physics + 'Instance', instances[i]); await fill(physics + 'Kind', bodyKind(actor));
    const [width, height] = actor.bodySize || actor.size;
    await fill(physics + 'Shape', 'box'); await fill(physics + 'Width', width); await fill(physics + 'Height', height);
    if (actor.offset) await fill(physics + 'OffsetY', actor.offset[1]);
    await fill(physics + 'Layer', actor.layer || 1); await fill(physics + 'Mask', 1);
    const { characterMotion, oneWay, platformMotion } = actor.motion;
    if (characterMotion) {
      await fill(physics + 'Motion', characterMotion.kind);
      assert.equal(await value(physics + 'Response'), 'slide');
      await fill(physics + 'Gravity', characterMotion.gravity); await fill(physics + 'JumpSpeed', characterMotion.jumpSpeed);
      await fill(physics + 'MaxFallSpeed', characterMotion.maxFallSpeed);
    }
    if (oneWay) {
      await fill(physics + 'OneWay', 'one-way'); await fill(physics + 'OneWayMargin', oneWay.margin);
    }
    if (platformMotion) {
      await fill(physics + 'PlatformMotion', platformMotion.kind);
      if (platformMotion.kind === 'vertical') await fill(physics + 'PlatformMotionY', platformMotion.offsetY);
      else await fill(physics + 'PlatformMotionX', platformMotion.offsetX);
      await fill(physics + 'PlatformMotionSpeed', platformMotion.speed);
    }
    ids.push(await value(physics + 'Bodies'));
  }
  assert.equal(new Set(ids).size, actors.length);
  await fill(physics + 'Bodies', ids[0]); assert.equal(await value(physics + 'JumpSpeed'), '420');
  await captureField(physics + 'Gravity', 'character.png');
  await fill(physics + 'Bodies', ids[2]); assert.equal(await value(physics + 'OneWayMargin'), '3');
  assert.equal(await value(physics + 'PlatformMotionX'), '128');
  await captureField(physics + 'OneWayMargin', 'crossing.png');
  await fill(physics + 'Bodies', ids[3]); assert.equal(await value(physics + 'PlatformMotionY'), '-96');
  await click(physics + 'Check'); await ready(physics + 'Save');
  const physicsSource = await text(physics + 'SourceText'), declaration = JSON.parse(physicsSource);
  assert.equal(declaration.sceneObjectId, sceneRecord.id); assert.equal(declaration.schemaVersion, 6);
  assert.deepEqual(declaration.bodies, actors.map((actor, i) => ({
    id: ids[i], instanceId: instances[i], kind: bodyKind(actor), shape: { kind: 'box', size: actor.bodySize || actor.size },
    offset: actor.offset || [0, 0], layer: actor.layer || 1, mask: 1, ...actor.motion,
  })));
  await fill(physics + 'PlatformMotionSpeed', 45);
  assert.equal(await evaluate(element(physics + 'Save') + '.disabled'), true);
  assert.equal(await text(physics + 'SourceText'), '');
  await fill(physics + 'PlatformMotionSpeed', 48);
  await click(physics + 'Check'); await ready(physics + 'Save');
  assert.equal(await text(physics + 'SourceText'), physicsSource);
  assert.deepEqual(await authors(), beforePhysics);
  await captureField(physics + 'Review', 'reviewed.png');
  await click(physics + 'Save'); await ready(physics + 'Open');
  const manifest = await saved(physicsFile); assert.equal(await read(physicsFile), physicsSource);
  const afterPhysics = await authors();
  const changes = [...new Set([...Object.keys(afterPhysics), ...Object.keys(beforePhysics)])]
    .filter(file => afterPhysics[file] !== beforePhysics[file]).sort();
  assert.deepEqual(changes, [meta(sceneRecord.id), meta(manifest.id), physicsFile].sort());
  report.physics = { file: physicsFile, objectId: manifest.id, declaration, changes };
  report.checks.push('Reviewed every body. Editing lift speed retired the review. One Save changed the physics source and two registrations.');
  await close(physics + 'Dialog', physics + 'Close');

  // Godot uses project assemblies for executable physics, even with one scene.
  await selectScene(); await click('#projectBuildAssemblyFromScene');
  await fill('#projectAssemblyName', title); await fill('#projectAssemblyPath', assemblyFile);
  if (loss) {
    await fill('#projectAssemblyCandidate', loss.id);
    await click('#projectAssemblyAdd');
    await fill('#projectAssemblyEntry', sceneRecord.id);
  }
  await fill('#projectAssemblyType', 'document'); await click('#projectAssemblyCheck'); await ready('#projectAssemblySave');
  assert.deepEqual(await authors(), afterPhysics);
  const assemblySource = await text('#projectAssemblySource');
  assert.deepEqual(JSON.parse(assemblySource).sceneIds, loss ? [sceneRecord.id, loss.id] : [sceneRecord.id]);
  await click('#projectAssemblySave');
  await wait(() => evaluate("document.querySelector('#projectAssemblyDialog').getAttribute('aria-busy') === 'false'"), 'assembly saved');
  const assembly = await saved(assemblyFile);
  assert.equal(await read(assemblyFile), assemblySource);
  await close('#projectAssemblyDialog', '#projectAssemblyCancel'); await close('#projectBuildDialog', '#projectBuildClose');
  report.assembly = { id: assembly.id, file: assemblyFile };
  report.checks.push('Created and saved the assembly from the current scene.');
  await stage('Physics and assembly');
  if (full) {
    const { createFeedback } = await import('./helpers/second-chance-media.mjs');
    const player = instances[0], spikes = instances[4];
    const { track, clip } = await createFeedback(ports, { scene: sceneRecord, player, assets: report.assets });
    await stage('HUD, sound and animation');
    const { createBehaviors } = await import('./helpers/second-chance-behaviors.mjs');
    const bindings = await createBehaviors(ports, { scene: sceneRecord, assembly, loss, player, spikes, track, clip });
    report.game = { level: sceneRecord.id, loss: loss.id, player, spikes, track, clip, ...bindings };
    await stage('Scripts and behavior bindings');
  }

  const hashes = await authors();
  await call('Page.reload');
  await wait(() => evaluate("document.readyState==='complete' && " + editor + '.editBackendAvailable'), 'Studio reopened');
  await click('#projectBuildBtn'); await selectScene();
  await click('#projectBuildScenePhysics2D'); await click(physics + 'Open');
  await wait(() => evaluate(editor + '.isEditing && ' + editor + '.activeEditSource.endsWith(' + JSON.stringify(physicsFile) + ')'), 'reopened physics source');
  await click('#docEditSourceModeBtn'); assert.equal(await value('#docSourceEditor'), physicsSource);
  report.checks.push('Reopened Studio and navigated from the scene to its saved physics declaration without changes.');
  await click('#worldBrowserBtn');
  const command = await select(assembly.id, assemblyFile, 'project');
  await click(review); await ready('#projectBuildReviewContinue');
  const { job, latestBuild } = await state();
  assert.equal(latestBuild, null); assert.equal(job.status, 'succeeded', json(job.diagnostics));
  assert.equal(job.backendId, 'org.viento.godot4');
  assert.deepEqual(job.selection, command.selection); assert.equal(job.plan.sceneCount, full ? 2 : 1);
  assert.equal(job.plan.entrySceneId, sceneRecord.id);
  const task = await lese({ scope: 'host-task', expectedJobId: job.id, arguments: { job: job.id },
    source: 'fn main(job: string) = studio.task.summary(job_id: job)' });
  assert.equal(task.jobId, job.id); assert.equal(task.status, 'succeeded');
  const summary = await lese({ expectedWorldId: command.selection.worldId, expectedRevision: command.selection.revision,
    source: 'fn main(scene: string) = studio.physics2d.creation.summary(scene_object_id: scene)', arguments: { scene: sceneRecord.id } });
  assert.equal(summary.manifest.bodyCount, actors.length); assert.equal(summary.manifest.objectId, manifest.id);
  assert.equal(summary.manifest.sourceRevision, hashes[physicsFile]); assert.equal(summary.scene.sourceRevision, hashes[sceneFile]);
  assert.equal(summary.manifest.schemaVersion, 6);
  assert.deepEqual(summary.manifest.motionCounts, { characterMotion: 1, oneWay: 1, horizontal: 1, vertical: 1 });
  const captured = await captureBuildSnapshot(author, assembly.id);
  assert.ok(captured.ok, json(captured.diagnostics));
  assert.equal(captured.plan.scenes.length, full ? 2 : 1);
  const member = captured.plan.scenes[0]; assert.deepEqual(member.physics.document, declaration);
  for (const capability of ['character-slide2d', 'character-motion2d', 'one-way-platform2d', 'platform-motion2d', 'platform-vertical2d']) {
    assert.ok(member.requiredCapabilities.includes('physics.' + capability));
    assert.ok(captured.plan.requiredCapabilities.includes('physics.' + capability));
  }
  assert.deepEqual(await authors(), hashes); assert.deepEqual(report.errors, []);
  report.review = { command, task, summary, plan: job.plan, capabilities: captured.plan.requiredCapabilities };
  report.checks.push('Native Lese reads matched the assembly selection, plan and physics summary. The neutral plan preserved all bodies and motion requirements.');
  await capture('plan.png');
  if (full) {
    await ports.closeBuild();
    await ports.leaveEditor();
    assert.ok(report.saves.every(row => row.status === 200 && !row.forced));
    const updates = report.saves.filter(row => row.guarded).map(row => row.source.replace(/^docs-standard\//, ''));
    assert.deepEqual(updates, ['documents/definitions/media.md', 'documents/animations/hurt.json']);
    const { documents, assets } = await readRegistry(author);
    assert.equal(documents.length, 20);
    assert.equal(assets.length, 3);
    assert.equal(job.plan.snapshotId, captured.snapshotId);
    assert.deepEqual(captured.plan.scenes.map(member => member.behaviors.bindings.length), [6, 1]);
    const { exportWorkspace } = await import('./helpers/second-chance-export.mjs');
    await exportWorkspace(ports);
    await stage('Reopened, reviewed and exported');
    assert.deepEqual(await authors(), hashes);
  }
  const portable = path.join(output, 'author');
  await fs.cp(author, portable, { recursive: true, filter: file => path.basename(file) !== '.viento' });
  assert.deepEqual(await fingerprint(portable), hashes);
  report.author = hashes;
  report.driverSha256 = createHash('sha256').update(await fs.readFile(new URL(import.meta.url))).digest('hex');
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
