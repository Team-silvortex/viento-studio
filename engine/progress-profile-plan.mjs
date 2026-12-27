// An in-memory profile is a description, never a grant to inspect or load a
// save. The caller supplies IDs from either a frozen build or a saved assembly.
import { GAME_PROGRESS_LIMITS, gameProgressSlotValid, gameProgressVersionValid, validateGameProgressProfile } from './game-progress.mjs';
import { projectRuntimeUuid } from './project-runtime-contracts.mjs';
import { projectSharedStateKey } from './project-shared-state.mjs';

export function progressProfileTarget(gameId, assemblyId) {
  return projectRuntimeUuid(gameId) && projectRuntimeUuid(assemblyId)
    ? Object.freeze({ gameId, assemblyId }) : null;
}

const fail = (field, message) => {
  throw Object.assign(new TypeError(message), { errorCode: 'progress_profile_' + field, statusCode: 422 });
};

// Accept the same unambiguous field list in the form and in a typed Lese call.
// Retain case. Never silently widen the list or drop an invalid or repeated key.
export function planProgressProfile(target, { slotId, contentVersion, fields }) {
  const ids = progressProfileTarget(target?.gameId, target?.assemblyId);
  if (!ids) fail('target', 'Choose a project and an assembly with stable identifiers.');
  if (!gameProgressSlotValid(slotId)) fail('slot', 'Use a lowercase slot name of up to 32 characters.');
  if (!gameProgressVersionValid(contentVersion)) fail('version', 'Use a positive integer content version up to 1000000000.');
  if (typeof fields !== 'string' || fields.length > 4096) fail('fields', 'Provide up to 32 shared state keys.');
  const keys = fields.trim().split(/\r?\n/).flatMap(line => line.split(',')).map(key => key.trim());
  if (keys.length > GAME_PROGRESS_LIMITS.keys || !keys.every(projectSharedStateKey)) {
    fail('fields', 'Use 1 to 32 valid state keys separated by commas or newlines.');
  }
  if (new Set(keys).size !== keys.length) fail('duplicate', 'Remove duplicate state keys.');
  return validateGameProgressProfile({ format: 'viento-game-progress-profile', schemaVersion: 1,
    ...ids, slotId, contentVersion, keys: keys.sort() });
}
