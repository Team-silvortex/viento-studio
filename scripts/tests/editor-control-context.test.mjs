import test from 'node:test';
import assert from 'node:assert/strict';
import { editorActivity } from '../../engine/editor-session.mjs';
import { createLeselangControlSession } from '../../engine/leselang-control-session.mjs';
import { editorHarness } from './editor-harness.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

async function openEditor() {
  let grant = true;
  const calls = [];
  const h = await editorHarness({
    detectEditBackendAvailability: async () => ({ available: true, payload: { leselangControl: grant } }),
    requestLeselangControl: payload => { calls.push(payload); },
  });
  await h.runtime.detectEditBackend();
  h.begin('unchanged', '1');
  const ports = h.runtime.editorModulePorts();
  return {
    ...h, ports, calls, read: ports.leselang.getContext,
    setGrant(value) { grant = value; return h.runtime.detectEditBackend(); },
  };
}

test('control observations have no adapter dependency or author text in the response', async () => {
  await exclude('engine/editor-control-context.mjs', /./);
  const { read } = await openEditor();
  assert.deepEqual(Object.keys(read()).sort(), ['available', 'busy', 'creating', 'dirty', 'editable', 'sourceToken']);
  assert.ok(!JSON.stringify(read()).includes('unchanged'));
});

test('independent locks remain visible while a host checks its own activity', () => {
  const keys = ['isSaving', 'isRebuilding', 'isImportingMedia', 'isExporting', 'isConfiguringProject', 'isMutatingWorld',
    'isLoadingSource', 'isLoadingTemplate', 'isLoadingFields'];
  const own = { world: 'isMutatingWorld', film: 'rendering', control: 'automation' };
  for (const owner of [undefined, ...Object.keys(own), 'unknown']) {
    for (let mask = 0; mask < 2 ** (keys.length + 2); ++mask) {
      const flags = [...keys, 'rendering', 'automation'];
      const selected = flags.filter((_, index) => mask & (1 << index));
      const state = Object.fromEntries(selected.map(key => [key, true]));
      const other = selected.filter(key => key !== own[owner]);
      assert.deepEqual(editorActivity(state, state.rendering, state.automation, owner),
        { busy: !!other.length, writing: other.some(key => !key.startsWith('isLoading')) });
    }
  }
});

test('World and Build retain independent ownership while a console operation is pending', async () => {
  const { ports, read, runtime } = await openEditor();
  const initial = read();
  ports.leselang.setBusy(true);
  assert.equal(read().busy, false);
  assert.equal(ports.world.getContext().nonWorldBusy, true);
  assert.equal(runtime.isEditorWriteBusy(), true);
  ports.build.setBusy(true);
  ports.world.setBusy(true);
  ports.leselang.setBusy(false);
  assert.equal(ports.world.getContext().nonWorldBusy, false);
  ports.build.setBusy(false);
  assert.equal(read().busy, true);
  ports.world.setBusy(false);
  assert.equal(runtime.isEditorBusy(), false);
  assert.deepEqual(read(), initial);
});

test('editing and undo between two control reads revokes a reviewed proposal even with the same bytes', async () => {
  const { read, source, runtime } = await openEditor();
  const input = () => ({ context: read(), scope: 'world', source: 'fn main() = 1', arguments: '{}' });
  const world = { id: 'world:fixture', revision: 'sha256:' + 'a'.repeat(64) };
  const session = createLeselangControlSession();
  const load = session.begin('catalog', input());
  assert.ok(session.accept(load, input(), { supported: true, available: true, canPropose: true, operations: [], world }));
  assert.ok(session.finish(load));
  const run = session.begin('run', input());
  const proposal = { id: 'review', command: 'property.set', baseRevision: world.revision,
    objectId: 'one', sourcePath: 'documents/character.md', propertyPath: 'title', objectRevision: '1', sourceRevision: '1',
    expiresAt: 2e12, beforeValue: 'A', afterValue: 'B' };
  assert.ok(session.accept(run, input(), { status: 'verified', world, proposals: [proposal], report: { effects: 1 } }));
  assert.ok(session.finish(run));

  const before = read();
  runtime.refreshEditSessionDirtyState();
  assert.deepEqual(read(), before);
  assert.equal(session.approved(input()).id, 'review');
  // Do not poll the console between these two editor inputs.
  const saved = source.value;
  source.value += '!';
  runtime.refreshEditSessionDirtyState();
  source.value = saved;
  runtime.refreshEditSessionDirtyState();
  assert.equal(read().dirty, false);
  assert.notEqual(read().sourceToken, before.sourceToken);
  assert.equal(session.begin('apply', input()), null);
  assert.equal(session.begin('run', input()), null);
  assert.ok(session.begin('catalog', input()));
});

