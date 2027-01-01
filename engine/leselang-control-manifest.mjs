// Discovery metadata is separate from the SDK's strict operation signatures.
// This describes current host readiness; it never grants execution authority.
import { LESELANG_ASSEMBLY_INPUT_SCOPE, leselangProposalProfile, LESELANG_ANIMATION_SCOPE, LESELANG_ANIMATION_OPERATIONS, LESELANG_ANIMATION_PROPOSE_CAPABILITY,
  LESELANG_INPUT_SCOPE, LESELANG_INPUT_CREATE_SCOPE, LESELANG_INPUT_ACTION_SCOPE, LESELANG_INPUT_BINDING_SCOPE,
  LESELANG_PROFILE_DRAFT_SCOPE, LESELANG_PROFILE_DRAFT_OPERATIONS,
  LESELANG_STATE_SCOPE, LESELANG_STATE_OPERATIONS,
  LESELANG_OPERATIONS, LESELANG_ACTION_SCOPE, LESELANG_ACTION_OPERATIONS,
  LESELANG_FILM_MOTION_SCOPE, LESELANG_FILM_MOTION_OPERATIONS,
  LESELANG_FILM_SCOPE, LESELANG_FILM_OPERATIONS, LESELANG_MENU_SCOPE, LESELANG_MENU_OPERATIONS, LESELANG_TASK_SCOPE, LESELANG_TASK_OPERATIONS, LESELANG_PREVIEW_TASK_OPERATIONS } from './leselang-control.mjs';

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
    ...proposalPolicy(),
  };
}

function proposalPolicy() {
  return {
    proposals: { requestOptIn: true, maxPerRun: 1, programApply: false },
    apply: { action: 'apply', input: 'proposalId', explicit: true, singleDispatch: true,
      unknownOutcome: 'refresh-before-next-action' },
  };
}

export function describeLeselangAnimationControl({ runtimeAvailable, canPropose, animationCreationAvailable } = {}) {
  return {
    schemaVersion: 1, coverage: 'incremental', scope: LESELANG_ANIMATION_SCOPE, snapshot: 'saved-world',
    operations: LESELANG_ANIMATION_OPERATIONS.map(({ name, capability }) => {
      const propose = capability === LESELANG_ANIMATION_PROPOSE_CAPABILITY;
      const unavailableReasons = [];
      if (runtimeAvailable !== true) unavailableReasons.push('runtime_unavailable');
      if (animationCreationAvailable !== true) unavailableReasons.push('animation_creation_unavailable');
      if (propose && canPropose !== true) unavailableReasons.push('proposal_policy_denied');
      return { name, effect: propose ? 'propose' : 'read', ...(propose ? { command: 'animation.create' } : {}),
        available: unavailableReasons.length === 0, unavailableReasons };
    }),
    ...proposalPolicy(),
    unmapped: ['edit-existing-animation', 'playback', 'build', 'execution'],
  };
}

export function describeLeselangAssemblyInputControl({ runtimeAvailable, assemblyAvailable, canPropose } = {}) {
  const scope = LESELANG_ASSEMBLY_INPUT_SCOPE;
  const profile = leselangProposalProfile(scope);
  return {
    schemaVersion: 1, coverage: 'incremental', scope, snapshot: 'saved-world',
    operations: profile.operations.map(({ name, capability }) => {
      const propose = capability === profile.capability;
      const unavailableReasons = [];
      if (runtimeAvailable !== true) unavailableReasons.push('runtime_unavailable');
      if (assemblyAvailable !== true) unavailableReasons.push('assembly_documents_unavailable');
      if (propose && canPropose !== true) unavailableReasons.push('proposal_policy_denied');
      return { name, effect: propose ? 'propose' : name.includes('.preview') ? 'pure' : 'read',
        ...(propose ? { command: 'assembly.input_map' } : {}),
        available: unavailableReasons.length === 0, unavailableReasons };
    }),
    ...proposalPolicy(),
    unmapped: ['create-assembly', 'edit-scene-list', 'edit-input-map', 'build', 'execution'],
  };
}

