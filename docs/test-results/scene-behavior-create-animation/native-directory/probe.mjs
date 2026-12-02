import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createLeselangService } from '/home/chiharukiryu/cdev/viento-studio/scripts/lib/leselang-service.mjs';
import { getLeselangTool } from '/home/chiharukiryu/cdev/viento-studio/scripts/lib/leselang-tool.mjs';
import { createWorldQueryService } from '/home/chiharukiryu/cdev/viento-studio/scripts/adapters/node-world-projection.mjs';
import { createWorldCommandService } from '/home/chiharukiryu/cdev/viento-studio/scripts/adapters/node-world-commands.mjs';
import { createSceneBehaviorCreationService } from '/home/chiharukiryu/cdev/viento-studio/scripts/lib/scene-behavior-creation-service.mjs';
import { createSceneAnimationDirectoryService } from '/home/chiharukiryu/cdev/viento-studio/scripts/lib/scene-animation-directory-service.mjs';
import { appendSceneBehaviorRelation } from '/home/chiharukiryu/cdev/viento-studio/engine/world-behavior-create.mjs';
import { LESELANG_OPERATIONS } from '/home/chiharukiryu/cdev/viento-studio/engine/leselang-control.mjs';

const output = '/tmp/viento-create-animation-native-directory';
const originalRoot = '/tmp/viento-create-animation-browser-final/gui-author';
const replayRoot = path.join(output, 'pre-create-replay');
const browserEvidencePath = '/tmp/viento-create-animation-browser-final/browser.json';
const repo = '/home/chiharukiryu/cdev/viento-studio';
const sha = value => createHash('sha256').update(value).digest('hex');
async function tree(root) {
  const entries = {};
  async function visit(folder) {
    for (const item of (await fs.readdir(folder, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(folder, item.name);
      if (item.isDirectory()) await visit(file);
      else { assert.ok(item.isFile(), `Unexpected non-file ${file}`); entries[path.relative(root, file).replaceAll(path.sep, '/')] = sha(await fs.readFile(file)); }
    }
  }
  await visit(root); return Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b)));
}
const authorTree = files => Object.fromEntries(Object.entries(files).filter(([name]) => !name.startsWith('.')));
const sourceFiles = ['engine/leselang-control.mjs', 'engine/scene-behavior-create-animation.mjs', 'engine/scene-behavior-create-references.mjs',
  'engine/scene-animation-directory.mjs', 'engine/scene-animation-core.mjs', 'engine/studio-core.wasm', 'scripts/lib/leselang-service.mjs',
  'scripts/lib/scene-behavior-creation-service.mjs', 'scripts/lib/scene-animation-directory-service.mjs', 'scripts/lib/leselang-tool.mjs',
  'scripts/vendor/leselang/node/index.js', 'scripts/vendor/leselang/operations/index.js'];
async function sourceHashes() { return Object.fromEntries(await Promise.all(sourceFiles.map(async name => [name, sha(await fs.readFile(path.join(repo, name)))]))); }
const report = { status: 'running', startedAt: new Date().toISOString(), scope: 'Six additional directory operations through the actual Rust VM; no game-runtime claim.',
  originalRoot, replayRoot, browserEvidencePath, scriptPath: fileURLToPath(import.meta.url), scriptSha256: sha(await fs.readFile(fileURLToPath(import.meta.url))), runs: [], limitation: 'The final GUI scene already owns a behavior. Creation directories are therefore inspected on a hash-verified pre-create replay copy, not by repeating the GUI workflow.' };
