import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createEditorInspectionHost } from '../lib/editor-inspection-host.mjs';
import { createStudioWorldReadServices } from '../lib/studio-world-read-services.mjs';
import { readWorldSnapshot } from '../adapters/node-world-snapshot.mjs';
import { fingerprint, sceneId } from './helpers/world-behavior-create-fixture.mjs';
import { copyInspectionExample, requests, scene, outcome } from './helpers/inspection-fixture.mjs';
import { dependencies, exclude } from './helpers/module-boundaries.mjs';

async function example(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-inspection-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  return copyInspectionExample(root);
}

const ports = {
  inspectBehaviorCreation: 'sceneBehaviorCreation',
  inspectBehaviorReferences: 'sceneBehaviorReferenceDirectory',
  inspectAnimationDirectory: 'sceneAnimationDirectory',
  inspectAnimationCreation: 'sceneAnimationCreation',
  inspectPhysics2DCreation: 'scenePhysics2DCreation',
};

test('panel readers coalesce with the Studio controls in a single live capture and retain every result', async t => {
  const { root, behavior } = await example(t), before = await fingerprint(root);
  const inputs = requests(behavior);
  let reads = 0;
  const host = createEditorInspectionHost(root, { capture: async source => {
    reads++;
    return readWorldSnapshot(source);
  } });
  assert.deepEqual(Object.keys(host.services).sort(), Object.keys(inputs).sort());
  const actions = [
    ...Object.entries(inputs).map(([name, args]) => [name, () => host.services[name].inspect(...args)]),
    ...Object.entries(ports).map(([name, key]) => [name, () => host.controls[name](...inputs[key])]),
    ['world', () => host.controls.queryWorld({ command: 'world.inspect' })],
    ['type', () => host.controls.inspectInputMapCreation()],
    ['text', () => host.controls.inspectInputMap(sceneId)],
  ];
  const results = await Promise.all(actions.map(([, invoke]) => outcome(invoke())));
  const first = Object.fromEntries(actions.map(([name], i) => [name, results[i]]));
  assert.equal(reads, 1);
  assert.equal(first.world.value.revision, first.text.value.revision);
  assert.equal(first.type.value.revision, first.text.value.revision);
  assert.ok(first.scriptUsage.value);
  assert.ok(first.sceneBehaviorAuthoring.value);
  for (const [name, key] of Object.entries(ports)) assert.deepEqual(first[name], first[key], name);
  for (const [name, invoke] of actions) assert.deepEqual(await outcome(invoke()), first[name], name);
  assert.equal(reads, 1 + actions.length);
  assert.deepEqual(await fingerprint(root), before);
});

test('editor and CLI offer the same limited read controls without panel, write or raw capture access', async t => {
  const { root, behavior } = await example(t), inputs = requests(behavior);
  const editor = createEditorInspectionHost(root), cli = createStudioWorldReadServices(root);
  const names = ['inspectInputMapCreation', 'inspectInputMap', 'queryWorld', ...Object.keys(ports)].sort();
  for (const host of [editor, cli]) {
    assert.deepEqual(Object.keys(host.controls).sort(), names);
    assert.ok(Object.isFrozen(host.services));
    assert.ok(Object.isFrozen(host.controls));
    assert.equal(host.readSnapshot, undefined);
  }
  assert.deepEqual(Object.keys(cli.services).sort(), Object.values(ports).sort());
  for (const [name, key] of Object.entries(ports)) {
    const [left, right] = await Promise.all([editor, cli].map(host => outcome(host.controls[name](...inputs[key]))));
    assert.deepEqual(left, right, key);
  }
  await exclude('scripts/lib/studio-world-read-services.mjs', /(?:editor-inspection-host|scene-audio-usage-service|doc-server-routes)\.mjs$/);
  const entry = 'scripts/lib/editor-inspection-host.mjs';
  await exclude(entry, /(?:doc-server-routes|doc-api-service|node-world-commands)\.mjs$/);
  // World object.actions may explicitly check backend availability. This
  // path must stay lazy. Individual readers may never load a build adapter,
  // even on a dynamic import path.
  const execution = /^scripts\/(?:backends\/|adapters\/node-(?:execution-|build-capture|object-actions))/;
  await exclude(entry, execution, { staticOnly: true });
  for (const file of new Set([
    ...await dependencies(entry), ...await dependencies('scripts/lib/studio-world-read-services.mjs'),
  ])) {
    if (file.endsWith('-service.mjs')) await exclude(file, execution);
  }
});

test('panel reads release failed captures and observe the next saved revision without retaining a prior workspace', async t => {
  const { root } = await example(t);
  let runs = 0;
  const host = createEditorInspectionHost(root, { capture: async source => {
    if (++runs === 1) throw Object.assign(Error('Busy'), { statusCode: 409, errorCode: 'world_read_conflict' });
    return readWorldSnapshot(source);
  } });
  await assert.rejects(host.services.sceneAnimationDirectory.inspect(scene), { statusCode: 409 });
  const first = await host.services.sceneAnimationDirectory.inspect(scene);
  const file = path.join(root, 'documents/scenes/demo.json');
  await fs.appendFile(file, '\n');
  const next = await host.controls.inspectAnimationDirectory(scene);
  assert.notEqual(first.revision, next.revision);
  assert.equal(runs, 3);
});