test('a direct input change before publication blocks dispatch while preserving the draft', async () => {
  const { ports, calls, read, state, source } = await openEditor();
  const before = read();
  source.value += '!';
  assert.equal(state.editHasUnsavedChanges, false);
  assert.equal(read().dirty, true);
  assert.throws(() => ports.leselang.request({ action: 'catalog' }), { errorCode: 'leselang_editor_unavailable' });
  assert.deepEqual(calls, []);
  assert.ok(source.value.endsWith('!'));
  assert.notEqual(read().sourceToken, before.sourceToken);
});

test('observing a revoked grant cannot revive an older control review after regrant', async () => {
  const { read, setGrant, ports, calls } = await openEditor();
  const before = read();
  await setGrant(false);
  assert.equal(read().available, false);
  assert.throws(() => ports.leselang.request({ action: 'catalog' }), { errorCode: 'leselang_editor_unavailable' });
  await setGrant(true);
  assert.equal(read().available, true);
  assert.notEqual(read().sourceToken, before.sourceToken);
  assert.deepEqual(calls, []);
});


test('all five source tools receive the same live text context and no persistence port', async () => {
  const h = await editorHarness(), mounted = new Map();
  const names = ['History', 'Indentation', 'Position', 'Search', 'Diagnostic'];
  h.bindPage(Object.fromEntries(names.map(name => ['setupSource' + name, ports => {
    assert.ok(!mounted.has(name));
    mounted.set(name, ports);
  }])));
  assert.equal(mounted.size, names.length);
  for (const [name, ports] of mounted) {
    const expected = ['container', 'getContext', 'textarea'];
    if (name === 'History') {
      expected.push('historyPanel');
      assert.equal(ports.historyPanel, h.element('docEditPanel'));
    }
    assert.deepEqual(Object.keys(ports).sort(), expected.sort());
    assert.equal(ports.textarea, h.source);
    assert.equal(ports.container, mounted.get('History').container);
    assert.equal(ports.getContext().editable, false);
  }
  h.begin('first', '1');
  const first = h.runtime.sourceEditorContext().sourceToken;
  for (const ports of mounted.values()) {
    assert.equal(ports.getContext().sourceToken, first);
    assert.equal(ports.getContext().editable, true);
  }
  const diagnostic = mounted.get('Diagnostic');
  assert.equal(diagnostic.getContext().visible, true);
  h.state.editInputMode = 'fields';
  assert.equal(diagnostic.getContext().visible, false);
  for (const ports of mounted.values()) assert.equal(ports.getContext().editable, false);
  h.state.editInputMode = 'source';
  h.runtime.setSourceEditorContent('reloaded');
  for (const ports of mounted.values()) assert.notEqual(ports.getContext().sourceToken, first);
});

test('a passive preview can finish during a catalog read without reauthorizing another document', async () => {
  const h = await editorHarness({
    detectEditBackendAvailability: async () => ({ available: true, payload: { leselangControl: true } }),
  });
  await h.runtime.detectEditBackend();
  const read = h.runtime.editorModulePorts().leselang.getContext;
  const input = () => ({ context: read(), scope: 'world', source: 'fn main() = 1', arguments: '{}' });
  const session = createLeselangControlSession();
  const before = read();
  const command = session.begin('catalog', input());
  assert.ok(command);
  h.runtime.setSourceEditorContent('cached source');
  assert.equal(h.state.isEditing, false);
  assert.equal(h.state.isCreating, false);
  assert.deepEqual(read(), before);
  assert.equal(session.current(command, input()), true);
  h.state.activePath = 'other';
  assert.notEqual(read().sourceToken, before.sourceToken);
  assert.equal(session.current(command, input()), false);
});

test('replacing the input in a real edit session still revokes a catalog even with identical text', async () => {
  const { runtime, read } = await openEditor();
  const before = read();
  runtime.setSourceEditorContent('unchanged');
  assert.equal(read().dirty, false);
  assert.notEqual(read().sourceToken, before.sourceToken);
});
