import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createProjectLifecycle } from '../../engine/editor-lifecycle.mjs';
import { createEditorReads } from '../../engine/editor-reads.mjs';
import { guardEditorUnload } from '../../web/modules/app-editor-events.js';
import { editorHarness, deferred } from './editor-harness.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

test('project and module decisions do not import browser code or concrete views', async () => {
  for (const name of ['editor-lifecycle', 'editor-module-ports', 'studio-composition', 'editor-view']) {
    await exclude('engine/' + name + '.mjs', /^(?!engine\/|yaml$|node_modules\/yaml\/)/);
  }
  await exclude('web/modules/app-studio-assembly.js', /^web\//);
});

test('one host captures startup options before mounting and keeps a single editor even during reentry', async () => {
  const ready = deferred(), editor = {}, calls = [];
  const lifecycle = createProjectLifecycle({ mount(options) {
    calls.push(options);
    assert.equal(lifecycle.start(), first);
    return ready.promise;
  } });
  const features = { export: false };
  const first = lifecycle.start({ features });
  features.export = true;
  assert.equal(lifecycle.start({ features }), first);
  ready.resolve(editor);
  assert.equal(await first, editor);
  assert.equal(await lifecycle.start(), editor);
  assert.deepEqual(calls, [{ features: { export: false } }]);
});

test('a partly mounted page reports the original error on repeated initialization without rebinding', async () => {
  let count = 0;
  const error = Error('failed view');
  const h = await editorHarness({ setupStudioSystem() { count++; throw error; } });
  for (let i = 0; i < 2; i++) await assert.rejects(h.runtime.initApp(), caught => caught === error);
  assert.equal(count, 1);
});

test('backend probes supersede old permissions and late failures without changing the current source', async () => {
  const probes = [], applied = [];
  const h = await editorHarness({
    detectEditBackendAvailability({ signal }) {
      const probe = deferred(); probes.push({ ...probe, signal }); return probe.promise;
    },
  });
  h.begin('Unchanged');
  h.runtime.applied = applied;
  vm.runInContext('studioSystem = { updateCapabilities: payload => applied.push(payload), refreshMedia() {} }', h.runtime);
  const first = h.runtime.detectEditBackend(), second = h.runtime.detectEditBackend(), last = h.runtime.detectEditBackend();
  assert.deepEqual(probes.map(item => item.signal.aborted), [true, true, false]);
  const payload = { leselangControl: false };
  probes[2].resolve({ available: true, payload });
  assert.equal(await last, true);
  probes[0].resolve({ available: true, payload: { leselangControl: true } });
  probes[1].reject(Error('obsolete probe'));
  assert.equal(await first, false);
  assert.equal(await second, false);
  assert.deepEqual(applied, [payload]);
  assert.equal(h.runtime.leselangControlContext().available, false);
  assert.equal(h.source.value, 'Unchanged');
});

function setupIndex(h) {
  h.runtime.renderFilteredDocs = () => {};
  h.runtime.logRuntimeErrorOrMessage = () => {};
  h.runtime.formatTime = () => '';
}
const index = (workspace, path, sourcePath) => ({ payload: { workspace,
  docs: [{ path, category: 'rule', source: { path: sourcePath } }] } });

test('project observers see one coherent index and draft even when a callback requests another refresh', async () => {
  const workspace = { id: 'one' }, another = deferred(), seen = [], rendered = [];
  const h = await editorHarness();
  setupIndex(h);
  h.state.workspace = workspace;
  h.begin('saved\n', '1');
  h.source.value += 'draft'; h.runtime.refreshEditSessionDirtyState();
  const path = h.doc.sourcePath;
  let calls = 0, next;
  h.runtime.loadDocIndexPayload = () => ++calls === 1 ? index(workspace, 'first', path) : another.promise;
  h.runtime.renderFilteredDocs = () => rendered.push(h.state.activePath);
  h.runtime.observeProject = current => {
    const row = h.runtime.getActiveDoc();
    assert.equal(h.state.docs[0], row);
    assert.equal(row, h.runtime.getDocBySourcePath(path));
    assert.equal(row._sourceCachedText, 'saved\n');
    assert.equal(h.state.activeEditPath, row.path);
    assert.equal(h.state.workspace, current);
    seen.push(row.path);
    if (!next) next = h.runtime.loadData({ throwOnError: true });
  };
  vm.runInContext('studioSystem = { updateProject: observeProject, refreshMedia() {} }', h.runtime);
  await h.runtime.loadData({ throwOnError: true });
  assert.deepEqual(seen, ['first']);
  assert.deepEqual(rendered, []);
  another.resolve(index(workspace, 'second', path)); await next;
  assert.deepEqual(seen, ['first', 'second']);
  assert.deepEqual(rendered, ['second']);
  assert.equal(h.source.value, 'saved\ndraft');
  assert.ok(h.state.editHasUnsavedChanges);
});

test('project switch releases authored labels and cached templates even at identical paths', async () => {
  let body = 'template A', label = 'Rule A', id = 'one', reads = 0;
  const h = await editorHarness({ loadTemplateContent: () => { reads++; return body; } });
  setupIndex(h);
  const original = vm.runInContext('CATEGORY_LABELS.rule', h.runtime);
  h.runtime.loadDocIndexPayload = () => index({ id, documentTypes: [
    ...(label ? [{ id: 'rule', label }] : []),
    { id: 'unit', label: 'Type', templateSource: 'templates/shared.md' },
  ] }, 'row', h.doc.sourcePath);
  await h.runtime.loadData({ throwOnError: true });
  assert.equal(vm.runInContext('CATEGORY_LABELS.rule', h.runtime), label);
  assert.equal(await h.runtime.loadCreateTypeTemplate('unit'), body);
  assert.equal(await h.runtime.loadCreateTypeTemplate('unit'), body);
  label = null; id = 'two'; body = 'template B';
  await h.runtime.loadData({ throwOnError: true });
  assert.equal(vm.runInContext('CATEGORY_LABELS.rule', h.runtime), original);
  assert.equal(await h.runtime.loadCreateTypeTemplate('unit'), body);
  assert.equal(reads, 2);
});

test('an old source abort listener starting a newer load prevents the superseded catalog from committing', async () => {
  const reads = createEditorReads(), catalogs = [], commits = [];
  const lifecycle = createProjectLifecycle({
    reads, observe: () => ({}), loading() {}, normalize: row => row,
    read() { const read = deferred(); catalogs.push(read); return read.promise; },
    invalidate() { reads.source.cancel(); }, commit: value => commits.push(value.workspace.id),
    present() {}, failed(error) { throw error; },
  });
  let replacement;
  reads.source.begin().signal.addEventListener('abort', () => { replacement = lifecycle.refresh(); });
  const old = lifecycle.refresh();
  catalogs[0].resolve({ workspace: { id: 'old' }, docs: [] });
  await old;
  assert.deepEqual(commits, []);
  catalogs[1].resolve({ workspace: { id: 'new' }, docs: [] });
  await replacement;
  assert.deepEqual(commits, ['new']);
});

test('World and Build release only their own busy state, and browser exit protects pending writes', async () => {
  const h = await editorHarness(), ports = h.runtime.editorModulePorts();
  const document = { querySelector: () => null };
  const blocked = () => {
    const event = { preventDefault() { this.prevented = true; } };
    guardEditorUnload(event, document, { writing: h.runtime.isEditorWriteBusy() });
    return !!event.prevented;
  };
  ports.build.setBusy(true); ports.world.setBusy(true); ports.build.setBusy(false);
  assert.ok(blocked());
  assert.ok(ports.world.getContext().busy);
  ports.world.setBusy(false);
  assert.equal(blocked(), false);
  assert.equal(ports.scene3d.applyDraft, undefined);
  assert.equal(ports.scene3dObjects.applyDraft, h.runtime.applyScene3DObjectsDraft);
  assert.equal(ports.scene3dRemoval.applyDraft, h.runtime.applyScene3DRemovalDraft);
});

test('unsaved source permits only a granted discussion reply through a separate project-generation port', async () => {
  const calls = [], command = { action: 'run', scope: 'assistant-reply', allowReply: true, step: 'inspect' };
  const h = await editorHarness({ detectEditBackendAvailability: async () => ({ available: true,
    payload: { leselangControl: true, leselangAssistant: true } }), requestLeselangControl: data => calls.push(data) });
  setupIndex(h);
  const { leselang } = h.runtime.editorModulePorts();
  assert.throws(() => leselang.discussion.request(command), { errorCode: 'leselang_reply_forbidden' });
  h.state.workspace = { id: 'private' };
  h.begin();
  await h.runtime.detectEditBackend();
  h.state.editHasUnsavedChanges = true;
  const port = leselang.discussion;
  assert.ok(Object.isFrozen(port));
  assert.deepEqual(Object.keys(port.getContext()).sort(), ['available', 'busy', 'sourceToken']);
  assert.equal(port.getContext().available, true);
  assert.throws(() => leselang.request(command), { errorCode: 'leselang_editor_unavailable' });
  for (const patch of [{ action: 'apply' }, { scope: 'property-draft' }, { allowReply: false }, { target: {} }, { allowProposals: true }]) {
    assert.throws(() => port.request({ ...command, ...patch }));
  }
  port.request(command);
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [command]);
});

