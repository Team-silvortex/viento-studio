import { leselangJson } from '../../engine/leselang-control.mjs';

// The caller selects a saved file, caret and action. The program can inspect
// one observation and suggest the formatter's exact candidate. It cannot
// choose tools, read dirty tabs or supply edits, arguments or destinations.
export async function languageObservation({ language, checkLanguage }, { query },
  { snapshotId, reviewId, signal, propose, invalid, changed }) {
  const base = { snapshotId, reviewId, revision: 0, drafts: [] };
  const result = await language({ ...base, query }, { signal });
  const { document, items, edits, resultId, provider } = result;
  if (result.reviewId !== reviewId || result.snapshotId !== snapshotId || document.index !== query.index) throw changed();
  const identity = { reviewId, snapshotId, resultId, query, provider, path: document.path, version: document.version };
  return { identity, key: resultId, handlers: {
    info: () => leselangJson({ ...identity, count: items?.length ?? 0, truncated: result.truncated ?? false,
      documents: result.documents, changes: edits?.length ?? 0 }),
    item: ({ id }) => {
      if (!items || typeof id !== 'bigint' || id < 0n || id >= BigInt(items.length)) throw invalid();
      const { uri, ...row } = items[Number(id)];
      return leselangJson(row);
    },
    propose_format: () => {
      if (query.action !== 'format' || edits?.length !== 1) throw invalid();
      propose({ ...identity, edits });
      return leselangJson({ path: document.path, effect: 'draft', line: edits[0].line });
    },
  }, async verify() {
    const checked = await checkLanguage({ ...base, resultId }, { signal });
    if (checked.resultId !== resultId) throw changed();
  } };
}
