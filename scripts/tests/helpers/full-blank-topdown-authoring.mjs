// Test-only ordinary GUI authoring. Filesystem access verifies saved bytes; it
// never creates author JSON, metadata, resources, proposals or registrations.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

export async function createFullBlankSceneFacilities(ports, config) {
  const { author, click, fill, value, enabled, wait, evaluate, openBuild, closeBuild,
    openDocument, saveOrdinary, record, authorTree, stage, screenshot } = ports;
  const { levelScene, winScene, playerId, crystalIds, assets } = config;
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
  for (const id of [levelScene?.id, winScene?.id, playerId, ...(crystalIds || [])]) assert.match(id, uuid);
  assert.equal(crystalIds.length, 3);
  assert.equal(new Set(crystalIds).size, 3);
  for (const name of ['pickup.wav', 'hurt.wav', 'win.wav']) assert.match(assets[name]?.id, uuid);
  const read = sourcePath => fs.readFile(path.join(author, sourcePath), 'utf8');
  const text = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).textContent`);
  const isOpen = selector => evaluate(`document.querySelector(${JSON.stringify(selector)})?.open===true`);
  const settled = selector => wait(() => evaluate(`document.querySelector(${JSON.stringify(selector)})?.getAttribute('aria-busy')==='false'`), selector + ' settled');
  const close = async (button, dialog) => {
    await enabled(button); await click(button);
    await wait(async () => !await isOpen(dialog), dialog + ' closed');
  };
  const leaveBuild = async () => { if (await isOpen('#projectBuildDialog')) await closeBuild(); };
  const saved = async (sourcePath, reviewedSource) => {
    await wait(async () => { try { return await read(sourcePath) === reviewedSource; } catch { return false; } }, 'UI saved exact source ' + sourcePath);
    return { record: await record(sourcePath), document: JSON.parse(reviewedSource), reviewedSource };
  };
  const onlyCreationPaths = async (before, facility, scene) => {
    const after = await authorTree(author);
    const expected = [facility.record.sourcePath, `metadata/documents/${facility.record.id}.json`, `metadata/documents/${scene.id}.json`].sort();
    assert.deepEqual([...new Set([...Object.keys(before), ...Object.keys(after)])].filter(name => before[name] !== after[name]).sort(), expected);
  };

  // The runtime camera is its own saved declaration, not an editor pan/zoom.
  await openBuild(levelScene.id);
  await enabled('#projectBuildSceneCamera2D'); await click('#projectBuildSceneCamera2D');
  await wait(() => evaluate(`document.querySelector('#sceneCamera2DDialog').open&&document.querySelector('#sceneCamera2DDialog').getAttribute('aria-busy')==='false'&&!document.querySelector('#sceneCamera2DFields').disabled`), 'first camera form ready');
  const beforeCamera = await authorTree(author);
  await fill('#sceneCamera2DType', 'document', 'change');
  await fill('#sceneCamera2DPath', 'documents/cameras/level.json');
  await fill('#sceneCamera2DMode', 'follow', 'change');
  await fill('#sceneCamera2DTarget', playerId, 'change');
  await fill('#sceneCamera2DX', '0'); await fill('#sceneCamera2DY', '0'); await fill('#sceneCamera2DZoom', '1');
  if (!await evaluate(`document.querySelector('#sceneCamera2DLimits').checked`)) await click('#sceneCamera2DLimits');
  for (const [field, number] of [['Left', 0], ['Top', 0], ['Right', 1280], ['Bottom', 720]]) await fill('#sceneCamera2DLimit' + field, String(number));
  await enabled('#sceneCamera2DCheck'); await click('#sceneCamera2DCheck'); await enabled('#sceneCamera2DSave');
  assert.deepEqual(await authorTree(author), beforeCamera);
  const cameraSource = await text('#sceneCamera2DText'), expectedCamera = { mode: 'follow', targetInstanceId: playerId, offset: [0, 0], zoom: 1, limits: { left: 0, top: 0, right: 1280, bottom: 720 } };
  assert.equal(JSON.parse(cameraSource).sceneObjectId, levelScene.id);
  assert.equal(JSON.parse(cameraSource).schemaVersion, 2);
  assert.deepEqual(JSON.parse(cameraSource).camera, expectedCamera);
  await screenshot('full-blank-camera-reviewed.png');
  // Source bytes become visible before the registry and commit receipt are
  // complete. Read the registry only after the owning dialog finishes saving.
  await click('#sceneCamera2DSave'); await settled('#sceneCamera2DDialog');
  const camera = await saved('documents/cameras/level.json', cameraSource);
  await onlyCreationPaths(beforeCamera, camera, levelScene);
  await close('#sceneCamera2DCancel', '#sceneCamera2DDialog');
  await leaveBuild(); await stage('UI follow camera with explicit world bounds Save');

  // Level sounds use behavior-triggered tracks; Win has a real timed cue.
  const createAudio = async (scene, sourcePath, entries, imageName) => {
    await openBuild(scene.id); await enabled('#projectBuildSceneAudio'); await click('#projectBuildSceneAudio');
    await enabled('#sceneAudioCreateVolume');
    const before = await authorTree(author);
    await fill('#sceneAudioCreateType', 'document', 'change'); await fill('#sceneAudioCreatePath', sourcePath);
    for (let index = 0; index < entries.length; index++) {
      const entry = entries[index];
      if (index) { await enabled('#sceneAudioCreateAddTrack'); await click('#sceneAudioCreateAddTrack'); }
      await fill('#sceneAudioCreateResource', assets[entry.name].id, 'change');
      await fill('#sceneAudioCreateRole', 'effect', 'change'); await fill('#sceneAudioCreateVolume', '0.35');
      await fill('#sceneAudioCreateLoop', 'false', 'change'); await fill('#sceneAudioCreateStartMode', entry.mode, 'change');
      if (entry.mode === 'timeline') await fill('#sceneAudioCreateStart', String(entry.atSeconds));
    }
    await enabled('#sceneAudioCreateCheck'); await click('#sceneAudioCreateCheck'); await enabled('#sceneAudioCreateSave');
    assert.deepEqual(await authorTree(author), before);
    const source = await text('#sceneAudioCreateSourceText'), document = JSON.parse(source);
    assert.equal(document.sceneObjectId, scene.id);
    assert.deepEqual(document.tracks.map(row => [row.resourceId, row.role, row.volume, row.loop]), entries.map(entry => [assets[entry.name].id, 'effect', 0.35, false]));
    assert.deepEqual(document.cues.map(row => [row.trackId, row.atSeconds, row.action]), entries.flatMap((entry, index) => entry.mode === 'timeline' ? [[document.tracks[index].id, entry.atSeconds, 'play']] : []));
    await screenshot(imageName); await click('#sceneAudioCreateSave'); await enabled('#sceneAudioCreateOpen');
    const result = await saved(sourcePath, source); await onlyCreationPaths(before, result, scene);
    await close('#sceneAudioCreateClose', '#sceneAudioCreateDialog'); await leaveBuild();
    await stage('UI audio tracks/cues and relations Save ' + sourcePath); return result;
  };
  const audioLevel = await createAudio(levelScene, 'documents/audio/level.json', [{ name: 'pickup.wav', mode: 'behavior' }, { name: 'hurt.wav', mode: 'behavior' }], 'full-blank-level-audio-reviewed.png');
  const audioWin = await createAudio(winScene, 'documents/audio/win.json', [{ name: 'win.wav', mode: 'timeline', atSeconds: 0.05 }], 'full-blank-win-audio-reviewed.png');

  await openBuild(levelScene.id); await enabled('#projectBuildSceneHUD2D'); await click('#projectBuildSceneHUD2D');
  await wait(() => evaluate(`document.querySelector('#sceneHUD2DDialog').open&&document.querySelector('#sceneHUD2DDialog').getAttribute('aria-busy')==='false'&&!document.querySelector('#sceneHUD2DFields').disabled`), 'first level HUD form ready');
  const beforeHud = await authorTree(author);
  await fill('#sceneHUD2DPath', 'documents/hud/level.json'); await fill('#sceneHUD2DType', 'document', 'change');
  for (const [key, prefix, y] of [['score', 'Score: ', 48], ['health', 'Health: ', 104]]) {
    await enabled('#sceneHUD2DAddLabel'); await click('#sceneHUD2DAddLabel');
    await fill('#sceneHUD2DContentKind', 'state', 'change'); await fill('#sceneHUD2DKey', key);
    await fill('#sceneHUD2DPrefix', prefix); await fill('#sceneHUD2DSuffix', ''); await fill('#sceneHUD2DMissing', 'not initialized');
    await fill('#sceneHUD2DX', '40'); await fill('#sceneHUD2DY', String(y));
    await fill('#sceneHUD2DWidth', '400'); await fill('#sceneHUD2DHeight', '48'); await fill('#sceneHUD2DFontSize', '32');
  }
  await enabled('#sceneHUD2DCheck'); await click('#sceneHUD2DCheck'); await enabled('#sceneHUD2DSave');
  assert.deepEqual(await authorTree(author), beforeHud);
  const hudSource = await text('#sceneHUD2DReviewText'), hudDocument = JSON.parse(hudSource);
  assert.equal(hudDocument.sceneObjectId, levelScene.id);
  assert.equal(hudDocument.elements.length, 2);
  assert.deepEqual(hudDocument.elements.map(row => [row.kind, row.content.kind, row.content.key, row.content.prefix]), [['label', 'state', 'score', 'Score: '], ['label', 'state', 'health', 'Health: ']]);
  await screenshot('full-blank-score-health-hud-reviewed.png'); await click('#sceneHUD2DSave');
  await settled('#sceneHUD2DDialog');
  const hud = await saved('documents/hud/level.json', hudSource);
  await onlyCreationPaths(beforeHud, hud, levelScene); await close('#sceneHUD2DCancel', '#sceneHUD2DDialog');
  await leaveBuild(); await stage('UI level score and health HUD Save');

  // Both routes remain executable. The current form can review all targets
  // together. The older author task copies an already saved track.
  const together = config.animationRoute === 'initial';
  await openBuild(levelScene.id); await enabled('#projectBuildSceneAnimation'); await click('#projectBuildSceneAnimation');
  await enabled('#sceneAnimationCreateDuration'); const beforeAnimation = await authorTree(author);
  await fill('#sceneAnimationCreateType', 'document', 'change'); await fill('#sceneAnimationCreatePath', 'documents/animations/crystals.json');
  await fill('#sceneAnimationCreateInstance', crystalIds[0], 'change'); await fill('#sceneAnimationCreateProperty', 'rotation2d', 'change');
  await fill('#sceneAnimationCreateDuration', '2'); await fill('#sceneAnimationCreateLoop', 'true', 'change'); await fill('#sceneAnimationCreateEndX', '360');
  if (together) for (const instanceId of crystalIds.slice(1)) {
    await enabled('#sceneAnimationCreateCopyTarget');
    await fill('#sceneAnimationCreateCopyTarget', instanceId, 'change');
    await click('#sceneAnimationCreateCopy');
    assert.equal(await value('#sceneAnimationCreateInstance'), instanceId);
    assert.equal(await value('#sceneAnimationCreateEndX'), '360');
  }
  await enabled('#sceneAnimationCreateCheck'); await click('#sceneAnimationCreateCheck'); await enabled('#sceneAnimationCreateSave');
  assert.deepEqual(await authorTree(author), beforeAnimation);
  const initialAnimationSource = await text('#sceneAnimationCreateSourceText'), initialAnimation = JSON.parse(initialAnimationSource);
  assert.equal(initialAnimation.sceneObjectId, levelScene.id); assert.equal(initialAnimation.durationSeconds, 2); assert.equal(initialAnimation.loop, true);
  assert.deepEqual(initialAnimation.tracks.map(track => track.instanceId), together ? crystalIds : [crystalIds[0]]);
  assert.equal(new Set(initialAnimation.tracks.map(track => track.id)).size, initialAnimation.tracks.length);
  for (const track of initialAnimation.tracks) {
    assert.match(track.id, uuid);
    assert.equal(track.property, 'rotation2d');
    assert.equal(track.interpolation, 'linear');
    assert.deepEqual(track.keyframes, [{ atSeconds: 0, value: 0 }, { atSeconds: 2, value: 360 }]);
  }
  if (together) await screenshot('full-blank-three-crystal-rotation-reviewed.png');
  await click('#sceneAnimationCreateSave'); await enabled('#sceneAnimationCreateOpen');
  const initialSavedAnimation = await saved('documents/animations/crystals.json', initialAnimationSource);
  await onlyCreationPaths(beforeAnimation, initialSavedAnimation, levelScene);
  await close('#sceneAnimationCreateClose', '#sceneAnimationCreateDialog'); await leaveBuild();
  if (together) {
    await stage('UI first Save includes all three crystal rotations and both relations');
    return { camera, audioLevel, audioWin, hud, animation: { ...initialSavedAnimation, ordinaryTrackCopySave: false } };
  }
  await stage('UI first crystal rotation animation and relations Save');

  await openDocument(initialSavedAnimation.record, { behavior: false }); await enabled('#sceneAnimationBtn'); await click('#sceneAnimationBtn');
  await enabled('#sceneAnimationTrack0Key1X'); await enabled('#sceneAnimationTrackCopyTarget');
  const beforeCopies = await authorTree(author);
  for (let index = 1; index < crystalIds.length; index++) {
    await enabled('#sceneAnimationTrackCopySource'); await fill('#sceneAnimationTrackCopySource', initialAnimation.tracks[0].id, 'change');
    await fill('#sceneAnimationTrackCopyTarget', crystalIds[index], 'change'); await enabled('#sceneAnimationTrackCopyApply'); await click('#sceneAnimationTrackCopyApply');
    await wait(() => evaluate(`document.querySelector('#sceneAnimationTrackCopy').getAttribute('aria-busy')==='false'&&document.querySelector(${JSON.stringify('#sceneAnimationTrack' + index + 'Instance')})?.value===${JSON.stringify(crystalIds[index])}`), 'copied rotation to fresh crystal ' + index);
    assert.deepEqual(await authorTree(author), beforeCopies);
    assert.equal(await value('#docSourceEditor'), initialAnimationSource.replace(/\r\n?/g, '\n'));
  }
  await enabled('#sceneAnimationCheck'); await click('#sceneAnimationCheck'); await enabled('#sceneAnimationApply');
  const copiedSource = await text('#sceneAnimationAfter'), copiedDocument = JSON.parse(copiedSource);
  assert.deepEqual(await authorTree(author), beforeCopies);
  const expectedAnimation = structuredClone(initialAnimation);
  for (let index = 1; index < crystalIds.length; index++) expectedAnimation.tracks.push({ ...structuredClone(initialAnimation.tracks[0]), id: copiedDocument.tracks[index]?.id, instanceId: crystalIds[index] });
  assert.deepEqual(copiedDocument, expectedAnimation);
  assert.equal(new Set(copiedDocument.tracks.map(row => row.id)).size, 3);
  for (const track of copiedDocument.tracks) assert.match(track.id, uuid);
  await screenshot('full-blank-three-crystal-rotation-reviewed.png');
  await click('#sceneAnimationApply'); await wait(async () => !await isOpen('#sceneAnimationDialog'), 'animation copies applied to ordinary draft');
  assert.deepEqual(await authorTree(author), beforeCopies);
  assert.equal(await value('#docSourceEditor'), copiedSource.replace(/\r\n?/g, '\n'));
  await saveOrdinary(initialSavedAnimation.record.sourcePath);
  const animation = await saved(initialSavedAnimation.record.sourcePath, copiedSource), afterCopies = await authorTree(author);
  assert.deepEqual([...new Set([...Object.keys(beforeCopies), ...Object.keys(afterCopies)])].filter(name => beforeCopies[name] !== afterCopies[name]), [animation.record.sourcePath]);
  animation.initialDocument = initialAnimation; animation.initialReviewedSource = initialAnimationSource; animation.ordinaryTrackCopySave = true;
  await stage('UI copied crystal rotations reviewed and ordinary source Save');
  await leaveBuild();
  return { camera, audioLevel, audioWin, hud, animation };
}
