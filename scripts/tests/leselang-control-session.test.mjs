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

test('the console rejects unsupported scopes and sends no proposal options for scoped reads', () => {
  const state = input(), session = createLeselangControlSession();
  for (const scope of ['host-task', 'object-actions', '', null]) {
    assert.equal(session.begin('catalog', { ...state, scope }), null);
  }
  for (const scope of ['menu-edit', 'behavior-state', 'film', 'film-motion']) {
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
  assert.equal(session.reviewedSourceChange, null);
  session.finish(command);
  assert.equal(session.begin('run', state), null);
});

test('input-map reviews require a trusted key, exact token, grant and matching scope', () => {
  const scoped = { ...input(), scope:'input-map' };
  const make = () => ({ ...proposal(), label:'[1] / keys / [1]', sourcePath:'documents/input/keyboard.json',
    propertyPath:'/properties/field-3', objectRevision:'sha256:'+'b'.repeat(64),sourceRevision:'sha256:'+'c'.repeat(64),
    beforeValue:'KeyR',afterValue:'KeyT', inputBinding:{ worldId:world.id,actionName:'restart',sharedWith:[],beforeText:'"KeyR"',
      sourceRange:{ start:10,end:16,exact:true,encoding:'utf-16',propertyPath:'/actions/0/keys/0' },
      afterSourceRevision:'sha256:'+'d'.repeat(64),revision:'sha256:'+'e'.repeat(64),proposalId:'proposal:'+'f'.repeat(64) } });
  for(const change of [p=>{delete p.inputBinding;},p=>{p.inputBinding.worldId='foreign';},p=>{p.inputBinding.beforeText='"KeyS"';},
    p=>{p.inputBinding.sourceRange.start++;},p=>{p.inputBinding.sharedWith=['restart'];},p=>{p.inputBinding.sourceRange.propertyPath='/actions/0/name';},
    p=>{p.inputBinding.sourceRange.exact=false;},p=>{p.inputBinding.sourceRange.exact='true';},
    p=>{p.inputBinding.proposalId=[p.inputBinding.proposalId];},p=>{p.propertyPath=[p.propertyPath];},
    p=>{p.inputBinding.sourceRange.propertyPath=[p.inputBinding.sourceRange.propertyPath];},p=>{p.afterValue='Escape';},p=>{p.inputBinding.revision=world.revision;}]) {
    const session=open(scoped,{...catalog(),scope:scoped.scope}), command=session.begin('run',scoped), p=make();change(p);
    assert.throws(()=>session.accept(command,scoped,{...result(),scope:scoped.scope,proposals:[p]}));
    assert.equal(session.hasReview,false);
  }
  const denied=open(scoped,{...catalog(),scope:scoped.scope,canPropose:false}), request=denied.begin('run',scoped);
  assert.equal(request.allowProposals,false);
  assert.throws(()=>denied.accept(request,scoped,{...result(),scope:scoped.scope,proposals:[make()]}),/read-only/);
  const session=open(scoped,{...catalog(),scope:scoped.scope}), run=session.begin('run',scoped);
  assert.ok(session.accept(run,scoped,{...result(),scope:scoped.scope,proposals:[make()]}));session.finish(run);
  const apply=session.begin('apply',scoped);
  assert.throws(()=>session.accept(apply,scoped,receipt()));
  assert.equal(session.reviewedSourceChange,null);
  assert.equal(session.applyRefusal(apply,{status:409,code:'leselang_world_changed',payload:{errorCode:'leselang_world_changed'}}),null);
  session.finish(apply);assert.equal(session.begin('apply',scoped),null);assert.equal(session.receipt,null);
});
