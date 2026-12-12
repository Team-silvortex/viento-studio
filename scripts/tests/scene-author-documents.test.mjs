import '../adapters/node-studio-core.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { SCENE_AUTHOR_DOCUMENT_API_PATH as route } from '../../engine/scene-author-document-contract.mjs';
import { WORLD_COMMAND_API_PATH } from '../../engine/world-command-contract.mjs';
import { createSceneAuthorDocumentService } from '../lib/scene-author-documents.mjs';
import { fixture, request, serve } from './helpers.mjs';
import { scenePhysics2DInputInstancesAuthor } from './helpers/scene-physics2d-input-instances-author-fixture.mjs';
import { inventory } from './runtime-case-fixture.mjs';

const bearer = 'scene-document-test';
const camera = { id: '98989898-9898-4898-8898-989898989898', folder: 'cameras', kind: 'camera2d',
  settings: { camera: { mode: 'fixed', center: [400, 240], zoom: 1 } } };
const hud = { id: '98989898-9898-4898-8898-989898989899', folder: 'hud', kind: 'hud2d',
  settings: { elements: [{ id: '98989898-9898-4898-8898-989898989900', kind: 'label', anchor: 'top-left',
    offset: [8, 8], size: [200, 30], fontSize: 20, color: '#ffffff', content: { kind: 'literal', text: 'Ready' } }] } };

async function host(t) {
  const f = await scenePhysics2DInputInstancesAuthor(t), sceneId = f.sceneIds[0];
  const base = await serve(t, await fixture(t), { VIENTO_WORKSPACE_ROOT: f.author, VIENTO_DISABLE_PROJECT_BUILD: '1',
    VIENTO_EXECUTION_BACKEND: 'uninstalled', VIENTO_EXECUTION_TIMEOUT_MS: 'invalid', VIENTO_GODOT_BIN: '',
    DOC_API_REQUIRE_WRITE_AUTH: '1', DOC_API_TOKEN: bearer });
  async function post(body, { endpoint = route, token = bearer, headers = {} } = {}) {
    const response = await fetch(base + endpoint, { method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }), ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body) });
    const json = await response.json();
    return { status: response.status, headers: response.headers, data: json.data ?? json };
  }
  async function success(body, options) {
    const { data, status } = await post(body, options);
    assert.equal(status, 200, JSON.stringify(data));
    return data;
  }
  async function create({ id, folder, kind, settings }) {
    const inspect = { action: kind + '-inspect', sceneId };
    const initial = await success(inspect);
    assert.equal(initial.manifest, null);
    const sourcePath = 'documents/' + folder + '/main.json';
    await fs.mkdir(path.dirname(path.join(f.author, sourcePath)), { recursive: true });
    const value = { format: 'viento-scene-' + kind, schemaVersion: 1, sceneObjectId: sceneId, ...settings };
    const content = '\uFEFF' + JSON.stringify(value, null, '\t').replaceAll('\n', '\r\n') + '\r\n';
    const input = { command: kind + '.create', actorRef: { kind: 'tool', id: 'author-doc-test' },
      worldId: initial.worldId, baseRevision: initial.baseRevision, documentType: initial.documentTypes[0].id,
      objectId: id, sourcePath, content, sceneObjectId: sceneId,
      sceneObjectRevision: initial.scene.objectRevision, sceneSourceRevision: initial.scene.sourceRevision };
    const endpoint = WORLD_COMMAND_API_PATH;
    assert.equal((await success({ ...input, mode: 'preview' }, { endpoint })).status, 'preview');
    assert.equal((await success({ ...input, mode: 'apply' }, { endpoint })).status, 'applied');
    const context = await success(inspect);
    assert.equal(context.manifest.content, content);
    const next = kind === 'camera2d' ? content.replace('"zoom": 1', '"zoom": 2') : content.replace('Ready', '準備好了');
    return { action: kind + '-save', sceneId, documentId: id, sceneVersion: context.scene.sourceRevision,
      expectedVersion: context.manifest.sourceRevision, content: next };
  }
  return { ...f, sceneId, post, base, success, create };
}

