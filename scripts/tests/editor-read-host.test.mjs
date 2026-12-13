import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocumentFieldDraft } from '../lib/document-field-draft.mjs';
import { deferred, editorHarness } from './editor-harness.mjs';
import { dialogHarness } from './dialog-harness.mjs';

// Deliberately ignore cancellation in the transport. The host must both send
// the signal and reject any obsolete result that is already in flight.
function transport() {
  const calls = [];
  function read({ signal }) {
    const pending = deferred();
    calls.push({ ...pending, signal });
    return pending.promise;
  }
  return { calls, read };
}

test('source preview aborts on selection changes, including a return to the original row', async () => {
  const { calls, read } = transport();
  const { runtime, doc, state, source } = await editorHarness({ readDocSource: read });
  for (const name of ['markActiveItem', 'setModeUi']) runtime[name] = () => {};
  runtime.logRuntimeErrorOrMessage = (_label, error) => { throw error; };
  delete doc._sourceCachedText;
  const other = { ...doc, path: 'rule/other', sourcePath: 'design-data/design-rules/other.md' };
  state.docs.push(other); runtime.rebuildDocPathCaches(state.docs);
  runtime.selectDoc(doc.path);
  assert.equal(calls[0].signal.aborted, false);
  runtime.selectDoc(other.path);
  assert.equal(calls[0].signal.aborted, true);
  runtime.selectDoc(doc.path);
  assert.equal(calls[1].signal.aborted, true); assert.equal(calls[2].signal.aborted, false);
  calls[2].resolve({ content: 'current', version: '3' });
  await new Promise(setImmediate);
  assert.equal(source.value, 'current');
  calls[0].resolve({ content: 'obsolete', version: '1' });
  calls[1].resolve({ content: 'other', version: '2' });
  await new Promise(setImmediate);
  assert.equal(doc._sourceVersion, '3'); assert.equal(doc._sourceCachedText, 'current');
  assert.equal(source.value, 'current'); assert.equal(other._sourceCachedText, undefined);
});

test('catalog retry aborts the previous request and only the latest result replaces the index', async () => {
  const { calls, read } = transport();
  const { runtime, state } = await editorHarness({ loadDocIndexPayload: read });
  runtime.renderFilteredDocs = () => {};
  runtime.logRuntimeErrorOrMessage = (_label, error) => { throw error; };
  const result = name => ({ payload: { workspace: { name }, docs: [
    { path: 'rule/' + name, category: 'rule', source: { path: 'design-data/design-rules/' + name + '.md' } },
  ] } });
  const previous = runtime.loadData({ throwOnError: true });
  assert.equal(calls[0].signal.aborted, false);
  const retry = runtime.loadData({ isRetryAttempt: true, forceCacheBust: true, throwOnError: true });
  assert.equal(calls[0].signal.aborted, true); assert.equal(calls[1].signal.aborted, false);
  calls[1].resolve(result('current')); await retry;
  const accepted = state.docs;
  calls[0].resolve(result('obsolete')); await previous;
  assert.equal(state.docs, accepted); assert.equal(state.workspace.name, 'current');
  assert.equal(runtime.getDocByPath('rule/current'), accepted[0]);
  assert.equal(runtime.getDocByPath('rule/obsolete'), null);
});

test('changing template aborts transport and its stale completion cannot release a newer load', async () => {
  const { calls, read } = transport();
  const { runtime, state, source } = await editorHarness({ loadTemplateContent: read });
  const previous = runtime.enterCreateMode();
  assert.equal(calls[0].signal.aborted, false);
  const next = runtime.setCreateTypeState('item');
  assert.equal(calls[0].signal.aborted, true); assert.equal(calls[1].signal.aborted, false);
  calls[0].resolve('obsolete'); await previous;
  assert.equal(state.isLoadingTemplate, true); assert.notEqual(source.value, 'obsolete');
  calls[1].resolve('current'); await next;
  assert.equal(state.isLoadingTemplate, false); assert.equal(state.activeCreateType, 'item');
  assert.equal(source.value, 'current');
});

test('reopening fields on identical text cancels the old load and preserves edits made after retry', async () => {
  const { calls, read } = transport(), ui = await dialogHarness('app-services');
  const { runtime, state, doc } = await editorHarness({
    document: ui.document, window: ui.runtime.window,
    loadDocumentFields: (_content, _path, _type, signal) => read({ signal }),
  });
  const content = '# 属性\n\n生命：100\n';
  doc._sourceCachedText = content;
  runtime.readDocSource = async () => ({ content, version: '1' });
  await runtime.enterEditMode();
  const previous = runtime.enterFieldEditMode();
  assert.equal(calls[0].signal.aborted, false);
  runtime.resetDocEditorState();
  assert.equal(calls[0].signal.aborted, true);
  await runtime.enterEditMode();
  const retry = runtime.enterFieldEditMode();
  assert.equal(calls[1].signal.aborted, false);
  calls[1].resolve(createDocumentFieldDraft(content, doc.sourcePath)); await retry;
  const input = ui.element('docFieldEditor').querySelector('.doc-field-input');
  input.value = '250'; input.dispatch('input');
  calls[0].resolve(createDocumentFieldDraft(content, doc.sourcePath)); await previous;
  assert.equal(state.editInputMode, 'fields'); assert.equal(state.isLoadingFields, false);
  assert.equal(ui.element('docFieldEditor').querySelector('.doc-field-input'), input);
  assert.equal(runtime.getCurrentEditContent(), content.replace('100', '250'));
  assert.equal(state.editHasUnsavedChanges, true);
});
