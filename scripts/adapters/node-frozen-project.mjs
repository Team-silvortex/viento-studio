// Restore an already generated build from its own files. Keep the reader
// independent of tooling, new build dispatch, and the runtime session.
import fs from 'node:fs/promises';
import path from 'node:path';
import { canonicalJson, createWorldProjection } from '../../engine/world-projection.mjs';
import { createBuildTargetPlan, buildTargetIdentity } from '../../engine/build-target.mjs';
import { buildHash, buildError, readBuildFile } from './node-build-files.mjs';
import { createExecutionBackendRegistry } from './node-execution-backends.mjs';
import { resolveContainedPath } from '../lib/contained-path.mjs';

export async function readFrozenProjectBuild(buildDirectory, { backendId, backendRegistry = createExecutionBackendRegistry(), signal } = {}) {
  buildDirectory = await fs.realpath(buildDirectory);
  const read = async (name, limit) => readBuildFile(await resolveContainedPath(buildDirectory, path.join(buildDirectory, name)), limit, signal);
  const build = JSON.parse(await read('build.json', 4 * 1024 * 1024));
  const snapshot = JSON.parse(await read('snapshot.json', 80 * 1024 * 1024));
  if (build.format !== 'viento-build-record' || build.schemaVersion !== 1 || build.status !== 'succeeded'
    || typeof build.backend?.id !== 'string' || snapshot.format !== 'viento-build-snapshot' || snapshot.schemaVersion !== 1
    || build.snapshotId !== `sha256:${buildHash(canonicalJson(snapshot))}`) throw buildError('runtime_build_invalid', 'Select a successful build with an intact snapshot.');
  if (backendId !== undefined && backendId !== build.backend.id) throw buildError('runtime_backend_changed', 'The selected execution backend differs from this frozen build.');
  const adapter = backendRegistry.resolve(build.backend.id);
  // This process may never have captured an author snapshot. Restoring a
  // valid build still needs the native audio, motion and physics validators.
  await import('./node-studio-core.mjs');
  const projection = await createWorldProjection(snapshot.source, { digest: buildHash });
  const restored = createBuildTargetPlan({ source: snapshot.source, projection }, buildTargetIdentity(snapshot.plan)?.objectId);
  if (!restored.ok || canonicalJson(restored.plan) !== canonicalJson(snapshot.plan)
    || restored.plan.resources.reduce((sum, item) => sum + item.size, 0) > 128 * 1024 * 1024) throw buildError('runtime_build_invalid', 'The frozen build target plan is invalid.');
  return { buildDirectory, build, snapshot, adapter, plan: restored.plan };
}
