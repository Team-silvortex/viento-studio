import test from 'node:test';
import assert from 'node:assert/strict';
import { createLeselangControlSession } from '../../engine/leselang-control-session.mjs';

const world = { id: 'world:one', revision: 'sha256:' + 'a'.repeat(64) };
const input = () => ({ context: { available: true, editable: true, sourceToken: 'editor-one' },
  scope: 'world', source: 'fn main(title: string) = title', arguments: '{ "title": "夏" }' });
const catalog = () => ({ supported: true, available: true, canPropose: true, operations: [], world: { ...world } });
const proposal = () => ({ id: 'proposal-one', command: 'property.set', objectId: 'object-one',
  sourcePath: 'documents/hero.md', propertyPath: 'title', objectRevision: 'record-one', sourceRevision: 'source-one',
  expiresAt: 2e12, baseRevision: world.revision, beforeValue: '春', afterValue: '夏' });
const result = () => ({ status: 'verified', world, proposals: [proposal()], report: { effects: 1 } });
const receipt = () => ({ status: 'applied', proposalId: 'proposal-one', result: { status: 'applied' } });

function open(state, data = catalog()) {
  const session = createLeselangControlSession();
  const command = session.begin('catalog', state);
  assert.ok(session.accept(command, state, data));
  assert.ok(session.finish(command));
  return session;
}

function review(state) {
  const session = open(state), command = session.begin('run', state), response = result();
  assert.ok(session.accept(command, state, response));
  assert.ok(session.finish(command));
  response.proposals[0].id = 'replacement';
  assert.equal(session.approved(state).id, 'proposal-one');
  return session;
}

test('the saved World, scope, run grant and raw named inputs are captured before transport', () => {
  const state = input(), directory = catalog(), session = open(state, directory);
  directory.world.revision = 'replacement';
  const command = session.begin('run', state);
  assert.deepEqual(command, { action: 'run', source: state.source, arguments: { title: '夏' },
    expectedWorldId: world.id, expectedRevision: world.revision, allowProposals: true });
  assert.throws(() => { command.arguments.title = 'new'; }, TypeError);
  for (const variant of [{ scope: 'film' }, { source: state.source + ' ' },
    { arguments: '{"title":"夏"}' }, { context: { ...state.context, sourceToken: 'other' } }]) {
    assert.equal(session.current(command, { ...state, ...variant }), false);
  }
  assert.equal(session.begin('catalog', state), null);
  assert.equal(session.hasReview, false);
});

test('a cancelled request cannot admit a late report or release its identical successor', () => {
  const state = input(), session = open(state);
  const old = session.begin('run', state);
  assert.ok(session.revoke());
  const fresh = session.begin('run', state);
  assert.deepEqual(fresh, old);
  assert.equal(session.accept(old, state, result()), false);
  assert.equal(session.finish(old), false);
  assert.equal(session.phase, 'run');
  assert.equal(session.report, null);
  assert.ok(session.accept(fresh, state, { ...result(), proposals: [] }));
  assert.equal(session.accept(fresh, state, result()), false);
  assert.ok(session.finish(fresh));
  assert.equal(session.hasReview, false);
});

test('a run requires proposal authority from the catalog, captured command and current editor', () => {
  for (const denied of ['catalog', 'request', 'response']) {
    const state = input(), session = open(state, { ...catalog(), canPropose: denied !== 'catalog' });
    state.context.editable = denied !== 'request';
    const command = session.begin('run', state);
    assert.equal(command.allowProposals, denied === 'response');
    state.context.editable = denied !== 'response';
    assert.throws(() => session.accept(command, state, result()), /read-only/);
    session.finish(command);
    assert.equal(session.begin('apply', state), null);
    assert.equal(session.report, null);
  }
});

test('the console only selects its four scopes and sends no proposal options for scoped reads', () => {
  const state = input(), session = createLeselangControlSession();
  for (const scope of ['host-task', 'object-actions', '', null]) {
    assert.equal(session.begin('catalog', { ...state, scope }), null);
  }
  for (const scope of ['menu-edit', 'film', 'film-motion']) {
    const scoped = { ...state, scope };
    const current = open(scoped, { ...catalog(), canPropose: false, scope });
    assert.equal(current.begin('run', state), null);
    const command = current.begin('run', scoped);
    assert.equal(command.scope, scope);
    assert.ok(!Object.hasOwn(command, 'allowProposals'));
    assert.throws(() => current.accept(command, scoped, { ...result(), scope }), /read-only/);
    assert.equal(current.hasReview, false);
  }
});

test('an uncertain apply consumes the review and invalidates the catalog until a fresh read', () => {
  for (const response of [null, { ...receipt(), result: { status: 'unchanged' } }]) {
    const state = input(), session = review(state);
    const command = session.begin('apply', state);
    assert.deepEqual(command, { action: 'apply', proposalId: 'proposal-one' });
    assert.equal(session.revoke({ reset: true }), false);
    assert.equal(session.begin('apply', state), null);
    assert.equal(session.begin('catalog', state), null);
    if (response) {
      assert.throws(() => session.accept(command, state, response), /receipt/);
      assert.equal(session.accept(command, state, receipt()), false);
    }
    session.finish(command);
    assert.equal(session.receipt, null);
    assert.equal(session.begin('apply', state), null);
    assert.equal(session.begin('run', state), null);
    assert.deepEqual(session.begin('catalog', state), { action: 'catalog' });
  }
});

test('a confirmed receipt survives switching projects without authorizing a refresh of the new one', () => {
  const state = input(), session = review(state);
  const command = session.begin('apply', state);
  state.context.sourceToken = 'other';
  assert.ok(session.accept(command, state, receipt()));
  assert.equal(session.owns(state), false);
  assert.deepEqual(session.receipt, receipt());
  session.finish(command);
  assert.equal(session.begin('run', state), null);
});