let service;
try {
  report.sourcesBefore = await sourceHashes();
  report.originalBefore = await tree(originalRoot); assert.equal(Object.keys(report.originalBefore).length, 28);
  const evidence = JSON.parse(await fs.readFile(browserEvidencePath)); report.browserEvidenceSha256 = sha(await fs.readFile(browserEvidencePath));
  assert.equal(evidence.status, 'passed');
  await fs.rm(replayRoot, { recursive: true, force: true }); await fs.cp(originalRoot, replayRoot, { recursive: true });
  const recordPaths = Object.keys(report.originalBefore).filter(name => name.startsWith('metadata/documents/') && name.endsWith('.json'));
  const records = await Promise.all(recordPaths.map(async name => ({ name, raw: await fs.readFile(path.join(replayRoot, name), 'utf8') })));
  records.forEach(row => row.value = JSON.parse(row.raw));
  const scene = records.find(row => row.value.sourcePath === 'documents/scenes/main.json'); assert.ok(scene);
  const behaviorRelations = scene.value.relations.filter(item => item.kind === 'behavior'); assert.equal(behaviorRelations.length, 1);
  const behavior = records.find(row => row.value.id === behaviorRelations[0].targetId); assert.ok(behavior);
  assert.equal(behavior.value.sourcePath, 'documents/behaviors/main.json');
  const appended = ', ' + JSON.stringify(behaviorRelations[0]);
  assert.equal(scene.raw.split(appended).length, 2, 'The exact append appears once.');
  const restored = scene.raw.replace(appended, '');
  assert.equal(appendSceneBehaviorRelation(restored, behavior.value.id).afterContent, scene.raw, 'Exact forward replay reproduces the observed final bytes.');
  assert.equal(sha(restored), evidence.beforeBehavior[scene.name], 'Restored scene before-image matches the real browser capture.');
  await fs.writeFile(path.join(replayRoot, scene.name), restored);
  await fs.unlink(path.join(replayRoot, behavior.value.sourcePath)); await fs.unlink(path.join(replayRoot, behavior.name));
  report.replayBefore = await tree(replayRoot);
  assert.deepEqual(authorTree(report.replayBefore), evidence.beforeBehavior, 'Every pre-create author path and hash exactly matches the browser capture.');
  report.preparation = { method: 'Copy final GUI workspace; invert the exact appended behavior relation and remove its new source and new registration; verify forward append and all non-hidden pre-create hashes.',
    note: 'The committed transaction retains only its head receipt. No persisted journal before-image was present; this exact inverse is independently checked against the live browser beforeBehavior capture.',
    removedPaths: [behavior.value.sourcePath, behavior.name], restoredPath: scene.name, replayAuthorFiles: Object.keys(authorTree(report.replayBefore)).length,
    browserPreCreateHashesMatch: true, forwardAppendMatchesFinal: true };
  assert.equal(process.env.VIENTO_LESELANG_WORKER, undefined, 'This probe must use default installed-cache discovery.');
  const worker = await getLeselangTool(); assert.equal(worker.available, true); assert.equal(worker.protocolVersion, 4);
  report.worker = { ...worker, sha256: sha(await fs.readFile(worker.executable)) };
  const queryWorld = createWorldQueryService(replayRoot), executeWorldCommand = createWorldCommandService(replayRoot);
  const creationService = createSceneBehaviorCreationService(replayRoot), animationService = createSceneAnimationDirectoryService(replayRoot);
  const view = await queryWorld({ command: 'world.inspect' });
  const creation = await creationService.inspect({ sceneObjectId: scene.value.id });
  const animation = await animationService.inspect({ sceneObjectId: scene.value.id });
  const manifest = JSON.parse(animation.manifest.content);
  report.world = { id: view.worldId, revision: view.revision }; report.sceneObjectId = scene.value.id;
  assert.equal(creation.baseRevision, view.revision); assert.equal(animation.revision, view.revision);
  const previewRequests = evidence.requests.filter(item => item.body?.command === 'behavior.create' && item.body.mode === 'preview');
  assert.ok(previewRequests.length); assert.equal(view.revision, previewRequests[0].body.baseRevision, 'Replay World matches the original pre-create GUI revision.');
  let commandCalls = 0;
  service = createLeselangService({ queryWorld,
    executeWorldCommand: async command => { commandCalls++; return executeWorldCommand(command); },
    inspectBehaviorCreation: payload => creationService.inspect(payload), inspectAnimationDirectory: payload => animationService.inspect(payload), canPropose: () => false });
  const catalog = await service.catalog(); assert.equal(catalog.available, true); assert.deepEqual(catalog.operations, LESELANG_OPERATIONS); assert.equal(catalog.operations.length, 16);
  report.catalog = catalog;
  async function run(operation, source, arguments_, expectedType, check) {
    const descriptor = catalog.operations.find(item => item.name === operation); assert.ok(descriptor); assert.equal(descriptor.result, expectedType); assert.equal(descriptor.capability, 'studio.world.read');
    const result = await service.run({ source, arguments: arguments_, expectedWorldId: view.worldId, expectedRevision: view.revision, allowProposals: false });
    assert.equal(result.status, 'verified'); assert.equal(result.report.profile, 'lese.operations'); assert.equal(result.report.effects, 1);
    assert.equal(result.report.result.type, expectedType); assert.deepEqual(result.proposals, []); check(result.report.result.value);
    report.runs.push({ operation, descriptor, source, sourceSha256: sha(source), arguments: arguments_, result });
    console.log(`PASS ${operation}: ${JSON.stringify(result.report.result)}`);
  }
  const sceneArguments = { scene: scene.value.id };
  await run('studio.behavior.creation.summary', 'fn main(scene: string) = studio.behavior.creation.summary(scene_object_id: scene)', sceneArguments, 'string', value => {
    const parsed = JSON.parse(value); assert.equal(parsed.worldId, view.worldId); assert.equal(parsed.baseRevision, view.revision); assert.equal(parsed.documentRoot, creation.documentRoot);
    assert.deepEqual(parsed.documentTypes, creation.documentTypes); assert.equal(parsed.scene.objectId, scene.value.id); assert.equal(parsed.scene.objectRevision, creation.scene.objectRevision);
    assert.equal(parsed.scene.sourcePath, creation.scene.sourcePath); assert.equal(parsed.scene.sourceRevision, creation.scene.sourceRevision); assert.equal(parsed.instanceCount, creation.scene.instances.length); assert.equal(parsed.sourceCount, creation.sources.length);
  });
  await run('studio.behavior.creation.instances.page', 'fn main(scene: string) = studio.behavior.creation.instances.page(scene_object_id: scene, offset: 0)', sceneArguments, 'string_list', value => {
    assert.deepEqual(value, creation.scene.instances.map(item => item.instanceId));
  });
  for (const instance of creation.scene.instances) await run('studio.behavior.creation.instance.summary', 'fn main(scene: string, instance: string) = studio.behavior.creation.instance.summary(scene_object_id: scene, instance_id: instance)', { ...sceneArguments, instance: instance.instanceId }, 'string', value => {
    assert.deepEqual(JSON.parse(value), instance);
  });
  await run('studio.behavior.creation.sources.page', 'fn main(scene: string) = studio.behavior.creation.sources.page(scene_object_id: scene, offset: 0)', sceneArguments, 'string_list', value => {
    assert.deepEqual(value, creation.sources.map(item => item.objectId));
  });
  for (const source of creation.sources) await run('studio.behavior.creation.source.summary', 'fn main(scene: string, source: string) = studio.behavior.creation.source.summary(scene_object_id: scene, source_object_id: source)', { ...sceneArguments, source: source.objectId }, 'string', value => {
    assert.deepEqual(JSON.parse(value), source); assert.equal(Object.hasOwn(JSON.parse(value), 'content'), false);
  });
  for (const clip of manifest.clips) await run('studio.animation.clip.summary', 'fn main(scene: string, clip: string) = studio.animation.clip.summary(scene_object_id: scene, clip_id: clip)', { ...sceneArguments, clip: clip.id }, 'string', value => {
    const parsed = JSON.parse(value); assert.equal(parsed.clipId, clip.id); assert.equal(parsed.name, clip.name); assert.equal(parsed.startSeconds, clip.startSeconds); assert.equal(parsed.endSeconds, clip.endSeconds); assert.equal(parsed.loop, clip.loop);
    assert.deepEqual(parsed.scene, animation.scene); assert.deepEqual(parsed.manifest, Object.fromEntries(['objectId', 'sourcePath', 'sourceRevision'].map(key => [key, animation.manifest[key]])));
  });
  assert.equal(manifest.clips.length, 2); assert.equal(manifest.clips[0].name, manifest.clips[1].name); assert.notEqual(manifest.clips[0].id, manifest.clips[1].id);
  const summaries = report.runs.filter(item => item.operation === 'studio.animation.clip.summary').map(item => JSON.parse(item.result.report.result.value));
  assert.deepEqual(summaries.map(item => item.clipId), manifest.clips.map(item => item.id)); assert.notEqual(summaries[0].startSeconds, summaries[1].startSeconds);
  assert.equal(new Set(report.runs.map(item => item.operation)).size, 6); assert.equal(commandCalls, 0);
  report.coverage = { uniqueDirectoryOperations: 6, nativePrograms: report.runs.length, sameNameDistinctClipIdsChecked: true, commandCalls, proposals: 0,
    excludes: ['clips.page', 'animation.fill', 'behavior.propose_create', 'apply', 'game runtime'] };
  service.dispose(); service = undefined;
  report.replayAfter = await tree(replayRoot); report.originalAfter = await tree(originalRoot); report.sourcesAfter = await sourceHashes();
  assert.deepEqual(report.replayAfter, report.replayBefore, 'All replay files remain byte-for-byte unchanged by native reads.');
  assert.deepEqual(report.originalAfter, report.originalBefore, 'All 28 final GUI files remain byte-for-byte unchanged.');
  assert.deepEqual(report.sourcesAfter, report.sourcesBefore, 'Application sources remain unchanged.');
  report.zeroWrite = { originalFiles: Object.keys(report.originalAfter).length, replayFiles: Object.keys(report.replayAfter).length, originalUnchanged: true, replayUnchanged: true, sourcesUnchanged: true };
  report.status = 'passed'; report.finishedAt = new Date().toISOString();
  console.log(`PASS ${report.coverage.uniqueDirectoryOperations} directory operations, ${report.coverage.nativePrograms} real VM programs; original ${report.zeroWrite.originalFiles} and replay ${report.zeroWrite.replayFiles} files unchanged.`);
} catch (error) {
  report.status = 'failed'; report.error = { name: error.name, message: error.message, stack: error.stack }; process.exitCode = 1; console.error(error);
} finally {
  service?.dispose(); report.finishedAt ||= new Date().toISOString();
  await fs.writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
}
