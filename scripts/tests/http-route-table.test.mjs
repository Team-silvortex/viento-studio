import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHttpRoutes } from '../lib/http-route-table.mjs';

test('route ownership is unique across groups and validated before any request', () => {
  const group = { '/read': { GET() {} } };
  assert.throws(() => registerHttpRoutes(group, { '/read': { POST() {} } }), /Duplicate HTTP route \/read/);
  assert.throws(() => registerHttpRoutes({ '/read': { GET: 'read' } }), /GET \/read/);
  assert.throws(() => registerHttpRoutes({ '/read': { get() {} } }), /get \/read/);
  assert.throws(() => registerHttpRoutes({ '/empty': {} }), /Empty HTTP route/);
});

test('lookup retains method order and takes its context at invocation only', () => {
  const contexts = [];
  const post = ctx => contexts.push(ctx), group = { '/read': { POST: post, GET() {} } };
  const lookup = registerHttpRoutes(group);
  assert.deepEqual(contexts, []);
  group['/read'].POST = () => assert.fail('lookup retained mutable definitions');
  assert.equal(lookup('/missing'), undefined);
  assert.equal(lookup('/read/'), undefined);
  assert.deepEqual(Object.keys(lookup('/read')), ['POST', 'GET']);
  assert.equal(lookup('/read').POST, post);
  assert.equal(lookup('/read').PUT, undefined);
  assert.equal(Object.getPrototypeOf(lookup('/read')), null);
  assert.ok(Object.isFrozen(lookup('/read')));
  for (const requestId of ['first', 'next']) lookup('/read').POST({ requestId });
  assert.deepEqual(contexts, [{ requestId: 'first' }, { requestId: 'next' }]);
});