test('a foreign index suspends Lese and World, then a recovered project requires a fresh source token', async () => {
  const h = await editorHarness({ detectEditBackendAvailability: async () => ({ available: true, payload: { leselangControl: true } }),
    requestLeselangControl: () => assert.fail('foreign project must not dispatch') });
  setupIndex(h);
  const ports = h.runtime.editorModulePorts(), workspace = { id: 'original' };
  h.state.workspace = workspace;
  h.begin();
  await h.runtime.detectEditBackend();
  const before = ports.leselang.getContext();
  assert.ok(before.available); assert.equal(before.dirty, false);
  h.runtime.loadDocIndexPayload = () => index({ id: 'other' }, h.doc.path, h.doc.sourcePath);
  await assert.rejects(h.runtime.loadData({ throwOnError: true }), /目录不属于/);
  assert.equal(ports.world.isProjectReady(), false);
  assert.equal(ports.leselang.getContext().available, false);
  assert.throws(() => ports.leselang.request({ action: 'catalog' }), { errorCode: 'leselang_editor_unavailable' });
  h.runtime.loadDocIndexPayload = () => index(workspace, h.doc.path, h.doc.sourcePath);
  await h.runtime.loadData({ throwOnError: true });
  assert.ok(ports.world.isProjectReady());
  assert.ok(ports.leselang.getContext().available);
  assert.notEqual(ports.leselang.getContext().sourceToken, before.sourceToken);
});

