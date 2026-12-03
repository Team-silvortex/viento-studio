import test from 'node:test';
import assert from 'node:assert/strict';
import { createSceneSourceWorkerTasks } from '../../web/modules/scene-source-tasks.js';

const source = { schemaVersion: 3, actorCount: 1 }, content = '{}';
const tick = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
class WorkerStub extends EventTarget {
  packets = []; terminated = 0;
  postMessage(value, transfer) { this.packets.push({ value: structuredClone(value, { transfer }), transfer }); }
  terminate() { this.terminated++; }
  emit(data, type = 'message') { const event = new Event(type, { cancelable: true }); Object.defineProperty(event, 'data', { value: data }); this.dispatchEvent(event); }
  result(id = this.packets.at(-1).value.id, value = source) { this.emit({ kind: 'sceneSource.result', id, source: value }); }
  error(errorCode, message = 'Rust domain rejection') { this.emit({ kind: 'sceneSource.error', id: this.packets.at(-1).value.id, error: { errorCode, message } }); }
}
function host(options = {}) {
  const workers = [], bytes = new Uint8Array([0, 97, 115, 109]);
  const tasks = createSceneSourceWorkerTasks({ createWorker: () => { const worker = new WorkerStub(); workers.push(worker); return worker; }, loadModule: async () => bytes, ...options });
  return { tasks, workers, bytes };
}
const rejected = (promise, code) => assert.rejects(promise, error => error.errorCode === code);

