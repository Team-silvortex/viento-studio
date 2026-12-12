// Discovery metadata is separate from the SDK's strict operation signatures.
// This describes current host readiness; it never grants execution authority.
import { LESELANG_OPERATIONS, LESELANG_ACTION_SCOPE, LESELANG_ACTION_OPERATIONS, LESELANG_TASK_SCOPE, LESELANG_TASK_OPERATIONS } from './leselang-control.mjs';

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
  policy('studio.behavior.creation.menu.assemblies.page', 'read', ['behaviorCreation', 'behaviorReferences']),
  policy('studio.behavior.creation.menu.assembly.summary', 'read', ['behaviorCreation', 'behaviorReferences']),
  policy('studio.behavior.creation.menu.members.page', 'read', ['behaviorCreation', 'behaviorReferences']),
  policy('studio.behavior.creation.menu.member.summary', 'read', ['behaviorCreation', 'behaviorReferences']),
  policy('studio.behavior.creation.menu.set_target', 'pure', ['behaviorCreation', 'behaviorReferences']),
  policy('studio.behavior.creation.menu.append', 'pure', ['behaviorCreation', 'behaviorReferences']),
  policy('studio.behavior.propose_create', 'propose', ['behaviorCreation'], 'behavior.create'),
  policy('studio.object.source_location', 'read'),
  policy('studio.project.capabilities.summary', 'read'),
  policy('studio.project.capabilities.page', 'read'),
  policy('studio.project.capability.summary', 'read'),
  policy('studio.behavior.creation.menu.set_values', 'pure', ['behaviorCreation', 'behaviorReferences']),
  policy('studio.behavior.creation.parameters.set', 'pure', ['behaviorCreation']),
  policy('studio.behavior.creation.parameters.remove', 'pure', ['behaviorCreation']),
  policy('studio.physics2d.creation.summary', 'read', ['physics2DCreation']),
  policy('studio.physics2d.creation.targets.page', 'read', ['physics2DCreation']),
  policy('studio.physics2d.propose_create', 'propose', ['physics2DCreation'], 'physics2d.create'),
]);
const policies = new Map(LESELANG_OPERATION_POLICIES.map(item => [item.name, item]));
if (policies.size !== LESELANG_OPERATIONS.length || LESELANG_OPERATIONS.some(item => !policies.has(item.name))) {
  throw new Error('Every Lese operation requires an explicit control policy.');
}

export function describeLeselangControl({ runtimeAvailable = false, canPropose = false,
  behaviorCreationAvailable = false, animationDirectoryAvailable = false, behaviorReferencesAvailable = false, physics2DCreationAvailable = false } = {}) {
  const readiness = { behaviorCreation: behaviorCreationAvailable === true, animationDirectory: animationDirectoryAvailable === true,
    behaviorReferences: behaviorReferencesAvailable === true, physics2DCreation: physics2DCreationAvailable === true };
  return {
    schemaVersion: 1, coverage: 'incremental', snapshot: 'saved-world',
    operations: LESELANG_OPERATIONS.map(({ name }) => {
      const item = policies.get(name), unavailableReasons = [];
      if (runtimeAvailable !== true) unavailableReasons.push('runtime_unavailable');
      if (item.requirements.includes('physics2DCreation') && !readiness.physics2DCreation) unavailableReasons.push('physics2d_creation_unavailable');
      if (item.requirements.includes('behaviorCreation') && !readiness.behaviorCreation) unavailableReasons.push('behavior_creation_unavailable');
      if (item.requirements.includes('behaviorReferences') && !readiness.behaviorReferences) unavailableReasons.push('behavior_references_unavailable');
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

export function describeLeselangActionControl({ runtimeAvailable = false } = {}) {
  return {
    schemaVersion: 1, coverage: 'incremental', scope: LESELANG_ACTION_SCOPE, snapshot: 'saved-world',
    operations: LESELANG_ACTION_OPERATIONS.map(({ name }) => ({ name, effect: 'read', available: runtimeAvailable === true,
      unavailableReasons: runtimeAvailable === true ? [] : ['runtime_unavailable'] })),
    proposals: { requestOptIn: false, maxPerRun: 0, programApply: false },
    unmapped: ['export', 'build', 'execution', 'author-writes'],
  };
}

// Task observations have their own scope and grant. Discovery cannot turn this
// read port into execution, cancellation or author publication authority.
export const LESELANG_TASK_OPERATION_POLICIES = Object.freeze(LESELANG_TASK_OPERATIONS.map(({ name }) =>
  policy(name, 'read', ['taskOutput'])));
export function describeLeselangTaskControl({ runtimeAvailable = false, taskOutputAvailable = false, canReadTasks = false } = {}) {
  return {
    schemaVersion: 1, coverage: 'incremental', scope: LESELANG_TASK_SCOPE, snapshot: 'current-host-task',
    operations: LESELANG_TASK_OPERATION_POLICIES.map(({ name, effect }) => {
      const unavailableReasons = [];
      if (runtimeAvailable !== true) unavailableReasons.push('runtime_unavailable');
      if (taskOutputAvailable !== true) unavailableReasons.push('task_output_unavailable');
      if (canReadTasks !== true) unavailableReasons.push('task_read_policy_denied');
      return { name, effect, available: unavailableReasons.length === 0, unavailableReasons };
    }),
    proposals: { requestOptIn: false, maxPerRun: 0, programApply: false },
    unmapped: ['raw-event-records', 'execution', 'job-cancellation', 'author-writes'],
  };
}
