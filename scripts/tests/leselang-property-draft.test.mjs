import test from 'node:test';
import assert from 'node:assert/strict';
import { capturePropertyDraft, propertyDraftOperations } from '../../engine/leselang-property-draft.mjs';
import { createNodeLeselangRuntime } from '../lib/leselang-runtime.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { code, deferred, native, observe, propertyFixture, replace } from './helpers/leselang-property-fixture.mjs';

test('a property visit admits only the captured identity, step and grants', async t => {
  const { inspect, target, check, service } = await propertyFixture(t);
  const invalid = code('leselang_request_invalid');
  let reads = 0;
  for (const request of [
    { ...inspect, source: replace }, { ...inspect, step: 'check' }, { ...check(), source: '  ' },
    { ...check(), source: '雪'.repeat(2731) }, { ...check(), source: 'bad\0source' }, { ...check(), get source() { reads++; } },
    { ...inspect, allowObservation: 1 }, { ...inspect, allowDraft: 'yes' }, { ...inspect, arguments: {} },
    { ...check(), provider: 'remote' }, { ...check(), command: 'property.set' }, { ...check(), mode: 'apply' },
    { ...check(), target: { ...target, value: 'other' } }, { ...check(), target: { ...target, propertyPath: '/title' } },
    { ...check(), target: { ...target, get objectId() { reads++; } } },
    { ...check(), target: { ...target, objectRevision: null } },
  ]) await assert.rejects(service.run(request), invalid);
  assert.equal(reads, 0);
  const raw = { ...check(), target: { ...target } }, captured = capturePropertyDraft(raw);
  raw.target.worldId = raw.source = 'changed';
  assert.deepEqual(captured.target, target);
  assert.equal(captured.source, replace);
  assert.ok(Object.isFrozen(captured.target));
  assert.equal(propertyDraftOperations(false).length, 3);
  assert.equal(propertyDraftOperations(true).length, 4);
  assert.ok(propertyDraftOperations(true).every(schema => Object.isFrozen(schema.parameters)));
});

test('a denied draft, cancelled request or missing worker cannot reach a preview', async t => {
  const f = await propertyFixture(t, { ports: {
    runtime: createNodeLeselangRuntime({ resolveTool: async () => ({ available: false }) }),
  } });
  await assert.rejects(f.service.run({ ...f.check(), allowDraft: false }), code('leselang_proposal_forbidden'));
  await assert.rejects(f.service.run(f.inspect, { signal: AbortSignal.abort() }), code('leselang_cancelled'));
  await assert.rejects(f.service.run(f.inspect), code('leselang_worker_unavailable'));
  f.revoke();
  await assert.rejects(f.service.run(f.check()), code('leselang_proposal_forbidden'));
  assert.deepEqual(f.calls, []);
});

test('native draft reads only an opted-in saved field and cannot mint an apply ID', native, async t => {
  const f = await propertyFixture(t), before = await fingerprint(f.root);
  const ready = await f.service.run(f.inspect);
  assert.deepEqual(ready, { status: 'ready', scope: f.inspect.scope, target: f.target,
    kind: 'number', operations: propertyDraftOperations(false) });
  await assert.rejects(f.service.run(f.check(observe)), code('leselang_execution_failed'));
  const read = await f.service.run({ ...f.check(observe), allowObservation: true });
  assert.equal(read.action, 'observe');
  assert.equal(read.value, '100');
  for (const action of ['ask', 'unsupported']) {
    const note = '雪🚉 / 確認';
    const result = await f.service.run(f.check('fn main() = studio.draft.' + action + '(note: "' + note + '")'));
    assert.deepEqual(result, { scope: f.inspect.scope, status: 'verified', target: f.target, kind: 'number', action, note });
  }
  assert.deepEqual(f.calls, []);
  const checked = await f.service.run(f.check());
  assert.deepEqual(Object.keys(checked).sort(), ['action', 'kind', 'preview', 'scope', 'status', 'target', 'value']);
  assert.equal(checked.action, 'replace');
  assert.equal(checked.value, '125');
  assert.equal(checked.preview.beforeValue, '100');
  assert.deepEqual(f.calls, [{ ...f.target, command: 'property.set', mode: 'preview', value: '125',
    actorRef: { kind: 'tool', id: 'viento-leselang' } }]);
  await assert.rejects(f.service.apply(checked), code('leselang_request_invalid'));
  assert.deepEqual(await fingerprint(f.root), before);
});

test('native draft registry excludes World reads and writes, extra effects and invented receipts', native, async t => {
  const f = await propertyFixture(t);
  for (const expr of ['studio.world.summary()', 'studio.property.propose_set(object_id: "other", property_path: "x", value: "o")',
    'studio.draft.replace(value: 42)', 'studio.draft.observe()']) {
    await assert.rejects(f.service.run(f.check('fn main() = ' + expr)), error =>
      error.errorCode === 'leselang_execution_failed' && error.payload.dispatched === false && error.payload.diagnostics[0].phase === 'compile');
  }
  for (const expr of ['"forged"', 'bind(x: studio.draft.replace(value: "9"), body: "wrong")',
    'bind(x: studio.draft.ask(note: "wrong"), body: studio.draft.replace(value: "1"))',
    'studio.draft.ask(note: "")', 'studio.draft.ask(note: "' + 'a'.repeat(1025) + '")']) {
    await assert.rejects(f.service.run(f.check('fn main() = ' + expr)), code('leselang_draft_unverified'));
  }
  assert.deepEqual(f.calls, []);
  await assert.rejects(f.service.run(f.check('fn main() = studio.draft.replace(value: "no")')), code('world_property_value_invalid'));
  assert.equal(f.calls.length, 1);
  assert.equal(await f.read(), f.original);
});

