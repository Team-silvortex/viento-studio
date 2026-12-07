// Registered Studio declarations only. Hosts retain file, tool, view and
// execution authority; a project requirement never grants any of them.
import { createStudioModuleRegistry, validateStudioProfile } from './studio-modules.mjs';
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

// Receipts are data, never serializers or executable accessors. This budget is
// for a complete internal directory; Lese separately bounds each scalar/page.
function captureData(input) {
  const ancestors = new Set(); let nodes = 0, units = 0;
  function copy(value, depth) {
    if (++nodes > 65536 || depth > 20) throw invalid();
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'number') { if (!Number.isFinite(value)) throw invalid(); return value; }
    if (typeof value === 'string') {
      units += value.length;
      if (value.length > 8192 || units > 1048576) throw invalid();
      return value;
    }
    if (!value || typeof value !== 'object' || ancestors.has(value)) throw invalid();
    const array = Array.isArray(value), prototype = Object.getPrototypeOf(value);
    if (prototype !== (array ? Array.prototype : Object.prototype) && !(prototype === null && !array)) throw invalid();
    const descriptors = Object.getOwnPropertyDescriptors(value), keys = Reflect.ownKeys(descriptors);
    if (keys.length > (array ? 1025 : 128)) throw invalid();
    for (const key of keys) {
      const descriptor = descriptors[key];
      if (typeof key !== 'string' || ['__proto__', 'prototype', 'constructor'].includes(key)
        || !Object.hasOwn(descriptor, 'value') || !(array && key === 'length') && !descriptor.enumerable) throw invalid();
      units += key.length;
      if (key.length > 256 || units > 1048576) throw invalid();
    }
    ancestors.add(value);
    const result = array ? [] : {};
    if (array) {
      const length = descriptors.length?.value;
      if (!Number.isSafeInteger(length) || length < 0 || length > 1024 || keys.length !== length + 1) throw invalid();
      for (let index = 0; index < length; index++) {
        if (!Object.hasOwn(descriptors, String(index))) throw invalid();
        result.push(copy(descriptors[index].value, depth + 1));
      }
    } else for (const key of keys) result[key] = copy(descriptors[key].value, depth + 1);
    ancestors.delete(value);
    return result;
  }
  try { return copy(input, 0); } catch { throw invalid(); }
}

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
  const value = captureData(input);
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
