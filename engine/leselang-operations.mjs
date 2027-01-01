// Data-only SDK signatures. Scope policy, execution and UI metadata belong
// to their respective consumers. Declaration order is part of the VM ABI.
export const LESELANG_API_PATHS = Object.freeze({ catalog: '/api/leselang', run: '/api/leselang/run', apply: '/api/leselang/apply' });
export const LESELANG_PROFILE = 'lese.operations';
export const LESELANG_LIMITS = Object.freeze({ sourceBytes: 16384, argumentBytes: 4096,
  argumentTotalBytes: 16384, arguments: 8, page: 64, scalarBytes: 4096, proposals: 16, proposalTtlMs: 300000 });
export const LESELANG_READ_CAPABILITY = 'studio.world.read';
export const LESELANG_PROPOSE_CAPABILITY = 'studio.property.propose';
export const LESELANG_BEHAVIOR_PROPOSE_CAPABILITY = 'studio.behavior.propose';
export const LESELANG_PHYSICS2D_PROPOSE_CAPABILITY = 'studio.physics2d.propose';
// Independent application scope; the verified Rust VM carrier profile stays unchanged.
export const LESELANG_TASK_SCOPE = 'host-task';
export const LESELANG_TASK_READ_CAPABILITY = 'studio.task.read';
export const LESELANG_TASK_LIMITS = Object.freeze({ logCodeUnits: 256, scalarBytes: 4096 });
const operation = (name, parameters, result, capability = LESELANG_READ_CAPABILITY) =>
  Object.freeze({ name, parameters: Object.freeze(parameters), result, capability });
