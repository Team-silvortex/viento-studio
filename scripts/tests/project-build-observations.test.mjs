import test from 'node:test';
import assert from 'node:assert/strict';
import { backendSignature, matchedBuild, runtimeObservation, physicsObservation,
  physicsReplayJob } from '../../engine/project-build-observations.mjs';
import { createProjectRuntimeObservation } from '../../engine/project-runtime-query.mjs';
import { runtimeProject, returnTrip } from './helpers/project-runtime-fixture.mjs';
import { physicsObservationSnapshot } from './helpers/project-physics2d-observation-fixture.mjs';

function fixture() {
  const plan = runtimeProject(), observer = createProjectRuntimeObservation(plan);
  const targetId = plan.assembly.objectId;
  const backend = {
    format: 'viento-execution-backend', schemaVersion: 1, id: 'org.viento.godot4', version: '0.37.0', label: 'Godot',
    platforms: ['linux'], capabilities: ['scene2d', 'physics.observe2d'], extensions: [],
    plans: [{ kind: 'project', schemaVersion: 1, runtimeProtocolVersion: 1 },
      { kind: 'scene2d', schemaVersion: 2, runtimeProtocolVersion: 2 }],
    execution: { build: true, headlessLogic: true, windowPreview: true, windowCapture: false,
      offscreenRender: false, embeddedViewport: false, gpuCompute: false },
  };
  const identity = { sceneId: targetId, targetKind: 'project', targetId, backendId: backend.id,
    snapshotId: 'sha256:' + 'c'.repeat(64) };
  const latestBuild = { ...identity, id: 'build', sceneCount: plan.scenes.length, entrySceneId: plan.entrySceneId,
    scenes: plan.scenes.map(({ scene, schemaVersion }) => ({
      sceneId: scene.objectId, title: scene.title, sourceRevision: scene.sourceRevision, sourcePath: scene.sourcePath,
      planSchemaVersion: schemaVersion, runtimeProtocolVersion: schemaVersion,
    })) };
  const job = { ...identity, buildId: latestBuild.id, kind: 'run', id: 'job', status: 'running',
    runtime: observer.snapshot(), physics: physicsObservationSnapshot() };
  const status = { supported: true, platform: 'linux', backend, latestBuild, scenes: [], job };
  const scope = { status, targetId, backendIdentity: backendSignature(backend),
    invalidatedBuilds: new Set(), invalidatedRuntimeJobs: new Set() };
  return { scope, job, latestBuild, observer, plan };
}

test('frozen build and run ownership survive a missing catalog, and expire independently', () => {
  const { scope, job, latestBuild } = fixture();
  assert.equal(matchedBuild(scope), latestBuild);
  assert.equal(physicsReplayJob(scope), job);
  assert.equal(runtimeObservation(scope).view.sceneObjectId, latestBuild.entrySceneId);
  assert.equal(physicsObservation(scope).view.samples[0].sceneId, latestBuild.scenes[1].sceneId);
  scope.invalidatedRuntimeJobs.add(job.id);
  assert.equal(physicsReplayJob(scope), null);
  assert.equal(runtimeObservation(scope), null);
  assert.equal(physicsObservation(scope), null);
  assert.equal(matchedBuild(scope), latestBuild);
  scope.invalidatedRuntimeJobs.clear();
  scope.invalidatedBuilds.add(latestBuild.id);
  assert.equal(matchedBuild(scope), null);
  assert.equal(runtimeObservation(scope), null);
  assert.equal(physicsObservation(scope), null);
});

test('a replacement backend, target, build or snapshot cannot borrow the previous run', () => {
  for (const change of [
    ({ scope }) => { scope.status.backend.version = '0.38.0'; },
    ({ scope }) => { scope.targetId = 'another'; },
    ({ job }) => { job.id = ''; },
    ({ job }) => { job.buildId = 'other'; },
    ({ job }) => { job.snapshotId = 'sha256:' + 'f'.repeat(64); },
    ({ job }) => { job.backendId = 'org.viento.bevy'; },
    ({ job, latestBuild }) => { job.snapshotId = latestBuild.snapshotId = 'invalid'; },
  ]) {
    const fixtureData = fixture(), { scope } = fixtureData;
    change(fixtureData);
    assert.equal(runtimeObservation(scope), null);
    assert.equal(physicsObservation(scope), null);
    assert.equal(physicsReplayJob(scope), null);
  }
});

test('scene visits rotate runtime selection but leave the physical run and member identities intact', () => {
  const { scope, job, observer, plan } = fixture();
  const initialPhysics = physicsObservation(scope);
  const visits = [];
  for (const frame of returnTrip(plan)) {
    assert.equal(observer.push(frame), true);
    job.runtime = observer.snapshot();
    const result = runtimeObservation(scope);
    assert.ok(result);
    if (frame.event === 'scene-enter') visits.push(result);
    assert.equal(physicsObservation(scope).sessionOwner, initialPhysics.sessionOwner);
  }
  assert.equal(visits[0].view.sceneObjectId, visits[2].view.sceneObjectId);
  assert.equal(visits[0].sessionOwner, visits[2].sessionOwner);
  assert.notEqual(visits[0].owner, visits[2].owner);
  job.runtime = { invalid: true };
  assert.equal(runtimeObservation(scope), null);
  assert.deepEqual(physicsObservation(scope), initialPhysics);
});

test('only runtime data can be read from a suite, and unrecognized frozen members hide both observations', () => {
  const { scope, job, latestBuild } = fixture();
  job.kind = 'suite';
  assert.ok(runtimeObservation(scope));
  assert.equal(physicsObservation(scope), null);
  assert.equal(physicsReplayJob(scope), null);
  job.kind = 'run';
  latestBuild.scenes[1].sceneId = latestBuild.entrySceneId;
  assert.equal(runtimeObservation(scope), null);
  assert.equal(physicsObservation(scope), null);
});
