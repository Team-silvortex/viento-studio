import assert from 'node:assert/strict';

// Reuse the open shared review so the following conflict still tests the author's original draft.
export async function checkProjectionReturn({ call, evaluate, click, enter, enabled, wait, screenshot },
  { sceneId, sceneText, editedPreviewText, unchanged }) {
  const scene = JSON.parse(sceneText), player = scene.actors[0], id = player.instanceId ?? player.objectId;
  const selector = `#objectProjectionImpact [data-projection-scene="${sceneId}"][data-projection-instance="${id}"][data-projection-field="speed"]`;
  const button = `document.querySelector(${JSON.stringify(selector)})`;
  async function key(key, code, num, modifiers = 0) {
    for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent',
      { type, key, code, modifiers, windowsVirtualKeyCode: num, nativeVirtualKeyCode: num });
  }
  async function openField() {
    await enter();
    await wait(() => evaluate("document.querySelector('#sceneFieldDialog')?.open && document.activeElement.id === 'sceneFieldValue'"),
      'Enter opens the selected instance speed');
    assert.ok((await evaluate("document.querySelector('#sceneFieldInstance').textContent")).includes(id));
    assert.equal(await evaluate("document.querySelector('#sceneFieldValue').value"), '180');
  }
  async function checkSharedDraft() {
    assert.equal(await evaluate("document.querySelector('#projectionReturnTools').hidden"), true);
    assert.equal(await evaluate("document.querySelector('#objectProjectionDialog').dataset.dirty"), 'true');
    assert.equal(await evaluate("document.querySelector('#objectProjectionField-speed').value"), '320');
    assert.equal(await evaluate("document.querySelector('#objectProjectionContent').textContent"), editedPreviewText);
    await unchanged();
  }

  await enabled(selector);
  await evaluate(`${button}.focus()`);
  await openField();
  await call('Input.insertText', { text: '85' });
  await click('#sceneFieldCheck'); await enabled('#sceneFieldApply');
  await key('Escape', 'Escape', 27);
  await wait(() => evaluate("!document.querySelector('#sceneFieldDialog').open"), 'cancel instance edit');
  assert.equal(await evaluate(`document.activeElement === ${button}`), true, 'focus returns to the same instance action');
  await checkSharedDraft();

  await openField();
  await click('#sceneFieldCheck'); await enabled('#sceneFieldApply');
  assert.deepEqual(await evaluate("['Before', 'After'].map(key => document.querySelector('#sceneField' + key).textContent)"),
    ['180 · 继承自投影', '180 · 此实例覆盖了投影值']);
  await click('#sceneFieldApply');
  await wait(() => evaluate("!document.querySelector('dialog[open]') && document.activeElement.id === 'docSourceEditor'"),
    'hand off to the scene source editor');
  player.speed = 180;
  assert.deepEqual(JSON.parse(await evaluate("document.querySelector('#docSourceEditor').value")), scene);
  assert.equal(await evaluate("document.querySelector('#docEditDirtyIndicator').classList.contains('is-unsaved')"), true);
  assert.equal(await evaluate("document.querySelector('#projectionReturnTools').getClientRects().length > 0 && document.querySelector('#projectionReturn').disabled"), true);
  assert.equal(await evaluate("document.querySelector('#objectProjectionPreview').hidden"), true);
  await unchanged();
  await screenshot('shared-draft-parked-zh.png');

  await key('z', 'KeyZ', 90, 2);
  await enabled('#projectionReturn');
  assert.equal(await evaluate("document.querySelector('#docEditDirtyIndicator').classList.contains('is-unsaved')"), false);
  assert.equal(await evaluate("document.querySelector('#docSourceEditor').value"), sceneText.replace(/\r\n?/g, '\n'));
  await unchanged();
  // The saved revision stayed identical. Require a new lookup even if its rows are identical too.
  await evaluate('performance.clearResourceTimings()');
  await click('#projectionReturn');
  await enabled('#objectProjectionSave');
  await enabled(selector);
  await wait(() => evaluate(`performance.getEntriesByType('resource').some(entry => {
    const params = new URL(entry.name).searchParams;
    return params.get('command') === 'scene.projection_uses' && params.get('objectId') === ${JSON.stringify(player.objectId)};
  })`), 'return requests fresh saved uses of the player');
  await checkSharedDraft();
}
