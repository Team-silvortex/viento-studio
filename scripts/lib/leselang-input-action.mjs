import { planInputAction, suggestInputAction } from '../../engine/input-map-action.mjs';
import { planBindingChange } from '../../engine/input-map-bindings.mjs';
import { prepareInputActionReview, prepareInputBindingReview } from '../../engine/input-action-review.mjs';
import { leselangError, leselangJson } from '../../engine/leselang-control.mjs';
import { contentRevision } from './content-revision.mjs';
import { savedInputReader } from './leselang-input-map.mjs';
import { checkSignal } from './leselang-execution.mjs';

const invalid = () => leselangError('leselang_input_action_invalid',
  'Choose a new action name and a supported key in a map with space for another action.',422);
const invalidKey = () => leselangError('leselang_input_binding_invalid',
  'Choose an existing action and keep between one and sixteen distinct physical keys.',422);

function editHost({ inspect, view, signal, conflict, assertProposal, stage }) {
  const saved = savedInputReader({ inspect, view, signal, conflict });
  async function read({ object_id }, context) {
    const { ref, content, actions } = await saved(object_id);
    checkSignal(signal);
    checkSignal(context.signal);
    const identity = { worldId:view.worldId, baseRevision:view.revision, objectId:object_id,
      sourcePath:ref.sourcePath, sourceRevision:ref.sourceRevision };
    return { identity, content, actions };
  }
  function edit(plan, prepare, invalid, propose) {
    return async (args, context) => {
      if (propose) assertProposal();
      const { identity,content } = await read(args,context);
      let planned;
      try {
        const change = plan(content,args);
        planned = prepare({ ...identity,content },change,contentRevision(change.after));
      } catch { throw invalid(); }
      const { command,review } = planned;
      if (propose) return stage({ command, inputLayoutReview:review },context);
      const { sharedWith, ...detail } = review.inputKeyChange ?? review.inputAction;
      return leselangJson({ ...identity,...detail,sharedActionCount:sharedWith.length,sharedWith:sharedWith.slice(0,8) });
    };
  }
  return { read, edit };
}

export function createLeselangInputActionHandlers(host) {
  const { read,edit } = editHost(host);
  const plan = (content,args) => planInputAction(content,args.action_name,args.key);
  return {
    'studio.input_map.action.suggest': async (args, context) => {
      const { identity,content } = await read(args,context);
      let result;
      try { result = suggestInputAction(content,args.action_name); } catch { throw invalid(); }
      return leselangJson({ objectId:identity.objectId, sourceRevision:identity.sourceRevision, ...result });
    },
    'studio.input_map.action.preview': edit(plan,prepareInputActionReview,invalid,false),
    'studio.input_map.action.propose_add': edit(plan,prepareInputActionReview,invalid,true),
  };
}

// Changing existing keys gets its own registry and proposal grant. The
// selected operation is fixed by the declaration, never by free-form data.
export function createLeselangInputBindingHandlers(host) {
  const { read,edit } = editHost(host);
  const plan = (operation,propose) => edit(
    (content,args) => planBindingChange(content,operation,args.action_name,args.key),
    prepareInputBindingReview,invalidKey,propose);
  return {
    'studio.input_map.binding.inspect': async (args,context) => {
      const { identity,actions } = await read(args,context);
      const index = actions.findIndex(a => a.name === args.action_name);
      if (index < 0) throw invalidKey();
      const { name,keys } = actions[index];
      return leselangJson({ ...identity,actionName:name,index,keys,canRemove:keys.length > 1,remainingKeySlots:16-keys.length });
    },
    'studio.input_map.binding.preview_add': plan('add',false),
    'studio.input_map.binding.preview_remove': plan('remove',false),
    'studio.input_map.binding.propose_add': plan('add',true),
    'studio.input_map.binding.propose_remove': plan('remove',true),
  };
}
