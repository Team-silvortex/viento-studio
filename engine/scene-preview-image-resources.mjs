// Ownership of one decoded scene-preview image set. Drawables stay opaque:
// host adapters supply disposal, and views receive independent shallow Maps.
const MAX_IMAGES = 128;
const MAX_REFERENCES = 256;
const provenanceKeys = ['previewId', 'snapshotId', 'sceneId', 'sourceRevision'];
const leases = new WeakSet();
// Active ownership only: no source, pixels, completed pool or cache is retained.
const ownedImages = new WeakSet();
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const text = value => typeof value === 'string' && value.length > 0 && value.length <= 256
  && !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value);
const fail = (code = 'invalid') => { throw Object.assign(new TypeError('The scene preview image owner is invalid.'), { errorCode: `scene_preview_images_${code}` }); };
function captureProvenance(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(input))) fail();
  const keys = Reflect.ownKeys(input), output = {};
  if (keys.length !== provenanceKeys.length || keys.some(key => !provenanceKeys.includes(key))) fail();
  for (const key of provenanceKeys) {
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) fail();
    output[key] = descriptor.value;
  }
  if (!uuid(output.previewId) || !uuid(output.sceneId) || !text(output.snapshotId)
    || output.sourceRevision !== null && !revision(output.sourceRevision)) fail();
  return Object.freeze(output);
}
function captureImages(input) {
  let iterator;
  try { iterator = Map.prototype.entries.call(input); } catch { fail(); }
  const images = new Map();
  for (const [id, image] of iterator) {
    if (images.size >= MAX_IMAGES || !text(id) || !image || typeof image !== 'object') fail();
    images.set(id, image);
  }
  return images;
}

export function isScenePreviewImageResources(value) { return leases.has(value); }

export function createScenePreviewImageResources(images, { provenance, disposeImage } = {}) {
  const origin = captureProvenance(provenance), entries = captureImages(images);
  if (typeof disposeImage !== 'function') fail();
  const distinctImages = new Set(entries.values());
  if ([...distinctImages].some(image => ownedImages.has(image))) fail('owned');
  const distinctImageCount = distinctImages.size;
  for (const image of distinctImages) ownedImages.add(image);
  distinctImages.clear();
  let references = 0, disposed = false, disposalFailures = 0;
  function createLease() {
    if (disposed) fail('released');
    if (references >= MAX_REFERENCES) fail('limit');
    let released = false;
    references++;
    const check = () => { if (released || disposed) fail('released'); };
    const lease = Object.freeze({
      retain(expectedProvenance) {
        check(); const expected = captureProvenance(expectedProvenance);
        if (provenanceKeys.some(key => expected[key] !== origin[key])) fail('mismatch');
        return createLease();
      },
      getImages() { check(); return new Map(entries); },
      release() {
        if (released) return false;
        released = true; references--;
        if (references === 0) {
          // Retire the complete pool before invoking arbitrary host cleanup.
          // A throwing or re-entrant disposer cannot revive this generation.
          disposed = true;
          const values = new Set(entries.values()); entries.clear();
          for (const image of values) {
            try { disposeImage(image); } catch { disposalFailures++; }
            finally { ownedImages.delete(image); }
          }
        }
        return true;
      },
      describe() { return Object.freeze({ kind: 'viento-scene-preview-image-resources', active: !released && !disposed,
        released, disposed, references, disposalFailures, imageCount: entries.size, distinctImageCount: disposed ? 0 : distinctImageCount, provenance: origin }); },
    });
    leases.add(lease); return lease;
  }
  return createLease();
}
