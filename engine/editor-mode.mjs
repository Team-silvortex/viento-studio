// One mode preference belongs to one editor. A capability probe can still
// refresh the available tools after its initiating choice has been superseded.
function normalize(value) {
  const mode = String(value ?? '').trim().toLowerCase();
  return mode === 'edit' || mode === 'browse' ? mode : '';
}

export function initialEditorMode(query, readPreference) {
  return normalize(query) || normalize(readPreference()) || 'browse';
}

export function createEditorMode(host) {
  let intent = 0;

  function apply(ticket, requested, persist) {
    if (ticket !== intent) return false;
    const current = host.read();
    if (current.writing) return false;
    const wantsEdit = normalize(requested) === 'edit';
    const mode = wantsEdit && current.available ? 'edit' : 'browse';
    const leaving = current.mode === 'edit' && mode === 'browse';
    if (leaving && current.inSession && !host.confirmExit()) return false;
    if (ticket !== intent) return false;
    host.commit({ mode, changed: current.mode !== mode, leaving, persist, unavailable: wantsEdit && !current.available });
    return true;
  }

  function set(mode, options = {}) {
    return apply(++intent, mode, options.persist === true);
  }

  async function detect(ticket) {
    try { return await host.detect(); }
    catch (error) {
      if (ticket !== intent) return false;
      throw error;
    }
  }

  async function select(mode) {
    const ticket = ++intent;
    const current = host.read();
    if (current.writing) return false;
    if (normalize(mode) === 'edit' && !current.available) {
      host.unavailable();
      if (ticket !== intent || !await detect(ticket)) return false;
      host.refresh();
      if (ticket !== intent) return false;
      if (!host.read().available) {
        host.unavailable();
        return false;
      }
    }
    return apply(ticket, mode, true);
  }

  async function start(readInitial) {
    const ticket = ++intent;
    const accepted = await detect(ticket);
    if (!accepted) return false;
    if (ticket !== intent) {
      host.refresh();
      return false;
    }
    return apply(ticket, readInitial(), false);
  }

  return { set, select, start };
}
