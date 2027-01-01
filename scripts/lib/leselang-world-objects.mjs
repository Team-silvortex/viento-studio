import { captureProjectCapabilities } from '../../engine/project-capabilities.mjs';
import { captureObjectActions, createBuildReviewRequest } from '../../engine/object-actions.mjs';
import { captureLeselangRecord, leselangError, leselangText,
  leselangObject, leselangPage, leselangWorldSummary, leselangObjectSummary, leselangJson } from '../../engine/leselang-control.mjs';
import { projectRuntimeUuid } from '../../engine/project-runtime-contracts.mjs';
import { captureSceneFieldReceipt, sceneReadConflict } from '../../engine/scene-field-receipt.mjs';
import { captureProjectionUsesReceipt, projectionPropertyPaths } from '../../engine/projection-uses-receipt.mjs';
import { SCENE_ACTOR_FIELDS, SCENE_EDIT_FIELDS } from '../../engine/scene-identity.mjs';
import { freeze, checkSignal } from './leselang-execution.mjs';

// Object discovery has no proposal or command port.
export function createLeselangObjectActions({ view, queryWorld }) {
  function savedObject(object_id) {
    const object = leselangObject(view, object_id), sourceRevision = object.documentRefs?.[0]?.sourceRevision;
    if (typeof sourceRevision !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(sourceRevision)) {
      throw leselangError('leselang_source_unavailable', 'The saved object has no readable source identity.', 422);
    }
    return object;
  }
  async function readObjectActions({ object_id }, context, select) {
    const object = savedObject(object_id), sourceRevision = object.documentRefs[0].sourceRevision;
    const raw = await queryWorld({ command: 'object.actions', objectId: object.id, expectedRevision: view.revision });
    checkSignal(context.signal);
    let result;
    try {
      result = select(raw, { worldId: view.worldId, revision: view.revision, objectId: object.id, sourceRevision });
    } catch (error) {
      if (error?.errorCode === 'build_review_unavailable') {
        throw leselangError('leselang_build_review_unavailable', 'Select a saved scene or assembly with Build planning available.', 422);
      }
      throw leselangError('leselang_object_actions_invalid', 'The trusted object action receipt is invalid.', 422);
    }
    return leselangJson(result);
  }
  async function readScene(objectId, query, context) {
    const object = savedObject(objectId);
    if (!projectRuntimeUuid(object.id)) throw leselangError('leselang_request_invalid', 'Select a registered scene or projection.');
    const request = Object.freeze({ ...query, objectId: object.id, expectedRevision: view.revision });
    let raw;
    try { raw = await queryWorld(request); }
    catch (error) {
      checkSignal(context.signal);
      switch (error?.errorCode) {
        case 'scene_field_edit_conflict':
        case 'world_read_conflict':
        case 'world_revision_conflict': throw sceneReadConflict();
        case 'world_query_invalid': throw leselangError('leselang_request_invalid', 'Invalid saved scene query.');
        case 'scene_instance_missing': throw leselangError('leselang_scene_instance_missing', 'The saved instance is unavailable.', 404);
        case 'scene_field_edit_invalid': throw leselangError('leselang_scene_field_edit_invalid', 'Check the field value and whether this instance can inherit it.', 422);
        case 'scene_field_edit_content_limit': throw leselangError('leselang_scene_field_edit_content_limit', 'The scene exceeds the field preview size limit.', 413);
        case 'scene_field_edit_unavailable': throw leselangError('leselang_scene_field_edit_unavailable', 'Scene field preview is unavailable.', 422);
        default: throw leselangError('leselang_scene_field_unavailable', 'The saved scene fields are unavailable.', 422);
      }
    }
    checkSignal(context.signal);
    if (query.command === 'scene.projection_uses') {
      try { return captureProjectionUsesReceipt(raw, view, object.id); }
      catch (error) {
        if (error?.errorCode === 'world_read_conflict') throw sceneReadConflict();
        throw leselangError('leselang_scene_field_invalid', 'The saved projection usage receipt is invalid.', 422);
      }
    }
    return captureSceneFieldReceipt(raw, view, object, request);
  }
  const actorField = action => async ({ scene_object_id, instance_id, field, value }, context) => {
    const fields = action ? SCENE_EDIT_FIELDS : SCENE_ACTOR_FIELDS;
    if (!projectRuntimeUuid(instance_id) || !fields.includes(field)) {
      throw leselangError('leselang_request_invalid', 'Select a saved scene instance and supported field.');
    }
    const command = action ? 'scene.actor_field_preview' : 'scene.actor_field';
    return leselangJson(await readScene(scene_object_id, { command, instanceId: instance_id, field,
      ...(action && { action }), ...(action === 'set' && { value: leselangText(value, 64) }) }, context));
  };
  return {
    'studio.object.actions': (args, context) => readObjectActions(args, context, captureObjectActions),
    'studio.object.build_review': (args, context) => readObjectActions(args, context, createBuildReviewRequest),
    'studio.scene.instances.page': async ({ scene_object_id, offset }, context) => {
      const result = await readScene(scene_object_id, { command: 'scene.instances' }, context);
      return leselangPage(result.instanceIds, offset);
    },
    'studio.scene.actor_field': actorField(),
    'studio.scene.preview_set': actorField('set'),
    'studio.scene.preview_inherit': actorField('inherit'),
    'studio.scene.projection_uses.page': async ({ projection_object_id, offset }, context) => {
      const { instances, unresolved, limited } = await readScene(projection_object_id, { command: 'scene.projection_uses' }, context);
      const propertyPaths = projectionPropertyPaths(savedObject(projection_object_id));
      return leselangPage([{ total: instances.length, unresolved, limited, propertyPaths }, ...instances], offset, leselangJson);
    },
  };
}

