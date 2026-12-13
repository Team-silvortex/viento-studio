// Import the original CC0 art and author feedback through Studio controls.
// Only read back the resulting workspace. All resource and document IDs come
// from Studio, including the animation track and clip IDs.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readRegistry } from '../../lib/workspace.mjs';

const assetsRoot = fileURLToPath(new URL('../../../examples/topdown-collect/assets/', import.meta.url));
const editor = "(await import('/web/modules/app-state.js')).appState";
const element = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';

export async function createMedia(ports) {
  const { call, author, click, fill, evaluate, wait, saved, read, savedIdle, openDocument, leaveEditor, report } = ports;
  const sourcePath = 'documents/definitions/media.md';
  await click('#docCreateBtn');
  await wait(() => evaluate(editor + '.isCreating && !' + editor + '.isLoadingTemplate'), 'media draft');
  await fill('#docCreateTypeSelect', 'document');
  await fill('#docCreatePathInput', sourcePath);
  await fill('#docSourceEditor', '# Sky Crossing media\n\nRunner, spikes and hurt sound from Crystal Courtyard (CC0-1.0).\n\n');
  await click('#docSaveBtn');
  const record = await saved(sourcePath);
  await savedIdle();
  await leaveEditor();
  await openDocument(record);
  await click('#docMediaInsertBtn');
  await wait(() => evaluate(element('#docMediaDialog') + '.open'), 'media importer');
  const names = ['player.svg', 'hazard.svg', 'hurt.wav'];
  const { root } = await call('DOM.getDocument');
  const input = await call('DOM.querySelector', { nodeId: root.nodeId, selector: '#docMediaFileInput' });
  await call('DOM.setFileInputFiles', { nodeId: input.nodeId, files: names.map(name => path.join(assetsRoot, name)) });
  await wait(() => evaluate('!' + element('#docMediaDialog') + '.open && ' + editor + '.editHasUnsavedChanges'), 'insert imported assets');
  const content = await evaluate(element('#docSourceEditor') + '.value');
  await click('#docSaveBtn');
  await savedIdle();
  assert.equal(await read(sourcePath), content);
  await leaveEditor();
  const { assets } = await readRegistry(author);
  const ids = {};
  report.importedMedia = {};
  for (const name of names) {
    const item = assets.find(row => row.name === name);
    assert.ok(item, name);
    assert.deepEqual(await fs.readFile(path.join(author, 'assets', item.location.path)), await fs.readFile(path.join(assetsRoot, name)));
    ids[path.parse(name).name] = item.id;
    report.importedMedia[name] = { id: item.id, sha256: item.content.sha256, bytes: item.content.size };
  }
  report.checks.push('Imported Runner, spikes and hurt sound in the media dialog. All three registered files match the original CC0 bytes.');
  return ids;
}

