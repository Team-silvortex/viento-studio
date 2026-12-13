import { extractRequestErrorMetadata, snapshotRequestError } from './editor-request-errors.mjs';

// The host supplies the source label. Filters use typed identifiers so that
// translating "Untagged" cannot change the selection or collide with a code.
function group({ errorCode, status }) {
  return errorCode ? 'code:' + errorCode : status ? 'http:' + status : 'untagged';
}

export function createEditorDiagnostics({ now = () => new Date().toISOString() } = {}) {
  const entries = new Map();
  let filter = '';

  function record(context, failure) {
    const error = snapshotRequestError(failure);
    const metadata = extractRequestErrorMetadata(error);
    const key = group(metadata);
    const id = metadata.errorCode ? key : JSON.stringify([key, context, error?.name,
      typeof error === 'object' ? error?.message || error?.payload?.message : error]);
    const previous = entries.get(id);
    const time = now();
    // Replace all request-specific fields together. Only the time window,
    // occurrence count and source labels can carry over to a newer request.
    const entry = {
      key, error, ...metadata,
      contexts: [...new Set([context, ...(previous?.contexts || [])])].slice(0, 3),
      count: (previous?.count || 0) + 1,
      firstAt: previous?.firstAt || time, lastAt: time,
      recent: [time, ...(previous?.recent || [])].slice(0, 3),
    };
    entries.delete(id);
    entries.set(id, entry);
    if (entries.size > 12) entries.delete(entries.keys().next().value);
    if (filter && !has(filter)) filter = '';
  }

  function has(key) {
    for (const item of entries.values()) if (item.key === key) return true;
    return false;
  }

  function toggle(key) {
    if (key && !has(key)) return;
    filter = !key || key === filter ? '' : key;
  }

  function snapshot() {
    const rows = [...entries.values()].reverse();
    const groups = new Map();
    let count = 0;
    for (const { key, errorCode, status, count: occurrences } of rows) {
      const current = groups.get(key);
      if (current) current.count += occurrences;
      else groups.set(key, { key, errorCode, status, count: occurrences });
      count += occurrences;
    }
    const visible = filter ? rows.filter(row => row.key === filter) : rows;
    // Consumers may sort or annotate their snapshot without mutating history.
    return { filter, count, groups: [...groups.values()], rows: visible.map(row => ({
      ...row, contexts: [...row.contexts], recent: [...row.recent], error: snapshotRequestError(row.error),
    })) };
  }

  return { record, toggle, snapshot, clear() { entries.clear(); filter = ''; } };
}
