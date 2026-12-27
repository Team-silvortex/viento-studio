import test from 'node:test';
import assert from 'node:assert/strict';
import { createSceneSourceTools } from '../../web/modules/app-scene-source-tools.js';
import { configureRequestTransport } from '../../web/modules/app-services.js';
import { exclude } from './helpers/module-boundaries.mjs';

function editor() {
  const grants = new Set();
  const row = {
    document: { path: 'room' }, source: 'docs-standard/rooms/A.json', editPath: 'room',
    editing: true, creating: false, mode: 'source', canEdit: true, busy: false, loadToken: 1,
    draftEpoch: 2, content: '{}', baseline: { content: '{}', version: 'v1' },
  };
  const never = () => assert.fail('a read must not change or focus the editor');
  const view = createSceneSourceTools({
    editor: { readEditor: () => row, writeDraft: never, focus: never },
    sceneScript: { context: () => ({}), open: never }, has: name => grants.has(name),
    getProjectId: () => 'demo',
  });
  return { row, grants, ...view };
}

test('source-facing scene tools can mount without a page, an editor runtime or an author service', async () => {
  await exclude('web/modules/app-scene-source-tools.js', /app-(state|runtime|doc-service|scene-author-tools)\.js$/);
  const { tools, grants, row } = editor(), other = editor();
  const checks = [
    ['sceneAudio', 'resourcesAvailable', 'sceneAudioCreation'],
    ['sceneAudio', 'usageAvailable', 'sceneAudioUsage'],
    ['sceneAnimation', 'targetsAvailable', 'sceneAnimationTargets'],
    ['sceneAnimation', 'usageAvailable', 'sceneAnimationUsage'],
    ['scenePhysics2D', 'targetsAvailable', 'scenePhysics2DTargets'],
    ['scenePhysics2D', 'spaceAvailable', 'scenePhysics2DSpace'],
    ['sceneBehaviors', 'available', 'sceneBehaviorAuthoring'],
    ['sceneBehaviors', 'audioTracksAvailable', 'sceneAudioDirectory'],
    ['sceneBehaviors', 'animationClipsAvailable', 'sceneAnimationDirectory'],
    ['sceneBehaviors', 'referencesAvailable', 'sceneBehaviorReferences'],
  ];
  for (const [, , grant] of checks) {
    grants.clear();
    grants.add(grant);
    for (const [key, flag, expected] of checks) {
      const context = tools[key].getContext();
      assert.equal(context[flag], grant === expected, grant + ' → ' + flag);
      assert.equal(other.tools[key].getContext()[flag], false);
      assert.equal(context.sourcePath, 'rooms/A.json');
      assert.equal(context.editable, true);
      assert.equal('content' in context, false);
      assert.equal('save' in tools[key], false);
    }
  }
  grants.clear();
  const token = tools.sceneAudio.getContext().sourceToken;
  assert.equal(tools.sceneBehaviors.getContext().referencesAvailable, false);
  row.draftEpoch++;
  assert.notEqual(tools.sceneAudio.getContext().sourceToken, token);
  row.busy = true;
  for (const [name] of checks) assert.equal(tools[name].getContext().busy, true);
});

test('the source directories and script return routes dispatch only their own query', async t => {
  const { tools, directories } = editor();
  const calls = [];
  configureRequestTransport(async (url, { body }) => {
    calls.push(url);
    return Response.json({ ok: true, data: JSON.parse(body) });
  });
  t.after(() => configureRequestTransport(null));
  const payload = { id: 'room' };
  for (const [inspect, path] of [
    [directories.audio, 'audio-directory'], [directories.animation, 'animation-directory'],
    [directories.references, 'behavior-reference-directory'], [tools.sceneBehaviors.inspect, 'behavior-authoring'],
    [tools.scripts.sceneReturn.inspect, 'behavior-creation'], [tools.scripts.sceneReturn.existing.inspect, 'behavior-directory'],
  ]) {
    assert.deepEqual(await inspect(payload), payload);
    assert.deepEqual(calls, ['/api/scene-' + path]);
    calls.length = 0;
  }
});
