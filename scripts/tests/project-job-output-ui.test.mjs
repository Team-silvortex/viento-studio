import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as turn } from 'node:timers/promises';
import { captureProjectJobOutput } from '../../engine/project-job-output.mjs';
import { createProjectJobOutputController } from '../../web/modules/app-project-job-output.js';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { PROJECT_BUILD_API_PATH } from '../../engine/project-build-contract.mjs';
import { formatMessage } from '../../web/i18n/messages.js';

const id = index => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
const backendId = 'org.viento.godot4';
const backend = { format: 'viento-execution-backend', schemaVersion: 1, id: backendId, version: '0.2.0', label: 'Output UI fixture',
  platforms: ['linux'], plans: [{ kind: 'scene2d', schemaVersion: 1, runtimeProtocolVersion: 1 }], capabilities: ['scene2d'],
  execution: { build: true, headlessLogic: true, windowPreview: true, windowCapture: false, offscreenRender: false, embeddedViewport: false, gpuCompute: false }, extensions: [] };
const retention = (logs, events, logTotal = logs.length, eventTotal = events.length) => ({
  logs: { unit: 'utf16-code-units', limit: 32768, total: logTotal, retained: logs.length, dropped: logTotal - logs.length },
  events: { unit: 'records', limit: 128, total: eventTotal, retained: events.length, dropped: eventTotal - events.length },
});
const event = index => ({ event: 'behavior', instanceId: id(3), bindingId: id(4), name: `event-${index}`, arguments: [index, '<script>literal</script>'] });
const job = (logs = 'private log 😀', events = [event(1)], extra = {}) => ({ id: id(1), backendId, buildId: id(2), snapshotId: 'sha256:' + 'a'.repeat(64),
  kind: 'run', status: 'running', phase: 'tool', sceneId: id(5), diagnostics: [], logs, events, retention: retention(logs, events), ...extra });
const compact = value => { const { logs, events, ...rest } = value; return { ...rest, output: { format: 'viento-project-job-output-reference', schemaVersion: 1 } }; };
const deferred = () => { let resolve, reject; return { promise: new Promise((yes, no) => { resolve = yes; reject = no; }), resolve, reject }; };
const flush = async () => { for (let index = 0; index < 8; index++) await turn(); };
function fixture(initial = job(), request) {
  const context = { token: 'dialog:1/backend/scene', pulse: 1, visible: true, logsOpen: false, job: compact(initial) }, calls = [];
  let current = initial, changes = 0;
  const controller = createProjectJobOutputController({ request: (input, options) => { calls.push({ input, signal: options.signal }); return request ? request(input, options) : captureProjectJobOutput(current, input); }, onChange: () => { changes++; } });
  return { context, calls, controller, get changes() { return changes; },
    update(next = current, patch = {}) { current = next; Object.assign(context, { job: compact(next) }, patch); return controller.update(context); },
  };
}

test('visible build reads event deltas while logs remain undemanded', async () => {
  const f = fixture(); f.update(); await flush();
  assert.equal(f.calls.length, 1); assert.equal(f.calls[0].input.logLimit, 0); assert.equal(f.calls[0].input.eventLimit, 128);
  assert.equal(f.controller.view().logs, ''); assert.equal(f.controller.view().events[0].name, 'event-1'); assert.equal(f.controller.view().partial, false);
  f.update(undefined, { pulse: 2 }); await flush(); assert.equal(f.calls.length, 1, 'unchanged poll retransmits no raw output');
  f.update(undefined, { logsOpen: true }); await flush();
  assert.equal(f.calls.length, 2); assert.equal(f.calls[1].input.logAfter, 0); assert.equal(f.calls[1].input.eventAfter, 1);
  assert.equal(f.controller.view().logs, 'private log 😀');
});

test('appended output advances independent cursors without replaying event history', async () => {
  const first = job('first', [event(1)]), f = fixture(first); f.update(undefined, { logsOpen: true }); await flush();
  const next = job('first second', [event(1), event(2)]); f.update(next, { pulse: 2 }); await flush();
  assert.equal(f.calls[1].input.logAfter, 5); assert.equal(f.calls[1].input.eventAfter, 1);
  assert.equal(f.controller.view().logs, 'first second'); assert.deepEqual(f.controller.view().events.map(item => item.name), ['event-1', 'event-2']);
  f.update(next, { pulse: 3 }); await flush(); assert.equal(f.calls.length, 2);
});

