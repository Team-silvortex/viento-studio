import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createReadSlot } from '../../../engine/editor-reads.mjs';
import { createSourceNavigator } from '../../../engine/editor-navigation.mjs';
import { createEditorScene } from '../../../web/modules/app-editor-scene.js';
import { deferred } from '../editor-harness.mjs';
import { exclude } from './module-boundaries.mjs';

export const revision = value => 'sha256:' + createHash('sha256').update(value).digest('hex');

// Run the real scene adapter and native-backed proposal domains. Only the
// editor surface and timing of the SHA-256 reads belong to this fixture.
export function editorSceneFixture(original, applyName) {
  const preview = !applyName;
  const display = value => preview ? value.replace(/\r\n|\r/g, '\n') : value;
  const writes = [], statuses = [];
  const state = {
    isEditing: true, isCreating: false, editInputMode: 'source', activeEditPath: 'scene',
    activeEditSource: 'documents/scene.json', editHasUnsavedChanges: false,
    workspace: { id: 'project' }, generation: 1, contentEpoch: 0, mismatch: false,
  };
  const documentSession = {
    token: 3, epoch: 7, baseline: { content: original, version: preview ? 'original-version' : revision(original) },
  };
  let content = original, doc = { path: 'scene', _sourceCachedText: original }, busy = false, editable = true;
  const editor = {
    value: display(original), selectionStart: preview ? 7 : 17, selectionEnd: preview ? 13 : 27,
    scrollTop: preview ? 51 : 73, scrollLeft: 15, clientHeight: 200, focusCount: 0, scrollCount: 0,
    setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; },
    focus() { this.focusCount++; }, scrollIntoView() { this.scrollCount++; },
  };
  const context = { documentSession, document: {}, interaction: 0 };
  context.sourceNavigator = createSourceNavigator({ reads: createReadSlot(), interaction: () => context.interaction });
  let remaining = 0, reached, resume;
  async function digest(value) {
    if (remaining && --remaining === 0) {
      reached.resolve();
      await resume.promise;
    }
    return Buffer.from(await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(value))).toString('hex');
  }
  function setContent(value) { content = value; editor.value = display(value); }
  Object.assign(context, createEditorScene({
    readEditor: () => ({
      document: doc, source: state.activeEditSource, editPath: state.activeEditPath,
      editing: state.isEditing, creating: state.isCreating, mode: state.editInputMode,
      canEdit: editable, busy, loadToken: documentSession.token, draftEpoch: documentSession.epoch,
      workspace: state.workspace, generation: state.generation, contentEpoch: state.contentEpoch, mismatch: state.mismatch,
      content, baseline: documentSession.baseline, dirty: state.editHasUnsavedChanges,
    }),
    digest, editor, document: context.document, style: () => ({ lineHeight: '24px' }),
    claim: () => context.sourceNavigator.claim(),
    replace(value) {
      assert.ok(!preview, 'a read-only preview must never replace source');
      writes.push(value);
      setContent(value);
    },
    refresh() {
      assert.ok(!preview, 'a read-only preview must never update the draft');
      state.editHasUnsavedChanges = content !== documentSession.baseline.content;
      documentSession.epoch++;
    },
    status: value => statuses.push(value), t: (value, replacement) => value.replace('{0}', replacement),
  }));
  return {
    context, state, editor, statuses, writes, content: () => content, doc: () => doc, setContent,
    source: preview ? context.getScene3DSourceSnapshot : context.getScene3DTransformSourceSnapshot,
    flags: preview ? context.scene3DSourceContext : context.scene3DTransformSourceContext,
    apply: context[applyName],
    setBusy(value) { busy = value; }, setEditable(value) { editable = value; }, setDoc(value) { doc = value; },
    blockNext(offset = 1) {
      remaining = offset;
      reached = deferred();
      resume = deferred();
    },
    waitBlocked: () => reached.promise,
    release: () => resume.resolve(),
  };
}

export async function assertSceneIsolation() {
  const web = 'web/modules/app-editor-scene.js';
  await exclude(web, /^web\/modules\/app-(runtime|state|services|doc-service|studio-system)\.js$|^node:/);
  for (const file of [web, 'engine/editor-scene-source.mjs', 'engine/editor-scene-operations.mjs', 'engine/editor-scene-navigation.mjs']) {
    if (file !== web) await exclude(file, /^(?!engine\/)/);
    const source = await readFile(new URL('../../../' + file, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /fetch\s*\(|\.request\s*\(|saveEdit|setEditSessionClean|_sourceCachedText\s*=|WebGL|buildProject/, file);
    if (file.endsWith('-navigation.mjs')) {
      assert.doesNotMatch(source, /applyDraft|setSourceEditorContent|refreshEditSessionDirtyState|\bhost\.replace\s*\(/);
      await exclude(file, /editor-scene-operations|scene3d-(transform|objects|properties|environment|alignment|distribution|translation|copy|removal)\.mjs/);
    }
  }
}
