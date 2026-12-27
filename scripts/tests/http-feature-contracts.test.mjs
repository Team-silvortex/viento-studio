import assert from 'node:assert/strict';
import test from 'node:test';
import { dispatchEditorJson } from './helpers/editor-json-request.mjs';

const build = '/api/project-build';

test('build status, output cursors and command requests reach distinct methods once', async () => {
  const calls = [];
  const record = name => input => { calls.push({ name, input }); return { result: name }; };
  const ports = { projectBuild: { status: record('status'), readOutput: record('output'), command: record('command') } };
  for (const [search, name, input] of [
    ['', 'status', { refresh: false, raw: true }],
    ['?refresh=1&raw=0', 'status', { refresh: true, raw: false }],
    ['?output=1&jobId=demo&logAfter=0&eventAfter=48', 'output', { jobId: 'demo', logAfter: 0, eventAfter: 48 }],
    ['?jobId=s%20a&logLimit=9&eventLimit=11&logAfter=15&eventAfter=24&output=1',
      'output', { jobId: 's a', logAfter: 15, eventAfter: 24, logLimit: 9, eventLimit: 11 }],
    ['', 'command', { action: 'inspect-project', buildId: 'selected' }],
  ]) {
    const options = name === 'command' ? { body: JSON.stringify(input) } : { method: 'GET' };
    const reply = await dispatchEditorJson(build + search, { ports, ...options });
    assert.equal(reply.status, 200);
    assert.deepEqual(reply.result.data, { result: name });
    assert.deepEqual(calls.splice(0), [{ name, input }]);
  }
});

test('malformed status or output parameters never fall through to a different operation', async () => {
  const output = 'output=1&jobId=demo&logAfter=0&eventAfter=48';
  let calls = 0;
  const called = () => { calls++; };
  const ports = { projectBuild: { status: called, readOutput: called, command: called } };
  for (const search of [
    'raw=1', 'refresh=0', 'raw=0&raw=0', 'refresh=1&refresh=1', 'action=run', 'output=1',
    'eventAfter=0', 'output=0&jobId=demo&logAfter=0&eventAfter=48', 'output=1&logAfter=0&eventAfter=1',
    'output=1&jobId=demo&eventAfter=0', 'output=1&jobId=demo&logAfter=1',
    ...['raw=0', 'other=1', 'jobId=2', 'logAfter=0', 'logLimit=03', 'eventLimit=-1', 'logLimit=1e1',
      'eventLimit=9007199254740992', 'logLimit='].map(suffix => output + '&' + suffix),
  ]) {
    const reply = await dispatchEditorJson(build + '?' + search, { method: 'GET', ports });
    assert.equal(reply.status, 400, search);
    assert.equal(reply.result.errorCode, 'build_request_invalid', search);
  }
  const bad = await dispatchEditorJson(build, { body: '{', ports });
  assert.equal(bad.status, 400);
  assert.equal(bad.result.errorCode, 'build_request_invalid');
  assert.equal(calls, 0);
});

test('World status, ordinary inspection and local action discovery preserve their call shapes', async () => {
  const calls = [];
  const ports = {
    transactionStatus: (...args) => { calls.push(['recovery', ...args]); return { pending: false }; },
    queryWorld: (...args) => { calls.push(['query', ...args]); return { items: [] }; },
  };
  for (const url of ['/api/world/transaction', '/api/world?command=world.inspect', '/api/world?command=object.actions&objectId=actor']) {
    const reply = await dispatchEditorJson(url, { method: 'GET', ports });
    assert.equal(reply.status, 200);
  }
  const duplicate = await dispatchEditorJson('/api/world?command=x&command=y', { method: 'GET', ports });
  assert.equal(duplicate.status, 400);
  assert.equal(duplicate.result.errorCode, 'world_query_invalid');
  assert.deepEqual(calls, [
    ['recovery'],
    ['query', { command: 'world.inspect' }, undefined],
    ['query', { command: 'object.actions', objectId: 'actor' }, { local: true }],
  ]);
});
