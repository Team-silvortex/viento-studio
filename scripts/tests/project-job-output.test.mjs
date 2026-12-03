import test from 'node:test';
import assert from 'node:assert/strict';
import { captureProjectJobOutputRequest, captureProjectJobTask, captureProjectJobOutput, validateProjectJobOutput, PROJECT_JOB_OUTPUT_LIMITS } from '../../engine/project-job-output.mjs';
const id = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
const copy = value => JSON.parse(JSON.stringify(value));
function fixture(logs = '', events = [], droppedLogs = 0, droppedEvents = 0) {
  return { id, backendId: 'org.viento.godot4', kind: 'run', status: 'running', phase: 'running', logs, events,
    retention: { logs: { unit: 'utf16-code-units', limit: 32768, total: droppedLogs + logs.length, retained: logs.length, dropped: droppedLogs },
      events: { unit: 'records', limit: 128, total: droppedEvents + events.length, retained: events.length, dropped: droppedEvents } } };
}
const request = (extra = {}) => ({ jobId: id, logAfter: 0, eventAfter: 0, ...extra });

test('raw output requests are exact detached records with independent bounded or zero page limits', () => {
  const input = request(), value = captureProjectJobOutputRequest(input); input.logAfter = 20;
  assert.equal(value.logAfter, 0); assert.equal(value.logLimit, 32768); assert.equal(value.eventLimit, 128); assert.ok(Object.isFrozen(value));
  for (const extra of [{ logLimit: 0, eventLimit: 0 }, { logLimit: 2, eventLimit: 1 }, { logAfter: Number.MAX_SAFE_INTEGER }]) assert.doesNotThrow(() => captureProjectJobOutputRequest(request(extra)));
  let touched = 0; const getter = request(); Object.defineProperty(getter, 'logAfter', { enumerable: true, get() { touched++; return 0; } });
  for (const value of [null, [], {}, getter, request({ jobId: 'AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA' }), request({ logAfter: -1 }), request({ eventAfter: 0.5 }),
    request({ logAfter: Number.MAX_SAFE_INTEGER + 1 }), request({ logLimit: 1 }), request({ logLimit: 32769 }), request({ eventLimit: 129 }),
    request({ logLimit: null }), request({ eventLimit: undefined }), request({ unknown: true }), { ...request(), [Symbol('bad')]: 1 }]) {
    assert.throws(() => captureProjectJobOutputRequest(value), { errorCode: 'project_job_output_invalid' });
  }
  assert.equal(touched, 0);
});

test('empty and disabled streams retain absolute cursors and task heads never read raw buffers', () => {
  const job = fixture(), value = captureProjectJobOutput(job, request());
  assert.equal(value.logs.text, ''); assert.deepEqual(value.events.items, []); assert.equal(value.buildId, null); assert.equal(value.snapshotId, null);
  assert.deepEqual(copy(validateProjectJobOutput(value, request())), copy(value));
  let touched = 0; for (const name of ['logs', 'events']) Object.defineProperty(job, name, { enumerable: true, get() { touched++; throw Error('Raw buffer was read'); } });
  assert.equal(captureProjectJobTask(job).jobId, id);
  const disabled = captureProjectJobOutput(job, request({ logLimit: 0, eventLimit: 0 }));
  assert.equal(disabled.logs.next, 0); assert.equal(disabled.events.next, 0); assert.equal(touched, 0);
  assert.equal(captureProjectJobTask(null), null);
});

test('pages expose eviction gaps and detached selected rows without replaying unavailable records', () => {
  const job = fixture('abcdef', [{ event: 'one', nested: { value: 1 } }, { event: 'two' }, { event: 'three' }], 10, 132);
  const first = captureProjectJobOutput(job, request({ logLimit: 2, eventLimit: 1 }));
  assert.equal(first.logs.from, 10); assert.equal(first.logs.gap, 10); assert.equal(first.logs.text, 'ab'); assert.equal(first.logs.next, 12);
  assert.equal(first.events.from, 132); assert.equal(first.events.gap, 132); assert.equal(first.events.next, 133); assert.equal(first.events.items[0].event, 'one');
  const next = captureProjectJobOutput(job, request({ logAfter: first.logs.next, eventAfter: first.events.next, logLimit: 2, eventLimit: 1 }));
  assert.equal(next.logs.text, 'cd'); assert.equal(next.events.items[0].event, 'two'); assert.equal(next.events.gap, 0);
  job.events[0].nested.value = 2; assert.equal(first.events.items[0].nested.value, 1); assert.ok(Object.isFrozen(first.events.items[0].nested));
  const paused = captureProjectJobOutput(job, request({ logLimit: 0, eventLimit: 0 }));
  assert.equal(paused.logs.from, 0); assert.equal(paused.logs.next, 0); assert.equal(paused.logs.gap, 0); assert.equal(paused.events.next, 0);
});

