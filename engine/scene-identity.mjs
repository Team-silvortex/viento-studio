// Scene occurrences use stable v2 instance IDs; legacy v1 occurrences retain
// their definition identity. Validation belongs to the scene model.
export const sceneActorIdentity = actor => actor?.instanceId ?? actor?.objectId;

// Wire names for checking a returned projection field. The historical build
// pointer for size is width. Source viewers can address both components.
export const SCENE_ACTOR_MAPPING = Object.freeze({
  position: null, size: 'width', 'size/0': 'width', 'size/1': 'height',
  color: 'color', speed: 'speed', controls: 'controls', imageResourceId: 'image',
});
export const SCENE_ACTOR_FIELDS = Object.freeze(Object.keys(SCENE_ACTOR_MAPPING));
export const SCENE_EDIT_FIELDS = Object.freeze(['speed', 'color', 'controls']);

// Text from a field, CLI option or VM call has the same spelling rules.
export function sceneEditValue(field, raw) {
  if (typeof raw !== 'string' || raw.length > 64) return undefined;
  if (field === 'color' && /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(raw)) return raw;
  if (field === 'controls' && (raw === 'arrows' || raw === 'none')) return raw;
  if (field !== 'speed' || !/^(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(raw)) return undefined;
  const value = Number(raw);
  if (value > 2000 || (value === 0 && /[1-9]/.test(raw.split(/[eE]/)[0]))) return undefined;
  return value;
}
