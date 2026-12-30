import test from 'node:test';
import assert from 'node:assert/strict';
import { editorViewState } from '../../engine/editor-view.mjs';
import { createEditorView } from '../../web/modules/app-editor-view.js';
import { bindEditorEvents } from '../../web/modules/app-editor-events.js';
import { editorHarness, Element } from './editor-harness.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

const editable = { mode: 'edit', editBackendAvailable: true, isCreatePathValid: true };
const selected = { hasDocument: true, canEdit: true, canUseBlocks: true };

for (const observed of [true, false]) test(`${observed ? 'pane' : 'window'} resize respects reading, IME and focus changes`, () => {
  const window = new EventTarget(), document = new EventTarget(), frames = [], revealed = [];
  window.requestAnimationFrame = callback => frames.push(callback);
  const panel = new EventTarget(), source = new Element('textarea'), field = new Element('textarea');
  const fields = new Element(), blocks = new Element(), block = new Element('textarea'), wrap = new Element();
  fields.appendChild(field); blocks.appendChild(block);
  const panes = [], frame = new Element();
  panel.closest = () => frame;
  let notify, layouts = 0;
  if (observed) window.ResizeObserver = class {
    constructor(callback) { notify = callback; }
    observe(pane) { panes.push(pane); }
  };
  bindEditorEvents({ window, document, elements: {
    searchInput: new Element('input'), editPanelEl: panel, editEditorEl: source, editFieldEditorEl: fields,
    docEditorWrapEl: wrap, editBlockEditorEl: blocks,
  } }, { sidebar() {}, resize() { layouts++; }, keydown() {}, interaction() {}, revealInput: () => revealed.push(document.activeElement) });
  if (observed) assert.deepEqual(panes, [wrap, blocks, fields, frame]);
  const resize = (target = frame) => observed ? notify([{ target }]) : window.dispatchEvent(new Event('resize'));
  const flush = () => frames.splice(0).forEach(frame => frame());
  document.activeElement = source;
  resize(wrap); resize();
  assert.equal(frames.length, 1);
  flush();
  assert.deepEqual(revealed, [source]);
  resize();
  document.activeElement = field;
  flush();
  for (const type of ['wheel', 'touchmove']) {
    resize();
    panel.dispatchEvent(new Event(type));
    flush(); resize(); flush();
    panel.dispatchEvent(new Event('input'));
  }
  const compose = type => {
    const event = new Event(type);
    Object.defineProperty(event, 'target', { value: document.activeElement });
    document.dispatchEvent(event);
  };
  compose('compositionstart');
  resize(fields); flush();
  compose('compositionend');
  document.activeElement = new Element('textarea');
  resize(); flush();
  assert.deepEqual(revealed, [source]);
  document.activeElement = field;
  resize(); flush();
  assert.deepEqual(revealed, [source, field]);
  document.activeElement = block;
  layouts = 0;
  panel.dispatchEvent(new Event('wheel'));
  resize(blocks); flush();
  panel.dispatchEvent(new Event('input'));
  compose('compositionstart');
  resize(blocks); flush();
  assert.equal(layouts, 2, 'blocks still need their new heights');
  assert.deepEqual(revealed, [source, field]);
  compose('compositionend');
  resize(blocks); flush();
  assert.deepEqual(revealed, [source, field, block]);
});

test('a narrow drawer never overwrites the wide editor directory choice', () => {
  for (const startNarrow of [false, true]) for (const collapsed of [false, true]) {
    let resize;
    const media = { matches: startNarrow, addEventListener(type, fn) { if (type === 'change') resize = fn; } };
    const window = { matchMedia: () => media, addEventListener() {} };
    const button = new Element('button'), el = new Element('input');
    const view = createEditorView({ sidebarToggleBtnEl: button }, {}, text => text);
    const sidebar = value => view.layout(editorViewState({ ...editable, isSidebarCollapsed: value }));
    bindEditorEvents({ document: { addEventListener() {} }, window,
      elements: { sidebarToggleBtnEl: button, searchInput: el } }, { inSession: () => true, sidebar });
    const wide = () => resize({ matches: false });
    const expanded = () => button.getAttribute('aria-expanded') === 'true';
    if (startNarrow) { assert.equal(expanded(), false); wide(); }
    assert.equal(expanded(), true);
    sidebar(collapsed);
    resize({ matches: true });
    assert.equal(expanded(), false);
    sidebar(!collapsed); // The temporary drawer has its own state.
    wide();
    assert.equal(expanded(), !collapsed);
  }
});

test('editor snapshots do not depend on the browser or hand author content to controls', async () => {
  await exclude('engine/editor-view.mjs', /^(?!engine\/)/);
  await exclude('web/modules/app-editor-view.js', /app-(runtime|state|doc-service|studio-system)\.js/);
  const state = Object.freeze({ ...editable, docs: [{ content: 'private text' }], activePath: 'private path',
    editBlockDrafts: ['private blocks'], workspace: { id: 'private workspace' }, isEditing: true });
  const view = editorViewState(state, selected);
  assert.doesNotMatch(JSON.stringify(view), /private/);
  assert.equal(view.modeStatus, 'editActive');
  assert.equal(view.edit.enabled, true);
  assert.equal(view.create.visible, false);
  assert.equal(view.save.enabled, true);
  assert.equal(view.blocksEnabled, true);
});

