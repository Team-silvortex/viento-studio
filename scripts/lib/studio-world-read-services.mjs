// One host owns these saved-state read ports. Command publication and frozen
// builds deliberately retain their separate fresh reads and lock boundaries.
import { readWorldSnapshot, createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { createWorldSnapshotReader } from './world-snapshot-reader.mjs';
import { createSceneBehaviorCreationService } from './scene-behavior-creation-service.mjs';
import { createSceneBehaviorReferenceDirectoryService } from './scene-behavior-reference-directory-service.mjs';

export function createStudioWorldReadServices(root, { capture = readWorldSnapshot, actionHost } = {}) {
  const readSnapshot = createWorldSnapshotReader(root, { capture });
  return Object.freeze({
    queryWorld: createWorldQueryService(root, { readSnapshot, actionHost }),
    behaviorCreation: createSceneBehaviorCreationService(root, { readSnapshot }),
    behaviorReferences: createSceneBehaviorReferenceDirectoryService({ PROJECT_ROOT: root, readSnapshot }),
  });
}
