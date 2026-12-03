import test from 'node:test';
import assert from 'node:assert/strict';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { deferred } from './editor-harness.mjs';
import { createScenePreviewImageResources } from '../../web/modules/scene-preview-image-resources.js';
const id = n => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const revision = `sha256:${'a'.repeat(64)}`, draftRevision = `sha256:${'b'.repeat(64)}`;
function preview(draft = false) {
  return { ok: true, format: 'viento-scene-preview', schemaVersion: 1, previewId: id(draft ? 5 : 4), snapshotId: revision,
    scene: { objectId: id(1), sourcePath: 'documents/room.json', sourceRevision: draft ? draftRevision : revision, title: 'Image owner', viewport: [800,480], background: '#000000' },
    actors: [{ objectId: id(2), name: 'Owner', position: [100,100], size: [4096,4096], color: '#ffffff', imageResourceId: id(3) }],
    resources: [{ id: id(3), size: 8, url: `/api/scene-preview?previewId=${id(draft ? 5 : 4)}&resourceId=${id(3)}` }],
    diagnostics: [], ...(draft ? { draft: { baseSourceRevision: revision, sourceRevision: draftRevision } }
      : { sceneEditing: { sourceRevision: revision } }) };
}
async function harness(actions = {}) {
  const calls = [], roots = [], decoded = []; let input;
  const context = { editable: true, dirty: false, creating: false, busy: false, canEditScene: true, canEditDraftLayout: true,
    canPreviewDraft: true, sceneDraftWritable: true, sceneDraftPath: 'documents/room.json', sceneDraftToken: 1 };
  class ImageStub { naturalWidth = 4096; naturalHeight = 4096; set src(value) { if (value) queueMicrotask(() => this.onload?.()); } }
  const h = await dialogHarness('app-scene-preview', {
    Image: ImageStub,
    location: { href: 'http://127.0.0.1/web/', origin: 'http://127.0.0.1' },
    createScenePreviewCanvas: () => Object.fromEntries(['setScene','setImages','setVisible','select','fit','zoom','setGrid','destroy'].map(name => [name, value => { if (name === 'setScene') actions.setScene?.(value); }])),
    createScenePreviewImageResources: (model, images) => { const owner = createScenePreviewImageResources(model, images); roots.push(owner); return owner; },
    fetchJsonApiRequest(url, request) { const wait = deferred(); calls.push({ url, request, ...wait }); if (request.method === 'DELETE') wait.resolve({ payload: { ok: true } }); return wait.promise; },
    fetchWithTimeout: async () => new Blob(['12345678']),
  });
  const original = h.document.createElement;
  h.document.createElement = tag => { const element = original(tag); if (tag === 'canvas') element.getContext = () => ({ drawImage() { decoded.push(element); } }); return element; };
  const container = h.document.createElement('section'); h.document.body.append(container);
  const controller = h.runtime.setupScenePreview({ container, getContext: () => context,
    getDraft: async () => ({ sourcePath: 'documents/room.json', baseSourceRevision: revision, content: '{}' }),
    editLayout: value => { input = value; return actions.saved?.(value) ?? false; },
    editDraftLayout: value => { input = value; return actions.draft?.(value) ?? false; } });
  controller.setAvailable(true); controller.setScene(id(1)); controller.setVisible(true);
  const posts = () => calls.filter(call => call.request.method === 'POST');
  const resolve = async (value, expected = 'ready') => { posts().at(-1).resolve({ payload: value }); for (let i=0;i<4;i++) await flushDialogs(); assert.equal(container.dataset.scenePreviewState, expected); };
  await resolve(preview());
  const openDraft = async () => { context.dirty = true; h.element('scenePreviewDraftRefresh').click(); await flushDialogs(); await resolve(preview(true)); h.element('scenePreviewDraftLayoutEdit').click(); };
  return { ...h, controller, context, roots, decoded, calls, posts, resolve, openDraft, input: () => input };
}
test('saved preview hands off one temporary owner and keeps a child image alive across parent reset', async () => {
  let child;
  const h = await harness({ saved: input => { assert.equal(input.imageResources.describe().references, 2); child = input.imageResources.retain(input.imageResources.describe().provenance); return true; } });
  const image = h.decoded[0]; h.element('scenePreviewLayoutEdit').click();
  assert.equal(h.roots[0].describe().references, 2); assert.equal(h.input().imageResources.describe().released, true);
  assert.throws(() => h.input().imageResources.getImages(), { errorCode: 'scene_preview_images_released' });
  assert.equal(child.getImages().get(id(3)), image);
  h.controller.setAvailable(false); assert.equal(image.width, 4096); assert.equal(child.describe().references, 1);
  child.release(); assert.equal(image.width, 0); assert.equal(image.height, 0); h.controller.destroy();
});
test('synchronous refused and throwing saved handoffs release their temporary reference', async () => {
  for (const saved of [() => false, () => { throw new Error('host failed'); }]) {
    const h = await harness({ saved });
    if (saved.toString().includes('throw')) assert.throws(() => h.element('scenePreviewLayoutEdit').click(), /host failed/);
    else h.element('scenePreviewLayoutEdit').click();
    assert.equal(h.roots[0].describe().references, 1); const image = h.decoded[0]; h.controller.destroy(); assert.equal(image.width, 0);
  }
});
test('pending source/catalog handoff keeps pixels alive before await and releases on stale refusal', async () => {
  const wait = deferred(), h = await harness({ draft: input => wait.promise.then(() => input.isCurrent()) });
  await h.openDraft(); const owner = h.roots.at(-1), image = h.decoded.at(-1);
  assert.equal(owner.describe().references, 2); h.controller.setAvailable(false);
  assert.equal(image.width, 4096); assert.equal(owner.describe().references, 1);
  wait.resolve(); await flushDialogs(); await flushDialogs(); assert.equal(image.width, 0); assert.equal(owner.describe().references, 0); h.controller.destroy();
});
test('rejected async source handoff retires its lease without clearing current preview pixels', async () => {
  const wait = deferred(), h = await harness({ draft: () => wait.promise }); await h.openDraft();
  const owner = h.roots.at(-1), image = h.decoded.at(-1); wait.reject(new Error('catalog failed')); await flushDialogs(); await flushDialogs();
  assert.equal(owner.describe().references, 1); assert.equal(image.width, 4096);
  h.controller.destroy(); assert.equal(image.width, 0); assert.equal(owner.describe().disposed, true);
});