test('host retention floors evict local prefixes and preserve exact retained suffixes', async () => {
  const history = Array.from({ length: 1250 }, (_, index) => event(index + 1));
  const first = job('a'.repeat(32768), history.slice(1072, 1200)); first.retention = retention(first.logs, first.events, 40000, 1200);
  const f = fixture(first); f.update(undefined, { logsOpen: true }); await flush();
  assert.equal(f.controller.view().events.length, 128); assert.equal(f.controller.view().events[0].name, 'event-1073');
  const next = job('b'.repeat(32768), history.slice(-128)); next.retention = retention(next.logs, next.events, 72768, 1250);
  f.update(next, { pulse: 2 }); await flush(); const view = f.controller.view();
  assert.equal(view.logs.length, 32768); assert.equal(view.logs, next.logs); assert.equal(view.events.length, 128);
  assert.equal(view.events[0].name, 'event-1123'); assert.equal(view.events.at(-1).name, 'event-1250');
  assert.equal(view.retention.events.dropped, 1122); assert.equal(view.retention.logs.dropped, 40000);
});

test('suite reset clears a prior case even when the cumulative total does not change', async () => {
  const first = job('', Array.from({ length: 128 }, (_, index) => event(index + 5)), { kind: 'suite' }); first.retention = retention('', first.events, 0, 132);
  const f = fixture(first); f.update(); await flush(); assert.equal(f.controller.view().events.length, 128);
  const cleared = job('', [], { kind: 'suite' }); cleared.retention = retention('', [], 0, 132);
  f.update(cleared, { pulse: 2 }); await flush(); assert.equal(f.controller.view().events.length, 0); assert.equal(f.calls.length, 1);
  const next = job('', [event(133), event(134)], { kind: 'suite' }); next.retention = retention('', next.events, 0, 134);
  f.update(next, { pulse: 3 }); await flush(); assert.equal(f.calls[1].input.eventAfter, 132); assert.deepEqual(f.controller.view().events.map(item => item.name), ['event-133', 'event-134']);
});

test('an older packet cannot revive events evicted by a newer compact poll', async () => {
  const first = job('', Array.from({ length: 128 }, (_, index) => event(index + 1))), held = deferred(); let requests = 0;
  const next = job('', Array.from({ length: 128 }, (_, index) => event(index + 273))); next.retention = retention('', next.events, 0, 400);
  const f = fixture(first, input => ++requests === 1 ? held.promise : captureProjectJobOutput(next, input));
  f.update(); await flush(); const old = captureProjectJobOutput(first, f.calls[0].input);
  f.update(next, { pulse: 2 }); held.resolve(old); await flush();
  assert.equal(f.controller.view().events.length, 128); assert.equal(f.controller.view().events[0].name, 'event-273'); assert.equal(f.controller.view().retention.events.dropped, 272);
  f.update(first, { pulse: 3 }); await flush(); assert.equal(f.controller.view().events[0].name, 'event-273'); assert.equal(f.controller.view().retention.events.total, 400);
});

for (const change of ['dialog', 'backend', 'job', 'selection']) test(`late output is rejected after ${change} ownership changes`, async () => {
  const waiting = [], first = job(), next = job('new', [event(9)]);
  if (change === 'backend') next.backendId = 'org.viento.bevy'; if (change === 'job') next.id = id(9);
  const f = fixture(first, input => { const pending = deferred(); waiting.push({ input, pending }); return pending.promise; });
  f.update(); await flush(); const firstReply = captureProjectJobOutput(first, waiting[0].input);
  f.update(next, { token: change === 'dialog' || change === 'selection' ? 'new-owner' : f.context.token, pulse: 2 }); await flush();
  assert.equal(f.calls[0].signal.aborted, true); assert.equal(waiting.length, 2);
  waiting[1].pending.resolve(captureProjectJobOutput(next, waiting[1].input)); await flush(); waiting[0].pending.resolve(firstReply); await flush();
  assert.equal(f.controller.view().events.length, 1); assert.equal(f.controller.view().events[0].name, 'event-9');
});

test('closing or switching to preview aborts only output and releases cached fragments', async () => {
  const held = deferred(), f = fixture(job(), () => held.promise); f.update(); await flush();
  const reply = captureProjectJobOutput(job(), f.calls[0].input); f.update(undefined, { visible: false });
  assert.equal(f.calls[0].signal.aborted, true); held.resolve(reply); await flush(); assert.equal(f.controller.view().events.length, 0);
  assert.equal(f.calls.length, 1); f.controller.close(); assert.equal(f.controller.view().owner, ''); assert.equal(f.controller.view().loaded.logs, 0);
});

