// A run may read registered documents and stage one exact, versioned
// assembly-save. The worker never chooses a filename, source range or body.
import { createSavedAssemblyReader } from './leselang-assembly-reader.mjs';
import { inputImpactRequest } from '../../engine/assembly-input-impact.mjs';
import { planAssemblyInput } from '../../engine/assembly-input-review.mjs';
import { leselangError, leselangJson, leselangPage } from '../../engine/leselang-control.mjs';
import { checkSignal } from './leselang-execution.mjs';

const identity = ({ id, path, version }) => ({ id, path, version });
const invalid = () => leselangError('leselang_assembly_input_invalid',
  'Select a valid saved assembly and a different registered input map, or explicitly clear an existing link.', 422);

export function createLeselangAssemblyInputHandlers({ documents, view, signal, conflict, assertProposal, stage }) {
  const { directory, read: load } = createSavedAssemblyReader({ documents, view, signal, conflict, invalid, requireMaps: true });

  async function read(id, context) {
    const { data, value, draft, row } = await load(id, context);
    const map = data.inputMaps.find(item => item.id === draft.inputMapId);
    if (draft.inputMapId && !map) throw conflict();
    const summary = { ...identity(row), title: draft.title, entrySceneId: draft.entrySceneId,
      sceneCount: draft.sceneIds.length, inputMap: map ? identity(map) : null };
    return { data, value, summary };
  }

  async function select(assemblyId, mapId, propose, context, offset) {
    if (propose) assertProposal();
    const { data, value, summary } = await read(assemblyId, context);
    checkSignal(signal); checkSignal(context.signal);
    if ((summary.inputMap?.id ?? null) === mapId || mapId !== null && !data.inputMaps.some(row => row.id === mapId)) throw invalid();
    let impact;
    try { impact = await documents.inspectInputs(inputImpactRequest(value, mapId)); }
    catch (error) {
      checkSignal(signal); checkSignal(context.signal);
      if (error?.errorCode === 'project_assembly_document_conflict') throw conflict();
      throw invalid();
    }
    checkSignal(signal); checkSignal(context.signal);
    let plan;
    try { plan = await planAssemblyInput(data, value, mapId, impact); } catch { throw invalid(); }
    checkSignal(signal); checkSignal(context.signal);
    if (propose) return stage(plan, context);
    if (offset !== undefined) return leselangPage(plan.comparison.changes, offset, leselangJson);
    const { inputMap, ...target } = summary;
    const { impact: proof, ...identity } = plan.review.inputSelection;
    return leselangJson({ ...target, ...identity, baseRevision: value.baseRevision, impact: plan.comparison.summary });
  }
  return {
    'studio.assembly.input.assemblies.page': async ({ offset }, ctx) =>
      leselangPage((await directory(ctx)).documents, offset, row => leselangJson({ ...identity(row), title: row.title })),
    'studio.assembly.input.maps.page': async ({ offset }, ctx) =>
      leselangPage((await directory(ctx)).inputMaps, offset, row => leselangJson(identity(row))),
    'studio.assembly.input.summary': async ({ assembly_object_id }, ctx) => leselangJson((await read(assembly_object_id, ctx)).summary),
    'studio.assembly.input.preview': ({ assembly_object_id, input_map_id }, ctx) => select(assembly_object_id, input_map_id, false, ctx),
    'studio.assembly.input.preview_clear': ({ assembly_object_id }, ctx) => select(assembly_object_id, null, false, ctx),
    'studio.assembly.input.changes.page': ({ assembly_object_id, input_map_id, offset }, ctx) =>
      select(assembly_object_id, input_map_id, false, ctx, offset),
    'studio.assembly.input.clear_changes.page': ({ assembly_object_id, offset }, ctx) =>
      select(assembly_object_id, null, false, ctx, offset),
    'studio.assembly.input.propose_set': ({ assembly_object_id, input_map_id }, ctx) => select(assembly_object_id, input_map_id, true, ctx),
    'studio.assembly.input.propose_clear': ({ assembly_object_id }, ctx) => select(assembly_object_id, null, true, ctx),
  };
}
