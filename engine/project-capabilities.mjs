// Registered Studio declarations only. Hosts retain file, tool, view and
// execution authority; a project requirement never grants any of them.
import { createStudioModuleRegistry, validateStudioProfile } from './studio-modules.mjs';
import { captureSavedQueryData } from './saved-query-data.mjs';
import { canonicalJson } from './canonical-json.mjs';
import { queryWorldProjection, validateWorldQuery } from './world-query.mjs';
import { createError } from './service-error.mjs';

export const PROJECT_CAPABILITIES_SCOPE = 'registered-studio-requirements';
const registry = createStudioModuleRegistry();
const revision = /^sha256:[a-f0-9]{64}$/;
const fields = ['format', 'schemaVersion', 'worldId', 'revision', 'projectId', 'scope',
  'hostAvailabilityVerified', 'profileState', 'profile', 'plan'];
const invalid = () => createError(422, 'The saved project capability directory is invalid.', {}, 'project_capabilities_invalid');
const freeze = value => {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
};

export function projectCapabilityPlan(workspace) {
  const declaration = workspace && Object.getOwnPropertyDescriptor(workspace, 'studioProfile');
  if (!declaration) return freeze({ profileState: 'absent', profile: null, plan: registry.plan() });
  try {
    if (!Object.hasOwn(declaration, 'value')) throw invalid();
    const profile = validateStudioProfile(declaration.value);
    return freeze({ profileState: 'valid', profile, plan: registry.plan(profile) });
  } catch {
    // Explicit null/undefined/future/malformed declarations are not absence.
    // Do not return their unvalidated payload to clients.
    return freeze({ profileState: 'invalid', profile: null, plan: registry.plan({}) });
  }
}

export function captureProjectCapabilities(input, expected = {}) {
  const value = captureSavedQueryData(input, invalid);
  if (!value || Array.isArray(value) || Object.keys(value).length !== fields.length
    || fields.some(field => !Object.hasOwn(value, field))
    || value.format !== 'viento-project-capabilities' || value.schemaVersion !== 1
    || value.scope !== PROJECT_CAPABILITIES_SCOPE || value.hostAvailabilityVerified !== false
    || typeof value.worldId !== 'string' || !value.worldId || value.worldId.length > 200
    || typeof value.projectId !== 'string' || !value.projectId || value.projectId.length > 200
    || typeof value.revision !== 'string' || !revision.test(value.revision)
    || !['absent', 'valid', 'invalid'].includes(value.profileState)) throw invalid();
  for (const field of ['worldId', 'revision', 'projectId']) {
    if (expected[field] !== undefined && value[field] !== expected[field]) throw invalid();
  }
  let plan;
  try {
    if (value.profileState === 'valid') plan = registry.plan(validateStudioProfile(value.profile));
    else {
      if (value.profile !== null) throw invalid();
      plan = registry.plan(value.profileState === 'absent' ? null : {});
    }
    if (canonicalJson(value.plan) !== canonicalJson(plan)) throw invalid();
  } catch { throw invalid(); }
  return freeze(value);
}

export function queryProjectCapabilities(observed, query) {
  const input = validateWorldQuery(query);
  if (input.command !== 'project.capabilities') throw invalid();
  const { worldId, revision: worldRevision, world } = queryWorldProjection(observed.projection, {
    command: 'world.inspect', ...(input.expectedRevision === undefined ? {} : { expectedRevision: input.expectedRevision }),
  });
  const workspace = observed.source?.workspace;
  if (!workspace || workspace.id !== world.projectId) throw invalid();
  return captureProjectCapabilities({ format: 'viento-project-capabilities', schemaVersion: 1,
    worldId, revision: worldRevision, projectId: world.projectId,
    scope: PROJECT_CAPABILITIES_SCOPE, hostAvailabilityVerified: false, ...projectCapabilityPlan(workspace) });
}
