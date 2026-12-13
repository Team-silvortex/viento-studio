import { prepareSceneSourceLayoutApply } from './scene-source-layout.mjs';
import { prepareSceneCompositionOverrideApply } from './scene-composition-overrides.mjs';
import { prepareSceneCompositionBatchLayoutApply } from './scene-composition-batch-layout.mjs';
import { prepareSceneCompositionFragmentApply } from './scene-composition-fragments.mjs';
import { prepareSceneCompositionPlacementApply } from './scene-composition-placement.mjs';
import { prepareSceneCompositionStructureApply } from './scene-composition-structure.mjs';
import { prepareSceneCompositionPlacementsApply } from './scene-composition-placements.mjs';
import { prepareSceneCompositionGroupsApply } from './scene-composition-groups.mjs';
import { prepareSceneCompositionDefinitionsApply } from './scene-composition-definitions.mjs';
import { isScene3DTransformProposal, prepareScene3DTransformApply } from './scene3d-transform.mjs';
import { isScene3DObjectsProposal, prepareScene3DObjectsApply } from './scene3d-objects.mjs';
import { isScene3DEnvironmentProposal, prepareScene3DEnvironmentApply } from './scene3d-environment.mjs';
import { isScene3DPropertiesProposal, prepareScene3DPropertiesApply } from './scene3d-properties.mjs';
import { isScene3DTranslationProposal, prepareScene3DTranslationApply } from './scene3d-translation.mjs';
import { isScene3DAlignmentProposal, prepareScene3DAlignmentApply } from './scene3d-alignment.mjs';
import { isScene3DDistributionProposal, prepareScene3DDistributionApply } from './scene3d-distribution.mjs';
import { isScene3DCopyProposal, prepareScene3DCopyApply } from './scene3d-copy.mjs';
import { isScene3DRemovalProposal, prepareScene3DRemovalApply } from './scene3d-removal.mjs';

// Common handoff protocol. Each domain still owns its operation, proposal
// validation and patch semantics. Only layout uses the source task service.
export function createSceneOperations({ source, digest, sourceTasks, writeDraft, focus, preparers = {} }) {
  const composition = (kind, prepare) => operation({
    kind, prepare, errorCode: 'scene_composition_override_conflict',
  });
  const spatial = (kind, valid, prepare) => operation({
    kind, prepare, valid, errorCode: 'scene3d_' + kind + '_conflict',
  });

  function operation({ kind, prepare, valid, errorCode, layout = false }) {
    const is3D = Boolean(valid);
    function conflict() {
      throw Object.assign(new Error('The editor no longer owns the reviewed scene source.'), { errorCode });
    }
    return async function apply(proposal, { isCurrent = () => true, signal } = {}) {
      // 3D intent is private to the producing domain. Never clone it or
      // inspect properties on a foreign object. Capture plain 2D data now,
      // before a digest or a worker gives the caller time to mutate it.
      if (typeof isCurrent !== 'function' || signal?.aborted || (is3D && !valid(proposal))) conflict();
      const reviewed = is3D ? proposal : structuredClone(proposal);
      const path = reviewed?.sourcePath;
      if (typeof path !== 'string' || !path) conflict();
      const owner = source.capture(path, { spatial: is3D, dirty: layout });
      // The caller may synchronously navigate or close the review in this
      // callback. Observe the editor after the callback, including on return.
      const owns = () => !signal?.aborted && isCurrent() === true && !signal?.aborted && source.current(owner);
      if (!owner || !owns()) conflict();
      const snapshot = await source.verified(owner, is3D, owns);
      if (!snapshot || !owns()) conflict();
      const options = layout ? { digest, sourceTasks, signal } : { digest };
      const prepared = await prepare(snapshot, reviewed, options);
      if (!owns()) conflict();

      const content = prepared.afterContent;
      writeDraft(kind, content);
      if (layout) return { applied: true };
      const applied = source.capture(path);
      const receipt = { applied: true, focus() {
        if (applied && applied.document === owner.document && applied.loadToken === owner.loadToken
          && applied.content === content && source.current(applied)) focus();
      } };
      if (is3D) Object.assign(receipt, { sourcePath: path, sourceToken: applied?.authorToken, content });
      return receipt;
    };
  }

  return {
    applySceneSourceLayoutDraft: operation({ kind: 'layout', layout: true, errorCode: 'scene_source_layout_conflict',
      prepare: preparers.layout ?? prepareSceneSourceLayoutApply }),
    applySceneCompositionOverrideDraft: composition('instance', preparers.instance ?? prepareSceneCompositionOverrideApply),
    applySceneCompositionBatchLayoutDraft: composition('positions', preparers.positions ?? prepareSceneCompositionBatchLayoutApply),
    applySceneCompositionFragmentDraft: composition('fragment', preparers.fragment ?? prepareSceneCompositionFragmentApply),
    applySceneCompositionPlacementDraft: composition('placement', preparers.placement ?? prepareSceneCompositionPlacementApply),
    applySceneCompositionStructureDraft: composition('structure', preparers.structure ?? prepareSceneCompositionStructureApply),
    applySceneCompositionPlacementsDraft: composition('placements', preparers.placements ?? prepareSceneCompositionPlacementsApply),
    applySceneCompositionGroupsDraft: composition('groups', preparers.groups ?? prepareSceneCompositionGroupsApply),
    applySceneCompositionDefinitionsDraft: composition('definitions', preparers.definitions ?? prepareSceneCompositionDefinitionsApply),
    applyScene3DTransformDraft: spatial('transform', isScene3DTransformProposal, prepareScene3DTransformApply),
    applyScene3DObjectsDraft: spatial('objects', isScene3DObjectsProposal, prepareScene3DObjectsApply),
    applyScene3DEnvironmentDraft: spatial('environment', isScene3DEnvironmentProposal, prepareScene3DEnvironmentApply),
    applyScene3DPropertiesDraft: spatial('properties', isScene3DPropertiesProposal, prepareScene3DPropertiesApply),
    applyScene3DTranslationDraft: spatial('translation', isScene3DTranslationProposal, prepareScene3DTranslationApply),
    applyScene3DAlignmentDraft: spatial('alignment', isScene3DAlignmentProposal, prepareScene3DAlignmentApply),
    applyScene3DDistributionDraft: spatial('distribution', isScene3DDistributionProposal, prepareScene3DDistributionApply),
    applyScene3DCopyDraft: spatial('copy', isScene3DCopyProposal, prepareScene3DCopyApply),
    applyScene3DRemovalDraft: spatial('removal', isScene3DRemovalProposal, prepareScene3DRemovalApply),
  };
}
