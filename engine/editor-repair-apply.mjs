import { editorSourceSelection, getSourcePathKey } from './editor-workspace.mjs';

const revision = value => typeof value === 'string' && /^sha256:[0-9a-f]{64}$/.test(value);
function expected(change, row) {
  const { beforeText, afterText, range, beforeSourceRevision, afterSourceRevision } = change;
  if (typeof beforeText !== 'string' || typeof afterText !== 'string'
    || !revision(beforeSourceRevision) || !revision(afterSourceRevision) || beforeSourceRevision === afterSourceRevision
    || row.baseline.version !== beforeSourceRevision) return null;
  if (['assembly.input_map', 'input.action_add', 'input.key_add', 'input.key_remove'].includes(change.kind)) return !range && row.content === beforeText ? afterText : null;
  if (change.kind || range?.unit !== 'utf16') return null;
  const { start, end } = range;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start || end > row.content.length
    || row.content.slice(start, end) !== beforeText) return null;
  return row.content.slice(0, start) + afterText + row.content.slice(end);
}

const identity = row => [row.workspace, row.generation, row.document, row.source, row.editPath, row.loadToken,
  row.draftEpoch, row.contentEpoch, row.baseline?.version, row.baseline?.content, row.content];

// Only after a scoped, already accepted receipt. Read the saved source once,
// never dispatch another edit. False means the normal catalog refresh owns
// the change. Once we hold a repair ticket there is no destructive fallback.
export async function adoptReviewedRepair(handoff, host) {
  if (!handoff?.change) return false;
  const { change, current } = handoff;
  const start = host.readEditor();
  const { editable, sourcePath } = editorSourceSelection(start);
  if (!editable || sourcePath !== change.sourcePath || getSourcePathKey(start.document) !== sourcePath) return false;
  const ticket = host.capture();
  if (!ticket) return false;
  const initial = identity(start);
  const owns = () => {
    const row = host.readEditor(), now = identity(row);
    return current() && !row.dirty && !row.busy && editorSourceSelection(row).editable
      && getSourcePathKey(row.document) === sourcePath && row.content === row.baseline?.content
      && initial.every((value, i) => value === now[i]);
  };
  try {
    if (!owns()) throw host.stale();
    const content = expected(change, start);
    if (content === null) throw host.stale();
    const info = await host.readSource(start.source);
    if (!owns() || info?.version !== change.afterSourceRevision || info.content !== content) throw host.stale();
    if (await host.revision(content) !== info.version || !owns()) throw host.stale();
    if (!host.saved(ticket, sourcePath, info.version)) throw host.stale();
    host.publish(start.document, content, info.version);
    return true;
  } catch (error) {
    host.abandon(ticket);
    throw error;
  }
}
