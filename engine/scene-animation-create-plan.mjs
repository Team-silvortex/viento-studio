// Ordered, identity-allocated starter tracks. Rust owns format validation. This
// authoring plan owns neither scene lookup, files, playback nor rendering.
import { inspectSceneAnimation } from './scene-animation-core.mjs';
const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const invalid = () => { throw new TypeError('Expected exact animation creation data.'); };
function record(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))
    || Object.getOwnPropertyDescriptor(Object.prototype, 'toJSON') || Object.getOwnPropertyDescriptor(Array.prototype, 'toJSON')) invalid();
  const keys = Reflect.ownKeys(value); if (keys.length !== fields.length || keys.some(key => typeof key !== 'string' || !fields.includes(key))) invalid();
  return Object.fromEntries(fields.map(key => { const d = Object.getOwnPropertyDescriptor(value, key); if (!d?.enumerable || !Object.hasOwn(d, 'value')) invalid(); return [key, d.value]; }));
}
function list(value, min, max, capture) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) invalid();
  const length = Object.getOwnPropertyDescriptor(value, 'length')?.value;
  if (!Number.isInteger(length) || length < min || length > max || Reflect.ownKeys(value).length !== length + 1) invalid();
  return Array.from({ length }, (_, index) => {
    const d = Object.getOwnPropertyDescriptor(value, String(index));
    if (!d?.enumerable || !Object.hasOwn(d, 'value')) invalid();
    return capture(d.value);
  });
}

const trackFields = ['trackId', 'instanceId', 'property', 'endValue'];
const identities = { offset2d: [0, 0], rotation2d: 0, scale2d: [1, 1], opacity: 1 };
const finite = value => { if (!Number.isFinite(value)) invalid(); return value; };

function linearTrack(raw, durationSeconds) {
  const { trackId: id, instanceId, property } = raw;
  if (![id, instanceId, property].every(value => typeof value === 'string') || !Object.hasOwn(identities, property)) invalid();
  const start = identities[property];
  const end = Array.isArray(start) ? list(raw.endValue, 2, 2, finite) : finite(raw.endValue);
  return { id, instanceId, property, interpolation: 'linear', keyframes: [
    { atSeconds: 0, value: start }, { atSeconds: durationSeconds, value: end },
  ] };
}

export function createSceneAnimationCreationDraft(input) {
  try {
    // Preserve the single-track call shape. Overlapping or extra fields are invalid.
    const multiple = Object.hasOwn(input, 'tracks');
    const raw = record(input, ['sceneObjectId', 'durationSeconds', 'loop', ...(multiple ? ['tracks'] : trackFields)]);
    const { sceneObjectId, durationSeconds, loop } = raw;
    if (typeof sceneObjectId !== 'string' || !Number.isFinite(durationSeconds) || typeof loop !== 'boolean') invalid();
    const tracks = multiple
      ? list(raw.tracks, 1, 32, track => linearTrack(record(track, trackFields), durationSeconds))
      : [linearTrack(raw, durationSeconds)];
    const { document } = inspectSceneAnimation({ format: 'viento-scene-animation', schemaVersion: 1,
      sceneObjectId, durationSeconds, loop, tracks });
    return freeze({ ok: true, content: JSON.stringify(document, null, 2) + '\n', diagnostics: [] });
  } catch (error) {
    return freeze({ ok: false, content: null, diagnostics: [{ severity: 'error', code: error?.errorCode === 'studio_core_unavailable' ? error.errorCode : 'build_animation_invalid',
      message: 'Expected allocated scene/track/instance identities and complete bounded visual animation settings.', propertyPath: '' }] });
  }
}
