// The host selects the executable, never the query. Ordinary documents do
// not load any execution adapter. Checking a candidate never starts a process.
import { sceneAuthoringAvailability, sceneAuthoringHost } from '../../engine/scene-authoring-availability.mjs';
import { selectSavedObject } from '../../engine/saved-target.mjs';
import { queryWorldProjection } from '../../engine/world-query.mjs';
import { createObjectActions } from '../../engine/object-actions.mjs';
import { inspectBuildDocument } from '../../engine/build-target-document.mjs';
import { createError } from '../../engine/service-error.mjs';
import { workspacePaths } from '../lib/project-layout.mjs';
import { documentShareSource } from '../lib/document-share-source.mjs';

async function buildAvailability(host, local) {
  if (!local) return 'local-only';
  if (!(host.enabled ?? (process.platform === 'linux' && process.env.VIENTO_DISABLE_PROJECT_BUILD !== '1'))) return 'disabled';
  try {
    const { executionHostConfiguration } = await import('./node-execution-tool.mjs');
    const { createExecutionBackendRegistry } = await import('./node-execution-backends.mjs');
    const { readExecutionToolCandidate } = await import('./node-execution-tool-probe.mjs');
    const { backendId, tool } = host.execution ?? executionHostConfiguration();
    const adapter = createExecutionBackendRegistry().resolve(backendId);
    const candidate = await readExecutionToolCandidate(adapter, { toolPath: tool });
    if (!candidate.supported) return 'disabled';
    return candidate.available ? 'unchecked' : 'missing';
  } catch {
    // An unavailable backend must not hide the author's export routes.
    return 'disabled';
  }
}

export async function queryObjectActions(observed, input, host = {}, local = true) {
  const { object } = queryWorldProjection(observed.projection, { ...input, command: 'object.inspect' });
  const target = selectSavedObject(observed, object);
  if (!target) {
    throw createError(422, 'Saved source is unavailable for this object.', {}, 'object_actions_unavailable');
  }
  const { document: source, selection } = target;
  const targetKind = inspectBuildDocument(source)?.kind ?? 'document';
  const documents = workspacePaths(observed.source.workspace).documents;
  return createObjectActions({ ...selection, targetKind }, {
    authoring: targetKind === 'scene2d' ? sceneAuthoringAvailability(host.authoring ?? sceneAuthoringHost(), local) : [],
    share: host.exports !== false && documentShareSource(source.sourcePath, documents) === 'supported',
    archive: host.exports !== false,
    build: targetKind === 'document' ? undefined : await buildAvailability(host, local),
  });
}
