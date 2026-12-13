import assert from 'node:assert/strict';
import { editorHarness } from '../editor-harness.mjs';

// Inspect the actual ports delivered to the composition root. This verifies
// function identity and the absence of additional authority after assembly.
export async function assertSpatialPorts(module, applyName) {
  let ports;
  const stop = new Error('captured module ports');
  const { runtime } = await editorHarness({
    setupStudioSystem: options => { ports = options.ports; throw stop; },
  });
  await assert.rejects(runtime.initApp(), error => error === stop);
  function check(name, expected) {
    assert.deepEqual(Object.keys(ports[name]).sort(), Object.keys(expected).sort());
    for (const [key, callback] of Object.entries(expected)) {
      assert.equal(typeof runtime[callback], 'function');
      assert.equal(ports[name][key], runtime[callback], name + '.' + key);
    }
  }
  check('scene3d', { getContext: 'scene3DSourceContext', getSource: 'getScene3DSourceSnapshot', locateSource: 'locateScene3DSource' });
  if (module) check(module, { getContext: 'scene3DTransformSourceContext', getSource: 'getScene3DTransformSourceSnapshot', applyDraft: applyName });
}

export async function assertSourceInputBinding() {
  const empty = () => {};
  const h = await editorHarness({
    setupSourceHistory: empty, setupSourceIndentation: empty, setupSourcePosition: empty,
    setupSourceSearch: empty, setupSourceDiagnostic: empty, onLanguageChange: empty,
  });
  h.runtime.setStaticUiTexts = empty;
  h.runtime.document.addEventListener = empty;
  h.runtime.window.addEventListener = empty;
  const listeners = [];
  h.source.addEventListener = (name, handler) => { if (name === 'input') listeners.push(handler); };
  h.runtime.bindEditorPage();
  assert.deepEqual(listeners, [h.runtime.handleSourceInput]);
}
