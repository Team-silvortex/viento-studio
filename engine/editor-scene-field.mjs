// A visit owns a single saved occurrence. The query only returns a proposed
// value and hash. Applying it requires the live editor, original bytes and an
// explicit handoff. No visitor receives a document save or arbitrary text port.
import { sceneActorIdentity, SCENE_EDIT_FIELDS } from './scene-identity.mjs';
import { previewSceneDeclaration, sceneEditConflict, validSceneFieldPreview } from './scene-field-preview.mjs';
import { captureSavedQueryData } from './saved-query-data.mjs';
import { captureSceneFieldReceipt } from './scene-field-receipt.mjs';
import { projectRuntimeUuid as uuid } from './project-runtime-contracts.mjs';
import { parseJsonSource } from './json-source.mjs';
import { isSavedTargetIdentity } from './saved-target.mjs';
import { normalizeDocumentVersion } from './document-contract.mjs';

const check = condition => { if (!condition) throw sceneEditConflict(); };

export function createSceneFieldVisit({ model, instanceId, field, queryWorld }, ports) {
  const { scene, sceneEditing: saved } = model;
  const index = model.actors.findIndex(row => sceneActorIdentity(row) === instanceId);
  const actor = model.actors[index], binding = model.sourceLocations?.actors?.[index];
  const origin = binding?.fieldOrigins?.[field], value = actor?.[field];
  if (model.draft || model.composition || !saved || saved.sourceRevision !== scene.sourceRevision
    || !actor || sceneActorIdentity(binding) !== instanceId || actor.objectId !== binding.objectId
    || !origin || !SCENE_EDIT_FIELDS.includes(field)) return null;
  return fieldVisit({ scene, saved, index, instanceId, definitionId: actor.objectId, field, origin, value, queryWorld }, ports);
}

function registered(world, objectId) {
  const matches = world.objects.filter(row => row?.id === objectId), [object] = matches;
  const ref = object?.documentRefs?.[0];
  check(uuid(objectId) && matches.length === 1 && object.provenance?.identity === 'registered'
    && object.worldId === world.worldId && object.documentRefs?.length === 1
    && typeof ref?.sourcePath === 'string' && /\.json$/i.test(ref.sourcePath)
    && isSavedTargetIdentity({ worldId: world.worldId, revision: world.revision, objectId, sourceRevision: ref.sourceRevision }));
  return object;
}

// A usage row lists configuration keys. A key shared by speed and width
// can still be inherited by width alone. Ask for the exact field first.
export async function createProjectionFieldVisit({ world, projectionId, occurrence, field, queryWorld }, ports, { isCurrent, signal }) {
  check(occurrence && SCENE_EDIT_FIELDS.includes(field) && Array.isArray(world?.objects));
  const { worldId, revision: baseRevision } = world, initial = ports.token();
  const current = () => isCurrent() && !signal.aborted && initial === ports.token()
    && world.world?.id === worldId && world.worldId === worldId
    && world.world?.revision === baseRevision && world.revision === baseRevision;
  check(current());
  const { sceneId: objectId, sceneRevision: sourceRevision, sourcePath, actorIndex: index, instanceId, keys } = occurrence;
  const scene = registered(world, objectId), definition = registered(world, projectionId);
  const projection = definition.provenance.authoredProjection, mapping = projection?.template?.snapshot?.runtime;
  const key = mapping?.[field], ref = scene.documentRefs[0];
  check(!Object.hasOwn(scene.provenance, 'authoredProjection') && ref.sourcePath === sourcePath && ref.sourceRevision === sourceRevision
    && uuid(instanceId) && Number.isSafeInteger(index) && index >= 0 && index < 128
    && mapping?.kind === 'scene2d-actor' && typeof key === 'string' && Array.isArray(keys) && keys.includes(key));
  const request = Object.freeze({ command: 'scene.actor_field', expectedRevision: baseRevision, objectId, instanceId, field });
  const raw = await queryWorld(request, signal);
  check(current());
  let row;
  try { row = captureSceneFieldReceipt(raw, world, scene, request); }
  catch { throw sceneEditConflict(); }
  check(row.definitionId === projectionId && row.sourceRevision === sourceRevision);
  if (row.origin !== 'projection') throw Object.assign(sceneEditConflict(), { reason: 'not-inherited' });
  check(row.location.propertyPath === '/configuration/' + key);

  const info = await ports.readSource(sourcePath, signal);
  const content = info?.content, version = normalizeDocumentVersion(info?.version);
  check(current() && !info?.error && typeof content === 'string' && version && (!version.startsWith('sha256:') || version === sourceRevision));
  check('sha256:' + await ports.digest(content) === sourceRevision && current());
  // The location of an inherited value points into the projection, not
  // into the scene. Bind the selected ordinal to its own declaration.
  const { value: declaration } = parseJsonSource(content);
  const actor = declaration?.actors?.[index];
  check(declaration?.format === 'viento-scene2d' && [1, 2, 3].includes(declaration.schemaVersion)
    && Array.isArray(declaration.actors) && declaration.actors.length <= 128
    && actor?.objectId === projectionId && sceneActorIdentity(actor) === instanceId
    && Object.hasOwn(actor, 'instanceId') === (declaration.schemaVersion !== 1)
    && declaration.actors.filter(other => sceneActorIdentity(other) === instanceId).length === 1
    && actor.useProjectionDefaults === true && !Object.hasOwn(actor, field));
  const saved = { worldId, baseRevision, content }, origin = row.origin, value = row.value;
  const visit = fieldVisit({ scene: { objectId, sourcePath, sourceRevision }, saved, index, instanceId,
    definitionId: projectionId, field, origin, value, queryWorld }, ports, initial);
  return { actorName: definition.name, instanceId, field, origin, value, ...visit };
}