export function describeLeselangInputControl({ runtimeAvailable, canPropose, inputMapAvailable, scope = LESELANG_INPUT_SCOPE } = {}) {
  const creating = scope === LESELANG_INPUT_CREATE_SCOPE;
  const adding = scope === LESELANG_INPUT_ACTION_SCOPE;
  const bindings = scope === LESELANG_INPUT_BINDING_SCOPE;
  if (!creating && !adding && !bindings && scope !== LESELANG_INPUT_SCOPE) throw new TypeError('Unknown input map scope.');
  const { operations, capability: authority } = leselangProposalProfile(scope);
  const command = creating ? 'object.create' : adding ? 'input.action_add' : 'property.set';
  return {
    schemaVersion: 1, coverage: 'incremental', scope, snapshot: 'saved-world',
    operations: operations.map(({ name, capability }) => {
      const propose = capability === authority;
      const unavailableReasons = [];
      if (runtimeAvailable !== true) unavailableReasons.push('runtime_unavailable');
      if (inputMapAvailable !== true) unavailableReasons.push(creating ? 'input_creation_unavailable' : 'saved_input_map_unavailable');
      if (propose && canPropose !== true) unavailableReasons.push('proposal_policy_denied');
      const preview = name.endsWith('.preview') || name.endsWith('.preview_rebind') || bindings && name.includes('.preview_');
      const effect = propose ? 'propose' : preview ? 'pure' : 'read';
      const target = bindings ? (name.endsWith('_add') ? 'input.key_add' : 'input.key_remove') : command;
      return { name, effect, ...(propose ? { command: target } : {}),
        available: unavailableReasons.length === 0, unavailableReasons };
    }),
    ...proposalPolicy(),
    unmapped: bindings ? ['create-input-map', 'edit-actions', 'replace-existing-key', 'assembly-publication', 'build', 'execution']
      : adding ? ['rename-action', 'remove-action', 'change-existing-keys', 'assembly-publication', 'build', 'execution']
      : [creating ? 'rebind-existing-key' : 'create-input-map', 'edit-actions', 'add-or-remove-keys', 'assembly-publication', 'build', 'execution'],
  };
}

export function describeLeselangActionControl({ runtimeAvailable = false, sceneFieldsAvailable = true, sceneFieldEditAvailable = true } = {}) {
  return {
    schemaVersion: 1, coverage: 'incremental', scope: LESELANG_ACTION_SCOPE, snapshot: 'saved-world',
    operations: LESELANG_ACTION_OPERATIONS.map(({ name }) => {
      const unavailableReasons = [];
      if (runtimeAvailable !== true) unavailableReasons.push('runtime_unavailable');
      else if (name.startsWith('studio.scene.') && sceneFieldsAvailable !== true) unavailableReasons.push('scene_field_unavailable');
      else if (name.startsWith('studio.scene.preview_') && sceneFieldEditAvailable !== true) unavailableReasons.push('scene_field_edit_unavailable');
      return { name, effect: 'read', available: unavailableReasons.length === 0, unavailableReasons };
    }),
    proposals: { requestOptIn: false, maxPerRun: 0, programApply: false },
    unmapped: ['export', 'build', 'execution', 'author-writes'],
  };
}

export const LESELANG_STATE_OPERATION_POLICIES = Object.freeze([
  policy('studio.behavior.state_values.read', 'read'),
  policy('studio.behavior.state_values.set', 'pure'),
  policy('studio.behavior.state_values.remove', 'pure'),
  policy('studio.behavior.state_values.replace', 'pure'),
]);
if (LESELANG_STATE_OPERATION_POLICIES.length !== LESELANG_STATE_OPERATIONS.length
  || LESELANG_STATE_OPERATIONS.some(({ name }, index) => LESELANG_STATE_OPERATION_POLICIES[index].name !== name)) {
  throw new Error('Every behavior-state operation requires an explicit control policy.');
}
export function describeLeselangProfileDraftControl({ runtimeAvailable, assemblyAvailable } = {}) {
  const unavailableReasons = [];
  if (!runtimeAvailable) unavailableReasons.push('runtime_unavailable');
  if (!assemblyAvailable) unavailableReasons.push('assembly_unavailable');
  return {
    schemaVersion: 1, coverage: 'incremental', scope: LESELANG_PROFILE_DRAFT_SCOPE, snapshot: 'saved-world',
    operations: LESELANG_PROFILE_DRAFT_OPERATIONS.map(({ name }) => ({
      name, effect: 'read', available: !unavailableReasons.length, unavailableReasons: [...unavailableReasons],
    })),
    proposals: { requestOptIn: false, maxPerRun: 0, programApply: false },
    unmapped: ['read-player-data', 'grant-storage', 'author-writes', 'execution'],
  };
}

export function describeLeselangStateControl({ runtimeAvailable = false } = {}) {
  return {
    schemaVersion: 1, coverage: 'incremental', scope: LESELANG_STATE_SCOPE, snapshot: 'saved-world',
    operations: LESELANG_STATE_OPERATION_POLICIES.map(({ name, effect }) => ({
      name, effect, available: runtimeAvailable === true, unavailableReasons: runtimeAvailable === true ? [] : ['runtime_unavailable'],
    })),
    proposals: { requestOptIn: false, maxPerRun: 0, programApply: false },
    unmapped: ['author-writes', 'execution'],
  };
}