test('a throwing then accessor cannot keep the temporary handoff alive', async () => {
  const h = await harness({ saved: () => Object.defineProperty({}, 'then', { get() { throw new Error('broken then'); } }) });
  assert.throws(() => h.element('scenePreviewLayoutEdit').click(), /broken then/);
  assert.equal(h.roots[0].describe().references, 1); const image = h.decoded[0]; h.controller.destroy(); assert.equal(image.width, 0);
});
test('renderer failure after image adoption still releases the preceding root and its pixels', async () => {
  let sceneCalls = 0;
  const h = await harness({ setScene: value => { if (value && ++sceneCalls === 2) throw new Error('renderer failed'); } });
  const previous = h.roots[0], oldImage = h.decoded[0]; h.context.dirty = true;
  h.element('scenePreviewDraftRefresh').click(); await flushDialogs(); await h.resolve(preview(true), 'error');
  assert.equal(previous.describe().disposed, true); assert.equal(oldImage.width, 0);
  const next = h.roots.at(-1), image = h.decoded.at(-1); assert.equal(next.describe().references, 1); assert.equal(image.width, 4096);
  h.controller.destroy(); assert.equal(next.describe().disposed, true); assert.equal(image.width, 0);
});

test('parent teardown releases its root despite renderer cleanup failure, retaining only a live child', async () => {
  let child, broken = false;
  const h = await harness({ setScene: value => { if (broken && value === null) throw new Error('broken renderer teardown'); },
    saved: input => { child = input.imageResources.retain(input.imageResources.describe().provenance); return true; } });
  h.element('scenePreviewLayoutEdit').click(); const image = h.decoded[0]; broken = true; h.controller.setAvailable(false);
  assert.equal(h.roots[0].describe().released, true); assert.equal(child.describe().references, 1); assert.equal(image.width, 4096);
  child.release(); assert.equal(image.width, 0); h.controller.destroy();
});
