// Snapshot of the current workload boundaries. Keep UI choices and diagnostics
// observable so fixing a poor default never requires restoring it to pass a test.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import yauzl from 'yauzl';
import { PROJECT_TEMPLATE_CATALOG, WORKSPACE_LAYOUT } from '../lib/project-layout.mjs';
import { registerWorkspace } from '../lib/workspace.mjs';
import { createWorldCommandService } from '../adapters/node-world-commands.mjs';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { createBuildTargetPlan } from '../../engine/build-target.mjs';
import { createWorldProjection } from '../../engine/world-projection.mjs';
import { savedTargetIdentity } from '../../engine/saved-target.mjs';
import { buildHash, captureBuildSnapshot } from '../adapters/node-build-snapshot.mjs';
import { createSceneCompositionCreateService } from '../lib/scene-composition-create-service.mjs';
import { createProjectBuildService } from '../lib/project-build-service.mjs';
import { createLeselangService } from '../lib/leselang-service.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { getProjectionTemplates } from '../../engine/object-projection-template.mjs';
import { planExport, writeExportZip } from '../lib/export-package.mjs';
import { inspectWorkloadDefaults } from './helpers/workload-defaults.mjs';
import { LESELANG_OPERATION_POLICIES } from '../../engine/leselang-control-manifest.mjs';
import { LESELANG_TASK_OPERATIONS } from '../../engine/leselang-control.mjs';
import { LESELANG_PROGRESS_OPERATIONS } from '../../engine/leselang-progress-control.mjs';
import { worldMutationDescriptors } from '../../engine/world-command-contract.mjs';

// Fixture choices only. Each selected type is populated with its own catalog text.
const examples = new Map([
  ['org.viento.blank', 'document'], ['org.viento.oc-game', 'level'],
  ['org.viento.oc-literature', 'chapter'], ['org.viento.oc-drama', 'scene'],
  ['org.viento.oc-film', 'scene'], ['org.viento.software-design', 'component'],
]);
async function inventory(root) {
  const files = {};
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    files[path.relative(root, file)] = buildHash(await fs.readFile(file));
  }
  return files;
}

async function verifyZip(root, file, options, document) {
  const plan = await planExport(root, options);
  await writeExportZip(plan, file);
  const zip = await yauzl.openPromise(file, { lazyEntries: true, autoClose: false });
  const bytes = new Map();
  try {
    for await (const entry of zip.eachEntry()) {
      assert.ok(!bytes.has(entry.fileName) && entry.uncompressedSize < 1024 ** 2);
      const chunks = [];
      for await (const chunk of await zip.openReadStreamPromise(entry)) chunks.push(chunk);
      bytes.set(entry.fileName, Buffer.concat(chunks));
    }
  } finally { zip.close(); }
  const reading = options.kind === 'document';
  const source = (reading ? 'sources/' : '') + document.sourcePath;
  assert.deepEqual(bytes.get(source), Buffer.from(document.content));
  const record = JSON.parse(bytes.get('metadata/documents/' + document.objectId + '.json'));
  assert.equal(record.documentType, document.documentType);
  assert.equal(record.id, document.objectId);
  assert.equal(record.sourcePath, document.sourcePath);
  if (reading) {
    assert.equal(plan.documentCount, 1);
    assert.ok(bytes.get(options.format === 'html' ? 'index.html' : 'document.md')?.length);
  } else assert.deepEqual(bytes.get('workspace.json'), await fs.readFile(path.join(root, 'workspace.json')));
  return { files: bytes.size, sourceAndIdentityVerified: true };
}

// Enumeration is separate from the engine. Give the host a missing tool path,
// never an installed tool or the user's project cache.
async function targets(root, base) {
  const host = createProjectBuildService(root, { tool: path.join(base, 'no-engine'), cacheRoot: path.join(base, 'cache') });
  try {
    const view = await host.status({ refresh: true });
    assert.equal(view.job, null);
    assert.equal(view.available, false);
    assert.equal(view.catalogDiagnostic, null);
    return view.supported ? view.scenes.map(row => row.sourcePath) : null;
  } finally { await host.close(); }
}