test('new projects allow creation without a selection and read-only documents never expose edit', () => {
  const empty = editorViewState(editable);
  assert.equal(empty.modeStatus, 'editNoDoc');
  assert.equal(empty.create.enabled, true);
  const readOnly = editorViewState(editable, { ...selected, canEdit: false });
  assert.equal(readOnly.modeStatus, 'editDocReadonly');
  assert.equal(readOnly.edit.visible, false);
  assert.equal(readOnly.rebuild.enabled, false);
  const unavailable = editorViewState({ ...editable, editBackendAvailable: false, isCreating: true }, selected);
  assert.equal(unavailable.modeStatus, 'unavailable');
  assert.equal(unavailable.editModeEnabled, false);
  assert.equal(unavailable.session, false);
  assert.equal(unavailable.input, null);
  assert.equal(unavailable.save.enabled, false);
  assert.equal(unavailable.create.visible, false);
});

test('switches and cancellation remain available during reads only, including Lese and film activity', () => {
  const state = { ...editable, isEditing: true, isCreating: true };
  const read = editorViewState({ ...state, isLoadingTemplate: true });
  assert.equal(read.cancel.enabled, true);
  assert.equal(read.typeEnabled, true);
  assert.equal(read.pathEnabled, false);
  assert.equal(read.browseEnabled, true);
  assert.equal(read.save.enabled, false);
  for (const [flags, options, progress] of [
    [{ isSaving: true }, {}, 'save'], [{ isImportingMedia: true }, {}, 'media'],
    [{ isRebuilding: true }, {}, 'rebuild'], [{}, { automation: true }, 'save'],
    [{}, { rendering: true }, 'export'],
  ]) {
    const write = editorViewState({ ...state, ...flags }, options);
    assert.equal(write.progress, progress);
    assert.equal(write.cancel.enabled, false);
    assert.equal(write.typeEnabled, false);
    assert.equal(write.browseEnabled, false);
    assert.equal(write.save.enabled, false);
  }
  const invalid = editorViewState({ ...state, isCreatePathValid: false });
  assert.equal(invalid.pathEnabled, true);
  assert.equal(invalid.save.enabled, false);
});

test('a partial DOM adapter accepts a snapshot without needing the app runtime or a workspace', () => {
  const button = new Element('button'), label = new Element('span');
  const adapter = createEditorView({ sidebarToggleBtnEl: button, sidebarToggleLabelEl: label }, {}, text => text);
  adapter.layout(editorViewState({ ...editable, isSidebarCollapsed: true }));
  assert.equal(button.hidden, false);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.equal(label.textContent, '显示目录');
  adapter.layout(editorViewState({ ...editable, mode: 'browse' }));
  assert.equal(button.hidden, true);
});

test('a busy repaint restores the idle label, shortcuts and all toolbar controls', async () => {
  const h = await editorHarness();
  h.runtime.refreshEditButtons();
  h.state.isLoadingSource = true; h.runtime.syncEditorBusyUi();
  for (const key of ['docEditBtn', 'docCreateBtn', 'docRebuildBtn']) assert.ok(h.element(key).disabled, key);
  h.state.isLoadingSource = false; h.runtime.syncEditorBusyUi();
  for (const key of ['docEditBtn', 'docCreateBtn', 'docRebuildBtn']) assert.equal(h.element(key).disabled, false, key);
  h.begin();
  const save = h.element('docSaveBtn');
  const before = [save.textContent, save.getAttribute('title')];
  h.state.isSaving = true; h.runtime.syncEditorBusyUi();
  assert.equal(save.textContent, '保存中…');
  assert.equal(save.getAttribute('title'), '保存中…');
  h.state.isSaving = false; h.runtime.syncEditorBusyUi();
  assert.deepEqual([save.textContent, save.getAttribute('title')], before);
  assert.equal(h.source.readOnly, false);
  assert.equal(h.element('docEditPanel').getAttribute('aria-busy'), 'false');
});

test('render the source input before focusing it when returning from block editing', async () => {
  const h = await editorHarness();
  h.begin('A\r\n\r\nB');
  h.runtime.setEditInputMode('blocks');
  assert.equal(h.element('docEditorWrap').hidden, true);
  const seen = [];
  h.source.focus = () => seen.push([h.source.disabled, h.element('docEditorWrap').hidden]);
  h.runtime.setEditInputMode('source');
  assert.deepEqual(seen, [[false, false]]);
  assert.equal(h.runtime.getCurrentEditContent(), 'A\r\n\r\nB');
});

test('leaving a document retires the active input and its accessibility state', async () => {
  const h = await editorHarness();
  h.begin(); h.runtime.setEditInputMode('blocks');
  const button = h.element('docEditBlockModeBtn');
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  h.runtime.exitEditMode({ skipUnsavedConfirm: true });
  for (const id of ['docEditBlockModeBtn', 'docEditSourceModeBtn', 'docEditFieldModeBtn']) {
    assert.equal(h.element(id).getAttribute('aria-pressed'), 'false', id);
    assert.equal(h.element(id).classList.contains('doc-btn-active'), false, id);
    assert.equal(h.element(id).disabled, true, id);
  }
  assert.equal(h.element('docEditorWrap').hidden, true);
});

test('finishing an index rebuild does not unlock actions still held by another operation', async () => {
  const h = await editorHarness({ rebuildDocIndex: async () => {} });
  h.runtime.loadData = async () => { h.state.isExporting = true; };
  h.runtime.logRuntimeErrorOrMessage = (_context, error) => { throw error; };
  await h.runtime.rebuildIndexForDoc(h.doc);
  assert.equal(h.state.isRebuilding, false);
  assert.equal(h.element('docRebuildBtn').disabled, true);
  assert.equal(h.element('modeEditBtn').getAttribute('aria-disabled'), 'true');
  h.state.isExporting = false;
  h.runtime.refreshEditButtons();
  assert.equal(h.element('docRebuildBtn').disabled, false);
  assert.equal(h.element('modeEditBtn').getAttribute('aria-disabled'), 'false');
});
