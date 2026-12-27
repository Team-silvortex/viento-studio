// A read of one saved course. The profile is a suggestion only. The host
// chooses whether to grant a slot separately, at interactive launch.
import { isCapturedBehaviorDirectory } from './scene-behavior-reference-directory.mjs';
import { validateGameProgressProfile } from './game-progress.mjs';
import { projectRuntimeUuid as uuid } from './project-runtime-contracts.mjs';

import { CHECKPOINT_INPUT_ACTIONS, checkpointInputMapping } from './checkpoint-input.mjs';

export function planCheckpointProgress(directory, gameId, instanceId) {
  if (!isCapturedBehaviorDirectory(directory) || !uuid(gameId) || !uuid(instanceId)) return null;
  const assembly = directory.selectedAssembly;
  const member = assembly?.members.find(item => item.objectId === directory.scene.objectId);
  const owner = member?.recovery?.find(row => row.instanceId === instanceId);
  if (!owner?.courseBindingId) return null;
  const course = owner.courseBindingId, prefix = 'course.' + course + '.';
  const keys = [prefix + 'checkpoint', prefix + 'deaths'];
  const rows = assembly.members.flatMap(item => item.recovery || []);
  if (rows.filter(row => row.courseBindingId === course).length !== 1
    || rows.some(row => keys.includes(row.healthKey) || row.healthKey === prefix + 'slot')) return null;
  // A full 128-bit binding fits in 25 base-36 digits. Never truncate similar
  // IDs or use a scene title that can change during an ordinary rename.
  const slotId = 'course-' + BigInt('0x' + course.replaceAll('-', '')).toString(36);
  const profile = validateGameProgressProfile({ format: 'viento-game-progress-profile', schemaVersion: 1,
    gameId, assemblyId: assembly.objectId, slotId, contentVersion: 1, keys });
  const inputs = Object.freeze(CHECKPOINT_INPUT_ACTIONS.map(name => checkpointInputMapping(assembly.actions, name)));
  return Object.freeze({ format: 'viento-checkpoint-plan', schemaVersion: 1, worldId: directory.worldId,
    revision: directory.revision, sceneObjectId: member.objectId, instanceId, courseBindingId: course,
    starterId: 'godot-checkpoint-progress', parameters: Object.freeze({ course_binding_id: course }),
    inputs, inputsReady: inputs.every(row => row.status === 'ready'), profile });
}
