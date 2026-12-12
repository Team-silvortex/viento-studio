// Ordinary author controls only: a saved definition becomes a reusable game
// projection through World preview and the existing two-file transaction.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chooseNewProjectionTemplate } from './projection-choice.mjs';

export async function createFullBlankPlayerProjection(ports, { definition, imageResourceId }) {
  const { author, click, fill, value, enabled, wait, evaluate, openDocument,
    record, authorTree, stage, screenshot } = ports;
  assert.ok(definition?.id && definition?.sourcePath, 'Use an ordinarily saved Player definition');
  assert.equal(typeof imageResourceId, 'string');
  assert.ok(imageResourceId, 'Use an ordinarily imported, registered image');
  const sourcePath = 'documents/projections/player-game.json';
  const before = await authorTree(author);
  assert.equal(Object.hasOwn(before, sourcePath), false, 'The projection must be newly authored');
  const originalDefinition = await fs.readFile(path.join(author, definition.sourcePath));

  await openDocument(definition, { behavior: false });
  await enabled('#worldBrowserBtn'); await click('#worldBrowserBtn');
  await wait(() => evaluate("document.querySelector('#worldBrowserDialog').open"), 'World browser opened');
  await enabled('#worldSearch'); await fill('#worldSearch', '');
  const sourceButton = `Array.from(document.querySelectorAll('#worldObjects button')).find(button => button.querySelector('span')?.textContent === ${JSON.stringify(definition.sourcePath)})`;
  await wait(() => evaluate(`(${sourceButton})?.disabled === false`), 'Saved Player definition in World');
  await evaluate(`(${sourceButton}).click()`);
  assert.ok((await evaluate("document.querySelector('#worldInspector').textContent")).includes(definition.id));
  await chooseNewProjectionTemplate(ports, 'builtin:org.viento.projection.rpg-player');
  await fill('#objectProjectionName', 'Player · Game projection');
  await fill('#objectProjectionType', 'document', 'change');
  await fill('#objectProjectionPath', sourcePath);
  for (const [field, text, event] of [
    ['width', '40', 'input'], ['height', '40', 'input'],
    ['color', '#ffffff', 'input'], ['speed', '260', 'input'],
    ['controls', 'arrows', 'change'], ['image', imageResourceId, 'change'],
  ]) {
    await enabled('#objectProjectionField-' + field);
    await fill('#objectProjectionField-' + field, text, event);
    assert.equal(await value('#objectProjectionField-' + field), text, 'Ordinary projection input: ' + field);
  }
  assert.deepEqual(await authorTree(author), before, 'Projection form has not published author data');
  await enabled('#objectProjectionCheck'); await click('#objectProjectionCheck');
  await enabled('#objectProjectionSave');
  const reviewedSource = await evaluate("document.querySelector('#objectProjectionContent').textContent");
  const reviewed = JSON.parse(reviewedSource);
  assert.equal(reviewed.format, 'viento-object-projection');
  assert.equal(reviewed.schemaVersion, 1);
  assert.equal(reviewed.sourceObjectId, definition.id);
  assert.equal(reviewed.template.packageId, 'org.viento.projection.rpg-player');
  assert.deepEqual(Object.fromEntries(['width', 'height', 'color', 'speed', 'controls', 'image'].map(key => [key, reviewed.configuration[key]])),
    { width: 40, height: 40, color: '#ffffff', speed: 260, controls: 'arrows', image: imageResourceId });
  assert.deepEqual(await authorTree(author), before, 'Projection preview remains zero-write');
  await screenshot('full-blank-player-projection-reviewed.png');

  // Save is the ordinary projection.create preview/apply route; never inject
  // author source or metadata through a test-only filesystem/API shortcut.
  await click('#objectProjectionSave');
  let saved;
  await wait(async () => {
    try { saved = await record(sourcePath); return saved?.sourcePath === sourcePath; }
    catch { return false; }
  }, 'Player game projection registered by ordinary Save');
  await enabled('#objectProjectionClose'); await click('#objectProjectionClose');
  await wait(() => evaluate("!document.querySelector('#objectProjectionDialog').open"), 'Projection creator closed');
  await enabled('#worldClose'); await click('#worldClose');
  await wait(() => evaluate("!document.querySelector('#worldBrowserDialog').open"), 'World browser closed');
  assert.equal(await fs.readFile(path.join(author, sourcePath), 'utf8'), reviewedSource);
  assert.deepEqual(saved.relations, [{ kind: 'references', targetId: definition.id, slot: 'projection-source' }]);
  assert.deepEqual(saved.assetBindings, [{ assetId: imageResourceId, role: 'image' }]);
  const after = await authorTree(author);
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(name => before[name] !== after[name]).sort();
  assert.deepEqual(changed, [sourcePath, `metadata/documents/${saved.id}.json`].sort(), 'Projection transaction changes exactly its source and registration');
  for (const [name, digest] of Object.entries(before)) assert.equal(after[name], digest, 'Original author file preserved: ' + name);
  assert.deepEqual(await fs.readFile(path.join(author, definition.sourcePath)), originalDefinition, 'Original Player definition retained');

  await openDocument(saved, { behavior: false });
  assert.equal(await value('#docSourceEditor'), reviewedSource.replace(/\r\n?/g, '\n'), 'Ordinary source editor reopens the saved projection');
  assert.deepEqual(await authorTree(author), after, 'Reopening the projection does not write author data');
  await stage('UI Player definition → RPG player projection with inherited image');
  return { ...saved, document: reviewed };
}
