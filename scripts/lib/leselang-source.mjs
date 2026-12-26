import { LANGUAGE_LIMITS } from '../../engine/source-language.mjs';
import { languageObservation } from './leselang-language.mjs';
import { createOperationRegistry } from '../vendor/leselang/operations/index.js';
import { checkSourceText, replaceSourceLine } from '../../engine/source-text.mjs';
import { WORKSPACE_LIMITS, captureReplacement } from '../../engine/source-contract.mjs';
import { LESELANG_LIMITS, LESELANG_PROFILE, leselangError, leselangJson } from '../../engine/leselang-control.mjs';
import { describeSourceControl, sourcePage } from '../../engine/leselang-source.mjs';
import { captureLeselangRuntimeDescription } from './leselang-runtime.mjs';
import { freeze, copy, checkSignal, cancelled } from './leselang-execution.mjs';

function errors(namespace) {
  const prefix = 'leselang_' + namespace + '_';
  return {
    changed: () => leselangError(prefix + 'changed', 'The selected source has changed.', 409),
    denied: () => leselangError(prefix + 'forbidden', 'Source access was not granted.', 403),
    invalid: () => leselangError(prefix + 'invalid', 'This source change is not available.', 422),
  };
}

async function fileObservation({ source }, { index }, { snapshotId, reviewId, signal, allowed, propose, changed, invalid, binding }) {
  const read = () => source({ snapshotId, index }, { signal }).catch(() => { throw changed(); });
  const result = await read();
  if (result.index !== index || result.snapshotId !== snapshotId) throw changed();
  const { path, content } = result;
  checkSourceText(content);
  const identity = { reviewId, snapshotId, index, path };
  return { identity, key: index, handlers: {
    [binding.info]: () => leselangJson({ ...identity, codeUnits: content.length, canPropose: allowed(true) }),
    [binding.page]: ({ offset }) => sourcePage(content, offset),
    propose_line: ({ line, expected, replacement }) => {
      if (typeof line !== 'bigint' || line < 1n || line > BigInt(content.length + 1)) throw invalid();
      replaceSourceLine(content, Number(line), expected, replacement);
      propose({ ...identity, line: Number(line), expected, replacement });
      return leselangJson({ path, line: Number(line), effect: 'draft' });
    },
  }, async verify() {
    const latest = await read();
    if (latest.index !== index || latest.snapshotId !== snapshotId || latest.path !== path || latest.content !== content) throw changed();
  } };
}

// The caller supplies the query. A proposal additionally needs a reviewed
// result digest and the host-selected occurrence IDs. The VM sees saved
// matches only, never editor buffers, absolute paths or an apply ticket.
async function searchObservation({ search, replace }, request, { snapshotId, reviewId, signal, propose, changed, invalid }) {
  const { query, selection, expectedDigest, allowProposals } = request;
  const base = { reviewId, snapshotId, query, drafts: [] };
  const read = () => search(base, { signal });
  const { hits, digest, scanned, skipped, truncated, matched } = await read();
  if (allowProposals && (expectedDigest !== digest || selection.some(id => !hits[id]))) throw changed();
  const identity = { reviewId, snapshotId, digest };
  return { identity, key: digest, handlers: {
    search_info: () => leselangJson({ ...identity, scanned, skipped, matched, truncated,
      count: hits.length, selected: selection?.length || 0 }),
    match: ({ id }) => {
      if (typeof id !== 'bigint' || id < 0n || id >= BigInt(hits.length)) throw invalid();
      const { index, path, text, line, column } = hits[Number(id)];
      return leselangJson({ id: Number(id), index, path, text, line, column, selected: selection?.includes(Number(id)) ?? false });
    },
    propose_replace: ({ replacement }) => {
      propose({ ...identity, selection, replacement: captureReplacement(replacement) });
      return leselangJson({ digest, effect: 'draft', selected: selection.length });
    },
  }, async verify(proposal) {
    if (proposal) {
      const result = await replace({ ...base, digest, selection, replacement: proposal.replacement }, { signal });
      if (result.digest !== digest || result.reviewId !== reviewId || result.snapshotId !== snapshotId) throw changed();
      proposal.changed = result.changed;
      proposal.files = result.edits.map(({ index, path }) => ({ index, path }));
    } else if ((await read()).digest !== digest) throw changed();
  } };
}

