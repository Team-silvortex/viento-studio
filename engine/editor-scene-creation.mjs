import { prepareScriptDraftApply } from './script-authoring.mjs';
import { prepareCompositionDraftApply } from './scene-composition-create.mjs';

// A proposal can open a new editor only while its original project and
// creation context are still current. The author chooses when to save.
export function createSceneDraftCreators(creation, message) {
  function creator(kind, code, prepare) {
    function conflict() {
      throw Object.assign(new Error('The editor no longer owns this creation proposal.'), { errorCode: code });
    }
    return (proposal, { catalog, isCurrent = () => true } = {}) => {
      if (typeof isCurrent !== 'function' || isCurrent() !== true) conflict();
      const { editable, busy, dirty, creating, sourceToken, documentRoot, documentTypes } = creation.context();
      if (!editable || busy || dirty || creating) conflict();
      const draft = prepare({ sourceToken, documentRoot, documentTypes }, proposal, catalog);
      if (isCurrent() !== true || creation.context().sourceToken !== sourceToken) conflict();
      return creation.prepared(draft, message(kind));
    };
  }

  return {
    script: creator('script', 'script_authoring_conflict', prepareScriptDraftApply),
    composition: creator('composition', 'composition_authoring_conflict',
      (context, proposal, catalog) => prepareCompositionDraftApply(context, catalog, proposal)),
  };
}
