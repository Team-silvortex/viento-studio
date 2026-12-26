import { createHash, randomUUID } from 'node:crypto';
import { captureDrafts, exact } from '../../engine/source-contract.mjs';
import { sourceError } from '../../engine/source-limits.mjs';
import { changeRegion, checkSourceText, displaySource } from '../../engine/source-text.mjs';
import {
  LANGUAGE_LIMITS, captureLanguageQuery, formatLanguageDocument, invalidLanguageResult,
  languageCoordinates, languageExtension, languageItems, languageRegistry, languageUri,
} from '../../engine/source-language.mjs';

const hash = text => 'sha256:' + createHash('sha256').update(text).digest('hex');
const expired = () => sourceError('workspace_language_expired', 409);
const limit = () => sourceError('workspace_language_limit');
const unavailable = () => sourceError('workspace_language_unavailable');
const shared = ['reviewId', 'snapshotId', 'revision', 'drafts'];

// Only the session has storage authority. Each invocation binds an indexed
// document set to a single provider. No author paths, storage ports, edit
// tickets or project-launch handles are handed to it.
export function createLanguageService({ providers, timeoutMs = LANGUAGE_LIMITS.timeoutMs,
  store, capture, validate, reading, canEdit }) {
  const registry = languageRegistry(providers);
  let pending, retained, waiting;
  function retire() {
    retained = null;
    pending?.controller.abort(expired());
    waiting?.controller.abort(expired());
  }
  function input(request, signal, key) {
    exact(request, [...shared, key]);
    const { reviewId, snapshotId, revision } = request;
    if (!Number.isSafeInteger(revision) || revision < 0) throw sourceError('workspace_request_invalid', 400);
    const { project, current } = capture(reviewId, snapshotId, signal);
    current.throwIfAborted();
    const drafts = captureDrafts(project, request.drafts, { empty: true });
    const stamp = hash(JSON.stringify([reviewId, snapshotId, revision, [...drafts]]));
    return { reviewId, snapshotId, revision, project, current, drafts, stamp };
  }
  async function verify({ reviewId, snapshotId }, signal) {
    signal.throwIfAborted();
    validate(reviewId, snapshotId);
    await store.inspect({ expected: snapshotId, signal });
    await store.settled();
    signal.throwIfAborted();
    validate(reviewId, snapshotId);
  }

  async function analyze(base, query, provider, signal) {
    const { project, reviewId, snapshotId, revision, drafts } = base;
    const { action, index } = query;
    const documents = new Map();
    let bytes = 0, original;
    await store.settled();
    for (const [i, file] of project.files.entries()) {
      const extension = languageExtension(file.path);
      if (i !== index && (!provider.related || !Object.hasOwn(provider.types, extension))) continue;
      if (!file.readable || documents.size >= LANGUAGE_LIMITS.documents
        || (bytes += drafts.has(i) ? Buffer.byteLength(drafts.get(i)) : file.bytes) > LANGUAGE_LIMITS.bytes) throw limit();
      signal.throwIfAborted();
      const saved = checkSourceText(await store.read(file, signal));
      if (i === index) original = saved;
      const content = drafts.get(i) ?? saved;
      documents.set(i, Object.freeze({ index: i, path: file.path, uri: languageUri(reviewId, file.path),
        languageId: provider.types[extension], version: hash(content), text: displaySource(content) }));
    }
    const document = documents.get(index);
    const offset = languageCoordinates(document.text).offset(query);
    signal.throwIfAborted();
    validate(reviewId, snapshotId);
    let output;
    try {
      output = await provider.analyze(Object.freeze({ action, document, offset,
        documents: Object.freeze([...documents.values()]), signal }));
    } catch (error) {
      signal.throwIfAborted();
      if (error?.errorCode === 'workspace_language_unavailable') throw unavailable();
      if (error?.errorCode === 'workspace_language_limit') throw limit();
      if (error?.errorCode === 'workspace_language_invalid') throw invalidLanguageResult();
      throw sourceError('workspace_language_failed');
    }
    signal.throwIfAborted();
    const { text, ...target } = document;
    const result = { reviewId, snapshotId, revision, query, document: target, provider: provider.id,
      documents: documents.size, resultId: randomUUID() };
    if (action === 'format') {
      try { exact(output, ['edits']); } catch { throw invalidLanguageResult(); }
      const before = drafts.get(index) ?? original;
      const content = formatLanguageDocument(before, output.edits);
      result.edits = [];
      if (content !== before) {
        const overlay = new Map(drafts);
        if (content === original) overlay.delete(index);
        else overlay.set(index, content);
        captureDrafts(project, [...overlay].map(([index, content]) => ({ index, content })), { empty: true });
        result.change = changeRegion(before, content);
        result.edits.push({ index, path: target.path, original, content, line: result.change.line });
      }
    } else {
      try { exact(output, ['items']); } catch { throw invalidLanguageResult(); }
      Object.assign(result, languageItems(output.items, documents, action));
    }
    await verify(base, signal);
    if (action === 'format' && !canEdit()) throw sourceError('workspace_edit_forbidden', 403);
    signal.throwIfAborted();
    retained = { stamp: base.stamp, resultId: result.resultId };
    return result;
  }

  async function language(request, { signal } = {}) {
    const base = input(request, signal, 'query');
    const query = captureLanguageQuery(request.query);
    const file = base.project.files[query.index];
    if (!file?.readable) throw sourceError('workspace_source_unavailable', 404);
    if (query.action === 'format' && !canEdit()) throw sourceError('workspace_edit_forbidden', 403);
    const provider = registry.resolve(file.path, query.action);
    if (!provider) throw unavailable();
    const controller = new AbortController();
    const current = AbortSignal.any([controller.signal, base.current]);
    if (pending) {
      // A new click can arrive before the old HTTP disconnect. Keep at
      // most one successor for a short drain, without retrying a dispatch.
      if (pending.controller.signal.aborted || waiting && !waiting.current.aborted) throw sourceError('workspace_busy', 409);
      const next = waiting = { current, controller };
      const leave = Promise.withResolvers();
      const stop = () => leave.resolve();
      current.addEventListener('abort', stop, { once: true });
      const grace = setTimeout(stop, 300);
      try { await Promise.race([pending.drained.promise, leave.promise]); }
      finally {
        clearTimeout(grace);
        current.removeEventListener('abort', stop);
        if (waiting === next) waiting = null;
      }
      current.throwIfAborted();
      if (pending) throw sourceError('workspace_busy', 409);
      validate(base.reviewId, base.snapshotId);
    }
    retained = null;
    const drained = Promise.withResolvers();
    pending = { controller, drained };
    const timer = setTimeout(() => controller.abort(sourceError('workspace_language_timeout', 408)), timeoutMs);
    // The caller may leave immediately. The read reservation and provider
    // slot remain owned until the adapter and its cleanup really finish.
    const cancel = Promise.withResolvers();
    const abort = () => cancel.reject(current.reason);
    current.addEventListener('abort', abort, { once: true });
    const done = reading(() => analyze(base, query, provider, current)).finally(() => {
      clearTimeout(timer);
      pending = null;
      drained.resolve();
      current.removeEventListener('abort', abort);
    });
    return Promise.race([done, cancel.promise]);
  }

  // Check again at navigation / draft handoff. The ticket only establishes
  // freshness. It never authorizes a save or stores any document contents.
  async function checkLanguage(request, { signal } = {}) {
    const base = input(request, signal, 'resultId');
    const { resultId } = request, ticket = retained;
    if (!ticket || ticket.resultId !== resultId || ticket.stamp !== base.stamp) throw expired();
    await reading(() => verify(base, base.current));
    if (retained !== ticket) throw expired();
    return { resultId };
  }
  return { language, checkLanguage, retire, catalog: registry.catalog };
}