test('closing raw details aborts a pending log read but keeps already verified event data', async () => {
  const full = job(), held = deferred(); let reads = 0;
  const f = fixture(full, input => ++reads === 1 ? captureProjectJobOutput(full, input) : held.promise);
  f.update(); await flush(); f.update(undefined, { logsOpen: true }); await flush();
  const old = captureProjectJobOutput(full, f.calls[1].input); f.update(undefined, { logsOpen: false }); held.resolve(old); await flush();
  assert.equal(f.calls[1].signal.aborted, true); assert.equal(f.controller.view().logs, ''); assert.equal(f.controller.view().events.length, 1);
});

test('partial bounded pages wait for a later pulse or explicit read-more action', async () => {
  const full = job('', Array.from({ length: 9 }, (_, index) => ({ event: 'fixture', index, payload: 'x'.repeat(130000) }))), f = fixture(full);
  f.update(); await flush(); assert.equal(f.calls.length, 1); assert.ok(f.controller.view().events.length < 9); assert.equal(f.controller.view().partial, true);
  f.controller.refresh(); await flush(); assert.equal(f.calls.length, 2); assert.equal(f.controller.view().events.length, 9); assert.equal(f.controller.view().partial, false);
});

test('a failed read never consumes cursors, invokes a write or falls back to full status', async () => {
  let broken = true; const full = job(), f = fixture(full, input => { if (broken) throw Object.assign(Error('unavailable'), { errorCode: 'read_failed' }); return captureProjectJobOutput(full, input); });
  f.update(); await flush(); assert.equal(f.calls.length, 1); assert.equal(f.controller.view().error, 'read_failed'); assert.equal(f.controller.view().events.length, 0);
  broken = false; f.controller.refresh(); await flush(); assert.equal(f.calls[1].input.eventAfter, 0); assert.equal(f.controller.view().events.length, 1); assert.equal(f.controller.view().error, '');
});

test('foreign backend or build identity in an otherwise valid packet is rejected', async () => {
  const full = job(), foreign = { ...full, buildId: id(88) }, f = fixture(full, input => captureProjectJobOutput(foreign, input));
  f.update(); await flush(); assert.match(f.controller.view().error, /identity changed/); assert.equal(f.controller.view().events.length, 0);
});

test('malformed compact counters disable output requests instead of inventing complete empty history', async () => {
  const full = job(), f = fixture(full); full.retention.events.total = -1; f.update(full); await flush();
  assert.equal(f.calls.length, 0); assert.equal(f.controller.view().invalid, true); assert.equal(f.controller.view().retention.events, null);
});

async function panel({ initial = job(), hold, statusError } = {}) {
  let current = initial, language = 'zh-CN'; const calls = [], listeners = [];
  const h = await dialogHarness('app-project-build', {
    PROJECT_BUILD_API_PATH, t: (key, ...values) => formatMessage(language, key, ...values), onLanguageChange: listener => listeners.push(listener),
    fetchJsonApiRequest: async (url, options = {}) => {
      const query = new URL(url, 'http://localhost').searchParams;
      calls.push({ url, options });
      if (query.get('output') === '1') {
        const input = Object.fromEntries([...query].filter(([key]) => key !== 'output').map(([key, value]) => [key, key === 'jobId' ? value : Number(value)]));
        return { payload: hold ? await hold(input, options) : captureProjectJobOutput(current, input) };
      }
      if (statusError) throw Error('status read failed');
      return { payload: { supported: true, available: true, platform: 'linux', backend,
        scenes: [{ id: id(5), title: 'Output fixture', sourcePath: 'documents/scene.json' }], latestBuild: null, job: compact(current) } };
    },
  });
  const controller = h.runtime.setupProjectBuild({ getContext: () => ({ editable: true, path: 'documents/scene.json' }) });
  controller.setAvailable(true, [], { scenePreview: true }); h.element('projectBuildBtn').click(); await flushDialogs();
  return { ...h, calls, controller, set(value) { current = value; }, language(value) { language = value; listeners.forEach(listener => listener(value)); },
    outputs: () => calls.filter(call => call.url.includes('output=1')) };
}

