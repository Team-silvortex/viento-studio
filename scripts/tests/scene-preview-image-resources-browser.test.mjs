import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createScenePreviewImageResources, retainScenePreviewImages, modelProvenance } from '../../web/modules/scene-preview-image-resources.js';
const revision = `sha256:${'b'.repeat(64)}`;
const model = () => ({ previewId: '11111111-1111-4111-8111-111111111111', snapshotId: 'sha256:frozen',
  scene: { objectId: '22222222-2222-4222-8222-222222222222', sourceRevision: revision } });
const code = suffix => ({ errorCode: `scene_preview_images_${suffix}` });
function document() {
  const copies = [], draws = [];
  const createCanvas = () => { const value = { width: 0, height: 0, getContext: () => ({ drawImage: image => { if (image.broken) throw Error('Cannot draw'); draws.push(image); } }) }; copies.push(value); return value; };
  return { copies, draws, createCanvas };
}

test('verified port handoff shares pixels and releases only the last image owner', () => {
  const source = model(), image = { width: 4096, height: 4096 }, originals = new Map([['image', image]]), doc = document();
  const root = createScenePreviewImageResources(source, originals);
  const handoff = root.retain(modelProvenance(source)), capture = retainScenePreviewImages({ model: source, imageResources: handoff }, doc);
  assert.equal(doc.copies.length, 0); assert.equal(capture.images.get('image'), image); assert.notEqual(capture.images, originals);
  root.release(); handoff.release(); assert.equal(image.width, 4096); assert.equal(capture.describe().references, 1);
  assert.equal(capture.release(), true); assert.equal(image.width, 0); assert.equal(image.height, 0); assert.equal(capture.images.size, 0);
  assert.equal(capture.release(), false); assert.equal(capture.describe().disposed, true);
});

test('one consumer cannot change another consumer map membership', () => {
  const source = model(), first = { width: 64, height: 64 }, root = createScenePreviewImageResources(source, new Map([['first', first]]));
  const one = retainScenePreviewImages({ model: source, imageResources: root }), two = retainScenePreviewImages({ model: source, imageResources: root });
  one.images.clear(); assert.equal(two.images.get('first'), first); assert.equal(root.getImages().get('first'), first);
  one.release(); two.release(); assert.equal(first.width, 64); root.release(); assert.equal(first.width, 0);
});

test('a mismatched or released provided port never falls back to canvas cloning', () => {
  const source = model(), image = { width: 10, height: 20 }, images = new Map([['image', image]]), root = createScenePreviewImageResources(source, images), doc = document();
  const different = { ...source, snapshotId: 'other-snapshot' };
  assert.throws(() => retainScenePreviewImages({ model: different, images, imageResources: root }, doc), code('mismatch'));
  assert.equal(root.describe().references, 1); root.release();
  assert.throws(() => retainScenePreviewImages({ model: source, images, imageResources: root }, doc), code('released'));
  for (const port of [null, {}, { retain() { assert.fail('Untrusted lease must not execute'); } }]) {
    assert.throws(() => retainScenePreviewImages({ model: source, images, imageResources: port }, doc), code('invalid'));
  }
  assert.equal(doc.copies.length, 0);
});

test('legacy direct callers keep independent canvas copies through explicit browser ports', () => {
  const image = { width: 80, height: 64 }, images = new Map([['image', image]]), doc = document();
  const capture = retainScenePreviewImages({ images }, doc);
  const copy = capture.images.get('image'); assert.notEqual(copy, image); assert.equal(copy.width, 80); assert.equal(copy.height, 64);
  assert.deepEqual(doc.draws, [image]); assert.equal(capture.release(), true); assert.equal(copy.width, 0); assert.equal(copy.height, 0);
  assert.equal(image.width, 80); assert.equal(image.height, 64); assert.equal(capture.images.size, 0); assert.equal(capture.release(), false);
});

