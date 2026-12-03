import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createScenePreviewImageResources, isScenePreviewImageResources } from '../../engine/scene-preview-image-resources.mjs';

const provenance = () => ({ previewId: '11111111-1111-4111-8111-111111111111', snapshotId: `sha256:${'a'.repeat(64)}`,
  sceneId: '22222222-2222-4222-8222-222222222222', sourceRevision: `sha256:${'b'.repeat(64)}` });
const code = suffix => ({ errorCode: `scene_preview_images_${suffix}` });
function fixture(entries = [['first', {}], ['second', {}]]) {
  const disposed = [], images = new Map(entries), origin = provenance();
  const root = createScenePreviewImageResources(images, { provenance: origin, disposeImage: image => disposed.push(image) });
  return { root, disposed, images, origin };
}

test('root and retained image owners have independent lifetime and share opaque drawables', () => {
  const f = fixture(), child = f.root.retain(f.origin), images = child.getImages();
  assert.equal(images.get('first'), f.images.get('first'));
  assert.equal(child.describe().references, 2); assert.equal(f.root.release(), true); assert.equal(f.root.release(), false);
  assert.deepEqual(f.disposed, []); assert.equal(child.describe().references, 1);
  assert.throws(() => f.root.getImages(), code('released'));
  assert.throws(() => f.root.retain(f.origin), code('released'));
  const grandchild = child.retain(f.origin); child.release(); assert.deepEqual(f.disposed, []);
  assert.equal(grandchild.getImages().get('second'), f.images.get('second'));
  assert.equal(grandchild.release(), true); assert.deepEqual(f.disposed, [...f.images.values()]);
  assert.equal(grandchild.describe().disposed, true); assert.equal(grandchild.describe().references, 0);
  assert.equal(grandchild.describe().imageCount, 0); assert.equal(grandchild.release(), false);
});

test('returned maps and the original map cannot mutate ownership membership', () => {
  const f = fixture(), first = f.images.get('first'), read = f.root.getImages();
  read.set('third', {}); read.delete('first'); f.images.clear();
  assert.deepEqual([...f.root.getImages().keys()], ['first', 'second']);
  assert.equal(f.root.getImages().get('first'), first); f.root.release();
  assert.equal(f.disposed.length, 2); assert.equal(f.disposed[0], first);
});

test('duplicate resource IDs sharing one opaque image dispose that image once', () => {
  const image = {}, f = fixture([['one', image], ['two', image]]), child = f.root.retain(f.origin);
  assert.equal(f.root.describe().imageCount, 2); assert.equal(f.root.describe().distinctImageCount, 1);
  f.root.release(); child.release(); assert.deepEqual(f.disposed, [image]);
});

test('separate snapshot pools never reuse or release each other images', () => {
  const one = fixture(), two = fixture(), kept = two.root.getImages().get('first');
  one.root.release(); assert.equal(two.disposed.length, 0); assert.equal(two.root.getImages().get('first'), kept); two.root.release();
});

test('an active drawable cannot have two independent pool owners', () => {
  const image = {}, f = fixture([['one', image]]), unused = {};
  assert.throws(() => createScenePreviewImageResources(new Map([['unused', unused], ['duplicate', image]]),
    { provenance: provenance(), disposeImage() {} }), code('owned'));
  // A failed claim does not reserve any of its otherwise unowned drawables.
  const other = fixture([['unused', unused]]); other.root.release(); f.root.release();
  const fresh = fixture([['reclaimed', image]]); fresh.root.release(); assert.deepEqual(fresh.disposed, [image]);
});

test('release retires the whole pool before reentrant cleanup and survives throwing disposers', () => {
  const one = {}, two = {}, rows = [], origin = provenance(); let root, child;
  root = createScenePreviewImageResources(new Map([['one', one], ['two', two], ['one-again', one]]), { provenance: origin,
    disposeImage(image) {
      rows.push(image); assert.equal(root.describe().disposed, true); assert.equal(root.describe().imageCount, 0);
      assert.equal(child.release(), false); assert.throws(() => child.retain(origin), code('released'));
      assert.throws(() => createScenePreviewImageResources(new Map([['same', image]]), { provenance: origin, disposeImage() {} }), code('owned'));
      if (image === one) throw new Error('Host disposal failed');
    } });
  child = root.retain(origin); root.release(); assert.equal(child.release(), true);
  assert.deepEqual(rows, [one, two]); assert.equal(root.describe().disposalFailures, 1);
  const later = createScenePreviewImageResources(new Map([['one', one], ['two', two]]), { provenance: origin, disposeImage() {} }); later.release();
});

