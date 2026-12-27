import test from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { randomUUID } from 'node:crypto';
import { saveDesktopProgress } from '../../web/modules/desktop-progress-export.js';

const event = 'viento-progress-export-result';
const revision = 'sha256:' + '1'.repeat(64);
const target = { buildId: randomUUID(), reviewId: randomUUID(), secret: 'not a transport field' };

function fixture(send, timeout = 1000) {
  const surface = new EventTarget(), controller = new AbortController(), requestId = randomUUID();
  const calls = [];
  const reply = (outcome, overrides = {}) => surface.dispatchEvent(Object.assign(new Event(event),
    { detail: { requestId, transferRevision: revision, outcome, ...overrides } }));
  const start = () => saveDesktopProgress(target, revision, {
    surface, requestId, signal: controller.signal, timeout, send(url, request) {
      calls.push({ url, request });
      return send(reply);
    },
  });
  function drained() {
    assert.deepEqual(getEventListeners(surface, event), []);
    assert.deepEqual(getEventListeners(controller.signal, 'abort'), []);
    assert.ok(calls.every(({ request }) => request.signal.aborted));
    assert.ok(calls.length <= 1);
  }
  return { controller, requestId, calls, start, reply, drained };
}

test('a matching native receipt can arrive before the acknowledgement and settles exactly once', async () => {
  let lose;
  const pending = new Promise((_, reject) => { lose = reject; });
  const f = fixture(reply => {
    reply('failed', { requestId: randomUUID() });
    reply('cancelled', { transferRevision: 'sha256:' + '2'.repeat(64) });
    reply('saved'); reply('failed');
    return pending;
  });
  assert.equal(await f.start(), 'saved');
  assert.equal(f.calls.length, 1);
  const [{ url, request }] = f.calls;
  assert.equal(url, '/__desktop/progress-export');
  assert.equal(request.method, 'POST');
  assert.deepEqual(JSON.parse(request.body), { buildId: target.buildId, progressReviewId: target.reviewId,
    requestId: f.requestId, transferRevision: revision });
  lose(new Error('ack lost'));
  f.drained();
});

test('the acknowledgement alone never means a file was written', async () => {
  for (const [received, expected] of [['saved', 'saved'], ['cancelled', 'cancelled'], ['failed', 'failed'], ['other', 'unknown']]) {
    const f = fixture(() => ({ status: 204 }));
    const pending = f.start();
    await Promise.resolve();
    f.reply(received);
    assert.equal(await pending, expected);
    f.drained();
  }
});

test('timeout or cancellation after handoff is uncertain and never retries the export', async () => {
  const before = fixture(() => { throw new Error('not dispatched'); });
  before.controller.abort();
  assert.equal(await before.start(), 'cancelled');
  assert.equal(before.calls.length, 0);
  before.drained();
  for (const signal of [true, false]) {
    const f = fixture(() => signal ? new Promise(() => {}) : { status: 204 }, 15);
    const pending = f.start();
    if (signal) f.controller.abort();
    assert.equal(await pending, 'unknown');
    f.reply('saved');
    assert.equal(f.calls.length, 1);
    f.drained();
  }
});

test('distinguish a refused dispatch from a lost or unexpected transport reply', async () => {
  for (const [send, expected] of [
    ...[400, 401, 403, 404, 409, 410, 422, 503].map(status => [() => ({ status }), 'rejected']),
    [() => ({ status: 500 }), 'unknown'], [() => ({}), 'unknown'],
    [() => Promise.reject(Error('reply lost')), 'unknown'], [() => { throw Error('disconnected'); }, 'unknown'],
  ]) {
    const f = fixture(send);
    assert.equal(await f.start(), expected);
    f.drained();
  }
});
