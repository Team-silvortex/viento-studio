// File and query observations have independent grants. A host binds exactly
// one naming profile when opening a session. No aliases cross that boundary.
import {
  LESELANG_LIMITS, captureLeselangRecord, captureLeselangArguments, leselangError, leselangJson, leselangText,
} from './leselang-control.mjs';
import { SOURCE_LANGUAGE, WORKSPACE_LIMITS, captureQuery, captureSelection } from './source-contract.mjs';
import { captureLanguageQuery } from './source-language.mjs';
import { SOURCE_LIMITS } from './source-limits.mjs';

const languageBinding = Object.freeze({ scope: 'source-language', read: 'studio.language.read', propose: 'studio.language.propose',
  operations: Object.freeze(['info', 'item', 'propose_format'].map(key => Object.freeze({
    name: 'studio.language.' + key, parameters: Object.freeze(key === 'item' ? { id: 'integer' } : {}),
    result: 'string', capability: key === 'propose_format' ? 'studio.language.propose' : 'studio.language.read',
  }))),
});

export function sourceProtocol({ namespace, fileScope, searchScope, info, page }, errors = 'workspace') {
  const prefix = 'studio.' + namespace + '.';
  const operation = (key, parameters, capability) =>
    Object.freeze({ name: prefix + key, parameters: Object.freeze(parameters), result: 'string', capability });
  const read = prefix + 'read', propose = prefix + 'propose';
  const searchRead = prefix + 'search.read', searchPropose = prefix + 'search.propose';
  return Object.freeze({ namespace, errors, language: languageBinding,
    file: Object.freeze({ scope: fileScope, info, page, read, propose, operations: Object.freeze([
      operation(info, {}, read),
      operation(page, { offset: 'integer' }, read),
      operation('propose_line', { line: 'integer', expected: 'string', replacement: 'string' }, propose),
    ]) }),
    search: Object.freeze({ scope: searchScope, read: searchRead, propose: searchPropose, operations: Object.freeze([
      operation('search_info', {}, searchRead),
      operation('match', { id: 'integer' }, searchRead),
      operation('propose_replace', { replacement: 'string' }, searchPropose),
    ]) }),
  });
}

export const SOURCE_PROTOCOL = sourceProtocol(SOURCE_LANGUAGE);

export function describeSourceControl(available, canRead, canPropose, binding) {
  const { scope, operations } = binding;
  return { schemaVersion: 1, coverage: 'incremental', scope, snapshot: 'reviewed-' + scope,
    operations: operations.map(({ name, capability }) => {
      const propose = capability === binding.propose;
      const unavailableReasons = [];
      if (!available) unavailableReasons.push('runtime_unavailable');
      if (!canRead) unavailableReasons.push('source_read_policy_denied');
      if (propose && !canPropose) unavailableReasons.push('source_proposal_policy_denied');
      return { name, effect: propose ? 'propose' : 'read', available: !unavailableReasons.length, unavailableReasons };
    }),
    proposals: { requestOptIn: true, maxPerRun: 1, programApply: false },
    unmapped: ['author-writes', 'execution', 'job-cancellation', 'external-paths'] };
}

export function captureSourceRun(raw, protocol = SOURCE_PROTOCOL) {
  const scope = Object.getOwnPropertyDescriptor(raw, 'scope')?.value;
  const searching = scope === protocol.search.scope, language = scope === protocol.language.scope;
  const data = { ...captureLeselangRecord(raw, ['scope', 'source', 'arguments', 'expectedReviewId', 'expectedSnapshotId',
    searching || language ? 'query' : 'index'], searching ? ['allowProposals', 'expectedDigest', 'selection'] : ['allowProposals']) };
  const invalid = () => leselangError('leselang_request_invalid', 'Invalid source observation.');
  if (!searching && !language && data.scope !== protocol.file.scope || typeof data.expectedReviewId !== 'string'
    || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(data.expectedReviewId)
    || typeof data.expectedSnapshotId !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(data.expectedSnapshotId)
    || Object.hasOwn(data, 'allowProposals') && typeof data.allowProposals !== 'boolean') throw invalid();
  if (language) {
    try { data.query = captureLanguageQuery(data.query); } catch { throw invalid(); }
    if ((data.query.action === 'format') !== Boolean(data.allowProposals)) throw invalid();
  } else if (searching) {
    try {
      data.query = captureQuery(data.query);
      if (data.allowProposals) {
        if (typeof data.expectedDigest !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(data.expectedDigest)) throw invalid();
        data.selection = Object.freeze(captureSelection(data.selection, WORKSPACE_LIMITS.hits));
      } else if (Object.hasOwn(data, 'expectedDigest') || Object.hasOwn(data, 'selection')) throw invalid();
    } catch { throw invalid(); }
  } else if (!Number.isSafeInteger(data.index) || data.index < 0 || data.index >= SOURCE_LIMITS.files) throw invalid();
  return Object.freeze({ ...data, source: leselangText(data.source, LESELANG_LIMITS.sourceBytes, { nonempty: true }),
    arguments: captureLeselangArguments(data.arguments), allowProposals: data.allowProposals === true });
}

export function sourcePage(content, offset) {
  if (typeof offset !== 'bigint' || offset < 0n || offset > BigInt(content.length)
    || /[\udc00-\udfff]/.test(content.charAt(Number(offset)))) {
    throw leselangError('leselang_source_cursor_invalid', 'Invalid source cursor.');
  }
  const from = Number(offset);
  let end = Math.min(from + 512, content.length);
  if (/[\udc00-\udfff]/.test(content.charAt(end))) end--;
  return leselangJson({ from, next: end < content.length ? end : null, total: content.length,
    unit: 'utf16-code-units', text: content.slice(from, end) });
}
