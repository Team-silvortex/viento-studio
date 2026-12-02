// Saved named animation choices for a first behavior. Rust owns animation
// validation; this layer captures identities and edits one local String token.
import { captureSceneAnimationDirectory } from './scene-animation-directory.mjs';
import { inspectSceneAnimation } from './scene-animation-core.mjs';
import { captureSceneBehaviorCreateOrigin, listSceneBehaviorCreateStringParameters } from './scene-behavior-create-references.mjs';
import { parseJsonSource, locateJsonSource } from './json-source.mjs';

const catalogs = new WeakMap();
const sceneKeys = ['objectId', 'sourcePath', 'sourceRevision'];
const fail = (code = 'scene_behavior_create_animation_invalid') => { throw Object.assign(new TypeError('Invalid first-behavior animation origin, directory or String selection.'), { errorCode: code }); };
const full = (pattern, value) => typeof value === 'string' && pattern.exec(value)?.[0] === value;
const uuid = value => full(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/, value);
const revision = value => full(/^sha256:[a-f0-9]{64}$/, value);
const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const same = (left, right) => left.worldId === right.worldId && left.baseRevision === right.baseRevision
  && ['objectId', 'objectRevision', 'sourcePath', 'sourceRevision'].every(key => left.scene[key] === right.scene[key]);
function record(input, keys) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || ![Object.prototype, null].includes(Object.getPrototypeOf(input))) fail();
  const descriptors = Object.getOwnPropertyDescriptors(input), names = Reflect.ownKeys(descriptors);
  if (names.length !== keys.length || names.some(key => typeof key !== 'string' || !keys.includes(key))
    || keys.some(key => !descriptors[key]?.enumerable || !Object.hasOwn(descriptors[key], 'value'))) fail();
  return Object.fromEntries(keys.map(key => [key, descriptors[key].value]));
}

// A source-neutral read projection for author tools and Lese. It never invents
// a behavior source and grants neither first-creation nor playback authority.
export function captureSceneAnimationClipDirectory(raw, sceneObjectId) {
  let directory, clips;
  try {
    if (!uuid(sceneObjectId)) fail();
    directory = captureSceneAnimationDirectory(raw, sceneObjectId);
    if (!full(/^world:[a-f0-9]{64}$/, directory.worldId) || !revision(directory.revision)
      || !uuid(directory.scene.objectId) || !revision(directory.scene.sourceRevision)
      || directory.manifest && (!uuid(directory.manifest.objectId) || !revision(directory.manifest.sourceRevision))) fail();
    const model = directory.manifest ? inspectSceneAnimation(parseJsonSource(directory.manifest.content).value).document : null;
    // Legacy schema1/2 and an explicitly empty named list stay valid saved
    // declarations. No default clip, upgrade or inferred identity is supplied.
    clips = (model?.clips || []).map(clip => ({ clipId: clip.id, name: clip.name,
      startSeconds: clip.startSeconds, endSeconds: clip.endSeconds, loop: clip.loop }));
  } catch { fail(); }
  return freeze({ status: directory.status, worldId: directory.worldId, revision: directory.revision, scene: directory.scene,
    manifest: directory.manifest ? Object.fromEntries(sceneKeys.map(key => [key, directory.manifest[key]])) : null, clips });
}
export function captureSceneBehaviorCreateAnimation(inputOrigin, raw) {
  let origin, directory;
  try { origin = captureSceneBehaviorCreateOrigin(inputOrigin); directory = captureSceneAnimationClipDirectory(raw, origin.scene.objectId); }
  catch { fail(); }
  if (directory.worldId !== origin.worldId || directory.revision !== origin.baseRevision
    || sceneKeys.some(key => directory.scene[key] !== origin.scene[key])) fail('scene_behavior_create_animation_origin_changed');
  catalogs.set(directory, origin);
  return directory;
}
export function isSceneBehaviorCreateAnimation(value) { return Boolean(value && typeof value === 'object' && catalogs.has(value)); }
export function sceneBehaviorCreateAnimationMatchOrigin(catalog, inputOrigin) {
  if (!isSceneBehaviorCreateAnimation(catalog)) return false;
  try { return same(catalogs.get(catalog), captureSceneBehaviorCreateOrigin(inputOrigin)); } catch { return false; }
}
export function proposeSceneBehaviorCreateAnimation(input) {
  const { content, catalog, origin, parameter, clipId } = record(input, ['content', 'catalog', 'origin', 'parameter', 'clipId']);
  if (!sceneBehaviorCreateAnimationMatchOrigin(catalog, origin) || !uuid(clipId)
    || !catalog.clips.some(clip => clip.clipId === clipId) || typeof parameter !== 'string') fail();
  const existing = listSceneBehaviorCreateStringParameters(content).find(row => row.name === parameter);
  if (!existing) fail();
  if (existing.value === clipId) return freeze({ content, changed: false });
  const source = parseJsonSource(content), location = locateJsonSource(source, '/' + parameter.replaceAll('~', '~0').replaceAll('/', '~1'));
  if (!location?.exact || location.encoding !== 'utf-16') fail();
  const next = content.slice(0, location.start) + JSON.stringify(clipId) + content.slice(location.end);
  listSceneBehaviorCreateStringParameters(next);
  return freeze({ content: next, changed: true });
}