test('invalid type metadata cannot install a new project over the last accepted index', async () => {
  const h = await editorHarness(); setupIndex(h);
  const old = h.state.workspace = { id: 'A' };
  const previous = h.state.docs;
  for (const documentTypes of [{}, [null], [{ label: 'unnamed' }]]) {
    h.runtime.loadDocIndexPayload = () => index({ id: 'B', documentTypes }, 'other', h.doc.sourcePath);
    await assert.rejects(h.runtime.loadData({ throwOnError: true }));
    assert.equal(h.state.workspace, old);
    assert.equal(h.state.docs, previous);
    assert.equal(h.runtime.getActiveDoc(), h.doc);
  }
});

test('a refreshed catalog cannot silently assign a different type to a new draft', async () => {
  const h = await editorHarness(); setupIndex(h);
  const old = h.state.workspace = { id: 'A', documentTypes: [{ id: 'original', label: 'Original' }] };
  await h.runtime.enterCreateMode();
  h.source.value = 'Draft'; h.runtime.refreshEditSessionDirtyState();
  h.runtime.loadDocIndexPayload = () => index({ id: 'A', documentTypes: [{ id: 'new', label: 'New' }] }, 'other', h.doc.sourcePath);
  await assert.rejects(h.runtime.loadData({ throwOnError: true }), /文档类型/);
  assert.equal(h.state.activeCreateType, 'original');
  assert.equal(h.state.workspace, old);
  assert.equal(h.source.value, 'Draft');
});

test('changing projects resets old search, selection and the previous file preview', async () => {
  const h = await editorHarness(); setupIndex(h);
  h.state.workspace = { id: 'A' };
  h.state.activeTab = 'rule';
  h.source.value = 'previous document';
  h.element('searchInput').value = 'previous project only';
  h.runtime.loadDocIndexPayload = () => ({ payload: { workspace: { id: 'B' }, docs: [] } });
  await h.runtime.loadData({ throwOnError: true });
  assert.equal(h.state.activeTab, 'all');
  assert.equal(h.element('searchInput').value, '');
  assert.equal(h.source.value, '');
  assert.equal(h.state.activePath, '');
});

test('dirty template authority remains separate from saved field, console and discussion requests', async () => {
  let granted = false;
  const calls = [], command = { action: 'run', scope: 'workload-draft', allowDraft: true, kinds: ['string'], step: 'inspect' };
  const h = await editorHarness({ detectEditBackendAvailability: async () => ({ available: true,
    payload: { leselangControl: true, leselangAssistant: true, leselangWorkload: granted } }),
    requestLeselangControl: data => calls.push(data) });
  setupIndex(h);
  h.state.workspace = { id: 'private' };
  h.begin();
  await h.runtime.detectEditBackend();
  const { leselang } = h.runtime.editorModulePorts(), port = leselang.workload;
  assert.ok(Object.isFrozen(port));
  assert.throws(() => port.request(command));
  h.state.editInputMode = 'fields';
  assert.throws(() => port.request(command));
  granted = true;
  await h.runtime.detectEditBackend();
  h.state.editHasUnsavedChanges = true;
  assert.throws(() => leselang.request(command), { errorCode: 'leselang_editor_unavailable' });
  assert.throws(() => leselang.discussion.request(command));
  for (const patch of [{ action: 'apply' }, { scope: 'property-draft' }, { scope: 'assistant-reply' }, { target: {} },
    { allowDraft: false }, { allowObservation: true }, { allowProposals: true }, { kinds: [] }]) {
    assert.throws(() => port.request({ ...command, ...patch }));
  }
  assert.throws(() => port.request({ ...command, localInputs: true }), { errorCode: 'leselang_workload_forbidden' });
  port.request(command);
  h.state.isSaving = true;
  assert.throws(() => port.request(command));
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [command]);
});
