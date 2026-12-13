// Identity-allocated first-physics drafts. Rust owns format validation; these
// pure plans own neither scene lookup, files, simulation nor rendering.
import { inspectScenePhysics2D } from './scene-physics2d-core.mjs';
import { SCENE_PHYSICS2D_MAX_BYTES } from './scene-physics2d.mjs';
import { minimumScenePhysics2DVersion, physics2DOptionalFields } from './scene-physics2d-authoring.mjs';
const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const invalid = () => { throw new TypeError('Expected exact physics2d creation data.'); };
function record(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))
    || Object.getOwnPropertyDescriptor(Object.prototype, 'toJSON') || Object.getOwnPropertyDescriptor(Array.prototype, 'toJSON')) invalid();
  const keys = Reflect.ownKeys(value); if (keys.length !== fields.length || keys.some(key => typeof key !== 'string' || !fields.includes(key))) invalid();
  return Object.fromEntries(fields.map(key => { const d = Object.getOwnPropertyDescriptor(value, key); if (!d?.enumerable || !Object.hasOwn(d, 'value')) invalid(); return [key, d.value]; }));
}
function array(value, minimum, maximum) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) invalid();
  const length = Object.getOwnPropertyDescriptor(value, 'length')?.value;
  if (!Number.isSafeInteger(length) || length < minimum || length > maximum || Reflect.ownKeys(value).length !== length + 1) invalid();
  return Array.from({ length }, (_, index) => { const d = Object.getOwnPropertyDescriptor(value, String(index));
    if (!d?.enumerable || !Object.hasOwn(d, 'value')) invalid(); return d.value; });
}
function vector(value) {
  return array(value, 2, 2).map(number => { if (typeof number !== 'number' || !Number.isFinite(number)) invalid(); return number; });
}
const bodyKeys = ['bodyId', 'instanceId', 'kind', 'shape', 'offset', 'layer', 'mask'];
function captureBody(input) {
  const raw = record(input, [...bodyKeys, ...physics2DOptionalFields(input)]);
  const options = {};
  if (Object.hasOwn(raw, 'collisionResponse')) {
    if (raw.kind !== 'character' || !['stop', 'slide'].includes(raw.collisionResponse)) invalid();
    if (raw.collisionResponse === 'slide') options.collisionResponse = 'slide';
  }
  if (Object.hasOwn(raw, 'characterMotion')) {
    options.characterMotion = record(raw.characterMotion, ['kind', 'gravity', 'jumpSpeed', 'maxFallSpeed']);
  }
  if (Object.hasOwn(raw, 'oneWay')) options.oneWay = record(raw.oneWay, ['margin']);
  if (Object.hasOwn(raw, 'platformMotion')) {
    const kind = raw.platformMotion && Object.getOwnPropertyDescriptor(raw.platformMotion, 'kind')?.value;
    if (!['horizontal', 'vertical'].includes(kind)) invalid();
    options.platformMotion = record(raw.platformMotion, ['kind', kind === 'vertical' ? 'offsetY' : 'offsetX', 'speed']);
  }
  if (['bodyId', 'instanceId', 'kind'].some(key => typeof raw[key] !== 'string')
    || typeof raw.layer !== 'number' || typeof raw.mask !== 'number') invalid();
  // Capture the discriminator before choosing exact shape fields; no getter
  // or author serializer is invoked before native rule validation.
  const discriminator = raw.shape && Object.getOwnPropertyDescriptor(raw.shape, 'kind');
  if (!discriminator?.enumerable || !Object.hasOwn(discriminator, 'value')) invalid();
  const fields = discriminator.value === 'box' ? ['kind', 'size'] : discriminator.value === 'circle' ? ['kind', 'radius'] : [];
  if (!fields.length) invalid();
  const shape = record(raw.shape, fields);
  if (shape.kind === 'box') shape.size = vector(shape.size);
  else if (typeof shape.radius !== 'number' || !Number.isFinite(shape.radius)) invalid();
  return { id: raw.bodyId, instanceId: raw.instanceId, kind: raw.kind, shape, offset: vector(raw.offset), layer: raw.layer, mask: raw.mask,
    ...options };
}
function result(action) {
  try {
    const { sceneObjectId, bodies } = action();
    if (typeof sceneObjectId !== 'string') invalid();
    const { document } = inspectScenePhysics2D({ format: 'viento-scene-physics2d',
      schemaVersion: minimumScenePhysics2DVersion(bodies), sceneObjectId, bodies });
    // The saved source has the same 64 KiB ceiling as the inspected value.
    // Keep whole bodies even when indentation alone would exceed it.
    const encoder = new TextEncoder();
    for (const indent of [2, 1, 0]) {
      const content = JSON.stringify(document, null, indent) + (indent ? '\n' : '');
      if (encoder.encode(content).length <= SCENE_PHYSICS2D_MAX_BYTES) {
        return freeze({ ok: true, content, diagnostics: [] });
      }
    }
    invalid();
  } catch (error) {
    return freeze({ ok: false, content: null, diagnostics: [{ severity: 'error', code: error?.errorCode === 'studio_core_unavailable' ? error.errorCode : 'build_physics_invalid',
      message: 'Expected allocated scene/body/instance identities and complete bounded physics settings.', propertyPath: '' }] });
  }
}
export function createScenePhysics2DCreationBodiesDraft(input) {
  return result(() => { const raw = record(input, ['sceneObjectId', 'bodies']);
    return { sceneObjectId: raw.sceneObjectId, bodies: array(raw.bodies, 1, 128).map(captureBody) }; });
}
// Keep the existing single-body entry point as a strict convenience wrapper.
export function createScenePhysics2DCreationDraft(input) {
  return result(() => {
    const { sceneObjectId, ...body } = record(input, ['sceneObjectId', ...bodyKeys, ...physics2DOptionalFields(input)]);
    return { sceneObjectId, bodies: [captureBody(body)] };
  });
}
