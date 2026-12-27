// One host owns these saved-state read ports. Command publication and frozen
// builds deliberately retain their separate fresh reads and lock boundaries.
import { readWorldSnapshot, createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { createWorldSnapshotReader } from './world-snapshot-reader.mjs';
import { createSceneBehaviorCreationService } from './scene-behavior-creation-service.mjs';
import { createSceneBehaviorReferenceDirectoryService } from './scene-behavior-reference-directory-service.mjs';
import { createSceneAnimationCreationService } from './scene-animation-creation-service.mjs';
import { createSceneAnimationDirectoryService } from './scene-animation-directory-service.mjs';
import { createScenePhysics2DCreationService } from './scene-physics2d-creation-service.mjs';

export function createStudioWorldReadServices(root, { capture = readWorldSnapshot, actionHost } = {}) {
  const readSnapshot = createWorldSnapshotReader(root, { capture });
  return bindStudioReadHost(root, { readSnapshot, actionHost });
}

function worldReadPorts(root, readSnapshot, actionHost) {
  return Object.freeze({
    queryWorld: createWorldQueryService(root, { readSnapshot, actionHost }),
    // Private host port. Resolve a registered identity within the same
    // capture policy. Never accept a path or send source text to the worker.
    async inspectInputMapCreation() {
      const { projection, source } = await readSnapshot(root);
      return { worldId: projection.world.id, revision: projection.world.revision, version: source.workspace.version,
        documentRoot: source.definition.paths.documents,
        documentTypes: source.definition.documentTypes.map(({ id, label, directory, parserProfile }) =>
          ({ id, label, directory, parserProfile })) };
    },
    async inspectInputMap(objectId) {
      const { projection, source } = await readSnapshot(root);
      const matches = source.documents.filter(item => item.record?.id === objectId);
      const doc = matches.length === 1 ? matches[0] : null;
      return { worldId: projection.world.id, revision: projection.world.revision,
        sourcePath: doc?.sourcePath, sourceRevision: doc?.sourceRevision, content: doc?.content };
    },
    behaviorCreation: createSceneBehaviorCreationService(root, { readSnapshot }),
    behaviorReferences: createSceneBehaviorReferenceDirectoryService({ PROJECT_ROOT: root, readSnapshot }),
  });
}

// Both CLI and editor expose this exact set to the trusted Lese host.
// Only the editor installs the additional read ports for its panels.
// Keep services private to the host and never spread them into VM input.
export function bindStudioReadHost(root, { readSnapshot, actionHost }) {
  if (typeof readSnapshot !== 'function') throw new TypeError('Expected a host-owned World snapshot reader.');
  const world = worldReadPorts(root, readSnapshot, actionHost);
  const services = Object.freeze({
    sceneBehaviorCreation: world.behaviorCreation,
    sceneBehaviorReferenceDirectory: world.behaviorReferences,
    sceneAnimationDirectory: createSceneAnimationDirectoryService(root, { readSnapshot }),
    sceneAnimationCreation: createSceneAnimationCreationService(root, { readSnapshot }),
    scenePhysics2DCreation: createScenePhysics2DCreationService(root, { readSnapshot }),
  });
  const controls = Object.freeze({
    queryWorld: world.queryWorld,
    inspectInputMap: world.inspectInputMap,
    inspectInputMapCreation: world.inspectInputMapCreation,
    inspectBehaviorCreation: payload => services.sceneBehaviorCreation.inspect(payload),
    inspectBehaviorReferences: payload => services.sceneBehaviorReferenceDirectory.inspect(payload),
    inspectAnimationDirectory: payload => services.sceneAnimationDirectory.inspect(payload),
    inspectAnimationCreation: payload => services.sceneAnimationCreation.inspect(payload),
    inspectPhysics2DCreation: payload => services.scenePhysics2DCreation.inspect(payload),
  });
  // Existing domain callers can still address the individual World ports.
  return Object.freeze({ ...world, services, controls });
}
