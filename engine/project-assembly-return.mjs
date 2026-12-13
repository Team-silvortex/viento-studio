import { checkedCatalog, sameReturnDependencies } from './project-assembly-editor.mjs';

const copy = value => JSON.parse(JSON.stringify(value));
const idle = context => context.available && context.visible === true && context.editable === true
  && !context.dirty && !context.creating && !context.busy;
const identity = context => [context.session, context.sourceToken, context.sceneId || ''];

// Keep one detached author form, never its review, write request or UI handles.
// A new World revision is expected after saving a map. Recheck the precise
// dependencies of the old draft before presenting it against that revision.
export function createProjectAssemblyReturn(host) {
  let held = null, attempt = null, disposed = false;

  function suspend() {
    if (disposed || held || !host.writable()) return false;
    const draft = copy(host.capture());
    if (!sameReturnDependencies(draft, draft.catalog)) return false;
    const ticket = Object.freeze({});
    held = { ticket, draft };
    host.clear();
    return ticket;
  }

  function observe() {
    const entry = attempt;
    if (!entry || entry.revoked) return;
    try {
      const context = host.context();
      if (!idle(context) || identity(context).some((value, i) => value !== entry.identity[i])
        || context.open !== entry.opening) entry.revoked = true;
    } catch { entry.revoked = true; }
  }

  async function resume(ticket, options) {
    const owner = held;
    if (disposed || !owner || owner.ticket !== ticket || attempt) return false;
    const descriptor = options && typeof options === 'object' && Object.getOwnPropertyDescriptor(options, 'isCurrent');
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value') || typeof descriptor.value !== 'function') return false;
    const start = host.context();
    if (!idle(start) || start.open || (start.sceneId || '') !== owner.draft.selectedSceneId) return false;
    const entry = { identity: identity(start), revoked: false, opening: false };
    attempt = entry;
    const current = () => {
      observe();
      if (attempt !== entry || entry.revoked || descriptor.value() !== true) return false;
      // Calling the parent guard may itself change the author session.
      observe();
      return attempt === entry && !entry.revoked;
    };
    try {
      if (!current()) return false;
      host.busy(true);
      if (!current()) return false;
      const catalog = checkedCatalog(await host.readCatalog());
      if (!current() || !sameReturnDependencies(owner.draft, catalog)) return false;
      entry.opening = true;
      host.open({ ...copy(owner.draft), catalog });
      if (!current()) return false;
      held = null;
      return true;
    } catch { return false; }
    finally {
      if (attempt === entry) {
        attempt = null;
        if (held === owner && entry.opening) host.clear();
        host.busy(false);
        host.refresh();
      }
    }
  }

  function discard(ticket) {
    if (!held || ticket !== held.ticket) return false;
    held = null;
    const waiting = Boolean(attempt);
    attempt = null;
    host.clear();
    if (waiting) host.busy(false);
    return true;
  }

  return Object.freeze({
    suspend, resume, discard, observe,
    get pending() { return Boolean(held); },
    dispose() { disposed = true; held = attempt = null; },
  });
}