// Edits return a complete typed parameter fragment to the caller. Publication
// stays on the ordinary, separately authorized behavior creation path.
export const LESELANG_MENU_OPERATION_POLICIES = Object.freeze([
  policy('studio.behavior.creation.menu.recovery.page', 'read', ['behaviorCreation', 'behaviorReferences']),
  policy('studio.behavior.creation.menu.recovery.summary', 'read', ['behaviorCreation', 'behaviorReferences']),
  policy('studio.behavior.creation.menu.move', 'pure', ['behaviorCreation', 'behaviorReferences']),
  policy('studio.behavior.creation.menu.recover', 'pure', ['behaviorCreation', 'behaviorReferences']),
  policy('studio.behavior.menu.set_label', 'pure', ['behaviorReferences']),
  policy('studio.behavior.menu.append_action', 'pure', ['behaviorReferences']),
  policy('studio.behavior.menu.remove', 'pure', ['behaviorReferences']),
  policy('studio.behavior.menu.move', 'pure', ['behaviorReferences']),
  policy('studio.behavior.checkpoint.plan', 'read', ['behaviorReferences']),
]);
if (LESELANG_MENU_OPERATION_POLICIES.length !== LESELANG_MENU_OPERATIONS.length
  || LESELANG_MENU_OPERATIONS.some(({ name }, index) => LESELANG_MENU_OPERATION_POLICIES[index].name !== name)) {
  throw new Error('Every menu-edit operation requires an explicit control policy.');
}
export function describeLeselangMenuControl({ runtimeAvailable = false, behaviorCreationAvailable = false,
  behaviorReferencesAvailable = false } = {}) {
  return {
    schemaVersion: 1, coverage: 'incremental', scope: LESELANG_MENU_SCOPE, snapshot: 'saved-world',
    operations: LESELANG_MENU_OPERATION_POLICIES.map(({ name, effect, requirements }) => {
      const reasons = [];
      if (runtimeAvailable !== true) reasons.push('runtime_unavailable');
      if (requirements.includes('behaviorCreation') && behaviorCreationAvailable !== true) reasons.push('behavior_creation_unavailable');
      if (requirements.includes('behaviorReferences') && behaviorReferencesAvailable !== true) reasons.push('behavior_references_unavailable');
      return { name, effect, available: reasons.length === 0, unavailableReasons: reasons };
    }),
    proposals: { requestOptIn: false, maxPerRun: 0, programApply: false },
  };
}