test('provenance is detached, frozen and compared across every field', () => {
  const f = fixture(), expected = provenance(), before = f.root.describe().provenance;
  f.origin.snapshotId = 'mutated'; assert.equal(before.snapshotId, expected.snapshotId); assert.ok(Object.isFrozen(before));
  assert.ok(Object.isFrozen(f.root.describe())); assert.throws(() => { before.sceneId = 'other'; }, TypeError);
  for (const [key, value] of [['previewId', '33333333-3333-4333-8333-333333333333'], ['snapshotId', 'other'],
    ['sceneId', '33333333-3333-4333-8333-333333333333'], ['sourceRevision', null]]) {
    assert.throws(() => f.root.retain({ ...expected, [key]: value }), code('mismatch')); assert.equal(f.root.describe().references, 1);
  }
  f.root.release();
});

test('provenance permits an explicit absent source revision without inventing a revision', () => {
  const origin = { ...provenance(), snapshotId: 'sha256:frozen', sourceRevision: null };
  const root = createScenePreviewImageResources(new Map(), { provenance: origin, disposeImage() {} });
  const child = root.retain({ ...origin }); root.release(); child.release(); assert.equal(root.describe().references, 0);
});

test('invalid provenance accessors, serializers, symbols and malformed fields are rejected without invoking code', () => {
  let calls = 0;
  for (const mutate of [value => Object.defineProperty(value, 'previewId', { enumerable: true, get() { calls++; return 'ignored'; } }),
    value => { value.toJSON = () => { calls++; return {}; }; }, value => { value[Symbol('extra')] = 1; }, value => { delete value.sourceRevision; },
    value => { value.sceneId = 'not-a-uuid'; }, value => { value.sourceRevision = 'sha256:invalid'; },
    value => { value.snapshotId = ''; }, value => { value.snapshotId = 'x'.repeat(257); }, value => { value.snapshotId = '\ud800'; }]) {
    const origin = provenance(); mutate(origin);
    assert.throws(() => createScenePreviewImageResources(new Map(), { provenance: origin, disposeImage() {} }), code('invalid'));
  }
  assert.equal(calls, 0);
});

test('maps use intrinsic iteration, accept another realm and never invoke caller iterators', () => {
  const images = vm.runInNewContext('new Map([["one", {}]])'); let calls = 0;
  images[Symbol.iterator] = () => { calls++; throw Error('must not call'); };
  Object.defineProperty(images, 'entries', { get() { calls++; throw Error('must not call'); } });
  const root = createScenePreviewImageResources(images, { provenance: provenance(), disposeImage() {} });
  assert.equal(root.getImages().size, 1); assert.equal(calls, 0); root.release();
});

test('entry and reference budgets are bounded without invalidating an active owner', () => {
  assert.throws(() => fixture(Array.from({ length: 129 }, (_, index) => [`image-${index}`, {}])), code('invalid'));
  const f = fixture(), children = Array.from({ length: 255 }, () => f.root.retain(f.origin));
  assert.equal(f.root.describe().references, 256); assert.throws(() => f.root.retain(f.origin), code('limit'));
  f.root.release(); children.forEach(value => value.release()); assert.equal(f.disposed.length, 2);
});

test('invalid maps, primitive drawables and overlong IDs do not acquire ownership', () => {
  for (const images of [[], {}, new Map([['one', null]]), new Map([['one', 1]]), new Map([['one', () => {}]]),
    new Map([['', {}]]), new Map([['x'.repeat(257), {}]])]) {
    assert.throws(() => createScenePreviewImageResources(images, { provenance: provenance(), disposeImage() {} }), code('invalid'));
  }
  assert.throws(() => createScenePreviewImageResources(new Map(), { provenance: provenance(), disposeImage: null }), code('invalid'));
});

test('drawable fields remain opaque and metadata has no drawable references', () => {
  let calls = 0; const image = {};
  Object.defineProperty(image, 'width', { get() { calls++; throw Error('opaque'); } });
  const f = fixture([['image', image]]), describe = f.root.describe();
  assert.deepEqual(Object.keys(describe).sort(), ['active', 'disposalFailures', 'disposed', 'distinctImageCount', 'imageCount', 'kind', 'provenance', 'references', 'released']);
  assert.equal(calls, 0); f.root.release(); assert.equal(calls, 0);
});

test('only original lease objects carry ownership authority', () => {
  const f = fixture(); assert.equal(isScenePreviewImageResources(f.root), true);
  assert.equal(isScenePreviewImageResources({ ...f.root }), false); assert.equal(isScenePreviewImageResources(new Proxy(f.root, {})), false);
  assert.equal(isScenePreviewImageResources(null), false); f.root.release(); assert.equal(isScenePreviewImageResources(f.root), true);
});
