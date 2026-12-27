import { randomUUID } from 'node:crypto';
import { contentRevision } from './content-revision.mjs';
import { createScenePhysics2DCreationRequest, validateScenePhysics2DCreationResult } from '../../engine/scene-physics2d-creation-contract.mjs';
import { SCENE_PHYSICS2D_FEATURE_VERSIONS } from '../../engine/scene-physics2d-authoring.mjs';
import { parseJsonSource } from '../../engine/json-source.mjs';
import { captureSceneBehaviorCreateAnimation, proposeSceneBehaviorCreateAnimation } from '../../engine/scene-behavior-create-animation.mjs';
import { proposeSceneBehaviorCreateMenuTarget, proposeSceneBehaviorCreateMenuAppend, proposeSceneBehaviorCreateMenuValues,
  proposeSceneBehaviorCreateMenuMove, proposeReferencedMenuButton } from '../../engine/scene-behavior-create-menu.mjs';
import { planCheckpointProgress } from '../../engine/checkpoint-progress.mjs';
import { proposeSceneBehaviorCreateMenuRecovery } from '../../engine/project-menu-recovery.mjs';
import { inspectSceneBehaviors } from '../../engine/scene-behaviors.mjs';
import { proposeSceneBehaviorCreateScalarSet, proposeSceneBehaviorCreateScalarRemove } from '../../engine/scene-behavior-create-scalar-parameters.mjs';
import { LESELANG_LIMITS, leselangError, leselangText,
  leselangPage, leselangJson, leselangCreationSummary } from '../../engine/leselang-control.mjs';
import { freeze } from './leselang-execution.mjs';

// Only summarize a captured, native-validated directory. A saved declaration
// can retain its higher schema even when none of its bodies still use motion.
function physicsCreationSummary(catalog, conflict) {
  const { worldId, baseRevision, status, documentRoot, documentTypes, scene, manifest } = catalog;
  const base = { worldId, baseRevision, status, documentRoot, documentTypes, scene, targetCount: catalog.targets.length,
    manifest: manifest ? Object.fromEntries(['objectId', 'objectRevision', 'sourcePath', 'sourceRevision', 'documentType', 'parserProfile', 'bodyCount']
      .map(key => [key, manifest[key]])) : null };
  const summary = { ...base, featureVersions: SCENE_PHYSICS2D_FEATURE_VERSIONS };
  if (manifest) {
    if (contentRevision(manifest.content) !== manifest.sourceRevision) throw conflict();
    const { schemaVersion, bodies } = parseJsonSource(manifest.content).value;
    const motionCounts = { characterMotion: 0, oneWay: 0, horizontal: 0, vertical: 0 };
    for (const body of bodies) {
      if (body.characterMotion) motionCounts.characterMotion++;
      if (body.oneWay) motionCounts.oneWay++;
      if (body.platformMotion) motionCounts[body.platformMotion.kind]++;
    }
    summary.manifest = { ...base.manifest, schemaVersion, motionCounts };
  }
  // Preserve the complete existing result for directories near the scalar cap.
  // Optional motion metadata travels together. A too-large base still fails.
  try { return leselangJson(summary); }
  catch (error) {
    if (error.errorCode !== 'leselang_scalar_limit') throw error;
    return leselangJson(base);
  }
}

const menuAssembly = directory => {
  const { members, inputMap, actions, ...assembly } = directory.selectedAssembly;
  return assembly;
};
const menuContent = value => {
  try { return leselangText(value.content, LESELANG_LIMITS.scalarBytes); }
  catch { throw leselangError('leselang_scalar_limit', 'The complete menu parameter fragment exceeds the 4096-byte operation budget.', 413); }
};
const scalarParametersContent = value => {
  try { return leselangText(value.content, LESELANG_LIMITS.scalarBytes); }
  catch { throw leselangError('leselang_scalar_limit', 'The complete parameter fragment exceeds the 4096-byte operation budget.', 413); }
};
const selected = (rows, key, id) => {
  const value = rows.find(item => item[key] === id);
  if (!value) throw leselangError('leselang_directory_entry_missing', 'The saved directory entry is unavailable.', 404);
  return value;
};

