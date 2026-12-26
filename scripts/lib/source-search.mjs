import { createHash } from 'node:crypto';
import { sourceError } from '../../engine/source-limits.mjs';
import { checkSourceText } from '../../engine/source-text.mjs';
import { literalMatches, replaceMatches } from '../../engine/source-workspace.mjs';
import {
  WORKSPACE_LIMITS, captureDrafts, captureQuery, captureReplacement, captureSelection, exact, expired, tooMany,
} from '../../engine/source-contract.mjs';

const searchKeys = ['reviewId', 'snapshotId', 'query', 'drafts'];
const hash = data => createHash('sha256').update(data).digest('hex');

// Never accept file names, offsets or replacement ranges from a client.
// Replaying a selection resolves the same numbered hits against the same
// saved files and draft bytes. No project-wide source cache is needed.
export function createSourceSearch({ store, capture, reading, validate, canEdit }) {
  function search(request, options) { return scan(request, options, false); }
  function replace(request, options) { return scan(request, options, true); }

  async function scan(request, { signal } = {}, replacing) {
    exact(request, replacing ? [...searchKeys, 'digest', 'selection', 'replacement'] : searchKeys);
    const { reviewId, snapshotId, digest } = request;
    const { project, current } = capture(reviewId, snapshotId, signal);
    if (replacing && !canEdit()) throw sourceError('workspace_edit_forbidden', 403);
    const query = captureQuery(request.query), path = query.path.toLowerCase();
    const drafts = captureDrafts(project, request.drafts, { empty: true });
    const replacement = replacing ? captureReplacement(request.replacement) : null;
    const ids = replacing ? captureSelection(request.selection, WORKSPACE_LIMITS.hits) : null;
    return reading(async () => {
      const check = () => {
        current.throwIfAborted();
        validate(reviewId, snapshotId);
        if (replacing && !canEdit()) throw sourceError('workspace_edit_forbidden', 403);
      };
      await store.settled();
      check();
      const hits = [];
      let scanned = 0, skipped = 0, matched = 0, truncated = false;
      const candidates = project.files.flatMap((file, index) =>
        file.readable && file.path.toLowerCase().includes(path) ? [{ index, file }] : []);
      // Read a bounded window in parallel, consume it in index order and
      // drain every open descriptor even when aborted or truncated.
      const width = 4;
      files: for (let start = 0; start < candidates.length; start += width) {
        check();
        const group = candidates.slice(start, start + width);
        const inputs = await Promise.allSettled(group.map(async ({ file }) =>
          checkSourceText(await store.read(file, current))));
        check();
        for (const [i, { index, file }] of group.entries()) {
          const input = inputs[i];
          if (input.status === 'rejected') {
            if (input.reason.errorCode !== 'workspace_source_encoding' || drafts.has(index)) throw input.reason;
            skipped++;
            continue;
          }
          scanned++;
          let first = true;
          for (const hit of literalMatches(drafts.get(index) ?? input.value, query)) {
            if (hits.length >= WORKSPACE_LIMITS.hits) { truncated = true; break files; }
            if (first) { matched++; first = false; }
            hits.push({ ...hit, id: hits.length, index, path: file.path, draft: drafts.has(index) });
          }
        }
      }
      await store.settled();
      check();
      // Session IDs rotate on every CLI invocation. Include the immutable
      // snapshot and match table in the digest and check the live ID above.
      const revision = 'sha256:' + hash(JSON.stringify([snapshotId, query,
        [...drafts].map(([index, text]) => [index, hash(text)]), hits, truncated, skipped]));
      const info = { reviewId, snapshotId, query, digest: revision, scanned, skipped, matched, truncated };
      if (!replacing) return { ...info, hits };
      if (digest !== revision) throw expired();
      const groups = new Map();
      for (const id of ids) {
        const hit = hits[id];
        if (!hit) throw expired();
        if (!groups.has(hit.index)) groups.set(hit.index, []);
        groups.get(hit.index).push(hit);
      }
      if (groups.size > WORKSPACE_LIMITS.files) throw tooMany();
      const edits = [], overlay = new Map(drafts);
      let changed = 0, bytes = 0, originalBytes = 0;
      for (const [index, selected] of groups) {
        check();
        const file = project.files[index];
        const original = await store.read(file, current);
        const before = drafts.get(index) ?? original;
        const content = checkSourceText(replaceMatches(before, selected, replacement));
        if (content === before) continue;
        originalBytes += file.bytes;
        bytes += Buffer.byteLength(content);
        if (Math.max(bytes, originalBytes) > WORKSPACE_LIMITS.bytes) throw tooMany();
        changed += selected.filter(hit => hit.text !== replacement).length;
        edits.push({ index, path: file.path, original, content, line: selected[0].line });
        if (content === original) overlay.delete(index);
        else overlay.set(index, content);
      }
      check();
      if (!edits.length) throw sourceError('workspace_edit_unchanged', 409);
      captureDrafts(project, [...overlay].map(([index, content]) => ({ index, content })), { empty: true });
      return { ...info, edits, changed };
    });
  }
  return { search, replace };
}