test('worker task bootstraps one owned byte copy then reuses its instance and increasing ids', async () => {
  const { tasks, workers, bytes } = host();
  const first = tasks.inspect(content); await tick();
  const worker = workers[0], packet = worker.packets[0].value;
  assert.deepEqual(packet.request, { protocolVersion: 1, operation: 'sceneSource.inspect', content });
  assert.deepEqual(new Uint8Array(packet.moduleBytes), bytes); assert.equal(bytes.byteLength, 4);
  assert.equal(worker.packets[0].transfer[0].byteLength, 0);
  worker.result(); const result = await first;
  assert.deepEqual(result, source); assert.ok(Object.isFrozen(result));
  const next = tasks.inspect(content); await tick();
  assert.equal(workers.length, 1); assert.ok(worker.packets[1].value.id > packet.id);
  assert.equal(Object.hasOwn(worker.packets[1].value, 'moduleBytes'), false);
  worker.result(packet.id); assert.notEqual(tasks.describe().activeId, null);
  worker.result(); await next;
  assert.deepEqual(tasks.describe(), { backend: 'web-worker', scope: 'sceneSource', capacity: 1, queued: 0, activeId: null, generation: 1, workerStarts: 1, submitted: 2, completed: 2, failed: 0, cancelled: 0, disposed: false });
  tasks.dispose(); assert.equal(worker.terminated, 1); tasks.dispose(); assert.equal(worker.terminated, 1);
});
test('patch captures and freezes caller changes before loading or posting', async () => {
  const loading = deferred(), { tasks, workers } = host({ loadModule: () => loading.promise });
  const changes = [{ objectId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', position: [1, 2] }];
  const pending = tasks.patch(content, changes); changes[0].position[0] = 99; changes.push({});
  loading.resolve(new Uint8Array([1])); await tick();
  assert.deepEqual(workers[0].packets[0].value.request.changes[0].position, [1, 2]);
  workers[0].result(undefined, { afterContent: '{ }', changedPaths: ['/actors/0/position/0'] });
  assert.deepEqual((await pending).changedPaths, ['/actors/0/position/0']); tasks.dispose();
});
test('request validation precedes worker creation and never executes accessors', async () => {
  const { tasks, workers } = host(); let invoked = false;
  await rejected(tasks.patch(content, [{ get objectId() { invoked = true; }, position: [1, 2] }]), 'studio_core_request_invalid');
  await rejected(tasks.inspect('a'.repeat(128 * 1024 + 1)), 'studio_core_input_limit');
  assert.equal(invoked, false); assert.equal(workers.length, 0); tasks.dispose();
});
test('one active task rejects overlap without cancelling or queueing its owner', async () => {
  const { tasks, workers } = host(), first = tasks.inspect(content); await tick();
  await rejected(tasks.inspect(content), 'scene_source_task_busy'); assert.equal(workers[0].terminated, 0);
  workers[0].result(); await first; assert.equal(tasks.describe().submitted, 1); tasks.dispose();
});
for (const phase of ['before', 'loading', 'running']) test('abort ' + phase + ' retires only its owning generation', async () => {
  const loading = deferred(), { tasks, workers } = host({ loadModule: () => phase === 'loading' ? loading.promise : Promise.resolve(new Uint8Array([1])) });
  const controller = new AbortController(); if (phase === 'before') controller.abort();
  const pending = tasks.inspect(content, { signal: controller.signal });
  const assertion = rejected(pending, 'scene_source_task_cancelled');
  if (phase === 'running') await tick();
  controller.abort(); await assertion;
  assert.equal(tasks.describe().activeId, null);
  if (phase === 'before') assert.equal(workers.length, 0);
  else {
    const old = workers[0]; assert.equal(old.terminated, 1);
    const next = tasks.inspect(content); loading.resolve(new Uint8Array([1])); await tick();
    assert.equal(old.packets.length, phase === 'running' ? 1 : 0);
    old.result(1); assert.notEqual(tasks.describe().activeId, null);
    workers[1].result(); await next; assert.equal(tasks.describe().generation, 2);
  }
  tasks.dispose();
});
test('a completed task removes abort ownership before a later task starts', async () => {
  const { tasks, workers } = host(), controller = new AbortController();
  const first = tasks.inspect(content, { signal: controller.signal }); await tick(); workers[0].result(); await first;
  const next = tasks.inspect(content); await tick(); controller.abort();
  assert.equal(workers[0].terminated, 0); workers[0].result(); await next; tasks.dispose();
});
test('timeout retires the worker and fresh work can recreate it', async () => {
  const { tasks, workers } = host({ timeoutMs: 20 });
  await rejected(tasks.inspect(content), 'scene_source_task_timeout'); assert.equal(workers[0].terminated, 1);
  const next = tasks.inspect(content); await tick(); workers[1].result(); await next; tasks.dispose();
});
for (const type of ['error', 'messageerror']) test(type + ' retires active worker and never accepts its late reply', async () => {
  const { tasks, workers } = host(), pending = tasks.inspect(content); await tick();
  const assertion = rejected(pending, 'scene_source_task_unavailable'); workers[0].emit(null, type); await assertion;
  const next = tasks.inspect(content); await tick(); workers[0].result(1); workers[1].result(); await next; tasks.dispose();
});
for (const variant of ['future', 'wrong-kind', 'bad-source', 'extra-field', 'accessor', 'bad-error']) test('invalid reply fails closed: ' + variant, async () => {
  const { tasks, workers } = host(), pending = tasks.inspect(content); await tick();
  const assertion = rejected(pending, 'scene_source_task_invalid'); let invoked = false;
  const id = workers[0].packets[0].value.id;
  const reply = variant === 'future' ? { kind: 'sceneSource.result', id: id + 1, source }
    : variant === 'wrong-kind' ? { kind: 'other', id, error: { errorCode: 'x', message: '' } }
    : variant === 'bad-source' ? { kind: 'sceneSource.result', id, source: { ...source, actorCount: 129 } }
    : variant === 'extra-field' ? { kind: 'sceneSource.result', id, source, extra: true }
    : variant === 'accessor' ? { get kind() { invoked = true; return 'sceneSource.result'; }, id, source }
    : { kind: 'sceneSource.error', id, error: { errorCode: 'bad', message: 'a'.repeat(1025) } };
  workers[0].emit(reply); await assertion; assert.equal(invoked, false); assert.equal(workers[0].terminated, 1); tasks.dispose();
});
test('Rust domain errors preserve the live worker while unavailable core retires it', async () => {
  const { tasks, workers } = host(), first = tasks.inspect(content); await tick();
  const assertion = rejected(first, 'scene_source_invalid'); workers[0].error('scene_source_invalid'); await assertion;
  assert.equal(workers[0].terminated, 0);
  const next = tasks.inspect(content); await tick(); const second = rejected(next, 'studio_core_unavailable'); workers[0].error('studio_core_unavailable'); await second;
  assert.equal(workers[0].terminated, 1); tasks.dispose();
});
for (const cause of ['create', 'load', 'post']) test(cause + ' failure is explicit and a subsequent fresh worker can start', async () => {
  let first = true;
  const { tasks, workers } = host(cause === 'create' ? { createWorker: () => { throw new Error('denied'); } }
    : cause === 'load' ? { loadModule: async () => { if (first) { first = false; throw new Error('HTTP failure'); } return new Uint8Array([1]); } } : {});
  if (cause === 'post') { const pending = tasks.inspect(content); workers[0].postMessage = () => { throw new Error('closed'); }; await rejected(pending, 'scene_source_task_unavailable'); }
  else await rejected(tasks.inspect(content), 'scene_source_task_unavailable');
  if (cause !== 'create') {
    const next = tasks.inspect(content); await tick(); workers[1].result(); await next;
    assert.equal(workers[0].terminated, 1);
  }
  tasks.dispose();
});
test('dispose rejects active work, ignores delayed loader and permanently revokes future requests', async () => {
  const loading = deferred(), { tasks, workers } = host({ loadModule: () => loading.promise });
  const pending = tasks.inspect(content), assertion = rejected(pending, 'scene_source_task_disposed'); tasks.dispose(); await assertion;
  loading.resolve(new Uint8Array([1])); await tick(); assert.equal(workers[0].packets.length, 0);
  await rejected(tasks.inspect(content), 'scene_source_task_disposed'); assert.equal(workers.length, 1);
});
