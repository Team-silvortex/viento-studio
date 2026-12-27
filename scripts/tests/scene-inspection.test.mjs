import assert from 'node:assert/strict';
import test from 'node:test';
import * as client from '../../web/modules/app-doc-service.js';
import * as inspection from '../../web/modules/app-scene-inspection.js';
import { configureRequestTransport } from '../../web/modules/app-services.js';
import { APP_ERROR_MESSAGES, APP_REQUEST_LABELS } from '../../web/modules/app-request-labels.js';
import { applyLanguage, getLanguage } from '../../web/i18n/index.js';
import { exclude } from './helpers/module-boundaries.mjs';

const queries = {
  inspectScenePhysics2DSpace: 'scene-physics2d-space',
  inspectScenePhysics2DTargets: 'scene-physics2d-targets',
  inspectScenePhysics2DCreation: 'scene-physics2d-creation',
  inspectSceneAnimationTargets: 'scene-animation-targets',
  inspectSceneAnimationDirectory: 'scene-animation-directory',
  inspectSceneAnimationUsage: 'scene-animation-usage',
  inspectSceneAnimationCreation: 'scene-animation-creation',
  inspectSceneAudioUsage: 'scene-audio-usage',
  inspectSceneAudioDirectory: 'scene-audio-directory',
  inspectSceneAudioCreation: 'scene-audio-creation',
  inspectSceneBehaviorReferenceDirectory: 'scene-behavior-reference-directory',
  inspectSceneBehaviorDirectory: 'scene-behavior-directory',
  inspectSceneBehaviorAuthoring: 'scene-behavior-authoring',
  inspectSceneBehaviorCreation: 'scene-behavior-creation',
  inspectScriptUsage: 'script-usage',
};

test('scene queries remain available without page state or a document writer', async () => {
  await exclude('web/modules/app-doc-service.js', /app-(state|runtime)\.js$/);
  await exclude('web/modules/app-scene-inspection.js', /app-(state|runtime|doc-service)\.js$/);
  assert.deepEqual(Object.keys(inspection).sort(), Object.keys(queries).sort());
  for (const name of Object.keys(queries)) assert.equal(client[name], inspection[name], name);
  assert.equal(typeof client.requestSceneAuthorDocument, 'function');
});

test('each query binds its own route once and preserves author data through the real transport adapter', async t => {
  const calls = [], source = { title: '雨😀', content: '\ufeffone\r\ntwo\n', nested: { speed: 0, loop: false } };
  configureRequestTransport(async (url, options) => {
    calls.push({ url, ...options });
    return Response.json({ ok: true, data: { source: JSON.parse(options.body), url } });
  });
  t.after(() => configureRequestTransport(null));
  for (const [name, route] of Object.entries(queries)) {
    const url = '/api/' + route;
    const reply = await client[name](source);
    assert.deepEqual(reply, { url, source });
    assert.equal(calls.length, 1);
    const item = calls.pop();
    assert.equal(item.url, url);
    assert.equal(item.method, 'POST');
    assert.equal(item.headers['Content-Type'], 'application/json');
    assert.equal(item.body, JSON.stringify(source));
    assert.ok(item.signal instanceof AbortSignal);
  }
});

test('serialization errors never dispatch and a rejected request never retries as an author command', async t => {
  const calls = [];
  configureRequestTransport(async url => {
    calls.push(url);
    throw Error('temporary failure');
  });
  t.after(() => configureRequestTransport(null));
  const circular = {};
  circular.self = circular;
  for (const [name, route] of Object.entries(queries)) {
    await assert.rejects(inspection[name](circular), TypeError);
    assert.deepEqual(calls, []);
    await assert.rejects(inspection[name]({}), /temporary failure/);
    assert.deepEqual(calls, ['/api/' + route]);
    calls.length = 0;
  }
});

test('request labels stay live in Chinese, English and Japanese without initializing a document', t => {
  const previous = getLanguage();
  t.after(() => applyLanguage(previous));
  const messages = new Set();
  for (const [locale, expected] of [['zh-CN', '读取源码'], ['en', 'Source loading'], ['ja', 'ソースの読み込み']]) {
    applyLanguage(locale);
    assert.equal(APP_REQUEST_LABELS.readSource, expected);
    const message = APP_ERROR_MESSAGES.saveConflictHeader('R-07');
    assert.match(message, /R-07/);
    messages.add(message);
  }
  assert.equal(messages.size, 3);
});