const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
async function verifyLese(queryWorld, directory, actions) {
  if (!worker) return { lese: 'not run', selection: savedTargetIdentity(actions) };
  assert.ok(path.isAbsolute(worker));
  const service = createLeselangService({ queryWorld, canPropose: () => false,
    executeWorldCommand: () => assert.fail('Inspection must never publish an author command'),
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: true, executable: worker, protocolVersion: 4 }) }),
  });
  try {
    const result = await service.run({ source: 'fn main() = studio.project.capabilities.summary()', arguments: {},
      expectedWorldId: directory.worldId, expectedRevision: directory.revision });
    assert.equal(result.status, 'verified');
    assert.deepEqual(result.proposals, []);
    const observed = JSON.parse(result.report.result.value);
    for (const key of ['worldId', 'revision', 'projectId', 'profileState', 'scope', 'hostAvailabilityVerified']) {
      assert.equal(observed[key], directory[key], key);
    }
    assert.equal(observed.satisfied, directory.plan.satisfied);
    const selection = await service.run({ scope: 'object-actions',
      source: 'fn main(id: string) = studio.object.actions(object_id: id)', arguments: { id: actions.objectId },
      expectedWorldId: directory.worldId, expectedRevision: directory.revision });
    assert.equal(selection.status, 'verified');
    assert.deepEqual(selection.proposals, []);
    const receipt = JSON.parse(selection.report.result.value);
    assert.deepEqual(receipt, actions);
    return { lese: 'same saved requirements and actions, zero proposals', selection: savedTargetIdentity(receipt) };
  } finally { service.dispose(); }
}

