// Discovery metadata is separate from the SDK's strict operation signatures.
// This describes current host readiness; it never grants execution authority.
import { LESELANG_OPERATIONS } from './leselang-control.mjs';

const policy = (name, effect, requirements = [], command) => Object.freeze({ name, effect,
  requirements: Object.freeze(requirements), ...(command ? { command } : {}) });
export const LESELANG_OPERATION_POLICIES = Object.freeze([
  policy('studio.world.summary', 'read'),
  policy('studio.world.valid', 'read'),
  policy('studio.objects.page', 'read'),
  policy('studio.object.summary', 'read'),
  policy('studio.properties.page', 'read'),
  policy('studio.property.read', 'read'),
  policy('studio.property.propose_set', 'propose', [], 'property.set'),
  policy('studio.animation.clips.page', 'read', ['animationDirectory']),
  policy('studio.animation.clip.summary', 'read', ['animationDirectory']),
  policy('studio.behavior.creation.summary', 'read', ['behaviorCreation']),
  policy('studio.behavior.creation.instances.page', 'read', ['behaviorCreation']),
  policy('studio.behavior.creation.instance.summary', 'read', ['behaviorCreation']),
  policy('studio.behavior.creation.sources.page', 'read', ['behaviorCreation']),
  policy('studio.behavior.creation.source.summary', 'read', ['behaviorCreation']),
  policy('studio.behavior.creation.animation.fill', 'pure', ['behaviorCreation', 'animationDirectory']),
  policy('studio.behavior.propose_create', 'propose', ['behaviorCreation'], 'behavior.create'),
]);
const policies = new Map(LESELANG_OPERATION_POLICIES.map(item => [item.name, item]));
if (policies.size !== LESELANG_OPERATIONS.length || LESELANG_OPERATIONS.some(item => !policies.has(item.name))) {
  throw new Error('Every Lese operation requires an explicit control policy.');
}

export function describeLeselangControl({ runtimeAvailable = false, canPropose = false,
  behaviorCreationAvailable = false, animationDirectoryAvailable = false } = {}) {
  const readiness = { behaviorCreation: behaviorCreationAvailable === true, animationDirectory: animationDirectoryAvailable === true };
  return {
    schemaVersion: 1, coverage: 'incremental', snapshot: 'saved-world',
    operations: LESELANG_OPERATIONS.map(({ name }) => {
      const item = policies.get(name), unavailableReasons = [];
      if (runtimeAvailable !== true) unavailableReasons.push('runtime_unavailable');
      if (item.requirements.includes('behaviorCreation') && !readiness.behaviorCreation) unavailableReasons.push('behavior_creation_unavailable');
      if (item.requirements.includes('animationDirectory') && !readiness.animationDirectory) unavailableReasons.push('animation_directory_unavailable');
      if (item.effect === 'propose' && canPropose !== true) unavailableReasons.push('proposal_policy_denied');
      return { name, effect: item.effect, ...(item.command ? { command: item.command } : {}),
        available: unavailableReasons.length === 0, unavailableReasons };
    }),
    proposals: { requestOptIn: true, maxPerRun: 1, programApply: false },
    apply: { action: 'apply', input: 'proposalId', explicit: true, singleDispatch: true,
      unknownOutcome: 'refresh-before-next-action' },
  };
}
