import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  checkedCatalog, checkedDocument, newDraft, changeMember, reviewDraft,
  prepareSave, matchesSave, saveRejected, sameReturnDependencies,
} from '../../engine/project-assembly-editor.mjs';

const hash = text => 'sha256:' + createHash('sha256').update(text).digest('hex');
const id = n => String(n).padStart(8, '0') + '-1111-4111-8111-111111111111';
const row = n => ({ id: id(n), title: 'Source ' + n, path: 'documents/' + n + '.json', version: hash(String(n)) });
const catalog = () => checkedCatalog({ worldId: 'world:' + 'a'.repeat(64), baseRevision: hash('base'),
  defaults: { documentsPath: 'documents', documentType: 'story', documentTypes: [{ id: 'story', label: 'Story' }] },
  scenes: [1, 2, 3].map(row), inputMaps: [row(4)], documents: [{ ...row(5), path: 'documents/projects/assembly.json' }] });

test('assembly membership is ordered and a removed entry is never silently reassigned to a remaining member', () => {
  const world = catalog();
  const blank = newDraft(world, 'Title');
  assert.equal(blank.path, 'documents/projects/assembly-2.json');
  const first = changeMember(blank, world, 'add', id(1)).draft;
  const both = changeMember(first, world, 'add', id(2)).draft;
  assert.deepEqual(blank.sceneIds, []);
  assert.deepEqual(first.sceneIds, [id(1)]);
  assert.equal(changeMember(both, world, 'add', id(1)), null);
  assert.equal(changeMember(both, world, 'add', id(4)), null);
  const moved = changeMember(both, world, 'up', id(2)).draft;
  assert.deepEqual(moved.sceneIds, [id(2), id(1)]);
  assert.equal(moved.entrySceneId, id(1));
  const { draft, selectedMember } = changeMember(moved, world, 'remove', id(1));
  assert.equal(selectedMember, id(2));
  assert.equal(draft.entrySceneId, '');
  assert.throws(() => reviewDraft({ draft, catalog: world }), { errorCode: 'build_assembly_invalid' });
});

test('a review fixes the World, selection, type, path and exact bytes before any save or retry check', async () => {
  const world = catalog(), draft = newDraft(world, 'Flight', world.scenes[0]);
  draft.inputMapId = id(4);
  const preview = reviewDraft({ draft, catalog: world });
  assert.equal(JSON.parse(preview.content).schemaVersion, 2);
  await assert.rejects(prepareSave(preview, { ...draft, title: 'Different' }, world));
  await assert.rejects(prepareSave(preview, draft, { ...world, baseRevision: hash('new') }));
  const { pending, payload } = await prepareSave(preview, draft, world);
  draft.title = 'Later';
  assert.equal(JSON.parse(payload.content).title, 'Flight');
  assert.equal(pending.version, hash(payload.content));
  assert.equal(Object.hasOwn(payload, 'documentId'), false);
  const confirmed = { id: id(8), content: payload.content, path: payload.sourcePath, documentType: payload.documentType,
    worldId: world.worldId, baseRevision: hash('saved'), version: hash(payload.content) };
  assert.ok(matchesSave(pending, checkedDocument(confirmed).value));
  for (const key of ['path', 'documentType', 'content', 'worldId', 'version']) {
    assert.equal(matchesSave(pending, { ...confirmed, [key]: 'other' }), false);
  }
  assert.equal(saveRejected({ payload: { errorCode: 'project_assembly_document_conflict' } }), true);
  assert.equal(saveRejected(new Error('Response lost')), false);
});

test('review preserves an unchanged source byte for byte and never confirms another document', async () => {
  const world = catalog();
  const original = newDraft(world, 'Orbit', world.scenes[1]);
  const content = '\uFEFF' + reviewDraft({ catalog: world, draft: original }).content.replaceAll('\n', '\r\n');
  const { value: loaded, draft } = checkedDocument({ id: id(7), path: original.path, documentType: original.type,
    content, version: hash(content), worldId: world.worldId, baseRevision: world.baseRevision });
  const baseline = JSON.stringify(draft);
  const preview = reviewDraft({ loaded, draft, baseline, catalog: world });
  const { payload, pending } = await prepareSave(preview, draft, world);
  assert.equal(payload.content, content);
  assert.equal(payload.expectedVersion, hash(content));
  assert.equal(matchesSave(pending, loaded), true);
  assert.equal(matchesSave(pending, { ...loaded, id: id(8) }), false);
  assert.throws(() => reviewDraft({ loaded, draft: { ...draft, path: 'documents/other.json' }, baseline, catalog: world }));
});

test('returning from map creation accepts an unrelated revision but rejects changes to selected inputs', () => {
  const world = catalog(), draft = newDraft(world, 'Orbit', world.scenes[0]);
  draft.inputMapId = id(4);
  const held = { catalog: world, draft, selectedSceneId: id(2) };
  const next = catalog();
  next.baseRevision = hash('map created');
  next.inputMaps.push(row(9));
  next.scenes[2].version = hash('other');
  assert.equal(sameReturnDependencies(held, next), true);
  for (const entry of [next.scenes[0], next.scenes[1], next.inputMaps[0]]) {
    const before = entry.version;
    entry.version = hash('changed');
    assert.equal(sameReturnDependencies(held, next), false);
    entry.version = before;
  }
  next.inputMaps = [];
  assert.throws(() => reviewDraft({ catalog: next, draft }), { reason: 'inputMap' });
  assert.throws(() => checkedCatalog({ ...next, documents: [...next.documents, next.documents[0]] }));
});