async function probe(template, temp) {
  const base = path.join(temp, template.packageId), root = path.join(base, 'author');
  for (const folder of ['templates', 'documents', 'metadata', 'assets']) await fs.mkdir(path.join(root, folder), { recursive: true });
  const manifest = { format: 'viento-workspace', version: 3, id: randomUUID(), name: template.label, createdAt: 0,
    ...WORKSPACE_LAYOUT, documentTypes: template.documentTypes,
    projectTemplate: { packageId: template.packageId, version: template.version },
    ...(Object.hasOwn(template, 'studioProfile') ? { studioProfile: template.studioProfile } : {}) };
  await fs.writeFile(path.join(root, 'workspace.json'), JSON.stringify(manifest));
  for (const [name, text] of Object.entries(template.templates)) await fs.writeFile(path.join(root, 'templates', name), text);
  await registerWorkspace(root);
  const query = createWorldQueryService(root), execute = createWorldCommandService(root);
  async function create(command, documentType, sourcePath, content) {
    const { worldId, revision: baseRevision } = await query({ command: 'world.inspect' });
    const input = { command, worldId, baseRevision, objectId: randomUUID(), documentType, sourcePath, content,
      actorRef: { kind: 'tool', id: 'workload-audit' } };
    const review = await execute({ ...input, mode: 'preview' });
    assert.equal(review.status, 'preview');
    const applied = await execute({ ...input, mode: 'apply' });
    assert.equal(applied.status, 'applied');
    assert.equal(applied.revision, review.revision);
    return input;
  }
  const type = template.documentTypes.find(t => t.id === examples.get(template.packageId));
  assert.ok(type, 'Choose a representative type for ' + template.packageId);
  const document = await create('object.create', type.id, path.posix.join('documents', type.directory, type.template),
    template.templates[type.template]);
  const before = await inventory(root);
  const world = await query({ command: 'world.inspect' });
  assert.equal(world.objects.find(object => object.id === document.objectId)?.provenance.documentType, type.id);
  const directory = await query({ command: 'project.capabilities', expectedRevision: world.revision });
  assert.equal(directory.projectId, manifest.id);
  assert.equal(directory.hostAvailabilityVerified, false);
  const catalog = await createSceneCompositionCreateService(root).inspect();
  const { defaults, selected } = await inspectWorkloadDefaults(template, world, catalog);
  const actions = await query({ command: 'object.actions', objectId: document.objectId, expectedRevision: world.revision });
  assert.equal(actions.targetKind, 'document');
  assert.deepEqual(actions.actions.map(row => row.id), ['document.html', 'document.markdown', 'workspace.archive']);
  assert.ok(actions.actions.every(row => row.status === 'available'));
  const { lese, selection: saved } = await verifyLese(query, directory, actions);
  const discovered = await targets(root, base);
  const attempt = await captureBuildSnapshot(root, document.objectId);
  const reading = { kind: 'document', selection: saved, format: 'html' };
  const html = await verifyZip(root, path.join(base, 'reading.zip'), reading, document);
  const markdown = await verifyZip(root, path.join(base, 'markdown.zip'), { ...reading, format: 'markdown' }, document);
  const archive = await verifyZip(root, path.join(base, 'author.zip'), { kind: 'workspace' }, document);
  assert.deepEqual(await inventory(root), before);
  const result = { packageId: template.packageId, typeCount: template.documentTypes.length,
    source: document.sourcePath, documentType: type.id, parser: type.parserProfile,
    requirements: { state: directory.profileState, requested: directory.plan.requests.length,
      registered: directory.plan.capabilities.length, modules: directory.plan.modules.length },
    defaults, selected, lese, discovered, executablePlan: attempt.plan?.kind ?? null, diagnostics: attempt.diagnostics.map(d => d.code),
    outputs: actions.actions.map(row => row.output), html, markdown, archive, unchangedFiles: Object.keys(before).length };
  if (template.packageId === 'org.viento.oc-literature') {
    // In the same literature workspace, explicitly author a real Scene2D.
    const scene = await create('scene.create', 'document', 'documents/scenes/stage.json', JSON.stringify({
      format: 'viento-scene2d', schemaVersion: 1, title: 'Stage', viewport: [640, 480], background: '#101820',
      actors: [{ objectId: document.objectId, position: [200, 180], size: [32, 32], color: '#eeeeee', speed: 100, controls: 'arrows' }],
    }));
    const afterScene = await inventory(root);
    const selection = await query({ command: 'object.actions', objectId: scene.objectId });
    assert.equal(selection.targetKind, 'scene2d');
    assert.deepEqual(selection.actions.slice(3).map(row => row.id), ['build.plan', 'build.generate', 'build.run']);
    const chapterActions = await query({ command: 'object.actions', objectId: document.objectId, expectedRevision: selection.revision });
    assert.deepEqual(chapterActions.actions, actions.actions);
    const frozen = await captureBuildSnapshot(root, scene.objectId);
    assert.ok(frozen.ok, JSON.stringify(frozen.diagnostics));
    assert.equal(frozen.plan.kind, 'scene2d');
    assert.equal(frozen.plan.actors[0].objectId, document.objectId);
    const mixedTargets = await targets(root, base);
    if (mixedTargets) assert.ok(mixedTargets.includes(scene.sourcePath));
    const byPath = await captureBuildSnapshot(root, scene.sourcePath);
    assert.equal(byPath.snapshotId, frozen.snapshotId);
    const projection = await createWorldProjection(frozen.snapshot.source, { digest: buildHash });
    const replay = createBuildTargetPlan({ source: frozen.snapshot.source, projection }, scene.objectId);
    assert.deepEqual(replay.plan, frozen.plan);
    await assert.rejects(planExport(root, reading), { statusCode: 409, errorCode: 'export_selection_conflict' });
    const chapter = await verifyZip(root, path.join(base, 'chapter-after.zip'),
      { ...reading, selection: savedTargetIdentity(chapterActions) }, document);
    const sceneReading = await verifyZip(root, path.join(base, 'scene-share.zip'),
      { ...reading, selection: savedTargetIdentity(selection), format: 'markdown' }, scene);
    assert.deepEqual(await inventory(root), afterScene);
    result.mixed = { discovered: mixedTargets, explicitPlan: frozen.plan.kind, originalChapter: chapter,
      outputs: selection.actions.map(row => row.output), chapterOutputsUnchanged: true,
      sameSnapshotByPath: true, frozenReplayVerified: true, staleSelectionRejected: true, sceneReading };
  }
  return result;
}

const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-workload-audit-'));
try {
  const starters = [];
  for (const template of PROJECT_TEMPLATE_CATALOG.templates) starters.push(await probe(template, temp));
  const policies = LESELANG_OPERATION_POLICIES;
  const control = {
    worldMutationDescriptors: worldMutationDescriptors().map(d => d.id),
    worldOperations: policies.length,
    effects: Object.fromEntries(['read', 'pure', 'propose'].map(k => [k, policies.filter(p => p.effect === k).length])),
    proposalTargets: policies.filter(p => p.effect === 'propose').map(p => p.command),
    tasks: LESELANG_TASK_OPERATIONS.map(op => op.name), progress: LESELANG_PROGRESS_OPERATIONS.map(op => op.name),
  };
  console.log(JSON.stringify({ node: process.version, platform: process.platform,
    workerSha256: worker ? buildHash(await fs.readFile(worker)) : null, starters,
    projections: getProjectionTemplates().map(t => ({ id: t.id, family: t.family, runtime: t.runtime?.kind ?? null })),
    control }, null, 2));
} finally { await fs.rm(temp, { recursive: true, force: true }); }