test('a bad legacy image stays a placeholder while its partially initialized copy is released', () => {
  const good = { width: 80, height: 64 }, bad = { width: 20, height: 20, broken: true }, doc = document();
  const capture = retainScenePreviewImages({ images: new Map([['bad', bad], ['good', good]]) }, doc);
  assert.deepEqual([...capture.images.keys()], ['good']); assert.equal(doc.copies[0].width, 0); assert.equal(doc.copies[0].height, 0);
  assert.equal(doc.copies[1].width, 80); capture.release(); assert.equal(doc.copies[1].width, 0);
});

test('legacy cleanup continues when an individual canvas disposal throws', () => {
  const first = { width: 1, height: 1 }, second = { width: 2, height: 2 }, doc = document();
  const capture = retainScenePreviewImages({ images: new Map([['first', first], ['second', second]]) }, doc);
  const copy = doc.copies[0]; Object.defineProperty(copy, 'width', { get: () => 1, set() { throw Error('Device failed'); } });
  assert.equal(capture.release(), true); assert.equal(copy.height, 0); assert.equal(doc.copies[1].width, 0); assert.equal(doc.copies[1].height, 0);
});

test('legacy maps use intrinsic cross-realm iteration and never caller iterators', () => {
  const images = vm.runInNewContext('new Map([["image", {width:10,height:20}]])'), doc = document(); let called = 0;
  images[Symbol.iterator] = () => { called++; throw Error('Must not call'); };
  const capture = retainScenePreviewImages({ images }, doc); assert.equal(called, 0); assert.equal(capture.images.size, 1); capture.release();
});

test('legacy map overflow releases earlier copies and never returns a partial owner', () => {
  const doc = document();
  assert.throws(() => retainScenePreviewImages({ images: new Map(Array.from({ length: 129 }, (_, index) => [`image-${index}`, { width: 1, height: 1 }])) }, doc), code('invalid'));
  assert.equal(doc.copies.length, 128); assert.ok(doc.copies.every(value => value.width === 0 && value.height === 0));
});

test('source provenance follows actual draft or saved revision and detects disagreement', () => {
  const value = model(); assert.deepEqual(modelProvenance(value), { previewId: value.previewId, snapshotId: value.snapshotId, sceneId: value.scene.objectId, sourceRevision: revision });
  delete value.scene.sourceRevision; assert.equal(modelProvenance(value).sourceRevision, null);
  value.draft = { sourceRevision: revision }; assert.equal(modelProvenance(value).sourceRevision, revision);
  value.sceneEditing = { sourceRevision: revision }; value.composition = { sourceRevision: `sha256:${'a'.repeat(64)}` };
  assert.throws(() => modelProvenance(value), code('invalid'));
});

test('provenance extraction reads only data descriptors without invoking model accessors', () => {
  let calls = 0;
  for (const alter of [value => Object.defineProperty(value, 'scene', { enumerable: true, get() { calls++; return {}; } }),
    value => Object.defineProperty(value.scene, 'sourceRevision', { enumerable: true, get() { calls++; return revision; } }),
    value => Object.defineProperty(value, 'previewId', { enumerable: true, get() { calls++; return 'ignored'; } }),
    value => { value.draft = { get sourceRevision() { calls++; return revision; } }; }]) {
    const value = model(); alter(value); assert.throws(() => modelProvenance(value), code('invalid'));
  }
  assert.equal(calls, 0);
});

test('provenance extraction handles data-only models from another realm', () => {
  const value = vm.runInNewContext(`(${JSON.stringify(model())})`), owner = createScenePreviewImageResources(value, new Map());
  const capture = retainScenePreviewImages({ model: value, imageResources: owner }); owner.release(); capture.release();
  assert.ok(Object.isFrozen(modelProvenance(value)));
});

test('canvas root disposal attempts both dimensions and all images after a host setter failure', () => {
  const value = model(), one = { height: 1 }, two = { width: 1, height: 1 };
  Object.defineProperty(one, 'width', { get: () => 1, set() { throw Error('Cannot release width'); } });
  const root = createScenePreviewImageResources(value, new Map([['one', one], ['two', two]]));
  root.release(); assert.equal(one.height, 0); assert.equal(two.width, 0); assert.equal(two.height, 0); assert.equal(root.describe().disposalFailures, 1);
});
