import { capturePortableRule } from './template-rules.mjs';

// One explicit local preview at a time. A template never receives the
// editor, the discussion port, a model adapter or a command dispatcher.
export function createTemplateRulePort({ enabled, getContext, capture, request }) {
  let running, generation = 0;
  function permitted(context) {
    return enabled() === true && context?.available === true && context.editable === true
      && context.localInputs === true && !context.busy && context.sourceToken != null;
  }
  const available = () => !running && permitted(getContext());
  function prepare() {
    const owner = getContext();
    if (running || !permitted(owner)) return;
    const token = owner.mountToken ?? owner.sourceToken;
    const draft = capture();
    if (!draft?.rules?.entries.length || !draft.follow) return;
    const start = ++generation;
    let spent = false;
    function allowed() {
      const next = getContext();
      return generation === start && permitted(next) && (next.mountToken ?? next.sourceToken) === token;
    }
    const current = () => !spent && !running && allowed() && draft.current();
    function follow(id, { allowDraft, localInputs } = {}) {
      if (allowDraft !== true || localInputs !== true || !current()) return false;
      const binding = draft.rules.binding(id);
      spent = true;
      const rule = draft.follow({ binding, allowed,
        control: (command, options) => request({ ...command, action: 'run' }, options),
        release() { running = null; generation++; },
      });
      if (!rule) return false;
      running = rule;
      rule.start();
      return true;
    }
    return Object.freeze({ entries: draft.rules.entries, follow, current });
  }
  function refresh() {
    if (!permitted(getContext())) generation++;
    running?.refresh();
  }
  return Object.freeze({ available, prepare, refresh, active: () => Boolean(running) });
}

// An explicit, single-use handoff from a checked live preview to settings.
// No persistence or transfer across project switches.
export function createRuleTransfer() {
  let workspace, pending;
  const clear = () => { pending = undefined; };
  function update(id) {
    if (workspace !== id) clear();
    workspace = id;
  }
  function stage(owner, declaration) {
    if (!workspace || workspace !== owner?.workspaceId || !owner.typeId || !declaration) return false;
    try { pending = { typeId: owner.typeId, declaration: capturePortableRule(declaration) }; }
    catch { return false; }
    return true;
  }
  function read(id, typeId) {
    if (id && workspace === id && pending?.typeId === typeId) return pending.declaration;
  }
  return Object.freeze({ update, stage, read, clear });
}