test('log cursors preserve valid surrogate pairs at both page and arbitrary requested boundaries', () => {
  const job = fixture('a😀b🦊c');
  const first = captureProjectJobOutput(job, request({ logLimit: 2, eventLimit: 0 })); assert.equal(first.logs.text, 'a'); assert.equal(first.logs.next, 1);
  const pair = captureProjectJobOutput(job, request({ logAfter: 1, logLimit: 2, eventLimit: 0 })); assert.equal(pair.logs.text, '😀'); assert.equal(pair.logs.next, 3);
  const inside = captureProjectJobOutput(job, request({ logAfter: 2, logLimit: 2, eventLimit: 0 })); assert.equal(inside.logs.from, 3); assert.equal(inside.logs.gap, 1); assert.equal(inside.logs.text, 'b');
  const end = captureProjectJobOutput(job, request({ logAfter: 4, logLimit: 2, eventLimit: 0 })); assert.equal(end.logs.text, '🦊'); assert.equal(end.logs.next, 6);
});

test('current job identity, counter arithmetic and ahead cursors fail closed', () => {
  const job = fixture('x', [{ event: 'ready' }]);
  assert.throws(() => captureProjectJobOutput(job, request({ jobId: other })), { errorCode: 'project_job_output_job_missing' });
  for (const extra of [{ logAfter: 2 }, { eventAfter: 2 }, { logAfter: 2, logLimit: 0 }]) assert.throws(() => captureProjectJobOutput(job, request(extra)), { errorCode: 'project_job_output_cursor_ahead' });
  const corrupted = copy(job); corrupted.retention.events.dropped = 1; assert.throws(() => captureProjectJobTask(corrupted), { errorCode: 'project_job_output_invalid' });
  job.plan = { buildId: other, snapshotId: 'ignored' }; const head = captureProjectJobTask(job); assert.equal(head.buildId, null); assert.equal(head.snapshotId, null);
});

test('raw event pages obey an inclusive UTF-8 response bound and never silently drop one oversized record', () => {
  const items = Array.from({ length: 8 }, (_, index) => ({ event: 'large', index, text: '中'.repeat(60000) })), job = fixture('', items);
  const first = captureProjectJobOutput(job, request({ logLimit: 0 }));
  assert.ok(first.events.items.length > 0 && first.events.items.length < items.length); assert.equal(first.events.next, first.events.items.length);
  assert.ok(new TextEncoder().encode(JSON.stringify(first)).length <= PROJECT_JOB_OUTPUT_LIMITS.bytes);
  const next = captureProjectJobOutput(job, request({ logLimit: 0, eventAfter: first.events.next })); assert.equal(next.events.items[0].index, first.events.next);
  assert.deepEqual(copy(validateProjectJobOutput(first, request({ logLimit: 0 }))), copy(first));
  assert.throws(() => captureProjectJobOutput(fixture('', [{ event: 'large', text: '中'.repeat(400000) }]), request({ logLimit: 0 })), { errorCode: 'project_job_output_limit' });
});

test('selected event JSON refuses getters, serializers, sparse rows and forged receipt metadata', () => {
  let touched = 0; const bad = { event: 'bad' }; Object.defineProperty(bad, 'value', { enumerable: true, get() { touched++; return 1; } });
  for (const value of [bad, { event: 'bad', toJSON() { touched++; return {}; } }, { event: 'bad', values: [, 1] }]) assert.throws(() => captureProjectJobOutput(fixture('', [value]), request()), { errorCode: 'project_job_output_invalid' });
  assert.equal(touched, 0);
  const receiptGetter = copy(captureProjectJobOutput(fixture('', [{ event: 'ready' }]), request()));
  Object.defineProperty(receiptGetter.events.items, '0', { enumerable: true, get() { touched++; return { event: 'bad' }; } });
  assert.throws(() => validateProjectJobOutput(receiptGetter, request()), { errorCode: 'project_job_output_invalid' }); assert.equal(touched, 0);
  const job = fixture('okay', [{ event: 'ready' }]), receipt = captureProjectJobOutput(job, request());
  for (const change of [value => { value.logs.next++; }, value => { value.events.gap++; }, value => { value.jobId = other; }, value => { value.events.items = [,]; }, value => { value.extra = 1; }]) {
    const forged = copy(receipt); change(forged); assert.throws(() => validateProjectJobOutput(forged, request()), { errorCode: 'project_job_output_invalid' });
  }
});


test('the UTF-8 response ceiling includes the exact boundary and rejects the next byte', () => {
  const job = fixture('', [{ event: 'raw', text: '' }]), query = request({ logLimit: 0 });
  const base = captureProjectJobOutput(job, { ...query, eventLimit: 0 });
  const fixed = new TextEncoder().encode(JSON.stringify(base)).length + new TextEncoder().encode(JSON.stringify(job.events[0])).length;
  job.events[0].text = 'a'.repeat(PROJECT_JOB_OUTPUT_LIMITS.bytes - fixed);
  const exact = captureProjectJobOutput(job, query);
  assert.equal(new TextEncoder().encode(JSON.stringify(exact)).length, PROJECT_JOB_OUTPUT_LIMITS.bytes);
  assert.equal(exact.events.next, 1); job.events[0].text += 'a';
  assert.throws(() => captureProjectJobOutput(job, query), { errorCode: 'project_job_output_limit' });
});
