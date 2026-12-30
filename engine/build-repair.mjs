import { isSavedTargetIdentity } from './saved-target.mjs';
import { createError } from './service-error.mjs';

// Return to the original task target. The edited source can be a member,
// behavior or other dependency. Its path is never an alternative target.
export function resolveBuildRepairTarget({ diagnostic, origin = diagnostic, targetPath, savedRevision }, directory) {
  const { targetId, sourcePath, selection, memberId } = origin;
  const conflict = () => createError(409, 'The build target or saved source changed.', {}, 'build_repair_conflict');
  if (!sourcePath || !targetPath || !Array.isArray(directory?.objects)
    || selection && (directory.worldId !== selection.worldId || targetId !== selection.objectId)) throw conflict();
  const targets = directory.objects.filter(item => item.id === targetId);
  const sources = directory.objects.filter(item => item.documentRefs?.[0]?.sourcePath === sourcePath);
  const target = targets[0]?.documentRefs?.[0];
  if (targets.length !== 1 || sources.length !== 1 || target?.sourcePath !== targetPath
    || memberId && sources[0].id !== memberId
    || !/^sha256:[0-9a-f]{64}$/.test(savedRevision) || sources[0].documentRefs[0].sourceRevision !== savedRevision
    || selection && targetPath !== sourcePath && target.sourceRevision !== selection.sourceRevision) throw conflict();
  const expected = { worldId: directory.worldId, revision: directory.revision, objectId: targetId, sourceRevision: target.sourceRevision };
  if (!isSavedTargetIdentity(expected)) throw conflict();
  return Object.freeze(expected);
}