export async function createFeedback(ports, { scene, player, assets }) {
  const { click, capture, evaluate, fill, wait, ready, saved, read, authors, report,
    selectScene, closeBuild, openDocument, savedIdle, leaveEditor } = ports;
  const text = selector => evaluate(element(selector) + '.textContent');
  const fields = async (prefix, values) => {
    for (const [key, value] of Object.entries(values)) await fill(prefix + key, value);
  };
  const create = async (kind, prefix, file, edit, review, validate, close) => {
    await selectScene(scene);
    await click('#projectBuildScene' + kind);
    const before = await authors();
    await fields(prefix, { Type: 'document', Path: file });
    await edit(prefix);
    await click(prefix + 'Check');
    await ready(prefix + 'Save');
    const content = await text(prefix + review), declaration = JSON.parse(content);
    assert.equal(declaration.sceneObjectId, scene.id);
    validate(declaration);
    assert.deepEqual(await authors(), before);
    if (kind === 'HUD2D') {
      await evaluate(element(prefix + 'Canvas') + '.scrollIntoView({ block: "center" })');
      await capture('health-hud.png');
    }
    await click(prefix + 'Save');
    const record = await saved(file);
    if (kind === 'HUD2D') {
      await wait(() => evaluate(element(prefix + 'Dialog') + ".getAttribute('aria-busy') === 'false'"), 'HUD saved');
    } else await ready(prefix + 'Open');
    assert.equal(await read(file), content);
    const after = await authors();
    const changes = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(name => before[name] !== after[name]);
    assert.deepEqual(changes.sort(), [file, 'metadata/documents/' + record.id + '.json', 'metadata/documents/' + scene.id + '.json'].sort());
    await click(prefix + close);
    await wait(() => evaluate('!' + element(prefix + 'Dialog') + '.open'), kind + ' closed');
    await closeBuild();
    return { record, declaration };
  };

  const hud = await create('HUD2D', '#sceneHUD2D', 'documents/hud/health.json', async prefix => {
    await click(prefix + 'AddLabel');
    await fields(prefix, { Anchor: 'top-right', X: -24, Y: 12, Width: 170, Height: 26, FontSize: 18,
      Color: '#e9f5ffff', ContentKind: 'state', Key: 'health', Prefix: 'Health   ', Suffix: ' / 2', Missing: '?' });
    await click(prefix + 'AddBar');
    await fields(prefix, { Anchor: 'top-right', X: -24, Y: 44, Width: 170, Height: 14, Key: 'health', Min: 0, Max: 2,
      Fallback: 2, FillColor: '#7ce5ba', BackgroundColor: '#533549', Sample: 'number', SampleNumber: 1 });
  }, 'ReviewText', ({ elements }) => {
    assert.equal(elements.length, 2);
    const [label, bar] = elements;
    assert.deepEqual(label.content, { kind: 'state', key: 'health', prefix: 'Health   ', suffix: ' / 2', missing: '?' });
    assert.deepEqual([bar.kind, bar.anchor, bar.offset, bar.size, bar.key, bar.min, bar.max, bar.fallback, bar.fillColor, bar.backgroundColor],
      ['bar', 'top-right', [-24, 44], [170, 14], 'health', 0, 2, 2, '#7ce5ba', '#533549']);
  }, 'Cancel');
  const audio = await create('Audio', '#sceneAudioCreate', 'documents/audio/hurt.json', prefix =>
    fields(prefix, { Resource: assets.hurt, Role: 'effect', Volume: 0.45, Loop: 'false', StartMode: 'behavior' }),
  'SourceText', ({ tracks, cues }) => {
    assert.deepEqual(cues, []);
    assert.deepEqual(tracks.map(t => [t.resourceId, t.role, t.volume, t.loop]), [[assets.hurt, 'effect', 0.45, false]]);
  }, 'Close');
  const animation = await create('Animation', '#sceneAnimationCreate', 'documents/animations/hurt.json', prefix =>
    fields(prefix, { Instance: player, Property: 'scale2d', Duration: 0.6, Loop: 'false', EndX: 1, EndY: 1 }),
  'SourceText', ({ tracks }) => {
    assert.deepEqual(tracks.map(t => [t.instanceId, t.property, t.keyframes.length]), [[player, 'scale2d', 2]]);
  }, 'Close');

  // The initial form creates one track. Use the timeline editor to add
  // the opacity track, change scope, author eleven keys and name the clip.
  await openDocument(animation.record);
  await click('#sceneAnimationBtn');
  const before = await authors();
  const tracks = [
    [[0, 1, 1], [0.09, 1.2, 0.72], [0.19, 0.94, 1.12], [0.33, 1, 1], [0.6, 1, 1]],
    [[0, 1], [0.12, 0.4], [0.23, 1], [0.34, 0.4], [0.46, 1], [0.6, 1]],
  ];
  await click('#sceneAnimationAddTrack');
  await fields('#sceneAnimationTrack1', { Instance: player, Property: 'opacity' });
  for (const [index, keys] of tracks.entries()) {
    const prefix = '#sceneAnimationTrack' + index;
    for (let i = index === 0 ? 2 : 1; i < keys.length; i++) await click(prefix + 'AddKey');
    for (const [i, [Time, X, Y]] of keys.entries()) {
      await fields(prefix + 'Key' + i, Y === undefined ? { Time, X } : { Time, X, Y });
    }
  }
  await fill('#sceneAnimationPlaybackScope', 'instance');
  await click('#sceneAnimationAddClip');
  await fields('#sceneAnimationClip0', { Name: 'Hurt', Start: 0, End: 0.6, Loop: 'false' });
  await click('#sceneAnimationCheck');
  await ready('#sceneAnimationApply');
  const content = await text('#sceneAnimationAfter'), result = JSON.parse(content);
  assert.equal(result.playbackScope, 'instance');
  assert.equal(result.schemaVersion, 4);
  assert.equal(result.tracks[0].id, animation.declaration.tracks[0].id);
  assert.deepEqual(result.tracks.map(t => [t.instanceId, t.property]), [[player, 'scale2d'], [player, 'opacity']]);
  assert.deepEqual(result.tracks.map(t => t.keyframes.map(k => [k.atSeconds].concat(k.value))), tracks);
  assert.deepEqual(result.clips.map(t => [t.name, t.startSeconds, t.endSeconds, t.loop]), [['Hurt', 0, 0.6, false]]);
  await evaluate(element('#sceneAnimationClip0Name') + '.scrollIntoView({ block: "center" })');
  await capture('hurt-clip.png');
  await click('#sceneAnimationApply');
  await wait(() => evaluate('!' + element('#sceneAnimationDialog') + '.open'), 'applied the hurt clip to the draft');
  assert.deepEqual(await authors(), before);
  assert.equal(await evaluate(element('#docSourceEditor') + '.value'), content);
  await click('#docSaveBtn');
  await savedIdle();
  assert.equal(await read(animation.record.sourcePath), content);
  const after = await authors();
  assert.deepEqual(after, { ...before, [animation.record.sourcePath]: after[animation.record.sourcePath] });
  await leaveEditor();
  report.feedback = { hud: hud.record.id, audio: audio.record.id, animation: animation.record.id, tracks: result.tracks, clips: result.clips };
  report.checks.push('Saved a state label, health bar and event-only sound through their forms. The animation editor created a two-track, eleven-key instance clip.');
  return { track: audio.declaration.tracks[0].id, clip: result.clips[0].id };
}
