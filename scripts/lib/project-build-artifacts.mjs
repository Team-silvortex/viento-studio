import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createError } from '../../engine/service-error.mjs';
import { isBackendProjectVerificationConflict } from '../../engine/project-build-contract.mjs';
import { buildHash, readBuildFile } from '../adapters/node-build-files.mjs';
import { buildTargetIdentity } from '../../engine/build-target.mjs';
import { validateSceneControlPlan } from '../../engine/scene-control-program.mjs';
import { validateProjectPhysics2DReplayPlan, getProjectPhysics2DReplayTargets } from '../../engine/project-physics2d-replay-contract.mjs';
import { GAME_PROGRESS_RUNTIME_CAPABILITY } from '../../engine/game-progress-runtime.mjs';
import { projectRuntimeUuid } from '../../engine/project-runtime-contracts.mjs';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { backendProjectSourceIdentity } from '../../engine/backend-project.mjs';
import { planBackendProjectDelivery } from '../adapters/node-backend-project-delivery.mjs';
import { inspectBackendProject } from '../adapters/node-backend-project.mjs';
import { PROJECT_RETENTION_PIN, assertProjectOwnership, inspectProjectRetention } from '../adapters/node-backend-project-retention.mjs';
import { createBackendProjectCatalog, assertCatalogProject } from '../adapters/node-backend-project-catalog.mjs';
import { resolveContainedPath } from './contained-path.mjs';

const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const fail = (code, message, status = 400) => createError(status, message, {}, code);
const clone = value => JSON.parse(JSON.stringify(value));
const retentionLimit = 3;