export const LESELANG_OPERATIONS = Object.freeze([
  operation('studio.world.summary', {}, 'string'),
  operation('studio.world.valid', {}, 'boolean'),
  operation('studio.objects.page', { search: 'string', type_ref: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.object.summary', { object_id: 'string' }, 'string'),
  operation('studio.properties.page', { object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.property.read', { object_id: 'string', property_path: 'string' }, 'optional_string'),
  operation('studio.property.propose_set', { object_id: 'string', property_path: 'string', value: 'string' }, 'string', LESELANG_PROPOSE_CAPABILITY),
  operation('studio.animation.clips.page', { scene_object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.animation.clip.summary', { scene_object_id: 'string', clip_id: 'string' }, 'string'),
  operation('studio.behavior.creation.summary', { scene_object_id: 'string' }, 'string'),
  operation('studio.behavior.creation.instances.page', { scene_object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.behavior.creation.instance.summary', { scene_object_id: 'string', instance_id: 'string' }, 'string'),
  operation('studio.behavior.creation.sources.page', { scene_object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.behavior.creation.source.summary', { scene_object_id: 'string', source_object_id: 'string' }, 'string'),
  operation('studio.behavior.creation.animation.fill', { scene_object_id: 'string', parameters: 'string', parameter: 'string', clip_id: 'string' }, 'string'),
  operation('studio.behavior.creation.menu.assemblies.page', { scene_object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.behavior.creation.menu.assembly.summary', { scene_object_id: 'string', assembly_object_id: 'string' }, 'string'),
  operation('studio.behavior.creation.menu.members.page', { scene_object_id: 'string', assembly_object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.behavior.creation.menu.member.summary', { scene_object_id: 'string', assembly_object_id: 'string', member_scene_id: 'string' }, 'string'),
  operation('studio.behavior.creation.menu.set_target', { scene_object_id: 'string', assembly_object_id: 'string', parameters: 'string', item_id: 'string', target_scene_id: 'string' }, 'string'),
  operation('studio.behavior.creation.menu.append', { scene_object_id: 'string', assembly_object_id: 'string', parameters: 'string', item_id: 'string', label: 'string', command: 'string', target_scene_id: 'string' }, 'string'),
  operation('studio.behavior.propose_create', { scene_object_id: 'string', document_type: 'string', source_path: 'string', content: 'string' }, 'string', LESELANG_BEHAVIOR_PROPOSE_CAPABILITY),
  operation('studio.object.source_location', { object_id: 'string', property_path: 'string' }, 'string'),
  operation('studio.project.capabilities.summary', {}, 'string'),
  operation('studio.project.capabilities.page', { offset: 'integer' }, 'string_list'),
  operation('studio.project.capability.summary', { capability: 'string' }, 'string'),
  operation('studio.behavior.creation.menu.set_values', { scene_object_id: 'string', assembly_object_id: 'string', parameters: 'string', item_id: 'string', values_json: 'string' }, 'string'),
  operation('studio.behavior.creation.parameters.set', { scene_object_id: 'string', parameters: 'string', parameter: 'string', value_type: 'string', value: 'string' }, 'string'),
  operation('studio.behavior.creation.parameters.remove', { scene_object_id: 'string', parameters: 'string', parameter: 'string' }, 'string'),
  operation('studio.physics2d.creation.summary', { scene_object_id: 'string' }, 'string'),
  operation('studio.physics2d.creation.targets.page', { scene_object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.physics2d.propose_create', { scene_object_id: 'string', document_type: 'string', source_path: 'string', content: 'string' }, 'string', LESELANG_PHYSICS2D_PROPOSE_CAPABILITY),
]);
// Studio already fills the default registry. Creation uses its own opt-in
// proposal grant without changing the carrier profile or any read-only scope.
export const LESELANG_ANIMATION_SCOPE = 'animation-create';
export const LESELANG_ANIMATION_PROPOSE_CAPABILITY = 'studio.animation.propose';
export const LESELANG_ANIMATION_OPERATIONS = Object.freeze([
  operation('studio.animation.creation.summary', { scene_object_id: 'string' }, 'string'),
  operation('studio.animation.creation.types.page', { scene_object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.animation.creation.targets.page', { scene_object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.animation.creation.tracks.page', { scene_object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.animation.propose_create', { scene_object_id: 'string', document_type: 'string',
    source_path: 'string', settings: 'string' }, 'string', LESELANG_ANIMATION_PROPOSE_CAPABILITY),
]);
// Rebind a physical key without exposing a generic field setter to this scope.
export const LESELANG_INPUT_SCOPE = 'input-map';
export const LESELANG_INPUT_PROPOSE_CAPABILITY = 'studio.input_map.propose';
const inputKeys = { object_id: 'string', action_name: 'string' };
const rebind = { ...inputKeys, old_key: 'string', new_key: 'string' };
export const LESELANG_INPUT_OPERATIONS = Object.freeze([
  operation('studio.input_map.actions.page', { object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.input_map.keys', inputKeys, 'string_list'),
  operation('studio.input_map.uses.page', { object_id: 'string', key: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.input_map.preview_rebind', rebind, 'string'),
  operation('studio.input_map.propose_rebind', rebind, 'string', LESELANG_INPUT_PROPOSE_CAPABILITY),
]);
// Keep document creation out of the existing single-key proposal grant.
export const LESELANG_INPUT_CREATE_SCOPE = 'input-map-create';
export const LESELANG_INPUT_CREATE_CAPABILITY = 'studio.input_map.creation.propose';
const newInputMap = { document_type: 'string', source_path: 'string', actions_json: 'string' };
export const LESELANG_INPUT_CREATE_OPERATIONS = Object.freeze([
  operation('studio.input_map.creation.summary', {}, 'string'),
  operation('studio.input_map.creation.types.page', { offset: 'integer' }, 'string_list'),
  operation('studio.input_map.creation.keys.page', { offset: 'integer' }, 'string_list'),
  operation('studio.input_map.creation.preview', newInputMap, 'string'),
  operation('studio.input_map.propose_create', newInputMap, 'string', LESELANG_INPUT_CREATE_CAPABILITY),
]);

export const LESELANG_INPUT_ACTION_SCOPE = 'input-map-action';
export const LESELANG_INPUT_ACTION_CAPABILITY = 'studio.input_map.action.propose';
const inputActionName = { object_id: 'string', action_name: 'string' };
const inputActionArgs = { ...inputActionName, key: 'string' };
export const LESELANG_INPUT_ACTION_OPERATIONS = Object.freeze([
  operation('studio.input_map.action.suggest', inputActionName, 'string'),
  operation('studio.input_map.action.preview', inputActionArgs, 'string'),
  operation('studio.input_map.action.propose_add', inputActionArgs, 'string', LESELANG_INPUT_ACTION_CAPABILITY),
]);

// Existing-key edits cannot be authorized by action creation or rebinding.
export const LESELANG_INPUT_BINDING_SCOPE = 'input-map-bindings';
export const LESELANG_INPUT_BINDING_CAPABILITY = 'studio.input_map.binding.propose';
export const LESELANG_INPUT_BINDING_OPERATIONS = Object.freeze([
  operation('studio.input_map.binding.inspect', inputActionName, 'string'),
  operation('studio.input_map.binding.preview_add', inputActionArgs, 'string'),
  operation('studio.input_map.binding.preview_remove', inputActionArgs, 'string'),
  operation('studio.input_map.binding.propose_add', inputActionArgs, 'string', LESELANG_INPUT_BINDING_CAPABILITY),
  operation('studio.input_map.binding.propose_remove', inputActionArgs, 'string', LESELANG_INPUT_BINDING_CAPABILITY),
]);

export const LESELANG_ASSEMBLY_INPUT_SCOPE = 'assembly-input';
export const LESELANG_ASSEMBLY_INPUT_CAPABILITY = 'studio.assembly.input.propose';
const assemblyTarget = { assembly_object_id: 'string' };
const assemblyLink = { ...assemblyTarget, input_map_id: 'string' };
export const LESELANG_PROFILE_DRAFT_SCOPE = 'progress-profile';
export const LESELANG_PROFILE_DRAFT_OPERATIONS = Object.freeze([
  operation('studio.assembly.progress.assemblies.page', { offset: 'integer' }, 'string_list'),
  operation('studio.assembly.progress.profile', {
    ...assemblyTarget, slot_id: 'string', content_version: 'integer', fields: 'string',
  }, 'string'),
]);
export const LESELANG_ASSEMBLY_INPUT_OPERATIONS = Object.freeze([
  operation('studio.assembly.input.assemblies.page', { offset: 'integer' }, 'string_list'),
  operation('studio.assembly.input.maps.page', { offset: 'integer' }, 'string_list'),
  operation('studio.assembly.input.summary', assemblyTarget, 'string'),
  operation('studio.assembly.input.preview', assemblyLink, 'string'),
  operation('studio.assembly.input.preview_clear', assemblyTarget, 'string'),
  operation('studio.assembly.input.changes.page', { ...assemblyLink, offset: 'integer' }, 'string_list'),
  operation('studio.assembly.input.clear_changes.page', { ...assemblyTarget, offset: 'integer' }, 'string_list'),
  operation('studio.assembly.input.propose_set', assemblyLink, 'string', LESELANG_ASSEMBLY_INPUT_CAPABILITY),
  operation('studio.assembly.input.propose_clear', assemblyTarget, 'string', LESELANG_ASSEMBLY_INPUT_CAPABILITY),
]);

// The saved-World registry already fills the carrier's 32 declarations.
// Keep discovery explicit, using only its existing saved-World read grant.
export const LESELANG_ACTION_SCOPE = 'object-actions';
const sceneField = { scene_object_id: 'string', instance_id: 'string', field: 'string' };
export const LESELANG_ACTION_OPERATIONS = Object.freeze([
  operation('studio.object.actions', { object_id: 'string' }, 'string'),
  operation('studio.object.build_review', { object_id: 'string' }, 'string'),
  operation('studio.scene.instances.page', { scene_object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.scene.actor_field', sceneField, 'string'),
  operation('studio.scene.preview_set', { ...sceneField, value: 'string' }, 'string'),
  operation('studio.scene.preview_inherit', sceneField, 'string'),
  operation('studio.scene.projection_uses.page', { projection_object_id: 'string', offset: 'integer' }, 'string_list'),
]);
// Local parameter transforms shared by first creation and saved bindings.
// The saved starter revision establishes the supported parameter semantics.
export const LESELANG_STATE_SCOPE = 'behavior-state';
const stateInput = { source_object_id: 'string', parameters: 'string' };
export const LESELANG_STATE_OPERATIONS = Object.freeze([
  operation('studio.behavior.state_values.read', stateInput, 'string'),
  operation('studio.behavior.state_values.set', { ...stateInput, key: 'string', value_type: 'string', value: 'string' }, 'string'),
  operation('studio.behavior.state_values.remove', { ...stateInput, key: 'string' }, 'string'),
  operation('studio.behavior.state_values.replace', { ...stateInput, values_json: 'string' }, 'string'),
]);
export const LESELANG_MENU_SCOPE = 'menu-edit';
export const LESELANG_MENU_OPERATIONS = Object.freeze([
  operation('studio.behavior.creation.menu.recovery.page', { scene_object_id: 'string', assembly_object_id: 'string', member_scene_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.behavior.creation.menu.recovery.summary', { scene_object_id: 'string', assembly_object_id: 'string', member_scene_id: 'string', instance_id: 'string' }, 'string'),
  operation('studio.behavior.creation.menu.move', { scene_object_id: 'string', assembly_object_id: 'string', parameters: 'string', item_id: 'string', direction: 'string' }, 'string'),
  operation('studio.behavior.creation.menu.recover', { scene_object_id: 'string', assembly_object_id: 'string', parameters: 'string', item_id: 'string', instance_id: 'string', mode: 'string' }, 'string'),
  operation('studio.behavior.menu.set_label', { scene_object_id: 'string', assembly_object_id: 'string', parameters: 'string', item_id: 'string', label: 'string' }, 'string'),
  operation('studio.behavior.menu.append_action', { scene_object_id: 'string', assembly_object_id: 'string', parameters: 'string', item_id: 'string', label: 'string', command: 'string' }, 'string'),
  operation('studio.behavior.menu.remove', { scene_object_id: 'string', assembly_object_id: 'string', parameters: 'string', item_id: 'string' }, 'string'),
  operation('studio.behavior.menu.move', { scene_object_id: 'string', assembly_object_id: 'string', parameters: 'string', item_id: 'string', direction: 'string' }, 'string'),
  operation('studio.behavior.checkpoint.plan', { scene_object_id: 'string', assembly_object_id: 'string', instance_id: 'string' }, 'string'),
]);
export const LESELANG_FILM_SCOPE = 'film';
export const LESELANG_FILM_OPERATIONS = Object.freeze([
  operation('studio.film.episodes.page', { offset: 'integer' }, 'string_list'),
  operation('studio.film.episode.summary', { episode_object_id: 'string' }, 'string'),
  operation('studio.film.episode.diagnostics', { episode_object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.film.shots.page', { episode_object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.film.shot.summary', { episode_object_id: 'string', shot_id: 'string' }, 'string'),
  operation('studio.film.shot.move', { episode_object_id: 'string', shot_id: 'string', direction: 'string' }, 'string'),
  operation('studio.film.cuts.page', { episode_object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.film.cut.summary', { episode_object_id: 'string', cut_id: 'string' }, 'string'),
  operation('studio.film.cut.diagnostics', { episode_object_id: 'string', cut_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.film.clips.page', { episode_object_id: 'string', cut_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.film.clip.summary', { episode_object_id: 'string', cut_id: 'string', clip_id: 'string' }, 'string'),
  operation('studio.film.cut.create', { episode_object_id: 'string', numerator: 'integer', denominator: 'integer' }, 'string'),
  operation('studio.film.clip.trim', { episode_object_id: 'string', clip_id: 'string', source_in: 'integer', source_out: 'integer' }, 'string'),
  operation('studio.film.clip.move', { episode_object_id: 'string', clip_id: 'string', direction: 'string' }, 'string'),
  operation('studio.film.clip.replace', { episode_object_id: 'string', clip_id: 'string', asset_id: 'string' }, 'string'),
  operation('studio.film.clip.split', { episode_object_id: 'string', clip_id: 'string', at: 'integer' }, 'string'),
  operation('studio.film.cut.frame', { episode_object_id: 'string', cut_id: 'string', frame: 'integer' }, 'string'),
  operation('studio.film.cut.audio.page', { episode_object_id: 'string', cut_id: 'string', frame: 'integer', offset: 'integer' }, 'string_list'),
  operation('studio.film.cue.summary', { episode_object_id: 'string', cut_id: 'string', cue_id: 'string' }, 'string'),
  operation('studio.film.cue.mix', { episode_object_id: 'string', cue_id: 'string', gain_percent: 'integer',
    muted: 'boolean', fade_in_ms: 'integer', fade_out_ms: 'integer' }, 'string'),
  operation('studio.film.audio.page', { episode_object_id: 'string', cut_id: 'string', offset: 'integer' }, 'string_list'),
  // The native registry accepts at most eight typed inputs per operation.
  operation('studio.film.audio.put', { episode_object_id: 'string', audio_clip_id: 'string', kind: 'string',
    asset_id: 'string', start_frame: 'integer', source_in: 'integer', source_out: 'integer' }, 'string'),
  operation('studio.film.audio.mix', { episode_object_id: 'string', audio_clip_id: 'string', gain_percent: 'integer',
    muted: 'boolean', fade_in_ms: 'integer', fade_out_ms: 'integer' }, 'string'),
  operation('studio.film.audio.remove', { episode_object_id: 'string', audio_clip_id: 'string' }, 'string'),
  operation('studio.film.audio.mute', { episode_object_id: 'string', kind: 'string', muted: 'boolean' }, 'string'),
  operation('studio.film.layers.page', { episode_object_id: 'string', cut_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.film.layer.text', { episode_object_id: 'string', layer_id: 'string', kind: 'string', text: 'string',
    start_frame: 'integer', end_frame: 'integer' }, 'string'),
  operation('studio.film.layer.media', { episode_object_id: 'string', layer_id: 'string', kind: 'string', asset_id: 'string',
    start_frame: 'integer', end_frame: 'integer', source_in: 'integer', fit: 'string' }, 'string'),
  operation('studio.film.layer.place', { episode_object_id: 'string', layer_id: 'string', x: 'integer', y: 'integer',
    width: 'integer', height: 'integer', opacity: 'integer' }, 'string'),
  operation('studio.film.layer.style', { episode_object_id: 'string', layer_id: 'string', font_size: 'integer',
    color: 'string', backdrop: 'boolean' }, 'string'),
  operation('studio.film.layer.move', { episode_object_id: 'string', layer_id: 'string', direction: 'string' }, 'string'),
  operation('studio.film.layer.remove', { episode_object_id: 'string', layer_id: 'string' }, 'string'),
]);
// Keep the full 32-operation Film catalog stable. Motion reuses the same
// saved-cut queries and gives each easing its own eight-input signature.
export const LESELANG_FILM_MOTION_SCOPE = 'film-motion';
export const isLeselangFilmScope = scope => scope === LESELANG_FILM_SCOPE || scope === LESELANG_FILM_MOTION_SCOPE;
const motionReads = new Set(['studio.film.episodes.page', 'studio.film.cuts.page', 'studio.film.cut.summary',
  'studio.film.cut.diagnostics', 'studio.film.clips.page', 'studio.film.clip.summary', 'studio.film.cut.frame',
  'studio.film.layers.page']);
const keyframeParameters = { episode_object_id: 'string', layer_id: 'string', offset: 'integer',
  x: 'integer', y: 'integer', width: 'integer', height: 'integer', opacity: 'integer' };
export const LESELANG_FILM_MOTION_OPERATIONS = Object.freeze([
  ...LESELANG_FILM_OPERATIONS.filter(row => motionReads.has(row.name)),
  operation('studio.film.keyframes.page', { episode_object_id: 'string', cut_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.film.transitions.page', { episode_object_id: 'string', cut_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.film.poses.page', { episode_object_id: 'string', cut_id: 'string', frame: 'integer', offset: 'integer' }, 'string_list'),
  operation('studio.film.keyframe.linear', keyframeParameters, 'string'),
  operation('studio.film.keyframe.smooth', keyframeParameters, 'string'),
  operation('studio.film.keyframe.hold', keyframeParameters, 'string'),
  operation('studio.film.keyframe.remove', { episode_object_id: 'string', layer_id: 'string', offset: 'integer' }, 'string'),
  operation('studio.film.transition.put', { episode_object_id: 'string', clip_id: 'string', kind: 'string',
    duration_frames: 'integer', tail: 'string' }, 'string'),
  operation('studio.film.transition.remove', { episode_object_id: 'string', clip_id: 'string' }, 'string'),
  operation('studio.film.render.plan', { episode_object_id: 'string' }, 'string'),
  operation('studio.film.render.status', { episode_object_id: 'string', job_id: 'string' }, 'string'),
  operation('studio.film.reviews.page', { episode_object_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.film.review.compare', { episode_object_id: 'string', left_index: 'integer', right_index: 'integer' }, 'string'),
  operation('studio.film.delivery.plan', { episode_object_id: 'string' }, 'string'),
]);
export const LESELANG_TASK_OPERATIONS = Object.freeze([
  operation('studio.task.current', {}, 'optional_string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.summary', { job_id: 'string' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.logs', { job_id: 'string', offset: 'integer' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.diagnostic', { job_id: 'string', index: 'integer' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.diagnostic_changes', { job_id: 'string', previous_job_id: 'string' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.diagnostic_indices', { job_id: 'string', previous_job_id: 'string', change: 'string', severity: 'string' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.source_diagnostic_indices', { job_id: 'string', previous_job_id: 'string', change: 'string', severity: 'string', source_path: 'string' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.diagnostic_sources', { job_id: 'string', previous_job_id: 'string', offset: 'integer' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.playtest', { job_id: 'string' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.standalone', { job_id: 'string' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.progress', { job_id: 'string' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.scene_changes', { job_id: 'string', previous_job_id: 'string', offset: 'integer' }, 'string', LESELANG_TASK_READ_CAPABILITY),
]);
// This surface belongs to a local preview session. It has no World target
// or completed build plan, and cannot acquire the host's execution port.
export const LESELANG_PREVIEW_TASK_OPERATIONS = Object.freeze([
  ...LESELANG_TASK_OPERATIONS.filter(({ name }) => ['studio.task.current', 'studio.task.summary', 'studio.task.logs'].includes(name)),
  operation('studio.task.preview_result', { job_id: 'string', index: 'integer' }, 'string', LESELANG_TASK_READ_CAPABILITY),
]);