test('integrated compact panel reads visible behavior events and formats logs only after details open', async () => {
  const h = await panel();
  assert.equal(h.calls[0].url, PROJECT_BUILD_API_PATH + '?raw=0&refresh=1');
  assert.equal(h.outputs().length, 1);
  assert.equal(h.element('projectBuildBehaviorEventList').children.length, 1); assert.ok(!h.element('projectBuildLogs').textContent.includes('private log'));
  assert.equal(h.element('projectBuildLogRetention').hidden, false); assert.match(h.element('projectBuildLogRetention').textContent, /UTF-16/);
  const pre = h.element('projectBuildLogs'), details = h.element('projectBuildRaw'); details.open = true; details.dispatch('toggle'); await flushDialogs();
  assert.equal(h.outputs().length, 2); assert.ok(pre.textContent.includes('private log 😀')); assert.ok(pre.textContent.includes('<script>literal</script>')); assert.equal(pre.children.length, 0);
  pre.focus(); pre.scrollTop = 50; const rows = h.element('projectBuildBehaviorEventList').children.slice();
  h.element('projectBuildRefresh').click(); await flushDialogs();
  assert.equal(h.calls.at(-1).url, PROJECT_BUILD_API_PATH + '?raw=0&refresh=1');
  assert.equal(h.outputs().length, 2); assert.equal(h.document.activeElement, pre); assert.equal(pre.scrollTop, 50);
  assert.equal(h.element('projectBuildRaw'), details); assert.equal(h.element('projectBuildLogs'), pre); assert.deepEqual(h.element('projectBuildBehaviorEventList').children, rows);
  for (const locale of ['en', 'ja']) { h.language(locale); assert.equal(h.document.activeElement, pre); assert.equal(h.element('projectBuildRaw').open, true); }
});

test('integrated preview tab and closed dialog stop output reads while main status polling remains', async () => {
  const held = [], full = job(); const h = await panel({ hold: (input, options) => { const pending = deferred(); held.push({ input, options, pending }); return pending.promise; } });
  assert.equal(held.length, 1); h.element('projectBuildTabPreview').click(); assert.equal(held[0].options.signal.aborted, true);
  held[0].pending.resolve(captureProjectJobOutput(full, held[0].input)); await flushDialogs(); assert.equal(h.element('projectBuildBehaviorEventList').children.length, 0);
  h.element('projectBuildTabBuild').click(); await flushDialogs(); assert.equal(held.length, 2); h.element('projectBuildClose').click(); await flushDialogs(); assert.equal(held[1].options.signal.aborted, true);
  held[1].pending.resolve(captureProjectJobOutput(full, held[1].input)); await flushDialogs(); assert.equal(h.element('projectBuildLogs').textContent, '');
  assert.ok(h.timers.size, 'existing running status poll is preserved'); const [timer, callback] = [...h.timers][0]; h.timers.delete(timer); callback(); await flushDialogs();
  assert.equal(held.length, 2); assert.equal(h.calls.at(-1).url, PROJECT_BUILD_API_PATH + '?raw=0');
});

test('compact status errors are not retried as a full-raw request', async () => {
  const h = await panel({ statusError: true }); assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].url, PROJECT_BUILD_API_PATH + '?raw=0&refresh=1');
  assert.equal(h.outputs().length, 0);
  assert.equal(h.element('projectBuildError').hidden, false);
});

test('a fresh ownership guard rejects a reply before an asynchronous close event runs', async () => {
  let visible = true; const held = deferred(), full = job(); let request;
  const controller = createProjectJobOutputController({ request: input => { request = input; return held.promise; }, isCurrent: () => visible });
  controller.update({ token: 'dialog-1', pulse: 1, visible: true, logsOpen: false, job: compact(full) }); await flush();
  visible = false; held.resolve(captureProjectJobOutput(full, request)); await flush(); assert.equal(controller.view().events.length, 0);
});

test('legacy full job DTOs never invoke the output port and keep existing raw presentation', async () => {
  let calls = 0; const value = job(), controller = createProjectJobOutputController({ request: () => { calls++; throw Error('legacy must not read output'); } });
  controller.update({ token: 'legacy', pulse: 1, visible: true, logsOpen: false, job: value }); await flush();
  assert.equal(calls, 0); assert.equal(controller.view().compact, false); assert.equal(controller.view().logs, value.logs); assert.equal(controller.view().events.length, value.events.length);
});