test('a build-disabled editor offers camera and HUD creation through World and guarded updates through the author port', async t => {
  const f = await host(t);
  const capabilities = (await request(f.base, '/api/capabilities')).data;
  assert.equal(capabilities.projectBuild, false);
  assert.equal(capabilities.scenePreview, false);
  const build = (await request(f.base, '/api/project-build')).data;
  assert.equal(build.supported, false);
  assert.equal(build.available, false);
  assert.equal(build.job, null);
  assert.equal((await f.post({ action: 'plan', sceneId: f.sceneId }, { endpoint: '/api/project-build' })).status, 403);
  for (const flag of ['sceneCamera2DAuthoring', 'sceneHUD2DAuthoring', 'sceneBehaviorCreation']) assert.equal(capabilities[flag], true);
  for (const doc of [camera, hud]) {
    const update = await f.create(doc);
    const before = await inventory(f.author);
    const save = await f.post(update);
    assert.equal(save.status, 200);
    assert.equal(save.data.content, update.content);
    assert.match(save.headers.get('cache-control'), /no-store/);
    const saved = await f.success({ action: doc.kind + '-inspect', sceneId: f.sceneId });
    assert.equal(saved.manifest.content, update.content);
    assert.equal(saved.manifest.sourceRevision, save.data.version);
    const after = await inventory(f.author);
    assert.deepEqual(Object.keys(after).filter(name => before[name] !== after[name]), [path.normalize(saved.manifest.sourcePath)]);
    assert.equal((await f.post(update)).status, 409);
    assert.equal((await f.post({ ...update, expectedVersion: save.data.version, sceneVersion: 'sha256:' + '0'.repeat(64) })).status, 409);
    assert.deepEqual(await inventory(f.author), after);
  }
});

test('scene document HTTP accepts only authenticated local editor requests with exact fields', async t => {
  const f = await host(t);
  const inspect = { action: 'camera2d-inspect', sceneId: f.sceneId };
  const before = await inventory(f.author);
  assert.equal((await request(f.base, route)).status, 405);
  assert.equal((await f.post(inspect, { token: '' })).status, 401);
  assert.equal((await f.post(inspect, { headers: { Origin: 'http://elsewhere.test' } })).status, 403);
  assert.equal((await f.post(inspect, { headers: { 'Content-Type': 'text/plain' } })).status, 415);
  assert.equal((await f.post(inspect, { endpoint: route + '?extra=1' })).status, 400);
  for (const body of ['{broken', [], null, { ...inspect, extra: true }, { ...inspect, action: 'build' },
    { action: 'hud2d-save', sourcePath: 'documents/hud/new.json' }, { action: 'run' }, { action: 'tool-check' }]) {
    assert.equal((await f.post(body)).status, 400);
  }
  assert.deepEqual(await inventory(f.author), before);
});

test('closing the dedicated author port waits for publication and rejects later reads', async t => {
  const f = await host(t);
  const update = await f.create(camera);
  const entered = Promise.withResolvers(), release = Promise.withResolvers();
  const service = createSceneAuthorDocumentService(f.author, { beforePublish() { entered.resolve(); return release.promise; } });
  t.after(() => { release.resolve(); return service.close(); });
  const pending = service.command(update);
  await Promise.race([entered.promise, pending.then(() => assert.fail('Save skipped publication barrier'))]);
  let closed = false;
  const stop = service.close().then(() => { closed = true; });
  await assert.rejects(service.command({ action: 'camera2d-inspect', sceneId: f.sceneId }), { errorCode: 'scene_author_document_closed' });
  assert.equal(closed, false);
  release.resolve();
  assert.equal((await pending).content, update.content);
  await stop;
  assert.ok(closed);
});
