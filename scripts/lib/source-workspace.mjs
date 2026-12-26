import { randomUUID } from 'node:crypto';
import { sourceError } from '../../engine/source-limits.mjs';
import { exact } from '../../engine/source-contract.mjs';
import { createLanguageService } from './source-language.mjs';
import { createSourceSearch } from './source-search.mjs';

// One revision authority per open folder. Storage owns file identities and
// publication. The host can reserve the current review for an external task,
// but clients never receive a storage handle or a path-based command.
export function createSourceWorkspace({ store, languages = [], languageTimeoutMs, readOnly = false, occupied = () => false, onRevision = () => {} }) {
  const lifetime = new AbortController(), reads = new Set();
  const canEdit = store.writable === true && readOnly === false;
  let prepared = null, previous = null, lastEdit = null, saving = null;
  let projectView, reviewId, refreshing = false, closing;
  const assertOpen = () => {
    if (lifetime.signal.aborted) throw sourceError('workspace_closed', 409);
  };
  const assertIdle = () => {
    assertOpen();
    if (refreshing || occupied()) throw sourceError('workspace_busy', 409);
  };
  function assertReview(id) {
    assertOpen();
    if (!projectView || id !== reviewId) throw sourceError('workspace_review_changed', 409);
  }
  async function reading(operation) {
    assertOpen();
    if (reads.size >= 8) throw sourceError('workspace_busy', 409);
    // Reserve before calling the adapter. Even a reentrant close must wait
    // for its last open file. Keep argument capture synchronous.
    const slot = Promise.withResolvers();
    reads.add(slot.promise);
    try { return await operation(); }
    finally { reads.delete(slot.promise); slot.resolve(); }
  }
  function validate(id, snapshotId) {
    assertReview(id);
    if (projectView.snapshotId !== snapshotId) throw sourceError('workspace_source_changed', 409);
    if (refreshing) throw sourceError('workspace_busy', 409);
  }
  const access = {
    store, reading, validate, canEdit: () => canEdit && !occupied(),
    capture(id, snapshotId, signal) {
      validate(id, snapshotId);
      return { project: projectView, current: signal ? AbortSignal.any([lifetime.signal, signal]) : lifetime.signal };
    },
  };
  const { search, replace } = createSourceSearch(access);
  const services = createLanguageService({ ...access, providers: languages, timeoutMs: languageTimeoutMs });
  const languagesAvailable = canEdit ? services.catalog : Object.freeze(services.catalog.filter(row => row.action !== 'format'));
  function status() {
    assertOpen();
    return { reviewId, snapshotId: projectView?.snapshotId, canEdit,
      lastEdit: lastEdit && structuredClone(lastEdit), undo: previous && structuredClone(previous.summary) };
  }
  function view() {
    return { ...status(), languages: languagesAvailable, project: structuredClone(projectView) };
  }
  async function inspect({ refresh = false } = {}) {
    assertOpen();
    if (projectView && !refresh) return view();
    assertIdle();
    services.retire();
    refreshing = true;
    prepared = null;
    try {
      const next = await reading(() => store.inspect({ signal: lifetime.signal }));
      assertOpen();
      onRevision('inspect', next.snapshotId, projectView?.snapshotId);
      if (previous?.snapshotId !== next.snapshotId) previous = null;
      projectView = next;
      reviewId = randomUUID();
      return view();
    } catch (error) {
      projectView = null;
      onRevision('invalid');
      reviewId = null;
      throw error;
    } finally { refreshing = false; }
  }
  async function source(request, { signal } = {}) {
    exact(request, ['snapshotId', 'index']);
    const { snapshotId, index } = request;
    assertOpen();
    if (!projectView || projectView.snapshotId !== snapshotId) throw sourceError('workspace_review_changed', 409);
    if (!Number.isSafeInteger(index) || index < 0 || index >= projectView.files.length) throw sourceError('workspace_source_unavailable', 404);
    // An external task consumes a review ID but retains this exact index.
    // Only a different index (including an explicit refresh) retires a read.
    const file = projectView.files[index], generation = projectView;
    const current = signal ? AbortSignal.any([lifetime.signal, signal]) : lifetime.signal;
    const content = await reading(async () => {
      await store.settled();
      return store.read(file, current);
    });
    current.throwIfAborted();
    assertOpen();
    if (generation !== projectView || projectView?.snapshotId !== snapshotId) throw sourceError('workspace_review_changed', 409);
    return { snapshotId, index, path: file.path, content };
  }
  // A source review holds the actual bytes. Apply accepts only the one-time
  // ticket, never a new path or new content from the client.
  async function prepareEdit(request, { signal } = {}, batch) {
    exact(request, batch ? ['reviewId', 'snapshotId', 'edits'] : ['reviewId', 'snapshotId', 'index', 'content']);
    const { reviewId: id, snapshotId, index, content } = request;
    assertIdle();
    if (!canEdit) throw sourceError('workspace_edit_forbidden', 403);
    assertReview(id);
    if (projectView.snapshotId !== snapshotId) throw sourceError('workspace_source_changed', 409);
    const current = signal ? AbortSignal.any([lifetime.signal, signal]) : lifetime.signal;
    refreshing = true;
    prepared = null;
    try {
      const edits = batch ? request.edits : [{ index, content }];
      const plan = await reading(() => store.review(projectView, edits, current, !batch));
      current.throwIfAborted();
      assertReview(id);
      const editId = randomUUID();
      prepared = { plan, editId, reviewId: id };
      return { ...structuredClone(plan.info), editId, reviewId: id };
    } finally { refreshing = false; }
  }
  async function applyEdit(request) {
    exact(request, ['editId', 'digest']);
    assertIdle();
    if (!canEdit) throw sourceError('workspace_edit_forbidden', 403);
    if (!prepared || prepared.editId !== request.editId || prepared.plan.info.digest !== request.digest) {
      throw sourceError('workspace_edit_expired', 409);
    }
    services.retire();
    const { plan, editId } = prepared;
    assertReview(prepared.reviewId);
    prepared = null;
    const { path, index, files, snapshotId, nextSnapshotId } = plan.info;
    const summary = { editId, ...files ? { files: files.map(({ path, index }) => ({ path, index })) } : { path, index } };
    lastEdit = { ...summary, snapshotId, nextSnapshotId, status: 'saving' };
    refreshing = true;
    // The host owns an accepted save, even when the caller loses its reply.
    // Close aborts before commit and drains the writer in both cases.
    saving = reading(() => store.publish(plan, lifetime.signal));
    try {
      const { warning } = await saving;
      projectView = plan.next;
      onRevision('saved', projectView.snapshotId);
      reviewId = randomUUID();
      previous = { summary, snapshotId: nextSnapshotId, files: plan.rows.map(({ info, before }) =>
        ({ index: info.index, path: info.path, content: before })) };
      lastEdit = { ...lastEdit, status: 'saved', warning };
    } catch (error) {
      lastEdit = { ...lastEdit, status: 'failed', errorCode: error.errorCode || 'workspace_edit_failed' };
      throw error;
    } finally {
      refreshing = false;
      saving = null;
    }
    return view();
  }
  async function editResult(request) {
    exact(request, ['editId']);
    const { editId } = request;
    assertOpen();
    if (saving && lastEdit.editId === editId) await saving.catch(() => {});
    assertOpen();
    if (!lastEdit || lastEdit.editId !== editId) throw sourceError('workspace_edit_unknown', 409);
    return view();
  }
  async function previousSource(request) {
    exact(request, ['editId', 'snapshotId', 'index']);
    const { editId, snapshotId, index } = request;
    assertIdle();
    const retained = previous;
    const file = retained?.files.find(item => item.index === index);
    if (!canEdit || !file || retained.summary.editId !== editId || retained.snapshotId !== snapshotId) {
      throw sourceError('workspace_edit_expired', 409);
    }
    await source({ snapshotId, index });
    assertIdle();
    if (previous !== retained) throw sourceError('workspace_edit_expired', 409);
    return { editId, snapshotId, ...file };
  }
  async function recovery(request, apply) {
    exact(request, apply ? ['digest'] : []);
    assertIdle();
    if (!canEdit) throw sourceError('workspace_edit_forbidden', 403);
    if (apply && (typeof request.digest !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(request.digest))) {
      throw sourceError('workspace_request_invalid', 400);
    }
    refreshing = true;
    try {
      if (apply) services.retire();
      const digest = apply ? request.digest : null;
      const answer = await reading(() => store.recover(lifetime.signal, digest));
      if (apply) {
        projectView = previous = prepared = lastEdit = reviewId = null;
        onRevision('recovered');
      }
      return answer;
    } finally { refreshing = false; }
  }
  function consumeReview(request, admit) {
    exact(request, ['reviewId', 'snapshotId']);
    assertIdle();
    validate(request.reviewId, request.snapshotId);
    admit();
    services.retire();
    prepared = null;
    reviewId = randomUUID();
  }
  function close() {
    if (!closing) {
      lifetime.abort();
      services.retire();
      closing = Promise.allSettled([...reads]).then(() => { prepared = previous = projectView = null; });
    }
    return closing;
  }
  return Object.freeze({
    language: services.language, checkLanguage: services.checkLanguage,
    inspect, source, search, replace, status, close, applyEdit, editResult, previousSource, consumeReview,
    reviewEdit: (request, options) => prepareEdit(request, options, false),
    reviewBatch: (request, options) => prepareEdit(request, options, true),
    inspectRecovery: request => recovery(request, false),
    recoverBatch: request => recovery(request, true),
  });
}