export function createSourceObservation(ports, { runtime, timeoutMs, canReadSource, canProposeSource }, protocol, binding) {
  const { status } = ports;
  const { scope, operations, read: readGrant, propose: proposeGrant } = binding;
  const searching = binding === protocol.search, language = binding === protocol.language;
  const observe = language ? languageObservation : searching ? searchObservation : fileObservation;
  const { invalid, changed, denied } = errors(language ? 'language' : protocol.namespace);
  function allowed(propose = false) {
    try {
      if (!status || !(language ? ports.language && ports.checkLanguage : searching ? ports.search : ports.source) || canReadSource() !== true) return false;
      if (!propose) return true;
      const head = status();
      return (!searching || Boolean(ports.replace)) && canProposeSource() === true && head.canEdit && head.job?.status !== 'running';
    } catch { return false; }
  }

  async function catalog(signal) {
    checkSignal(signal);
    const execution = captureLeselangRuntimeDescription(await runtime.describe({ signal }));
    checkSignal(signal);
    const canRead = allowed(), canPropose = allowed(true);
    const head = canRead && status();
    return { supported: true, scope, available: execution.available && canRead,
      runtime: execution, profile: LESELANG_PROFILE, protocolVersion: execution.protocolVersion ?? null,
      operations: copy(operations), control: describeSourceControl(execution.available, canRead, canPropose, binding),
      reviewId: head.reviewId ?? null, snapshotId: head.snapshotId ?? null, canPropose,
      limits: { ...LESELANG_LIMITS, proposals: 1, ...language ? { language: { ...LANGUAGE_LIMITS } } : searching ? { workspace: { ...WORKSPACE_LIMITS } } : { pageCodeUnits: 512 } } };
  }

  async function run(request, { signal, adopt }) {
    const { expectedReviewId: reviewId, expectedSnapshotId: snapshotId, allowProposals } = request;
    let proposal, calls = 0, failure;
    function validate(propose = false) {
      checkSignal(signal);
      if (!allowed(propose) || propose && !allowProposals) throw denied();
      const head = status();
      if (head.reviewId !== reviewId || head.snapshotId !== snapshotId) throw changed();
    }
    function propose(value) {
      validate(true);
      if (proposal) throw invalid();
      proposal = value;
    }
    try {
      validate(allowProposals);
      // Confirm the VM before starting an optional language tool. An
      // unavailable worker must not invalidate a manual editor result.
      const execution = captureLeselangRuntimeDescription(await runtime.describe({ signal }));
      if (!execution.available) throw leselangError('leselang_worker_unavailable', 'The Lese worker is unavailable.', 422);
      validate(allowProposals);
      const { identity, handlers, verify, key } = await observe(
        ports, request, { snapshotId, reviewId, signal, allowed, propose, changed, invalid, binding });
      validate(allowProposals);
      const registry = createOperationRegistry(operations.map(schema => ({ ...schema,
        handle(args, context) {
          try {
            checkSignal(context.signal);
            validate(schema.capability === proposeGrant);
            const result = handlers[schema.name.split('.').at(-1)](args);
            calls++;
            return result;
          } catch (error) { failure = error; throw error; }
        },
      })));
      const plan = freeze({ summary: language ? 'Inspect a language result or propose formatting' : searching ? 'Inspect reviewed matches or propose a selection' : 'Inspect a file or propose a line',
        source: request.source, arguments: request.arguments, inputMode: 'named_strings' });
      const host = await runtime.createHost({ profile: LESELANG_PROFILE, registry, timeoutMs, signal,
        grants() {
          validate(allowProposals);
          return allowProposals ? [readGrant, proposeGrant] : [readGrant];
        },
        observe: () => ({ scope, reviewId, snapshotId, key, proposals: Number(Boolean(proposal)) }),
        verify: ({ report, before, after, signal: current }) => !current.aborted && !failure
          && report.profile === LESELANG_PROFILE && report.effects === calls && before.proposals === 0
          && after.proposals === Number(Boolean(proposal)) && [before, after].every(state =>
            state.scope === scope && state.reviewId === reviewId && state.snapshotId === snapshotId && state.key === key) });
      adopt(host);
      validate(allowProposals);
      const result = await host.execute(plan, signal);
      validate(allowProposals);
      if (await host.verify(result, plan, signal) !== true) throw leselangError('leselang_verification_failed', 'Verification failed.', 422);
      validate(allowProposals);
      await verify(proposal);
      validate(allowProposals);
      return { scope, status: 'verified', source: identity, report: JSON.parse(result), proposals: proposal ? [proposal] : [] };
    } catch (error) {
      if (signal.aborted) throw cancelled();
      const reason = failure || error;
      if (reason?.errorCode?.startsWith('leselang_')) throw reason;
      const prefix = protocol.errors + '_';
      const code = reason?.errorCode?.startsWith(prefix) ? 'workspace_' + reason.errorCode.slice(prefix.length) : reason?.errorCode;
      if (['workspace_source_changed', 'workspace_review_changed', 'workspace_search_expired', 'workspace_language_expired'].includes(code)) throw changed();
      if (language && /^workspace_language_(unavailable|failed|invalid|timeout|limit)$/.test(code)) {
        throw leselangError(code.replace('workspace_', 'leselang_'), 'The selected language service could not complete this request.', reason.statusCode);
      }
      if (code === 'workspace_edit_forbidden') throw denied();
      throw invalid();
    }
  }
  return { run, catalog };
}