// Shot moves return source drafts. Timeline previews describe changes to
// picture, audio or layers. No Film operation publishes or approves a cut.
export const LESELANG_FILM_OPERATION_POLICIES = Object.freeze([
  policy('studio.film.episodes.page', 'read', ['filmEpisode']),
  policy('studio.film.episode.summary', 'read', ['filmEpisode']),
  policy('studio.film.episode.diagnostics', 'read', ['filmEpisode']),
  policy('studio.film.shots.page', 'read', ['filmEpisode']),
  policy('studio.film.shot.summary', 'read', ['filmEpisode']),
  policy('studio.film.shot.move', 'pure', ['filmEpisode']),
  policy('studio.film.cuts.page', 'read', ['filmEpisode']),
  policy('studio.film.cut.summary', 'read', ['filmEpisode']),
  policy('studio.film.cut.diagnostics', 'read', ['filmEpisode']),
  policy('studio.film.clips.page', 'read', ['filmEpisode']),
  policy('studio.film.clip.summary', 'read', ['filmEpisode']),
  policy('studio.film.cut.create', 'pure', ['filmEpisode']),
  policy('studio.film.clip.trim', 'pure', ['filmEpisode']),
  policy('studio.film.clip.move', 'pure', ['filmEpisode']),
  policy('studio.film.clip.replace', 'pure', ['filmEpisode']),
  policy('studio.film.clip.split', 'pure', ['filmEpisode']),
  policy('studio.film.cut.frame', 'read', ['filmEpisode']),
  policy('studio.film.cut.audio.page', 'read', ['filmEpisode']),
  policy('studio.film.cue.summary', 'read', ['filmEpisode']),
  policy('studio.film.cue.mix', 'pure', ['filmEpisode']),
  policy('studio.film.audio.page', 'read', ['filmEpisode']),
  policy('studio.film.audio.put', 'pure', ['filmEpisode']),
  policy('studio.film.audio.mix', 'pure', ['filmEpisode']),
  policy('studio.film.audio.remove', 'pure', ['filmEpisode']),
  policy('studio.film.audio.mute', 'pure', ['filmEpisode']),
  policy('studio.film.layers.page', 'read', ['filmEpisode']),
  policy('studio.film.layer.text', 'pure', ['filmEpisode']),
  policy('studio.film.layer.media', 'pure', ['filmEpisode']),
  policy('studio.film.layer.place', 'pure', ['filmEpisode']),
  policy('studio.film.layer.style', 'pure', ['filmEpisode']),
  policy('studio.film.layer.move', 'pure', ['filmEpisode']),
  policy('studio.film.layer.remove', 'pure', ['filmEpisode']),
]);
export const LESELANG_FILM_MOTION_OPERATION_POLICIES = Object.freeze([
  ...LESELANG_FILM_OPERATION_POLICIES.filter(({ name }) => LESELANG_FILM_MOTION_OPERATIONS.some(row => row.name === name)),
  policy('studio.film.keyframes.page', 'read', ['filmEpisode']),
  policy('studio.film.transitions.page', 'read', ['filmEpisode']),
  policy('studio.film.poses.page', 'read', ['filmEpisode']),
  policy('studio.film.keyframe.linear', 'pure', ['filmEpisode']),
  policy('studio.film.keyframe.smooth', 'pure', ['filmEpisode']),
  policy('studio.film.keyframe.hold', 'pure', ['filmEpisode']),
  policy('studio.film.keyframe.remove', 'pure', ['filmEpisode']),
  policy('studio.film.transition.put', 'pure', ['filmEpisode']),
  policy('studio.film.transition.remove', 'pure', ['filmEpisode']),
  policy('studio.film.render.plan', 'read', ['filmEpisode']),
  policy('studio.film.render.status', 'read', ['filmEpisode', 'filmRenderStatus']),
  policy('studio.film.reviews.page', 'read', ['filmEpisode']),
  policy('studio.film.review.compare', 'read', ['filmEpisode']),
  policy('studio.film.delivery.plan', 'read', ['filmEpisode']),
]);
for (const [policies, operations] of [[LESELANG_FILM_OPERATION_POLICIES, LESELANG_FILM_OPERATIONS],
  [LESELANG_FILM_MOTION_OPERATION_POLICIES, LESELANG_FILM_MOTION_OPERATIONS]]) {
  if (policies.length !== operations.length || operations.some(({ name }, index) => policies[index].name !== name)) {
    throw new Error('Every film operation requires an explicit control policy.');
  }
}
export function describeLeselangFilmControl({ scope = LESELANG_FILM_SCOPE, runtimeAvailable = false,
  filmEpisodeAvailable = false, filmRenderStatusAvailable = false } = {}) {
  const policies = scope === LESELANG_FILM_MOTION_SCOPE ? LESELANG_FILM_MOTION_OPERATION_POLICIES : LESELANG_FILM_OPERATION_POLICIES;
  const reasons = [];
  if (runtimeAvailable !== true) reasons.push('runtime_unavailable');
  if (filmEpisodeAvailable !== true) reasons.push('film_episode_unavailable');
  return {
    schemaVersion: 1, coverage: 'incremental', scope, snapshot: 'saved-world',
    operations: policies.map(({ name, effect, requirements }) => {
      const unavailableReasons = [...reasons];
      if (requirements.includes('filmRenderStatus') && filmRenderStatusAvailable !== true) {
        unavailableReasons.push('film_render_status_unavailable');
      }
      return { name, effect, available: unavailableReasons.length === 0, unavailableReasons };
    }),
    proposals: { requestOptIn: false, maxPerRun: 0, programApply: false },
    unmapped: ['author-writes', 'export', 'approval', 'rendering', 'job-cancellation', 'download'],
  };
}

// Task observations have their own scope and grant. Discovery cannot turn this
// read port into execution, cancellation or author publication authority.
export const LESELANG_TASK_OPERATION_POLICIES = Object.freeze(LESELANG_TASK_OPERATIONS.map(({ name }) =>
  policy(name, 'read', ['taskOutput'])));
export function describeLeselangTaskControl({
  runtimeAvailable = false, taskOutputAvailable = false, canReadTasks = false, previewOnly = false,
} = {}) {
  const policies = previewOnly ? LESELANG_PREVIEW_TASK_OPERATIONS.map(({ name }) => policy(name, 'read', ['taskOutput']))
    : LESELANG_TASK_OPERATION_POLICIES;
  return {
    schemaVersion: 1, coverage: 'incremental', scope: LESELANG_TASK_SCOPE, snapshot: 'current-host-task',
    operations: policies.map(({ name, effect }) => {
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