function fieldVisit({ scene, saved, index, instanceId, definitionId, field, origin, value, queryWorld },
  { source, digest, token, open, prepare }, initial = token()) {
  const { objectId, sourcePath, sourceRevision } = scene;
  let reviewed;
  async function read(request, { isCurrent, signal }) {
    check(isCurrent() && !signal.aborted && initial === token());
    const row = captureSavedQueryData(await queryWorld(request, signal), sceneEditConflict);
    check(isCurrent() && !signal.aborted && initial === token() && validSceneFieldPreview(row, request)
      && row.objectId === objectId && row.definitionId === definitionId && row.sourceRevision === sourceRevision
      && row.worldId === saved.worldId && row.revision === saved.baseRevision
      && row.propertyPath === '/actors/' + index + '/' + field && row.before.origin === origin && row.before.value === value);
    Object.freeze(row.before); Object.freeze(row.after);
    return Object.freeze(row);
  }
  return {
    async preview(change, options) {
      reviewed = null;
      const request = Object.freeze({ command: 'scene.actor_field_preview', expectedRevision: saved.baseRevision,
        objectId, instanceId, field, action: change.action, ...(change.action === 'set' ? { value: change.value } : {}) });
      const receipt = await read(request, options);
      if (receipt.changed && options.isCurrent()) reviewed = { request, receipt };
      return receipt;
    },
    async apply(receipt, options) {
      check(reviewed && receipt === reviewed.receipt);
      const { request } = reviewed;
      reviewed = null;
      const { isCurrent, signal, closeForHandoff } = options;
      const current = () => isCurrent() && !signal.aborted;
      check(current() && initial === token());
      const edit = await previewSceneDeclaration(saved.content, request, index, digest);
      check(current() && initial === token() && edit.changed && edit.sourceRevision === sourceRevision
        && edit.afterSourceRevision === receipt.afterSourceRevision);
      let verified = false;
      const verify = async () => {
        const live = await read(request, options);
        check(live.afterSourceRevision === receipt.afterSourceRevision && live.after.value === receipt.after.value
          && live.after.origin === receipt.after.origin);
        verified = true;
        return true;
      };
      // Preserve Undo when the right source is already active. Otherwise
      // verify the World after reading the destination but before selection.
      let owner = source.capture(sourcePath);
      if (owner) await verify();
      else {
        check(await open(sourcePath, { objectId, sourceRevision, verifyBeforeSelect: true, isCurrent: current, beforeSelect: verify }));
        owner = source.capture(sourcePath);
      }
      check(verified && owner && owner.document.id === objectId && !owner.dirty
        && (!owner.version?.startsWith('sha256:') || owner.version === sourceRevision)
        && owner.content === owner.baseline && owner.content === saved.content);
      const owns = () => current() && source.current(owner);
      check(owns());
      const insert = prepare(edit.afterContent, owner);
      check(typeof insert === 'function' && owns() && closeForHandoff());
      // Closing retires the modal epoch. The final synchronous edit is now
      // owned solely by the original clean text control and its session.
      return insert(() => !signal.aborted && source.current(owner));
    },
  };
}