// The catalog owns both historical entries and current-session receipts.
// Only a verified build is exposed for execution. The host owns the task
// slot, the active workspace identity and the lifetime of each operation.
export function createProjectBuildArtifacts(root, {
  cacheRoot, backendId, backendRegistry, descriptor, readFrozen,
  isClosed, isHeld, getWorkspaceId, deliveryEnabled,
}) {
  const builds = new Map(), ownedOutputs = [], projects = new Map();
  const namespace = path.join(cacheRoot, 'editor', buildHash(path.resolve(root)).slice(0, 24), backendId);
  const projectCatalog = createBackendProjectCatalog({ namespace, backendId });
  let projectCatalogRead = null, projectCatalogObserved = false, projectCatalogDiagnostic = null, latestBuild = null, selectionEpoch = 0;

  function publicProjects() {
    return [...projects.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
      .map(({ directory, retentionPin, catalogEntry, ...summary }) => clone(summary));
  }

  function catalogFailure(error) {
    projectCatalogDiagnostic = { code: error.errorCode || 'backend_project_catalog_unavailable' };
  }

  async function readProjectCatalog({ refresh = false } = {}) {
    if (projectCatalogObserved && !refresh) return;
    if (!projectCatalogRead) projectCatalogRead = (async () => {
      try {
        const catalog = await projectCatalog.read();
        if (isClosed()) return;
        const storedIds = new Set(catalog.entries.map(entry => entry.buildId));
        // A refresh reconciles only restored rows, never current write receipts.
        // Active jobs keep the frozen entry they already admitted until exit.
        if (!isHeld()) for (const [id, summary] of projects) {
          if (summary.origin !== 'previous-session' || storedIds.has(id)) continue;
          projects.delete(id); builds.delete(id);
          if (latestBuild?.id === id) latestBuild = null;
        }
        for (const entry of catalog.entries) {
          const existing = projects.get(entry.buildId);
          if (existing && (existing.origin === 'current-session' || isHeld()
            || canonicalJson(existing.catalogEntry) === canonicalJson(entry))) continue;
          if (existing) {
            builds.delete(entry.buildId);
            if (latestBuild?.id === entry.buildId) latestBuild = null;
          }
          projects.set(entry.buildId, { id: entry.buildId, sceneId: entry.targetId ?? entry.sceneId, backendId,
            ...(entry.targetKind === 'project' ? { targetKind: 'project', targetId: entry.targetId } : {}),
            snapshotId: entry.snapshotId, title: entry.title, createdAt: entry.createdAt, status: 'succeeded',
            origin: 'previous-session', availability: 'unchecked', retention: 'preserved',
            retentionReason: 'backend_project_previous_session', catalogEntry: entry,
            directory: path.join(namespace, entry.directory) });
        }
        projectCatalogDiagnostic = null;
      } catch (error) { catalogFailure(error); }
      finally { projectCatalogObserved = true; }
    })().finally(() => { projectCatalogRead = null; });
    await projectCatalogRead;
  }

  async function persistProject(summary, project) {
    try {
      const entry = await projectCatalog.capture({ buildDirectory: summary.directory, project,
        manifestSha256: summary.retentionPin.files.get('backend-project.json').sha256,
        title: summary.title, createdAt: summary.createdAt, retentionPin: summary.retentionPin });
      await projectCatalog.upsert(entry); summary.catalogEntry = entry; projectCatalogDiagnostic = null;
    } catch (error) { catalogFailure(error); }
  }

  async function assertProjectScope(summary) {
    if (!summary.catalogEntry) return;
    // Observe only the small workspace identity, never author bodies or assets.
    // Offline sources keep their last observed identity; a readable replacement
    // at the same path must not inherit another workspace's frozen projects.
    let currentWorkspaceId = getWorkspaceId();
    try {
      let file;
      for (const relative of ['workspace.json', '.viento/workspace.json']) {
        try {
          file = await resolveContainedPath(root, path.join(root, relative));
          await fs.lstat(file); break;
        } catch (error) { if (error.code !== 'ENOENT') throw error; }
        file = null;
      }
      if (file) {
        const header = JSON.parse(await readBuildFile(file, 4 * 1024 * 1024));
        if (header.format !== 'viento-workspace' || !uuid(header.id) || header.compatibilityGuard) throw new Error('Invalid workspace identity.');
        currentWorkspaceId = header.id;
      }
    } catch (error) {
      if (error.code !== 'ENOENT') throw fail('backend_project_workspace_changed', 'The author workspace identity cannot be verified.', 409);
    }
    if (currentWorkspaceId && currentWorkspaceId !== summary.catalogEntry.workspaceId) {
      throw fail('backend_project_workspace_changed', 'This backend project belongs to a different author workspace.', 409);
    }
  }

  async function assertRunnableEntry(entry) {
    await assertProjectScope(entry);
    if (entry.retentionPin) await assertProjectOwnership(entry.retentionPin);
    else await assertCatalogProject(entry.catalogEntry);
  }

  function frozenBuildEntry(summary, frozenPlan) {
    if (frozenPlan.kind === 'project') {
      let physicsReplayAvailable = false;
      try {
        validateProjectPhysics2DReplayPlan(frozenPlan, { backendId, capabilities: descriptor.capabilities });
        physicsReplayAvailable = true;
      } catch { /* A valid build may legitimately not support this optional replay. */ }
      const entryScene = frozenPlan.scenes.find(scene => scene.scene.objectId === frozenPlan.entrySceneId);
      let controlPlan = null;
      if (descriptor.capabilities.includes('project.control-replay')
        && descriptor.capabilities.includes('runtime.control-replay')
        && entryScene && [1, 2].includes(entryScene.schemaVersion)
        && !entryScene.behaviors && !entryScene.audio && !entryScene.animation && !entryScene.physics) {
        const candidate = { format: entryScene.format, kind: entryScene.kind, schemaVersion: entryScene.schemaVersion,
          scene: { objectId: entryScene.scene.objectId, sourcePath: entryScene.scene.sourcePath },
          actors: entryScene.actors.map(actor => ({ objectId: actor.objectId, ...(actor.instanceId ? { instanceId: actor.instanceId } : {}) })) };
        try {
          validateSceneControlPlan(candidate, { format: 'viento-runtime-control', schemaVersion: 1, fixedDelta: 0.25,
            steps: [{ left: false, right: false, up: false, down: false }] });
          controlPlan = candidate;
        } catch { /* An admitted build need not support optional entry replay. */ }
      }
      const entry = { id: summary.id, sceneId: summary.sceneId, targetId: summary.sceneId, targetKind: 'project', backendId,
        snapshotId: summary.snapshotId, title: summary.title, planSchemaVersion: frozenPlan.schemaVersion,
        ...(descriptor.capabilities.includes(GAME_PROGRESS_RUNTIME_CAPABILITY) && projectRuntimeUuid(frozenPlan.projectId)
          ? { progressGameId: frozenPlan.projectId } : {}),
        entrySceneId: frozenPlan.entrySceneId, sceneCount: frozenPlan.scenes.length, physicsReplayAvailable,
        physicsReplayInstancesAvailable: physicsReplayAvailable && descriptor.capabilities.includes('physics.input-replay-instances2d'),
        ...(physicsReplayAvailable && descriptor.capabilities.includes('physics.input-replay-instances2d') ? {
          physicsReplayTargets: getProjectPhysics2DReplayTargets(frozenPlan).map(target => {
            const actor = entryScene.actors.find(value => value.instanceId === target.instanceId);
            return { ...target, name: (actor?.name || target.objectId).replace(/\s+/gu, ' ').trim().slice(0, 160) || target.objectId };
          }) } : {}),
        controlReplayAvailable: Boolean(controlPlan),
        ...(controlPlan ? { controlSceneId: controlPlan.scene.objectId, controlSourcePath: controlPlan.scene.sourcePath,
          controlPlanSchemaVersion: controlPlan.schemaVersion, controlActorCount: controlPlan.actors.length,
          ...(controlPlan.schemaVersion === 2 && descriptor.capabilities.includes('runtime.control-replay.instances')
            ? { controlTargets: entryScene.actors.map(actor => ({ instanceId: actor.instanceId, objectId: actor.objectId,
              name: (actor.name || actor.objectId).replace(/\s+/gu, ' ').trim().slice(0, 160) || actor.objectId })) } : {}) } : {}),
        // Navigation uses the approved frozen member list, never the mutable
        // author catalog or identities supplied by the running process.
        scenes: frozenPlan.scenes.map(scene => ({ sceneId: scene.scene.objectId,
          title: String(scene.scene.title || scene.scene.objectId).slice(0, 4096),
          sourcePath: scene.scene.sourcePath, sourceRevision: scene.scene.sourceRevision,
          planSchemaVersion: scene.schemaVersion,
          runtimeProtocolVersion: descriptor.plans.find(item => item.kind === 'scene2d'
            && item.schemaVersion === scene.schemaVersion)?.runtimeProtocolVersion ?? null })),
        actorCount: frozenPlan.scenes.reduce((sum, scene) => sum + scene.actors.length, 0) };
      return { public: entry, owned: { ...entry, directory: summary.directory, controlPlan, progressGameId: frozenPlan.projectId, physicsReplayPlan: physicsReplayAvailable ? frozenPlan : null } };
    }
    const entry = { id: summary.id, sceneId: summary.sceneId, backendId, snapshotId: summary.snapshotId, title: summary.title,
      planSchemaVersion: frozenPlan.schemaVersion, actorCount: frozenPlan.actors.length };
    const controlPlan = { format: frozenPlan.format, kind: frozenPlan.kind, schemaVersion: frozenPlan.schemaVersion,
      scene: { objectId: frozenPlan.scene.objectId, sourcePath: frozenPlan.scene.sourcePath },
      actors: frozenPlan.actors.map(actor => ({ objectId: actor.objectId, ...(actor.instanceId ? { instanceId: actor.instanceId } : {}) })) };
    if (frozenPlan.schemaVersion === 2 && descriptor.capabilities.includes('runtime.control-replay.instances')) {
      entry.controlTargets = frozenPlan.actors.map(actor => ({ instanceId: actor.instanceId, objectId: actor.objectId,
        name: (actor.name || actor.objectId).replace(/\s+/gu, ' ').trim().slice(0, 160) || actor.objectId }));
    }
    return { public: entry, owned: { ...entry, directory: summary.directory, controlPlan } };
  }

  async function inspectProject(summary) {
    await assertRunnableEntry(summary);
    const result = await inspectBackendProject({ buildDirectory: summary.directory, backendId, backendRegistry,
      expectedBuildId: summary.id, expectedSnapshotId: summary.snapshotId,
      expectedManifestSha256: summary.retentionPin?.files.get('backend-project.json')?.sha256 || summary.catalogEntry.manifestSha256 });
    if (isClosed()) throw fail('build_service_closed', 'Build service is closing.', 503);
    if (projects.get(summary.id) !== summary) throw fail('build_artifact_missing', 'This backend project is no longer available.', 404);
    if (result.buildDirectory !== summary.directory || summary.catalogEntry && (result.project.source.workspaceId !== summary.catalogEntry.workspaceId
      || backendProjectSourceIdentity(result.project).objectId !== summary.sceneId || result.project.source.sourcePath !== summary.catalogEntry.sourcePath)) {
      throw fail('backend_project_owner_changed', 'The recorded backend project identity changed.', 409);
    }
    await assertRunnableEntry(summary);
    summary.availability = 'verified';
    return result;
  }

  async function pruneProjects() {
    // Only this host instance's trusted write receipts authorize deletion.
    // Files added or edited outside the host, and run reports, stay visible.
    while (ownedOutputs.length > retentionLimit) {
      const entry = ownedOutputs.shift();
      const inspection = await inspectProjectRetention(entry.retentionPin);
      if (!inspection.complete) {
        entry.retention = 'preserved'; entry.retentionReason = inspection.reason;
        continue;
      }
      try {
        await assertProjectOwnership(entry.retentionPin);
        const quarantine = path.join(path.dirname(entry.directory), `.viento-prune-${randomUUID()}`);
        await fs.rename(entry.directory, quarantine);
        entry.directory = quarantine; entry.retentionPin.directory = quarantine;
        const runnable = builds.get(entry.id);
        if (runnable) runnable.directory = quarantine;
        if (entry.catalogEntry) {
          const project = JSON.parse(await readBuildFile(path.join(quarantine, 'backend-project.json'), 4 * 1024 * 1024));
          await persistProject(entry, project);
        }
        // Rename first, then verify again: edits arriving during the first
        // inspection stay in a visible retained directory instead of vanishing.
        const after = await inspectProjectRetention(entry.retentionPin);
        if (!after.complete) {
          entry.retention = 'preserved'; entry.retentionReason = after.reason;
          continue;
        }
        await assertProjectOwnership(entry.retentionPin);
        await fs.rm(entry.directory, { recursive: true });
        projects.delete(entry.id); builds.delete(entry.id);
        if (latestBuild?.id === entry.id) latestBuild = null;
        try { await projectCatalog.remove(entry.id); } catch (error) { catalogFailure(error); }
      } catch {
        entry.retention = 'preserved'; entry.retentionReason = 'backend_project_cleanup_failed';
      }
    }
  }

  function status(scenes, includeFrozen) {
    const workspaceId = getWorkspaceId();
    const visibleScenes = clone(scenes);
    if (includeFrozen) for (const summary of projects.values()) {
      if (summary.catalogEntry && (!workspaceId || summary.catalogEntry.workspaceId === workspaceId)
        && !visibleScenes.some(scene => scene.id === summary.sceneId)) visibleScenes.push({ id: summary.sceneId,
        sourcePath: summary.catalogEntry.sourcePath, title: summary.title, frozenOnly: true,
        ...(summary.targetKind === 'project' ? { kind: 'project' } : {}) });
    }
    return { scenes: visibleScenes, latestBuild: clone(latestBuild), projects: publicProjects(),
      projectManagement: { format: 'viento-backend-project-management', schemaVersion: 1, scope: 'host-catalog',
        retentionLimit, preservedCount: [...projects.values()].filter(entry => entry.retention === 'preserved').length,
        previousSessions: 'explicit-verify', ...(deliveryEnabled ? { delivery: 'viento-build-delivery-v1' } : {}), catalogDiagnostic: clone(projectCatalogDiagnostic) } };
  }

  function select(summary, frozenPlan) {
    const entry = frozenBuildEntry(summary, frozenPlan);
    builds.set(summary.id, entry.owned);
    latestBuild = entry.public;
  }

  async function record(result, { sceneId, targetKind, title, createdAt, signal }) {
    if (!result.buildDirectory) return;
    const summary = { id: result.record.buildId, sceneId, backendId, snapshotId: result.record.snapshotId,
      ...(targetKind === 'project' ? { targetKind: 'project', targetId: sceneId } : {}),
      title, status: result.record.status, createdAt, origin: 'current-session',
      availability: result.ok ? 'verified' : 'unavailable', retention: 'automatic', retentionReason: null,
      directory: result.buildDirectory, retentionPin: result[PROJECT_RETENTION_PIN] };
    ownedOutputs.push(summary);
    projects.set(summary.id, summary);
    if (!result.ok) return;
    const project = JSON.parse(await readBuildFile(path.join(summary.directory, 'backend-project.json'), 4 * 1024 * 1024, signal));
    await persistProject(summary, project);
    const snapshot = JSON.parse(await readBuildFile(path.join(summary.directory, 'snapshot.json'), 80 * 1024 * 1024, signal));
    select(summary, snapshot.plan);
    return summary.id;
  }

  function successfulProject(id) {
    const summary = projects.get(id);
    if (!summary || summary.status !== 'succeeded') throw fail('build_artifact_missing', 'This successful backend project is no longer available.', 404);
    return summary;
  }

  async function verify(entry) {
    if (!entry || builds.get(entry.id) !== entry) throw fail('build_artifact_missing', 'This build is no longer available.', 404);
    await assertRunnableEntry(successfulProject(entry.id));
  }

  // The optional guard verifies the caller still owns its selection.
  // Inspection alone does not grant execution or change the selected build.
  async function review(id, selectionGuard) {
    const summary = successfulProject(id);
    selectionGuard?.();
    const owner = selectionGuard ? { epoch: ++selectionEpoch, latestBuild } : null;
    try {
      const result = await inspectProject(summary);
      if (!owner) return result;
      const frozen = await readFrozen(summary.directory, { backendId, backendRegistry });
      if (frozen.build.buildId !== summary.id || frozen.build.snapshotId !== summary.snapshotId || buildTargetIdentity(frozen.plan)?.objectId !== summary.sceneId) {
        throw fail('backend_project_changed', 'The frozen backend project changed during selection.', 409);
      }
      await assertRunnableEntry(summary);
      if (isClosed()) throw fail('build_service_closed', 'Build service is closing.', 503);
      selectionGuard();
      if (owner.epoch !== selectionEpoch || owner.latestBuild !== latestBuild) {
        throw fail('backend_project_selection_changed', 'The runtime project selection changed during verification.', 409);
      }
      if (projects.get(id) !== summary) throw fail('build_artifact_missing', 'This backend project is no longer available.', 404);
      select(summary, frozen.plan);
    } catch (error) {
      if (!['build_busy', 'build_service_closed', 'backend_project_selection_changed'].includes(error.errorCode)) summary.availability = 'unavailable';
      // File adapters report domain codes without transport metadata.
      // Preserve known conflicts without forwarding adapter messages or paths.
      if (!error.statusCode && isBackendProjectVerificationConflict(error.errorCode)) {
        throw fail(error.errorCode, 'The generated project could not be verified. Refresh its details or rebuild it.', 409);
      }
      throw error;
    }
  }

  async function deliveryPlan(request, signal, prepare = planBackendProjectDelivery) {
    await readProjectCatalog();
    signal.throwIfAborted();
    const summary = successfulProject(request.buildId);
    const inspection = await inspectProject(summary);
    if (!inspection.inspection.recorded || inspection.project.snapshotId !== request.expectedSnapshotId
      || inspection.inspection.manifestSha256 !== request.expectedManifestSha256) {
      throw fail('backend_project_delivery_changed', 'Review the current backend project before delivery.', 409);
    }
    const assertCurrent = async checkSignal => {
      signal.throwIfAborted(); checkSignal?.throwIfAborted();
      if (isClosed()) throw fail('build_service_closed', 'Build service is closing.', 503);
      if (projects.get(summary.id) !== summary || summary.directory !== inspection.buildDirectory) {
        throw fail('backend_project_delivery_changed', 'The backend project changed during delivery.', 409);
      }
      await assertRunnableEntry(summary);
      signal.throwIfAborted(); checkSignal?.throwIfAborted();
    };
    return prepare({ inspection, assertCurrent, signal });
  }

  return {
    readCatalog: readProjectCatalog, pending: () => projectCatalogRead, hasProjects: () => projects.size > 0,
    outputDirectory: id => path.join(namespace, id), runnable: id => builds.get(id),
    isSelected: entry => Boolean(entry && latestBuild?.id === entry.id && builds.get(entry.id) === entry),
    status, record, prune: pruneProjects, review, verify, deliveryPlan,
  };
}
