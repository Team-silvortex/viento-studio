// The panel knows only a private assembly ticket and the editor observation.
// Each explicit attempt gets a new guard. Observed invalidation is permanent
// for that attempt, even if every visible value later changes back.
export function createAssemblyInputMapReturn(host) {
  let held = null, attempt = null, disposed = false, suspending = false;
  function context() {
    try { return host.getContext?.() || {}; } catch { return {}; }
  }
  const identity = value => [value.workspaceId, value.sourceToken, value.sourcePath, value.content];
  const clean = value => value.editable === true && value.dirty === false && value.creating === false
    && value.nonWorldBusy !== true && typeof value.workspaceId === 'string' && Boolean(value.workspaceId);
  const ready = value => clean(value) && value.busy === false && (!held || value.workspaceId === held.workspaceId);
  function observe(value) {
    if (attempt && (!clean(value) || identity(value).some((part, i) => part !== attempt.source[i]))) {
      attempt.revoked = true;
    }
  }

  function refresh() {
    if (disposed) return;
    if (!held) return host.present(null);
    const value = context();
    observe(value);
    const enabled = !attempt && !host.modal();
    host.present({
      canReturn: enabled && ready(value), canDiscard: enabled,
      status: value.workspaceId !== held.workspaceId ? 'workspace'
        : attempt ? 'checking' : held.message || held.stage,
    });
  }

  function request() {
    if (disposed || held || suspending || !host.openInputMap || !host.suspendAssembly) return false;
    const value = context();
    if (!ready(value)) return false;
    suspending = true;
    let ticket;
    try { ticket = host.suspendAssembly(); } catch { return false; }
    finally { suspending = false; }
    if (!ticket || disposed) return false;
    const owner = { ticket, workspaceId: value.workspaceId, stage: 'chooser' };
    held = owner;
    let opened = false;
    try {
      opened = ready(context()) && host.openInputMap({
        onCreated() {
          if (held !== owner) return;
          owner.stage = 'draft';
          refresh();
        },
        onCancel() { if (held === owner) refresh(); },
      }) === true;
    } catch {}
    if (!opened) owner.message = 'unopened';
    refresh();
    return true;
  }

  async function resume() {
    const owner = held, value = context();
    if (disposed || !owner || attempt || host.modal() || !ready(value) || !host.resumeAssembly) return false;
    const entry = { source: identity(value), revoked: false };
    attempt = entry;
    const active = () => !disposed && held === owner && attempt === entry;
    const isCurrent = () => {
      if (!active() || entry.revoked) return false;
      observe(context());
      return active() && !entry.revoked;
    };
    try {
      refresh();
      if (!isCurrent()) return false;
      const restored = await host.resumeAssembly(owner.ticket, { isCurrent });
      if (!active() || restored !== true) return false;
      // The assembly has already checked the guard and consumed the ticket.
      // A subsequent editor change must not leave a second, unusable ticket.
      held = null;
      return true;
    } catch { return false; }
    finally {
      if (active()) owner.message = isCurrent() ? 'retry' : 'changed';
      if (attempt === entry) attempt = null;
      refresh();
    }
  }

  function discard() {
    const owner = held;
    if (!owner || attempt || host.modal() || !host.discardAssembly || !host.confirmDiscard()) return false;
    if (held !== owner || attempt || host.modal()) return false;
    try {
      if (host.discardAssembly(owner.ticket) !== true) return false;
    } catch { return false; }
    held = null;
    refresh();
    return true;
  }

  return Object.freeze({ request, resume, discard, refresh, dispose() {
    disposed = true;
    held = attempt = null;
  } });
}
