// Portable, data-only Leselang control contract. Host adapters own execution,
// grants, saved snapshots and publication of ordinary World commands.
import { createError } from './service-error.mjs';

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
// The saved-World registry already fills the carrier's 32 declarations.
// Keep discovery explicit, using only its existing saved-World read grant.
export const LESELANG_ACTION_SCOPE = 'object-actions';
export const LESELANG_ACTION_OPERATIONS = Object.freeze([
  operation('studio.object.actions', { object_id: 'string' }, 'string'),
  operation('studio.object.build_review', { object_id: 'string' }, 'string'),
]);
export const LESELANG_MENU_SCOPE = 'menu-edit';
export const LESELANG_MENU_OPERATIONS = Object.freeze([
  operation('studio.behavior.creation.menu.recovery.page', { scene_object_id: 'string', assembly_object_id: 'string', member_scene_id: 'string', offset: 'integer' }, 'string_list'),
  operation('studio.behavior.creation.menu.recovery.summary', { scene_object_id: 'string', assembly_object_id: 'string', member_scene_id: 'string', instance_id: 'string' }, 'string'),
  operation('studio.behavior.creation.menu.move', { scene_object_id: 'string', assembly_object_id: 'string', parameters: 'string', item_id: 'string', direction: 'string' }, 'string'),
  operation('studio.behavior.creation.menu.recover', { scene_object_id: 'string', assembly_object_id: 'string', parameters: 'string', item_id: 'string', instance_id: 'string', mode: 'string' }, 'string'),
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
export function leselangWorldReadOperations(scope) {
  if (scope === LESELANG_ACTION_SCOPE) return LESELANG_ACTION_OPERATIONS;
  if (scope === LESELANG_MENU_SCOPE) return LESELANG_MENU_OPERATIONS;
  if (scope === LESELANG_FILM_SCOPE) return LESELANG_FILM_OPERATIONS;
  if (scope === LESELANG_FILM_MOTION_SCOPE) return LESELANG_FILM_MOTION_OPERATIONS;
}
export const isLeselangWorldReadScope = scope => leselangWorldReadOperations(scope) !== undefined;
export const LESELANG_TASK_OPERATIONS = Object.freeze([
  operation('studio.task.current', {}, 'optional_string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.summary', { job_id: 'string' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.logs', { job_id: 'string', offset: 'integer' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.diagnostic', { job_id: 'string', index: 'integer' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.diagnostic_changes', { job_id: 'string', previous_job_id: 'string' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.diagnostic_indices', { job_id: 'string', previous_job_id: 'string', change: 'string', severity: 'string' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.source_diagnostic_indices', { job_id: 'string', previous_job_id: 'string', change: 'string', severity: 'string', source_path: 'string' }, 'string', LESELANG_TASK_READ_CAPABILITY),
  operation('studio.task.diagnostic_sources', { job_id: 'string', previous_job_id: 'string', offset: 'integer' }, 'string', LESELANG_TASK_READ_CAPABILITY),
]);
// This surface belongs to a local preview session. It has no World target
// or completed build plan, and cannot acquire the host's execution port.
export const LESELANG_PREVIEW_TASK_OPERATIONS = Object.freeze([
  ...LESELANG_TASK_OPERATIONS.filter(({ name }) => ['studio.task.current', 'studio.task.summary', 'studio.task.logs'].includes(name)),
  operation('studio.task.preview_result', { job_id: 'string', index: 'integer' }, 'string', LESELANG_TASK_READ_CAPABILITY),
]);
export const leselangError = (code, message, status = 400, payload = {}) => createError(status, message, payload, code);
const invalid = () => { throw leselangError('leselang_request_invalid', 'Invalid Leselang control request.'); };
const encoder = new TextEncoder();
export function captureLeselangRecord(value, required, optional = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) invalid();
  const descriptors = Object.getOwnPropertyDescriptors(value), keys = Reflect.ownKeys(descriptors);
  if (required.some(key => !Object.hasOwn(descriptors, key))
    || keys.some(key => typeof key !== 'string' || ![...required, ...optional].includes(key))) invalid();
  const result = {};
  for (const key of keys) {
    const descriptor = descriptors[key];
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) invalid();
    Object.defineProperty(result, key, { value: descriptor.value, enumerable: true });
  }
  return result;
}
export function leselangText(value, maximum = 4096, { nonempty = false } = {}) {
  if (typeof value !== 'string' || value.length > maximum || value.includes('\0')
    || nonempty && !value.trim() || /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value)
    || encoder.encode(value).length > maximum) invalid();
  return value;
}
export function captureLeselangArguments(input) {
  const supplied = captureLeselangRecord(input, [], Object.keys(Object.getOwnPropertyDescriptors(input || {})));
  if (Object.keys(supplied).length > LESELANG_LIMITS.arguments) invalid();
  const arguments_ = Object.create(null); let bytes = 0;
  for (const [name, input] of Object.entries(supplied)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(name) || name.startsWith('_lese_')
      || ['fn', 'true', 'false', 'none', 'body', '__proto__', 'prototype', 'constructor'].includes(name)) invalid();
    arguments_[name] = leselangText(input, LESELANG_LIMITS.argumentBytes);
    if ((bytes += encoder.encode(arguments_[name]).length) > LESELANG_LIMITS.argumentTotalBytes) invalid();
  }
  return Object.freeze(arguments_);
}
export function captureLeselangCatalog(value = {}) {
  const data = captureLeselangRecord(value, [], ['scope']);
  if (!Object.hasOwn(data, 'scope')) return Object.freeze({});
  if (data.scope !== LESELANG_TASK_SCOPE && !isLeselangWorldReadScope(data.scope)) invalid();
  return Object.freeze({ scope: data.scope });
}
export function captureLeselangRun(value) {
  const scope = value && typeof value === 'object' ? Object.getOwnPropertyDescriptor(value, 'scope') : undefined;
  const scopedRead = isLeselangWorldReadScope(scope?.value);
  if (scope && !scopedRead) {
    const data = captureLeselangRecord(value, ['scope', 'source', 'arguments', 'expectedJobId']);
    if (data.scope !== LESELANG_TASK_SCOPE || data.expectedJobId !== null && (typeof data.expectedJobId !== 'string'
      || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(data.expectedJobId))) invalid();
    return Object.freeze({ scope: LESELANG_TASK_SCOPE, source: leselangText(data.source, LESELANG_LIMITS.sourceBytes, { nonempty: true }),
      arguments: captureLeselangArguments(data.arguments), expectedJobId: data.expectedJobId });
  }
  const fields = ['source', 'arguments', 'expectedWorldId', 'expectedRevision'];
  const data = scopedRead ? captureLeselangRecord(value, [...fields, 'scope']) : captureLeselangRecord(value, fields, ['allowProposals']);
  if (scopedRead && data.scope !== scope.value) invalid();
  const source = leselangText(data.source, LESELANG_LIMITS.sourceBytes, { nonempty: true });
  const expectedWorldId = leselangText(data.expectedWorldId, 200, { nonempty: true });
  if (typeof data.expectedRevision !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(data.expectedRevision)) invalid();
  if (Object.hasOwn(data, 'allowProposals') && typeof data.allowProposals !== 'boolean') invalid();
  return Object.freeze({ source, arguments: captureLeselangArguments(data.arguments), expectedWorldId,
    expectedRevision: data.expectedRevision, ...(scopedRead ? { scope: data.scope } : { allowProposals: data.allowProposals === true }) });
}
export function captureLeselangApply(value) {
  const data = captureLeselangRecord(value, ['proposalId']);
  if (typeof data.proposalId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(data.proposalId)) invalid();
  return Object.freeze({ proposalId: data.proposalId });
}
export function leselangObject(snapshot, id) {
  leselangText(id);
  const object = snapshot.objects.find(item => item.id === id);
  if (!object) throw leselangError('leselang_object_missing', 'The saved object is unavailable.', 404);
  return object;
}
export function leselangPage(items, offset, encode = item => item) {
  if (typeof offset !== 'bigint' || offset < 0n || offset > 18446744073709551615n) invalid();
  if (offset >= BigInt(items.length)) return [];
  const result = []; let bytes = 0;
  const end = Math.min(items.length, Number(offset) + LESELANG_LIMITS.page);
  for (let index = Number(offset); index < end; index++) {
    const value = encode(items[index], index);
    leselangText(value);
    const length = encoder.encode(value).length;
    if (bytes + length > LESELANG_LIMITS.scalarBytes) break;
    bytes += length; result.push(value);
  }
  return result;
}
const clip = (value, maximum) => [...String(value ?? '')].slice(0, maximum).join('');
export function leselangWorldSummary(snapshot) {
  return JSON.stringify({ id: snapshot.worldId, revision: snapshot.revision, name: clip(snapshot.world?.name, 160),
    objectCount: snapshot.objects.length, resourceCount: snapshot.resources?.length || 0,
    diagnosticCount: snapshot.diagnostics?.length || 0 });
}
export function leselangObjectSummary(snapshot, id) {
  const object = leselangObject(snapshot, id);
  return leselangText(JSON.stringify({ id: object.id, name: clip(object.name, 160), typeRef: clip(object.typeRef, 200),
    revision: object.revision, sourcePath: clip(object.documentRefs[0]?.sourcePath, 512),
    sourceRevision: object.documentRefs[0]?.sourceRevision, propertyCount: Object.keys(object.properties).length }));
}

// Unlike presentation labels in World summaries, author content, names and
// domain metadata are never shortened to make a scalar operation succeed.
export function leselangJson(value) {
  const encoded = JSON.stringify(value);
  try { return leselangText(encoded, LESELANG_LIMITS.scalarBytes); }
  catch { throw leselangError('leselang_scalar_limit', 'This result exceeds the 4096-byte operation budget; request a smaller directory entry.', 413); }
}
export function leselangCreationSummary(catalog) {
  const { instances, ...scene } = catalog.scene;
  return leselangJson({ worldId: catalog.worldId, baseRevision: catalog.baseRevision,
    documentRoot: catalog.documentRoot, documentTypes: catalog.documentTypes, scene,
    instanceCount: instances.length, sourceCount: catalog.sources.length });
}