test('native draft rechecks all saved identities and rejects a changed source', native, async t => {
  const f = await propertyFixture(t);
  for (const key of Object.keys(f.target)) {
    const wrong = key.endsWith('Revision') ? 'sha256:' + '1'.repeat(64) : key === 'propertyPath' ? '/properties/field-111' : 'other';
    await assert.rejects(f.service.run({ ...f.check(), target: { ...f.target, [key]: wrong } }), code('leselang_world_changed'));
  }
  await f.service.run(f.inspect);
  await f.edit();
  await assert.rejects(f.service.run(f.check()), code('leselang_world_changed'));
  assert.deepEqual(f.calls, []);
  assert.match(await f.read(), /生命：109/);
});

test('native draft verifies the preview identity and reads the source again after preview', native, async t => {
  for (const fault of ['command', 'change', 'revision', 'edited', 'revoked']) {
    const f = await propertyFixture(t, { async preview(command, execute) {
      const result = structuredClone(await execute(command));
      if (fault === 'command') result.proposal.commands[0].input.objectId = 'other';
      if (fault === 'change') result.change.afterValue = 'other';
      if (fault === 'revision') result.change.beforeSourceRevision = 'other';
      if (fault === 'edited') await f.edit();
      if (fault === 'revoked') f.revoke();
      return result;
    } });
    const expected = fault === 'edited' ? 'leselang_world_changed'
      : fault === 'revoked' ? 'leselang_proposal_forbidden' : 'leselang_preview_invalid';
    await assert.rejects(f.service.run(f.check()), code(expected));
    assert.deepEqual(f.calls.map(row => row.mode), ['preview']);
  }
});

test('native draft shares the control slot, stops on cancellation and releases the slot', native, async t => {
  const entered = deferred(), release = deferred(), controller = new AbortController();
  const f = await propertyFixture(t, { async preview(command, execute) {
    entered.resolve();
    await release.promise;
    return execute(command);
  } });
  const pending = f.service.run(f.check(), { signal: controller.signal });
  await entered.promise;
  await assert.rejects(f.service.run(f.inspect), code('leselang_busy'));
  controller.abort();
  release.resolve();
  await assert.rejects(pending, code('leselang_cancelled'));
  assert.equal((await f.service.run(f.inspect)).status, 'ready');
  assert.equal(await f.read(), f.original);
  f.service.dispose();
  await assert.rejects(f.service.run(f.inspect), code('leselang_closed'));
});

async function ordinaryProposal(f, value) {
  const result = await f.service.run({
    source: 'fn main(object: string, property: string, value: string) = studio.property.propose_set(object_id: object, property_path: property, value: value)',
    arguments: { object: f.target.objectId, property: f.target.propertyPath, value },
    expectedWorldId: f.target.worldId, expectedRevision: f.target.baseRevision, allowProposals: true,
  });
  return { proposalId: result.proposals[0].id };
}

test('native proposal confirms the saved revision once, including normalized input and unchanged values', native, async t => {
  const f = await propertyFixture(t);
  const draft = await f.service.run(f.check(replace.replace('125', ' 125 ')));
  assert.equal(draft.value, '125');
  assert.equal(f.calls[0].value, '125');
  const proposal = await ordinaryProposal(f, draft.value);
  const saved = await f.service.apply(proposal);
  assert.equal(saved.status, 'applied');
  assert.equal(saved.result.revision, draft.preview.revision);
  assert.equal(saved.result.change.afterSourceRevision, draft.preview.afterSourceRevision);
  assert.equal(await f.read(), f.original.replace('生命：100', '生命：125'));
  await assert.rejects(f.service.apply(proposal), code('leselang_proposal_missing'));
  assert.deepEqual(f.calls.map(row => row.mode), ['preview', 'preview', 'apply']);
  const direct = await propertyFixture(t);
  const padded = await ordinaryProposal(direct, ' 125 ');
  const published = await direct.service.apply(padded);
  assert.equal(published.result.change.afterValue, '125');
  assert.equal(await direct.read(), direct.original.replace('生命：100', '生命： 125 '));
  const g = await propertyFixture(t);
  const noop = await ordinaryProposal(g, '100');
  assert.equal((await g.service.apply(noop)).status, 'unchanged');
  assert.equal(await g.read(), g.original);
});

test('native application consumes the ID on a lost receipt, mismatched response or concurrent source edit', native, async t => {
  for (const failure of ['lost', 'wrong text', 'wrong revision', 'other author', 'no write']) {
    const f = await propertyFixture(t, { async preview(command, execute) {
      if (command.mode !== 'apply') return execute(command);
      if (failure === 'no write') return { ...await execute({ ...command, mode: 'preview' }), status: 'applied' };
      const result = await execute(command);
      if (failure === 'lost') throw Error('lost reply');
      if (failure === 'wrong text') result.change.afterText = 'other';
      if (failure === 'wrong revision') result.revision = result.baseRevision;
      if (failure === 'other author') await f.edit('137');
      return result;
    } });
    const request = await ordinaryProposal(f, '125');
    await assert.rejects(f.service.apply(request), error =>
      error.errorCode === 'leselang_apply_unknown' && error.payload.outcome === 'unknown'
      && error.payload.proposalId === request.proposalId, failure);
    await assert.rejects(f.service.apply(request), code('leselang_proposal_missing'));
    assert.deepEqual(f.calls.map(row => row.mode), ['preview', 'apply']);
    const saved = failure === 'no write' ? '100' : failure === 'other author' ? '137' : '125';
    assert.equal(await f.read(), f.original.replace('生命：100', '生命：' + saved));
  }
});
