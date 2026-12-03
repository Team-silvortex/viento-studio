import { createScenePreviewImageResources as createResources, isScenePreviewImageResources } from '../../engine/scene-preview-image-resources.mjs';

const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const fail = () => { throw Object.assign(new TypeError('The scene preview image source is invalid.'), { errorCode: 'scene_preview_images_invalid' }); };
function field(value, key, optional = false) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail();
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  if (!descriptor && optional) return undefined;
  if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) fail();
  return descriptor.value;
}
export function modelProvenance(model) {
  const scene = field(model, 'scene');
  const revisions = [field(model, 'draft', true), scene, field(model, 'sceneEditing', true), field(model, 'composition', true)]
    .filter(value => value !== undefined && value !== null).map(value => field(value, 'sourceRevision', true)).filter(value => value !== undefined);
  if (revisions.some(value => !revision(value)) || new Set(revisions).size > 1) fail();
  return Object.freeze({ previewId: field(model, 'previewId'), snapshotId: field(model, 'snapshotId'),
    sceneId: field(scene, 'objectId'), sourceRevision: revisions[0] ?? null });
}
function disposeCanvas(image) {
  // Both assignments are attempted even if a broken host drawable throws.
  try { image.width = 0; } finally { image.height = 0; }
}
export function createScenePreviewImageResources(model, images) {
  return createResources(images, { provenance: modelProvenance(model), disposeImage: disposeCanvas });
}
function capture(lease) {
  let released = false;
  const images = lease.getImages();
  return Object.freeze({ images,
    release() { if (released) return false; released = true; images.clear(); return lease.release(); },
    describe: () => lease.describe(),
  });
}

// A verified resource lease shares immutable decoded pixels. Legacy direct
// callers keep independent copies through this one browser-only adapter.
export function retainScenePreviewImages({ model, images = new Map(), imageResources } = {},
  { createCanvas = () => globalThis.document.createElement('canvas') } = {}) {
  if (imageResources !== undefined) {
    if (!isScenePreviewImageResources(imageResources)) fail();
    return capture(imageResources.retain(modelProvenance(model)));
  }
  let iterator;
  try { iterator = Map.prototype.entries.call(images); } catch { fail(); }
  const copies = new Map(); let released = false;
  try {
    let count = 0;
    for (const [id, image] of iterator) {
      if (++count > 128) fail();
      let cloned;
      try {
        cloned = createCanvas(); cloned.width = image.width; cloned.height = image.height;
        cloned.getContext('2d').drawImage(image, 0, 0); copies.set(id, cloned);
      } catch {
        if (cloned) { try { disposeCanvas(cloned); } catch { /* A broken image stays a placeholder. */ } }
      }
    }
  } catch (error) {
    for (const image of new Set(copies.values())) { try { disposeCanvas(image); } catch { /* Finish cleanup. */ } }
    copies.clear(); throw error;
  }
  return Object.freeze({ images: copies,
    release() {
      if (released) return false; released = true;
      const values = new Set(copies.values()); copies.clear();
      for (const image of values) { try { disposeCanvas(image); } catch { /* Finish cleanup. */ } }
      return true;
    },
    describe: () => Object.freeze({ kind: 'viento-scene-preview-image-copies', active: !released, released, imageCount: copies.size }),
  });
}
