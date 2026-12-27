import { parseJsonSource, locateJsonSource } from './json-source.mjs';
import { checkpointInputMapping, checkpointConflictBinding } from './checkpoint-input.mjs';
import { projectInputReferences } from './project-input-references.mjs';

const LIMIT = 256;
const checkpoint = (name, status) => ({
  code: 'build_input_checkpoint_' + (name === 'save_checkpoint' ? 'save_' : 'continue_') + status,
  message: status === 'missing'
    ? `Add ${name} to the input map. The checkpoint starter needs separate save and continue keys.`
    : `Give ${name} its own keys. Sharing any of them with another project action disables checkpoint controls.`,
});

export const isInputActionWarning = row => row.severity === 'warning' &&
  (['build_input_action_unmapped', 'build_input_action_unconfigured'].includes(row.code)
    || /^build_input_checkpoint_(save|continue)_(missing|shared)$/.test(row.code));

// A shared assignment is repaired at the competing key. If the action
// is absent, select the actions array. Without a layout the binding still
// identifies the starter that needs one. Keep its scene and instance IDs.
function checkpointLocation(available, name, input) {
  const { status } = checkpointInputMapping(available, name);
  if (status === 'ready') return null;
  const detail = checkpoint(name, status);
  if (!input) return detail;
  const propertyPath = status === 'shared' ? checkpointConflictBinding(available, name).propertyPath : '/actions';
  return { ...detail, objectId: input.record.id, sourcePath: input.sourcePath,
    sourceRevision: input.sourceRevision, propertyPath };
}

export function inspectProjectInputActionReferences(scenes, inputMap, documents, input = null) {
  const available = inputMap?.actions || [], actions = new Set(available.map(action => action.name)), diagnostics = [];
  const byId = new Map(documents.map(document => [document.record?.id, document]));
  const parsed = new Map(), exclusiveStates = new Map();
  const linked = input && byId.get(input.record?.id) === input ? input : null;
  let count = 0;
  for (const { manifest, sceneId, bindingId, instanceId, parameter, propertyPath, value, exclusive } of projectInputReferences(scenes)) {
    if (!exclusive && actions.has(value)) continue;
    if (exclusive) {
      if (!exclusiveStates.has(value)) exclusiveStates.set(value, checkpointLocation(available, value, linked));
      if (!exclusiveStates.get(value)) continue;
    }
    count++;
    if (diagnostics.length >= LIMIT) continue;
    const detail = exclusive ? exclusiveStates.get(value) : {
      code: inputMap ? 'build_input_action_unmapped' : 'build_input_action_unconfigured',
      message: inputMap ? 'This template action is not in the project input map. Add it to the map or check whether a script registers it at runtime.'
        : 'This project has no input map for the template action. Add a project input map or check whether a script registers it at runtime.',
    };
    const row = { severity: 'warning', ...manifest, propertyPath, sceneId, bindingId, instanceId, parameter, ...detail };
    const doc = byId.get(row.objectId);
    if (doc && doc.sourcePath === row.sourcePath && doc.sourceRevision === row.sourceRevision) {
      if (!parsed.has(doc)) parsed.set(doc, parseJsonSource(doc.content));
      const range = locateJsonSource(parsed.get(doc), row.propertyPath, { nearest: true });
      if (range) row.sourceRange = range;
    }
    diagnostics.push(row);
  }
  if (count > LIMIT) diagnostics[LIMIT - 1] = { ...diagnostics[LIMIT - 1],
    message: 'Further input action suggestions were omitted. Check the reported behavior bindings.',
    code: 'build_input_action_unmapped_limit', omittedCount: count - (LIMIT - 1) };
  return diagnostics;
}
