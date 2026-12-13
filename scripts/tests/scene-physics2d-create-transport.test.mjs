import test from 'node:test';
import assert from 'node:assert/strict';
import { docTransportHarness } from './doc-transport-harness.mjs';
const apiPath = '/api/scene-physics2d-creation';

test('physics2d creation transport uses its own read endpoint and keeps the sanitized token out of the body', async () => {
  const result = { format: 'viento-scene-physics2d-creation' }; let token = ' secret\r\n-token ';
  const { calls, transport } = await docTransportHarness({
    SCENE_PHYSICS2D_CREATION_API_PATH: apiPath, payload: result, getToken: () => token,
  });
  const payload = { sceneObjectId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' };
  assert.equal(await transport.inspectScenePhysics2DCreation(payload), result);
  assert.equal(calls[0][0], apiPath); assert.equal(calls[0][1].method, 'POST'); assert.equal(calls[0][1].headers.Authorization, 'Bearer secret-token');
  assert.equal(calls[0][1].headers['Content-Type'], 'application/json'); assert.deepEqual(JSON.parse(calls[0][1].body), payload);
  assert.equal(calls[0][2], 45000); assert.equal(calls[0][3], '核对场景物理'); assert.ok(!calls[0][1].body.includes('secret-token'));
  token = ''; await transport.inspectScenePhysics2DCreation(payload); assert.equal(calls[1][1].headers.Authorization, undefined);
});