// Menu operations are read-only and never receive a publication port.
export function createLeselangMenuHandlers({ view, queries }) {
  const { references, savedReferences } = queries;
  return {
    'studio.behavior.checkpoint.plan': async ({ scene_object_id, assembly_object_id, instance_id }) => {
      leselangText(instance_id);
      const directory = await savedReferences(scene_object_id, assembly_object_id);
      const plan = planCheckpointProgress(directory, view.world?.projectId, instance_id);
      if (!plan) throw leselangError('leselang_directory_entry_missing', 'No unambiguous saved platformer course on this character.', 404);
      return leselangJson(plan);
    },
    'studio.behavior.creation.menu.recovery.page': async ({ scene_object_id, assembly_object_id, member_scene_id, offset }) => {
      const { catalog } = await references(scene_object_id, assembly_object_id);
      const { recovery = [] } = selected(catalog.selectedAssembly.members, 'objectId', member_scene_id);
      return leselangPage(recovery.map(actor => actor.instanceId), offset);
    },
    'studio.behavior.creation.menu.recovery.summary': async ({ scene_object_id, assembly_object_id, member_scene_id, instance_id }) => {
      const { catalog } = await references(scene_object_id, assembly_object_id);
      const { recovery = [] } = selected(catalog.selectedAssembly.members, 'objectId', member_scene_id);
      return leselangJson(selected(recovery, 'instanceId', instance_id));
    },
    'studio.behavior.menu.set_label': async ({ scene_object_id, assembly_object_id, parameters, item_id, label }) => {
      const catalog = await savedReferences(scene_object_id, assembly_object_id);
      return menuContent(proposeReferencedMenuButton('label', { content: parameters, catalog, itemId: item_id, label }));
    },
    'studio.behavior.menu.append_action': async ({ scene_object_id, assembly_object_id, parameters, item_id, label, command }) => {
      const catalog = await savedReferences(scene_object_id, assembly_object_id);
      return menuContent(proposeReferencedMenuButton('append', { content: parameters, catalog, itemId: item_id, label, command }));
    },
    'studio.behavior.menu.remove': async ({ scene_object_id, assembly_object_id, parameters, item_id }) => {
      const catalog = await savedReferences(scene_object_id, assembly_object_id);
      return menuContent(proposeReferencedMenuButton('remove', { content: parameters, catalog, itemId: item_id }));
    },
    'studio.behavior.menu.move': async ({ scene_object_id, assembly_object_id, parameters, item_id, direction }) => {
      const catalog = await savedReferences(scene_object_id, assembly_object_id);
      return menuContent(proposeReferencedMenuButton('move', { content: parameters, catalog, itemId: item_id, direction }));
    },
    'studio.behavior.creation.menu.move': async ({ scene_object_id, assembly_object_id, parameters, item_id, direction }) => {
      const { catalog, origin } = await references(scene_object_id, assembly_object_id);
      return menuContent(proposeSceneBehaviorCreateMenuMove({ content: parameters, catalog, origin, itemId: item_id, direction }));
    },
    'studio.behavior.creation.menu.recover': async ({ scene_object_id, assembly_object_id, parameters, item_id, instance_id, mode }) => {
      if (!['health', 'checkpoint', 'both'].includes(mode)) {
        throw leselangError('leselang_menu_option_invalid', 'Recovery mode must be health, checkpoint or both.', 422);
      }
      const { catalog, origin } = await references(scene_object_id, assembly_object_id);
      return menuContent(proposeSceneBehaviorCreateMenuRecovery({ content: parameters, catalog, origin, itemId: item_id,
        instanceId: instance_id, health: mode !== 'checkpoint', checkpoint: mode !== 'health' }));
    },
  };
}

