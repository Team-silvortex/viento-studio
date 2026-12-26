import { randomUUID } from 'node:crypto';
import { exact } from '../../engine/source-contract.mjs';
import { GODOT_PREVIEW_LIMITS, asPreviewError, previewCode, previewError } from '../../engine/godot-project-preview.mjs';
import { captureProjectJobTask, captureProjectJobOutput } from '../../engine/project-job-output.mjs';
import { nodeLanguages } from '../adapters/node-languages.mjs';
import { godotSourceStore, nativeProjectRoot } from '../adapters/node-godot-project-source.mjs';
import { createSourceWorkspace } from './source-workspace.mjs';
import { runNativeGodot } from '../backends/godot4-native-project.mjs';
import { createJobRetention, retainJobOutput } from './project-task-output.mjs';

// Project execution is an optional client of the source session. Only this
// adapter can consume a review for launch, own the process or publish output.
export function createGodotPreviewService({ project, executable, windowMs, readOnly = false, execute = runNativeGodot }) {
  const root = nativeProjectRoot(project);
  let job = null, active = null, closing;
  const workspace = createSourceWorkspace({ store: godotSourceStore(root), readOnly, languages: nodeLanguages(),
    occupied: () => Boolean(active),
    onRevision(reason, next, prior) {
      if (reason !== 'inspect' || next !== prior || job?.errorCode === 'godot_source_changed') job = null;
    },
  });
  function assertOpen() {
    if (closing) throw previewError('godot_closed', 409);
  }
  function assertJob(id) {
    assertOpen();
    if (!job || job.id !== id) throw previewError('godot_job_missing', 404);
  }
  function attach(view) {
    const { lastEdit } = view;
    if (lastEdit?.errorCode) lastEdit.errorCode = previewCode(lastEdit.errorCode);
    if (lastEdit?.warning) lastEdit.warning = previewCode(lastEdit.warning);
    return { ...view, toolConfigured: Boolean(executable), job: job && {
      ...captureProjectJobTask(job), startedAt: job.startedAt, finishedAt: job.finishedAt,
      version: job.version, errorCode: job.errorCode, diagnostics: structuredClone(job.diagnostics),
    } };
  }
  function status() {
    assertOpen();
    return attach(workspace.status());
  }
  const invoke = (method, withJob = false) => async (...args) => {
    try {
      const result = await workspace[method](...args);
      if (result.warning) result.warning = previewCode(result.warning);
      return withJob ? attach(result) : result;
    } catch (error) { throw asPreviewError(error); }
  };
  async function dispatch(owner) {
    const { controller, task } = owner, { signal } = controller;
    const current = () => owner === active;
    const accepting = () => current() && !signal.aborted;
    try {
      signal.throwIfAborted();
      await execute({ root, executable, signal, windowMs, snapshotId: task.snapshotId,
        onPhase(phase) { if (accepting()) task.phase = phase; },
        onVersion(value) { if (accepting()) task.version = value; },
        onOutput({ text }) { if (accepting()) retainJobOutput(task, text); },
        onDiagnostic(item) { if (accepting() && task.diagnostics.length < GODOT_PREVIEW_LIMITS.diagnostics) task.diagnostics.push(item); },
      });
      task.status = 'succeeded';
    } catch (error) {
      task.errorCode = error.errorCode || 'godot_run_failed';
      task.status = task.errorCode === 'godot_process_timeout' ? 'timeout' : 'failed';
    } finally {
      if (signal.aborted && task.errorCode !== 'godot_cleanup_failed') {
        task.status = 'cancelled';
        task.errorCode = null;
      }
      task.phase = 'completed';
      task.finishedAt = Date.now();
      if (current()) active = null;
    }
  }
  function run(request) {
    try {
      workspace.consumeReview(request, () => {
        if (!executable) throw previewError('godot_tool_required');
      });
    } catch (error) { throw asPreviewError(error); }
    job = { id: randomUUID(), kind: 'godot-preview', backendId: 'org.viento.godot4', snapshotId: request.snapshotId,
      status: 'running', phase: 'snapshot', startedAt: Date.now(), finishedAt: null, version: null, errorCode: null,
      diagnostics: [], logs: '', events: [], retention: createJobRetention() };
    const owner = { task: job, controller: new AbortController() };
    active = owner;
    owner.done = Promise.resolve().then(() => dispatch(owner));
    return status();
  }
  function stop() {
    if (active && job.phase !== 'cleanup') {
      job.phase = 'cancelling';
      active.controller.abort();
    }
  }
  function cancel(request) {
    try { exact(request, ['jobId']); }
    catch (error) { throw asPreviewError(error); }
    assertJob(request.jobId);
    stop();
    return status();
  }
  async function wait(jobId) {
    assertJob(jobId);
    await active?.done;
    assertJob(jobId);
    return status();
  }
  function close() {
    if (!closing) {
      stop();
      closing = Promise.allSettled([workspace.close(), active?.done]).then(() => {});
    }
    return closing;
  }
  return Object.freeze({
    language: invoke('language'), checkLanguage: invoke('checkLanguage'),
    inspect: invoke('inspect', true), source: invoke('source'), search: invoke('search'), replace: invoke('replace'),
    status, run, wait, cancel, close, applyEdit: invoke('applyEdit', true), editResult: invoke('editResult', true),
    previousSource: invoke('previousSource'), reviewEdit: invoke('reviewEdit'), reviewBatch: invoke('reviewBatch'),
    inspectRecovery: invoke('inspectRecovery'), recoverBatch: invoke('recoverBatch'),
    currentTask() { assertOpen(); return captureProjectJobTask(job); },
    readPreviewResult(jobId, index) {
      assertJob(jobId);
      if (!Number.isSafeInteger(index) || index < 0 || index >= GODOT_PREVIEW_LIMITS.diagnostics) {
        throw previewError('godot_request_invalid', 400);
      }
      return { task: captureProjectJobTask(job), version: job.version, errorCode: job.errorCode,
        index, count: job.diagnostics.length, problem: structuredClone(job.diagnostics[index] ?? null) };
    },
    readOutput(request) { assertOpen(); return captureProjectJobOutput(job, request); },
  });
}
