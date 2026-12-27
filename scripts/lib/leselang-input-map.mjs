// One saved World and one scoped grant per VM run. The worker supplies an
// object and semantic key names only. Source ranges come from the real map.
import { contentRevision as revision } from './content-revision.mjs';
import { inspectProjectInputMap, PROJECT_INPUT_MAP_KEYS } from '../../engine/project-input-map.mjs';
import { planInputKeyReplacement } from '../../engine/input-map-source.mjs';
import { validateInputKeyResult } from '../../engine/input-map-review.mjs';
import { leselangError, leselangObject, leselangJson, leselangPage } from '../../engine/leselang-control.mjs';
import { checkSignal, freeze } from './leselang-execution.mjs';

const badMap = () => leselangError('leselang_input_map_invalid', 'Choose one registered, valid keyboard input map.', 422);
const badKey = () => leselangError('leselang_input_binding_invalid',
  'Choose an existing action and bound key, then a different supported key not already on that action.', 422);
const noField = () => leselangError('leselang_input_field_unavailable', 'This key has no exact editable source field. Use the input map editor.', 422);

export function savedInputReader({ inspect,view,signal,conflict }) {
  const reads = new Map();
  async function read(id) {
    checkSignal(signal);
    if (reads.has(id)) return reads.get(id);
    const object = leselangObject(view, id), ref = object.documentRefs?.[0];
    if (object.provenance?.identity !== 'registered' || object.documentRefs?.length !== 1
      || !ref?.sourceRevision || !/\.json$/i.test(ref.sourcePath)) throw badMap();
    const raw = await inspect(id);
    checkSignal(signal);
    if (raw?.worldId !== view.worldId || raw.revision !== view.revision || raw.sourcePath !== ref.sourcePath
      || raw.sourceRevision !== ref.sourceRevision || typeof raw.content !== 'string' || revision(raw.content) !== ref.sourceRevision) throw conflict();
    let model;
    try { model = inspectProjectInputMap(raw.content); } catch { throw badMap(); }
    const data = { object, ref, content: raw.content, actions: model.actions };
    reads.set(id, data);
    return data;
  }
  return read;
}

export function createLeselangInputHandlers({ inspect, view, signal, conflict, assertProposal, prepareProposal }) {
  const read = savedInputReader({ inspect,view,signal,conflict });
  async function plan({ object_id, action_name, old_key, new_key }) {
    const saved = await read(object_id);
    let edit;
    try { edit = planInputKeyReplacement(saved.content, { action: action_name, from: old_key, to: new_key }); }
    catch { throw badKey(); }
    const { object, ref, content } = saved;
    const { start, end } = edit.sourceRange;
    const matches = object.propertyBindings.filter(binding => binding.authorityKind === 'document'
      && binding.authorityRef?.sourcePath === ref.sourcePath && binding.sourceRevision === ref.sourceRevision
      && binding.authorityRef.range?.unit === 'utf16' && binding.authorityRef.range.start === start && binding.authorityRef.range.end === end);
    const propertyPath = matches.length === 1 ? matches[0].propertyPath : '';
    const field = object.properties[propertyPath.slice('/properties/'.length)];
    const mapped = Boolean(propertyPath && field?.kind === 'string' && field.value === old_key);
    return { object, ref, propertyPath, field, mapped, edit, detail: {
      worldId: view.worldId, actionName: action_name, sourceRange: edit.sourceRange, beforeText: content.slice(start, end),
      afterSourceRevision: revision(edit.after), sharedWith: edit.sharedWith,
    } };
  }
  return {
    'studio.input_map.actions.page': async ({ object_id, offset }) => leselangPage((await read(object_id)).actions, offset, row => row.name),
    'studio.input_map.keys': async ({ object_id, action_name }) => {
      const row = (await read(object_id)).actions.find(item => item.name === action_name);
      if (!row) throw badKey();
      return [...row.keys];
    },
    'studio.input_map.uses.page': async ({ object_id, key, offset }) => {
      if (!PROJECT_INPUT_MAP_KEYS.includes(key)) throw badKey();
      return leselangPage((await read(object_id)).actions.filter(item => item.keys.includes(key)), offset, row => row.name);
    },
    'studio.input_map.preview_rebind': async args => {
      const { object, ref, mapped, edit, detail } = await plan(args);
      return leselangJson({ objectId: object.id, sourceRevision: ref.sourceRevision, afterSourceRevision: detail.afterSourceRevision,
        actionName: edit.action, from: edit.from, to: edit.to, keys: edit.keys, sourceRange: edit.sourceRange,
        mapped, sharedActionCount: edit.sharedWith.length, sharedWith: edit.sharedWith.slice(0, 8) });
    },
    'studio.input_map.propose_rebind': async (args, context) => {
      assertProposal();
      const { object, ref, propertyPath, field, mapped, edit, detail } = await plan(args);
      checkSignal(context.signal);
      if (!mapped) throw noField();
      const command = freeze({ command: 'property.set', mode: 'preview', worldId: view.worldId, baseRevision: view.revision,
        objectId: object.id, objectRevision: object.revision, sourceRevision: ref.sourceRevision,
        propertyPath, value: edit.to, actorRef: { kind: 'tool', id: 'viento-leselang' } });
      return prepareProposal(command, context, preview => {
        const reviewed = freeze({ ...command, sourcePath: ref.sourcePath, label: field.label, beforeValue: edit.from, afterValue: edit.to,
          inputBinding: { ...detail, revision: preview.revision, proposalId: preview.proposal?.id } });
        validateInputKeyResult(reviewed, preview, 'preview');
        return reviewed.inputBinding;
      });
    },
  };
}
