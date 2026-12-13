import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createEditorSourcePorts } from '../../engine/editor-source-ports.mjs';
import { editorHarness } from './editor-harness.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

const original = '\ufeff原文\r\n';
const hash = value => createHash('sha256').update(value).digest('hex');

test('tool observations stay portable and project only their live capabilities', async () => {
  await exclude('engine/editor-source-ports.mjs', /^(?!engine\/editor-workspace\.mjs$)/);
  const row = { path: 'room' };
  const editor = { document: row, source: 'docs-standard\\rooms\\A.JSON', editPath: 'room',
    editing: true, creating: false, mode: 'source', canEdit: true, busy: false,
    loadToken: 1, draftEpoch: 2, content: original, baseline: { content: original, version: 'v1' }, save() {} };
  const flags = { available: true, usageAvailable: true, targetsAvailable: true, spaceAvailable: true,
    referencesAvailable: true, audioTracksAvailable: true, animationClipsAvailable: true, resourcesAvailable: true,
    token: 'replacement', document: {}, save() {}, writeDraft() {}, focus() {} };
  const tools = createEditorSourcePorts({ readEditor: () => editor });
  const expected = { document: row, sourcePath: 'rooms/A.JSON', token: '1:2', content: original,
    baseline: original, version: 'v1', editable: true, creating: false, busy: false, available: true };
  const extensions = {
    behavior: { sourceJSON: true, audioTracksAvailable: true, animationClipsAvailable: true, referencesAvailable: true },
    audio: { sourceJSON: true, resourcesAvailable: true, usageAvailable: true },
    animation: { sourceJSON: true, targetsAvailable: true, usageAvailable: true },
    physics: { sourceJSON: true, targetsAvailable: true, spaceAvailable: true },
    animationStateScript: { sourceTXT: false },
    scriptUsage: { sourceTXT: false },
  };
  for (const [name, fields] of Object.entries(extensions)) {
    const host = tools[name](() => flags);
    const snapshot = host.getState();
    assert.deepEqual(snapshot, { ...expected, ...fields });
    assert.equal(snapshot.document, row);
  }
  const usage = tools.scriptUsage(() => flags);
  const before = usage.getState();
  Object.assign(editor, { draftEpoch: 3, source: '/scripts//scene.TXT', mode: 'fields', busy: true });
  flags.available = 'true';
  assert.deepEqual(usage.getState(), { ...expected, token: '1:3', sourcePath: 'scripts/scene.TXT',
    editable: false, busy: true, sourceTXT: true, available: false });
  assert.equal(before.token, '1:2');
  editor.creating = true;
  assert.equal(usage.getState().sourcePath, '');
  assert.equal(usage.getState().sourceTXT, false);
});

test('initApp gives only audio a byte digest and script usage no draft or focus authority', async () => {
  const hosts = {}, stop = Error('captured hosts');
  const capture = name => options => { hosts[name] = options; return {}; };
  const h = await editorHarness({
    createSceneBehaviorSourceHost: capture('behavior'), createSceneAudioSourceHost: capture('audio'),
    createSceneAnimationSourceHost: capture('animation'), createScenePhysics2DSourceHost: capture('physics'),
    createAnimationStateScriptSourceHost: capture('table'), createScriptUsageSourceHost: capture('usage'),
    setupStudioSystem: async () => { throw stop; }, writeDoc: () => assert.fail('a draft must never save'),
  });
  await assert.rejects(h.runtime.initApp(), error => error === stop);
  assert.deepEqual(Object.keys(hosts.usage).sort(), ['digest', 'getState', 'inspectUsage', 'navigateSource']);
  const bytes = new Uint8Array([0, 255, 128]);
  assert.equal(await hosts.audio.digestBytes(bytes), hash(bytes));
  h.begin(original, '1');
  h.runtime.setSourceEditorContent(original);
  const labels = { behavior: '行为', audio: '声音', animation: '动画', physics: '物理', table: '动画' };
  for (const [name, label] of Object.entries(labels)) {
    const host = hosts[name];
    assert.equal(await host.digest(original), hash(original));
    assert.equal('digestBytes' in host, name === 'audio');
    assert.equal('readAudioBytes' in host, name === 'audio');
    assert.equal(host.getState().baseline, original);
    const token = host.getState().token;
    Object.assign(h.source, { selectionStart: 1, selectionEnd: 5, scrollTop: 15, scrollLeft: 7, focused: false });
    host.writeDraft('短文');
    assert.equal(host.getState().content, '短文');
    assert.equal(host.getState().baseline, original);
    assert.notEqual(host.getState().token, token);
    assert.equal(h.state.editHasUnsavedChanges, true);
    assert.equal(h.element('docEditStatus').textContent, label + '修改已应用到原文草稿；尚未保存。');
    assert.deepEqual([h.source.selectionStart, h.source.selectionEnd, h.source.scrollTop, h.source.scrollLeft], [1, 2, 15, 7]);
    assert.equal(h.source.focused, false);
    host.focus();
    assert.equal(h.source.focused, true);
    host.writeDraft(original);
    assert.equal(host.getState().content, original);
    assert.equal(h.state.editHasUnsavedChanges, false);
    assert.equal(h.element('docEditStatus').textContent, label + '修改已应用；文本与已保存版本一致。');
  }
});
