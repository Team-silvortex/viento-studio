import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createProjectBuildArtifacts } from '../lib/project-build-artifacts.mjs';
import { createBackendProjectCatalog } from '../adapters/node-backend-project-catalog.mjs';
import { PROJECT_RETENTION_PIN, createProjectRetentionPin, pinProjectFile } from '../adapters/node-backend-project-retention.mjs';
import { backendProjectFixture, sceneId } from './helpers/backend-project-fixture.mjs';

// Real generated trees and catalogs, no running editor, tool discovery or task.
async function fixture(t, backend = 'godot') {
  const built = await backendProjectFixture(t, { backend });
  const backendId = built.project.backend.id;
  const { build, author, registry, adapter, snapshot } = built;
  const frozen = { build, plan: snapshot.plan };
  const open = (overrides = {}) => createProjectBuildArtifacts(author, {
    cacheRoot: path.join(built.temporary, 'cache'), backendId, backendRegistry: registry, descriptor: adapter.descriptor,
    getWorkspaceId: () => built.project.source.workspaceId, isHeld: () => false, isClosed: () => false,
    readFrozen: async () => frozen, ...overrides,
  });
  const writer = open();
  const directory = writer.outputDirectory(randomUUID());
  await fs.cp(built.directory, directory, { recursive: true });
  const pin = await createProjectRetentionPin(directory);
  pinProjectFile(pin, 'backend-project.json', await fs.readFile(path.join(directory, 'backend-project.json')));
  const id = await writer.record({ ok: true, record: build, buildDirectory: directory, [PROJECT_RETENTION_PIN]: pin }, {
    sceneId, title: 'Original', createdAt: '2026-12-13T00:00:00.000Z',
  });
  assert.equal(id, build.buildId);
  assert.equal(writer.status([], false).projectManagement.catalogDiagnostic, null);
  const catalog = createBackendProjectCatalog({ namespace: path.dirname(directory), backendId });
  return { open, writer, id, directory, frozen, catalog };
}

for (const backend of ['godot', 'bevy']) {
  test(backend + ' artifacts keep catalog receipts private and restored builds require explicit selection', async t => {
    const { open, writer, id, directory, frozen } = await fixture(t, backend);
    const original = writer.status([], true);
    assert.equal(original.latestBuild.id, id);
    assert.equal(original.projects[0].origin, 'current-session');
    assert.equal(original.scenes[0].frozenOnly, true);
    assert.equal(JSON.stringify(original).includes(directory), false);
    assert.equal(writer.status([], false).scenes.length, 0);
    original.latestBuild.title = 'local draft';
    original.projects.length = 0;
    assert.equal(writer.status([], true).latestBuild.title, 'Original');
    assert.equal(writer.status([], true).projects.length, 1);

    let reads = 0;
    const reopened = open({ readFrozen: async file => { reads++; assert.equal(file, directory); return frozen; } });
    await reopened.readCatalog();
    const state = reopened.status([], true);
    assert.equal(state.projects[0].origin, 'previous-session');
    assert.equal(state.projectManagement.preservedCount, 1);
    assert.equal(state.latestBuild, null);
    const inspection = await reopened.review(id);
    assert.equal(inspection.project.snapshotId, frozen.build.snapshotId);
    assert.equal(reads, 0);
    assert.equal(reopened.runnable(id), undefined);
    let checks = 0;
    await reopened.review(id, () => { checks++; });
    assert.equal(checks, 2);
    assert.equal(reads, 1);
    const selected = reopened.runnable(id);
    assert.equal(selected.directory, directory);
    for (const field of ['retentionPin', 'catalogEntry']) assert.equal(Object.hasOwn(selected, field), false);
    await reopened.verify(selected);
    await assert.rejects(reopened.verify({ ...selected }), { errorCode: 'build_artifact_missing' });
  });
}

test('inspection and selection return the same actionable conflict for a changed generated file', async t => {
  const { open, id, directory } = await fixture(t);
  const restored = open();
  await restored.readCatalog();
  const receipt = await restored.review(id);
  const file = path.join(directory, receipt.project.project.entry);
  const original = await fs.readFile(file);
  await fs.appendFile(file, '\n; edited after generation\n');
  for (const guard of [undefined, () => {}]) {
    await assert.rejects(restored.review(id, guard), error => {
      assert.equal(error.errorCode, 'backend_project_changed');
      assert.equal(error.statusCode, 409);
      assert.deepEqual(error.payload, {});
      assert.equal(error.message.includes(directory), false);
      return true;
    });
    const state = restored.status([], true);
    assert.equal(state.projects[0].availability, 'unavailable');
    assert.equal(state.latestBuild, null);
  }
  await fs.writeFile(file, original);
  assert.equal((await restored.review(id)).inspection.complete, true);
  assert.equal(restored.status([], true).projects[0].availability, 'verified');
  assert.equal(restored.status([], true).latestBuild, null);
});

test('a newer explicit selection wins even when an earlier frozen read finishes last', async t => {
  const { open, id, frozen } = await fixture(t);
  let release, started, first = true;
  const pending = new Promise(resolve => { release = resolve; });
  const ready = new Promise(resolve => { started = resolve; });
  const artifacts = open({ readFrozen: async () => {
    if (first) { first = false; started(); await pending; }
    return frozen;
  } });
  await artifacts.readCatalog();
  const older = artifacts.review(id, () => {});
  await ready;
  await artifacts.review(id, () => {});
  const selected = artifacts.runnable(id);
  release();
  await assert.rejects(older, { errorCode: 'backend_project_selection_changed' });
  assert.equal(artifacts.runnable(id), selected);
  assert.equal(artifacts.status([], true).projects[0].availability, 'verified');
});

test('catalog reconciliation waits for the host lease and never drops live creator receipts', async t => {
  const { open, id, catalog, writer } = await fixture(t);
  let held = false;
  const restored = open({ isHeld: () => held });
  await restored.readCatalog();
  await restored.review(id, () => {});
  const selected = restored.runnable(id);
  held = true;
  await catalog.remove(id);
  await restored.readCatalog({ refresh: true });
  assert.equal(restored.runnable(id), selected);
  held = false;
  await restored.readCatalog({ refresh: true });
  assert.equal(restored.hasProjects(), false);
  assert.equal(restored.status([], true).latestBuild, null);
  await assert.rejects(restored.verify(selected), { errorCode: 'build_artifact_missing' });
  await writer.readCatalog({ refresh: true });
  assert.equal(writer.status([], true).latestBuild.id, id);
});
