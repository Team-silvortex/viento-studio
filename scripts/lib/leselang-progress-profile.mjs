import { planProgressProfile, progressProfileTarget } from '../../engine/progress-profile-plan.mjs';
import { leselangError, leselangJson, leselangPage } from '../../engine/leselang-control.mjs';
import { createSavedAssemblyReader } from './leselang-assembly-reader.mjs';

const invalid = () => leselangError('leselang_profile_assembly_invalid', 'Choose a valid saved assembly in this project.', 422);

export function createLeselangProfileHandlers({ documents, view, signal, conflict }) {
  const { directory, read } = createSavedAssemblyReader({ documents, view, signal, conflict, invalid });
  return {
    'studio.assembly.progress.assemblies.page': async ({ offset }, context) =>
      leselangPage((await directory(context)).documents, offset, row =>
        leselangJson({ id: row.id, title: row.title, sourceRevision: row.version })),
    'studio.assembly.progress.profile': async ({ assembly_object_id, slot_id, content_version, fields }, context) => {
      const { row } = await read(assembly_object_id, context);
      const ids = progressProfileTarget(view.world?.projectId, row.id);
      if (!ids) throw invalid();
      // Lese integers cross this port as bigint. Only convert a value that
      // can be represented exactly before applying the profile's limits.
      if (typeof content_version !== 'bigint' || content_version < 1n || content_version > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw leselangError('leselang_progress_profile_version', 'Use a positive integer content version up to 1000000000.', 422);
      }
      let profile;
      try { profile = planProgressProfile(ids, { slotId: slot_id, contentVersion: Number(content_version), fields }); }
      catch (error) {
        if (!error?.errorCode?.startsWith('progress_profile_')) throw invalid();
        throw leselangError('leselang_' + error.errorCode, error.message, 422);
      }
      return leselangJson({ worldId: view.worldId, revision: view.revision, sourceRevision: row.version, profile });
    },
  };
}
