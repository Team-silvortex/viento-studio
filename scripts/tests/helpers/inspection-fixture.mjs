// Keep the expected panels independent of the service registration table.
// Both the unit budget and the optional full-host profile use these requests.
import fs from 'node:fs/promises';
import path from 'node:path';
import { sceneId } from './world-behavior-create-fixture.mjs';

export async function copyInspectionExample(root) {
  await fs.cp(new URL('../../../examples/scene-behaviors/', import.meta.url), root, { recursive: true });
  const sourcePath = 'documents/behaviors/demo.json';
  const behavior = { sourcePath, content: await fs.readFile(path.join(root, sourcePath), 'utf8') };
  return { root, behavior };
}

export const scene = { sceneObjectId: sceneId };
export function requests(behavior) {
  return {
    sceneCompositionCreate: [],
    sceneAudioDirectory: [scene],
    sceneAudioCreation: [scene],
    sceneAudioUsage: [scene],
    sceneAnimationDirectory: [scene],
    sceneAnimationCreation: [scene],
    sceneAnimationTargets: [scene],
    sceneAnimationUsage: [scene],
    scenePhysics2DCreation: [scene],
    scenePhysics2DSpace: [scene],
    scenePhysics2DTargets: [scene],
    sceneBehaviorDirectory: [scene],
    sceneBehaviorCreation: [scene],
    sceneBehaviorReferenceDirectory: [{ ...scene, assemblyObjectId: null }],
    sceneBehaviorAuthoring: [behavior],
    scriptUsage: [{ sourcePath: 'documents/scripts/checkpoint.txt' }],
  };
}

export async function outcome(promise) {
  try { return { value: await promise }; }
  catch (error) {
    // Fixtures intentionally include scenes with existing or absent manifests.
    if (!error.errorCode || !error.statusCode) throw error;
    const { statusCode, errorCode, message, payload } = error;
    return { statusCode, errorCode, message, payload };
  }
}
