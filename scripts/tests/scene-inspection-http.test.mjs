import assert from 'node:assert/strict';
import test from 'node:test';
import { dispatchEditorJson as dispatch } from './helpers/editor-json-request.mjs';
import { configureRequestTransport } from '../../web/modules/app-services.js';
import * as inspection from '../../web/modules/app-scene-inspection.js';

// Independent public contract. The table must not derive expectations from
// the host registry or it would accept renamed paths and switched readers.
const cases = [
  ['sceneCompositionCreate', 'scene-composition-create', 'composition_authoring'],
  ['sceneBehaviorDirectory', 'scene-behavior-directory', 'scene_behavior_directory'],
  ['scenePhysics2DCreation', 'scene-physics2d-creation', 'scene_physics2d_creation', true],
  ['sceneAnimationCreation', 'scene-animation-creation', 'scene_animation_creation', true],
  ['sceneAnimationTargets', 'scene-animation-targets', 'scene_animation_targets', true],
  ['scenePhysics2DSpace', 'scene-physics2d-space', 'scene_physics2d_space', true],
  ['scenePhysics2DTargets', 'scene-physics2d-targets', 'scene_physics2d_targets', true],
  ['scriptUsage', 'script-usage', 'script_usage'],
  ['sceneAnimationUsage', 'scene-animation-usage', 'scene_animation_usage'],
  ['sceneAudioUsage', 'scene-audio-usage', 'scene_audio_usage'],
  ['sceneAnimationDirectory', 'scene-animation-directory', 'scene_animation_directory'],
  ['sceneBehaviorReferenceDirectory', 'scene-behavior-reference-directory', 'scene_behavior_reference_directory'],
  ['sceneAudioDirectory', 'scene-audio-directory', 'scene_audio_directory'],
  ['sceneAudioCreation', 'scene-audio-creation', 'world_audio_create', false, 'world_command_invalid'],
  ['sceneBehaviorCreation', 'scene-behavior-creation', 'world_behavior_create', false, 'world_command_invalid'],
  ['sceneBehaviorAuthoring', 'scene-behavior-authoring', 'scene_behavior_authoring'],
].map(([port, path, prefix, sameOrigin = false, invalid = prefix + '_invalid']) => ({
  port, path: '/api/' + path, prefix, sameOrigin, invalid,
  method: port === 'sceneCompositionCreate' ? 'GET' : 'POST',
}));

const draft = { title: '雪🎬', content: '\ufeff{\r\n  "x": 0\r\n}\r\n', version: 0, nested: [false, null, ''] };

test('all scene inspection clients reach their matching reader once through the document router', async t => {
  const calls = [];
  const ports = Object.fromEntries(cases.map(({ port }) => [port, {
    async inspect(...args) { calls.push({ port, args }); return { port, args }; },
  }]));
  configureRequestTransport(async (url, options) => {
    const { status, result } = await dispatch(url, { ...options, ports });
    return Response.json(result, { status });
  });
  t.after(() => configureRequestTransport(null));
  for (const { port, path, method } of cases) {
    const name = 'inspect' + port[0].toUpperCase() + port.slice(1);
    const reply = method === 'GET' ? (await dispatch(path, { method, ports })).result.data : await inspection[name](draft);
    const expected = { port, args: method === 'GET' ? [] : [draft] };
    assert.deepEqual(reply, expected);
    assert.deepEqual(calls.splice(0), [expected]);
  }
  assert.equal(cases.length, Object.keys(inspection).length + 1);
});

for (const { port, path, prefix, invalid, sameOrigin, method } of cases) {
  test(path + ' retains query, method, session and service diagnostics', async () => {
    let count = 0;
    const ports = { [port]: { inspect() {
      count++;
      throw Object.assign(Error('Draft revised'), { statusCode: 409, errorCode: 'revision_changed', payload: { version: 2 } });
    } } };
    const unavailable = await dispatch(path, { method });
    assert.equal(unavailable.status, 403);
    assert.equal(unavailable.result.errorCode, prefix + '_unavailable');
    const wrong = await dispatch(path, { method: method === 'POST' ? 'GET' : 'POST', ports });
    assert.equal(wrong.status, 405);
    assert.equal(wrong.headers.get('Allow'), method);
    if (method === 'POST') {
      const invalidType = await dispatch(path, { method, ports, headers: { 'content-type': 'text/plain' } });
      assert.equal(invalidType.status, 415);
    }
    const query = await dispatch(path + '?ignored=1', { method, ports });
    assert.equal(query.status, 400);
    assert.equal(query.result.errorCode, invalid);
    if (sameOrigin) {
      const declined = await dispatch(path, { method, ports, headers: { 'sec-fetch-site': 'cross-site' } });
      assert.equal(declined.status, 403);
      assert.equal(declined.result.errorCode, prefix + '_forbidden');
    }
    assert.equal(count, 0);
    const conflict = await dispatch(path, { method, ports });
    assert.equal(count, 1);
    assert.equal(conflict.status, 409);
    assert.deepEqual(conflict.result, { requestId: 'trace-1', ok: false, error: 'Draft revised', errorCode: 'revision_changed', version: 2 });
  });
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

test('concurrent inspections cannot share a trace, request, response or workspace reader', async () => {
  const { port, path } = cases.find(row => row.port === 'sceneAnimationTargets');
  const entered = deferred(), ready = deferred();
  const first = dispatch(path, { id: 'first', body: JSON.stringify(draft), ports: { [port]: { async inspect(payload) {
    entered.resolve();
    await ready.promise;
    return payload;
  } } } });
  const early = await Promise.race([entered.promise, first]);
  assert.equal(early, undefined, 'Reader must start before a response is sent');
  try {
    const next = await dispatch(path, { id: 'second', body: '{"n":2}', ports: { [port]: { inspect: input => ({ n: input.n + 1 }) } } });
    assert.deepEqual(next.result.data, { n: 3 });
  } finally { ready.resolve(); }
  assert.deepEqual((await first).result.data, draft);
});