export function createLeselangObjectHandlers({ view, queryWorld, signal, sameWorld, conflict, prepareProposal }) {
  // This run owns one captured requirement plan. It does not cache a
  // completed World read or replace the fresh final revision check.
  let capabilityRead;
  async function projectCapabilities() {
    if (!capabilityRead) capabilityRead = (async () => {
      const raw = await queryWorld({ command: 'project.capabilities', expectedRevision: view.revision });
      checkSignal(signal);
      try {
        if (typeof view.world?.projectId !== 'string' || !view.world.projectId) throw new TypeError('Missing project identity.');
        return captureProjectCapabilities(raw, { worldId: view.worldId, revision: view.revision,
          projectId: view.world.projectId });
      } catch { throw leselangError('leselang_project_capabilities_invalid', 'The trusted project capability receipt is invalid.', 422); }
    })();
    return capabilityRead;
  }
  const capabilityOrigin = value => ({ worldId: value.worldId, revision: value.revision, projectId: value.projectId,
    scope: value.scope, hostAvailabilityVerified: value.hostAvailabilityVerified, profileState: value.profileState });
  const capabilityIds = value => [...new Set([...value.plan.capabilities.map(row => row.capability),
    ...value.plan.requests.map(row => row.capability)])].sort();
  return {
    'studio.world.summary': () => leselangWorldSummary(view),
    'studio.project.capabilities.summary': async () => {
      const value = await projectCapabilities();
      return leselangJson({ ...capabilityOrigin(value), satisfied: value.plan.satisfied,
        moduleCount: value.plan.modules.length, registeredCapabilityCount: value.plan.capabilities.length,
        requestedCapabilityCount: value.plan.requests.length, availableDirectoryCount: capabilityIds(value).length,
        diagnosticCount: value.plan.diagnostics.length });
    },
    'studio.project.capabilities.page': async ({ offset }) => {
      const value = await projectCapabilities();
      // This directory has a narrower count bound than existing World
      // pages while retaining their unsigned offset and UTF-8 budget.
      return leselangPage(capabilityIds(value), offset).slice(0, 16);
    },
    'studio.project.capability.summary': async ({ capability }) => {
      leselangText(capability, 192, { nonempty: true });
      const value = await projectCapabilities(), provider = value.plan.capabilities.find(row => row.capability === capability),
        requests = value.plan.requests.filter(row => row.capability === capability);
      if (!provider && !requests.length) throw leselangError('leselang_capability_missing', 'The project capability directory entry is unavailable.', 404);
      return leselangJson({ ...capabilityOrigin(value), capability, registered: Boolean(provider),
        provider: provider ? { moduleId: provider.moduleId, apiVersion: provider.apiVersion, domain: provider.domain, active: provider.active } : null,
        requests, diagnostics: value.plan.diagnostics.filter(row => row.capability === capability) });
    },
    'studio.world.valid': () => !(view.diagnostics || []).some(item => item.severity === 'error'),
    'studio.objects.page': ({ search, type_ref, offset }) => {
      const needle = search.toLowerCase();
      return leselangPage(view.objects.filter(object => (!type_ref || object.typeRef === type_ref)
        && (!needle || [object.id, object.name, object.documentRefs[0]?.sourcePath || '']
          .some(value => value.toLowerCase().includes(needle)))).map(object => object.id), offset);
    },
    'studio.object.summary': ({ object_id }) => leselangObjectSummary(view, object_id),
    'studio.object.source_location': async ({ object_id, property_path }, context) => {
      const object = leselangObject(view, object_id), ref = object.documentRefs[0];
      leselangText(property_path);
      const pointer = value => typeof value === 'string' && (value === '' || value.startsWith('/')) && !/~(?:[^01]|$)/.test(value);
      if (property_path.length > 1024 || !pointer(property_path)) throw leselangError('leselang_request_invalid', 'Use a valid JSON Pointer for source location.');
      if (!ref || typeof ref.sourcePath !== 'string' || typeof ref.sourceRevision !== 'string') {
        throw leselangError('leselang_source_unavailable', 'The saved object has no readable source identity.', 422);
      }
      const raw = await queryWorld({ command: 'object.locate', objectId: object.id,
        propertyPath: property_path, expectedRevision: view.revision });
      checkSignal(context.signal);
      let data, location;
      try {
        data = captureLeselangRecord(raw, ['worldId', 'revision', 'objectId', 'objectRevision',
          'sourcePath', 'sourceRevision', 'propertyPath', 'location']);
        location = data.location === null ? null : captureLeselangRecord(data.location,
          ['start', 'end', 'encoding', 'propertyPath', 'exact']);
        if (location && (!Number.isSafeInteger(location.start) || location.start < 0
          || !Number.isSafeInteger(location.end) || location.end <= location.start
          || location.end > 131072 || location.encoding !== 'utf-16' || !pointer(location.propertyPath)
          || typeof location.exact !== 'boolean' || location.exact !== (location.propertyPath === property_path)
          || location.propertyPath !== property_path && !property_path.startsWith(location.propertyPath + '/'))) {
          throw new TypeError('Invalid source location.');
        }
      } catch { throw leselangError('leselang_source_location_invalid', 'The trusted source location receipt is invalid.', 422); }
      sameWorld(data, view.worldId, view.revision);
      if (data.objectId !== object.id || data.objectRevision !== object.revision
        || data.sourcePath !== ref.sourcePath || data.sourceRevision !== ref.sourceRevision
        || data.propertyPath !== property_path) throw conflict();
      return leselangJson({ ...data, location });
    },
    'studio.properties.page': ({ object_id, offset }) =>
      leselangPage(Object.keys(leselangObject(view, object_id).properties).map(key => `/properties/${key}`), offset),
    'studio.property.read': ({ object_id, property_path }) => {
      const object = leselangObject(view, object_id);
      if (!/^\/properties\/field-[0-9]{1,4}$/.test(property_path)) return null;
      const field = object.properties[property_path.slice('/properties/'.length)];
      return field ? leselangText(field.value) : null;
    },
    'studio.property.propose_set': async ({ object_id, property_path, value }, context) => {
      const object = leselangObject(view, object_id);
      return prepareProposal(freeze({ command: 'property.set', mode: 'preview', worldId: view.worldId, baseRevision: view.revision,
        objectId: object.id, objectRevision: object.revision, sourceRevision: object.documentRefs[0].sourceRevision,
        propertyPath: property_path, value, actorRef: { kind: 'tool', id: 'viento-leselang' } }), context);
    },
  };
}
