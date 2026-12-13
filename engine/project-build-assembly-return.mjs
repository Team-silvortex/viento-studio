// Build owns the selected target and window lifetime. The assembly form owns
// its draft, dependency checks and the final decision to reopen it.
export function createBuildAssemblyReturn({ context, assembly, open, close, refresh }) {
  let held = null, returning = false;

  function suspend() {
    const start = context();
    if (held || returning || !start.open || !start.build || !start.ready) return false;
    const { selected, target } = start;
    const ticket = assembly.suspendForInputMap?.();
    if (!ticket) return false;
    const capsule = Object.freeze({});
    held = { capsule, ticket, selected, path: target?.sourcePath, kind: target?.kind };
    close();
    return capsule;
  }

  async function resume(capsule, { isCurrent = () => true } = {}) {
    const draft = held;
    if (!draft || draft.capsule !== capsule || returning || typeof isCurrent !== 'function') return false;
    returning = true;
    let session, revoked = false;
    const owns = () => {
      if (revoked || held !== draft) return false;
      const current = isCurrent(), now = context(), { target } = now;
      if (!current || now.session !== session || !now.open || !now.build || !now.catalog || now.selected !== draft.selected
        || draft.selected && (target?.id !== draft.selected || target.frozenOnly
          || target.sourcePath !== draft.path || target.kind !== draft.kind)) revoked = true;
      return !revoked;
    };
    try {
      if (!isCurrent()) return false;
      const start = context();
      if (start.open || !start.ready) return false;
      session = open(draft.selected);
      await refresh();
      if (!owns() || !context().ready) return false;
      if (await assembly.resumeFromInputMap?.(draft.ticket, { isCurrent: owns }) !== true) return false;
      // The child already checked ownership at commit. A later change cannot
      // recreate the ticket it consumed or turn that success into a retry.
      held = null;
      return true;
    } finally {
      returning = false;
      if (held === draft && session !== undefined) {
        const now = context();
        if (now.session === session && now.open) close();
      }
    }
  }

  function discard(capsule) {
    if (!held || held.capsule !== capsule || returning || assembly.discardSuspended?.(held.ticket) !== true) return false;
    held = null;
    return true;
  }

  return Object.freeze({ suspend, resume, discard, get pending() { return Boolean(held); } });
}
