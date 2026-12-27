import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { editorHarness } from '../editor-harness.mjs';
import { createScenePhysics2DSourceHost } from '../../../web/modules/app-scene-physics2d-source.js';

// Exercise the same tool assembly, source selection and draft surface that
// the editor mounts. No unrelated directory or file operation is allowed.
export async function physicsEditor(content, { path = 'documents/physics/room.json', inspectSpace } = {}) {
  const version = 'sha256:' + createHash('sha256').update(content).digest('hex');
  const unexpected = () => assert.fail('unexpected service or persistence call');
  let core = true, space = Boolean(inspectSpace);
  const h = await editorHarness({
    createScenePhysics2DSourceHost(options) {
      assert.deepEqual(Object.keys(options).sort(), ['digest', 'focus', 'getState', 'inspectSpace', 'inspectTargets', 'writeDraft']);
      return createScenePhysics2DSourceHost(options);
    },
    createProjectLifecycle: () => ({ has: key => key === 'scenePhysics2DSpace' && space }),
    supportsStudioCoreScenePhysics2D: () => core,
    inspectScenePhysics2DSpace: inspectSpace || unexpected, inspectScenePhysics2DTargets: unexpected,
    inspectSceneAnimationDirectory: unexpected, inspectSceneAudioDirectory: unexpected,
    readDocSource: unexpected, writeDoc: unexpected, rebuildDocIndex: unexpected,
  });
  const { state, doc, source: editor, runtime } = h;
  Object.assign(doc, { path: 'physics', sourcePath: path, _sourceCachedText: content });
  state.activePath = doc.path;
  runtime.rebuildDocPathCaches(state.docs);
  h.begin(content, version);
  runtime.setSourceEditorContent(content);
  runtime.refreshEditSessionDirtyState();
  Object.assign(editor, { selectionStart: 10, selectionEnd: 30, scrollTop: 80, scrollLeft: 12, focused: false });
  return {
    host: runtime.editorModulePorts().scenePhysics2D, state, doc, editor,
    content: runtime.getCurrentEditContent, draft: runtime.captureEditorDraft,
    status: () => h.element('docEditStatus').textContent,
    setCore(value) { core = value; },
    setSpace(value) { space = value; },
    setBusy(value) { state.isSaving = value; },
  };
}