export function createLeselangSceneHandlers({ view, queries, conflict, assertProposal, prepareProposal }) {
  const { creation, animation, creationOrigin, references, physicsCreation } = queries;
  return {
    'studio.animation.clips.page': async ({ scene_object_id, offset }) =>
      leselangPage((await animation(scene_object_id)).directory.clips.map(item => item.clipId), offset),
    'studio.animation.clip.summary': async ({ scene_object_id, clip_id }) => {
      const { directory } = await animation(scene_object_id);
      return leselangJson({ ...selected(directory.clips, 'clipId', clip_id), scene: directory.scene, manifest: directory.manifest });
    },
    'studio.behavior.creation.summary': async ({ scene_object_id }) => leselangCreationSummary(await creation(scene_object_id)),
    'studio.behavior.creation.instances.page': async ({ scene_object_id, offset }) =>
      leselangPage((await creation(scene_object_id)).scene.instances.map(item => item.instanceId), offset),
    'studio.behavior.creation.instance.summary': async ({ scene_object_id, instance_id }) =>
      leselangJson(selected((await creation(scene_object_id)).scene.instances, 'instanceId', instance_id)),
    'studio.behavior.creation.sources.page': async ({ scene_object_id, offset }) =>
      leselangPage((await creation(scene_object_id)).sources.map(item => item.objectId), offset),
    'studio.behavior.creation.source.summary': async ({ scene_object_id, source_object_id }) =>
      leselangJson(selected((await creation(scene_object_id)).sources, 'objectId', source_object_id)),
    'studio.behavior.creation.animation.fill': async ({ scene_object_id, parameters, parameter, clip_id }) => {
      const context = await creation(scene_object_id);
      const origin = creationOrigin(context);
      const { raw } = await animation(scene_object_id);
      const catalog = captureSceneBehaviorCreateAnimation(origin, raw);
      const result = proposeSceneBehaviorCreateAnimation({ content: parameters, catalog, origin, parameter, clipId: clip_id });
      try { return leselangText(result.content, LESELANG_LIMITS.scalarBytes); }
      catch { throw leselangError('leselang_scalar_limit', 'The complete parameter fragment exceeds the 4096-byte operation budget.', 413); }
    },
    'studio.behavior.creation.menu.assemblies.page': async ({ scene_object_id, offset }) =>
      leselangPage((await references(scene_object_id)).catalog.assemblies.map(item => item.objectId), offset),
    'studio.behavior.creation.menu.assembly.summary': async ({ scene_object_id, assembly_object_id }) => {
      const { catalog, origin } = await references(scene_object_id, assembly_object_id);
      return leselangJson({ ...menuAssembly(catalog), worldId: catalog.worldId, baseRevision: catalog.revision,
        scene: origin.scene, memberCount: catalog.selectedAssembly.members.length });
    },
    'studio.behavior.creation.menu.members.page': async ({ scene_object_id, assembly_object_id, offset }) =>
      leselangPage((await references(scene_object_id, assembly_object_id)).catalog.selectedAssembly.members.map(item => item.objectId), offset),
    'studio.behavior.creation.menu.member.summary': async ({ scene_object_id, assembly_object_id, member_scene_id }) => {
      const { catalog, origin } = await references(scene_object_id, assembly_object_id);
      // Recovery is a separate paged directory and may exceed the scalar budget.
      const { recovery, ...member } = selected(catalog.selectedAssembly.members, 'objectId', member_scene_id);
      return leselangJson({ ...member,
        worldId: catalog.worldId, baseRevision: catalog.revision, scene: origin.scene, assembly: menuAssembly(catalog) });
    },
    'studio.behavior.creation.menu.set_target': async ({ scene_object_id, assembly_object_id, parameters, item_id, target_scene_id }) => {
      const { catalog, origin } = await references(scene_object_id, assembly_object_id);
      return menuContent(proposeSceneBehaviorCreateMenuTarget({ content: parameters, catalog, origin,
        itemId: item_id, targetSceneId: target_scene_id }));
    },
    'studio.behavior.creation.menu.append': async ({ scene_object_id, assembly_object_id, parameters, item_id, label, command, target_scene_id }) => {
      const { catalog, origin } = await references(scene_object_id, assembly_object_id);
      return menuContent(proposeSceneBehaviorCreateMenuAppend({ content: parameters, catalog, origin,
        id: item_id, label, command, targetSceneId: target_scene_id }));
    },
    'studio.behavior.creation.menu.set_values': async ({ scene_object_id, assembly_object_id, parameters, item_id, values_json }) => {
      const { catalog, origin } = await references(scene_object_id, assembly_object_id);
      return menuContent(proposeSceneBehaviorCreateMenuValues({ content: parameters, catalog, origin,
        itemId: item_id, valuesJson: values_json }));
    },
    'studio.behavior.creation.parameters.set': async ({ scene_object_id, parameters, parameter, value_type, value }) => {
      await creation(scene_object_id);
      return scalarParametersContent(proposeSceneBehaviorCreateScalarSet({ content: parameters, name: parameter, type: value_type, value }));
    },
    'studio.behavior.creation.parameters.remove': async ({ scene_object_id, parameters, parameter }) => {
      await creation(scene_object_id);
      return scalarParametersContent(proposeSceneBehaviorCreateScalarRemove({ content: parameters, name: parameter }));
    },
    'studio.physics2d.creation.summary': async ({ scene_object_id }) =>
      physicsCreationSummary(await physicsCreation(scene_object_id), conflict),
    'studio.physics2d.creation.targets.page': async ({ scene_object_id, offset }) =>
      leselangPage((await physicsCreation(scene_object_id)).targets.map(target => JSON.stringify(target)), offset),
    'studio.physics2d.propose_create': async ({ scene_object_id, document_type, source_path, content }, context) => {
      assertProposal();
      leselangText(content, LESELANG_LIMITS.scalarBytes, { nonempty: true });
      const catalog = await physicsCreation(scene_object_id);
      let command;
      try { command = createScenePhysics2DCreationRequest(catalog, { objectId: randomUUID(), documentType: document_type, sourcePath: source_path, content }); }
      catch { throw leselangError('leselang_physics2d_create_invalid', 'Check the saved scene and body IDs, declaration version and motion settings. Gravity requires a sliding character. One-way and moving platforms require static boxes.', 422); }
      const actorRef = { kind: 'tool', id: 'viento-leselang' }, requested = freeze({ ...command, actorRef });
      const sourceRevision = contentRevision(content);
      return prepareProposal(requested, context, preview => validateScenePhysics2DCreationResult(
        preview, requested, catalog, sourceRevision, { actorRef }));
    },
    'studio.behavior.propose_create': async ({ scene_object_id, document_type, source_path, content }, context) => {
      assertProposal();
      leselangText(content, LESELANG_LIMITS.scalarBytes, { nonempty: true });
      const catalog = await creation(scene_object_id), checked = inspectSceneBehaviors(content);
      if (!catalog.documentTypes.some(item => item.id === document_type) || !checked.ok || !checked.value
        || checked.value.sceneObjectId !== scene_object_id
        || checked.value.bindings.some(binding => !catalog.scene.instances.some(item => item.instanceId === binding.instanceId)
          || !catalog.sources.some(item => item.objectId === binding.implementation.sourceObjectId))) {
        throw leselangError('leselang_behavior_create_invalid', 'Behavior content must use this saved creation directory and explicit binding IDs.', 422);
      }
      return prepareProposal(freeze({ command: 'behavior.create', mode: 'preview', worldId: view.worldId, baseRevision: view.revision,
        actorRef: { kind: 'tool', id: 'viento-leselang' }, objectId: randomUUID(), documentType: document_type,
        sourcePath: source_path, content, sceneObjectId: scene_object_id,
        sceneObjectRevision: catalog.scene.objectRevision, sceneSourceRevision: catalog.scene.sourceRevision }), context);
    },
  };
}
