import { captureSceneSourceTaskRequest, validateSceneSourceTaskResult } from '../../engine/scene-source-task.mjs';
import { loadBrowserCore } from './studio-core-loader.js';

const fail = (errorCode, message) => Object.assign(new Error(message), { errorCode });
const cancelled = () => Object.assign(fail('scene_source_task_cancelled', 'Scene source task was cancelled.'), { name: 'AbortError' });
const plain = (value, keys) => {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return false;
  const descriptors = Object.getOwnPropertyDescriptors(value);
  return Reflect.ownKeys(descriptors).length === keys.length && keys.every(key => descriptors[key]?.enumerable && Object.hasOwn(descriptors[key], 'value'));
};
const validId = id => Number.isSafeInteger(id) && id > 0;

// This bounded port owns no layout sessions or author writes. Cancellation
// terminates the worker, including a synchronous WASM call already in flight.
export function createSceneSourceWorkerTasks({
  createWorker = () => new Worker(new URL('./scene-source-worker.js', import.meta.url), { type: 'module' }),
  loadModule = loadBrowserCore, timeoutMs = 15000,
} = {}) {
  if (typeof createWorker !== 'function' || typeof loadModule !== 'function' || !Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 60000) throw new TypeError('Invalid scene source task host.');
  let entry = null, active = null, disposed = false, sequence = 0, generation = 0;
  const counts = { workerStarts: 0, submitted: 0, completed: 0, failed: 0, cancelled: 0 };
  const retire = owner => {
    if (!owner) return;
    if (entry === owner) entry = null;
    for (const [name, listener] of owner.listeners) owner.worker.removeEventListener(name, listener);
    try { owner.worker.terminate(); } catch { /* Ownership is already revoked. */ }
  };
  const finish = (job, error, source, stop = false) => {
    if (active !== job) return;
    active = null; clearTimeout(job.timer); job.signal?.removeEventListener('abort', job.abort);
    if (stop) retire(job.entry);
    if (error) { counts[error.name === 'AbortError' ? 'cancelled' : 'failed']++; job.reject(error); }
    else { counts.completed++; job.resolve(source); }
  };
  const invalid = job => finish(job, fail('scene_source_task_invalid', 'Scene source worker returned an invalid response.'), null, true);
  const receive = (owner, event) => {
    const job = active;
    if (entry !== owner || job?.entry !== owner) return;
    const value = event.data;
    // A duplicate old receipt cannot acquire the new task's authority.
    if (!value || !plain(value, Object.getOwnPropertyDescriptor(value, 'kind')?.value === 'sceneSource.result' ? ['kind', 'id', 'source'] : ['kind', 'id', 'error']) || !validId(value.id)) return invalid(job);
    if (value.id < job.id) return;
    if (value.id !== job.id) return invalid(job);
    if (value.kind === 'sceneSource.result') {
      try { finish(job, null, validateSceneSourceTaskResult(value.source, job.request)); }
      catch { invalid(job); }
    } else if (value.kind === 'sceneSource.error' && plain(value.error, ['errorCode', 'message'])
      && typeof value.error.errorCode === 'string' && /^[a-z][a-z0-9_]{0,127}$/.test(value.error.errorCode)
      && typeof value.error.message === 'string' && value.error.message.length <= 1024) {
      finish(job, fail(value.error.errorCode, value.error.message), null, value.error.errorCode === 'studio_core_unavailable');
    } else invalid(job);
  };
  const workerEntry = () => {
    if (entry) return entry;
    const worker = createWorker();
    const owner = { worker, generation: ++generation, initialized: false, listeners: [] };
    const broken = event => {
      event.preventDefault?.();
      if (entry !== owner) return;
      if (active?.entry === owner) finish(active, fail('scene_source_task_unavailable', 'Scene source worker is unavailable.'), null, true);
      else retire(owner);
    };
    owner.listeners = [['message', event => receive(owner, event)], ['error', broken], ['messageerror', broken]];
    entry = owner; counts.workerStarts++;
    for (const [name, listener] of owner.listeners) worker.addEventListener(name, listener);
    return owner;
  };
  const run = async (operation, content, changes, { signal } = {}) => {
    const request = captureSceneSourceTaskRequest({ protocolVersion: 1, operation: 'sceneSource.' + operation, content, ...(operation === 'patch' ? { changes } : {}) });
    if (disposed) throw fail('scene_source_task_disposed', 'Scene source task host is disposed.');
    if (signal?.aborted) throw cancelled();
    if (active) throw fail('scene_source_task_busy', 'A scene source task is already running.');
    if (sequence === Number.MAX_SAFE_INTEGER) throw fail('scene_source_task_unavailable', 'Scene source task identifiers are exhausted.');
    let owner;
    try { owner = workerEntry(); }
    catch { if (entry) retire(entry); throw fail('scene_source_task_unavailable', 'Scene source workers are unavailable in this host.'); }
    return new Promise((resolve, reject) => {
      const job = { id: ++sequence, entry: owner, request, signal, resolve, reject };
      active = job; counts.submitted++;
      job.abort = () => finish(job, cancelled(), null, true);
      job.timer = setTimeout(() => finish(job, fail('scene_source_task_timeout', 'Scene source task timed out.'), null, true), timeoutMs);
      signal?.addEventListener('abort', job.abort, { once: true });
      if (signal?.aborted) return job.abort();
      void (async () => {
        const packet = { kind: 'sceneSource.run', id: job.id, request };
        let transfer = [];
        if (!owner.initialized) {
          const loaded = await loadModule();
          if (active !== job || entry !== owner) return;
          if (!(loaded instanceof Uint8Array) || !loaded.byteLength || loaded.byteLength > 4 * 1024 * 1024) throw new Error('Invalid Rust core module bytes.');
          // The loader's owned bytes may still be held by another host. Transfer
          // only this task's copy, never a cache or caller-owned buffer.
          packet.moduleBytes = loaded.slice().buffer; transfer = [packet.moduleBytes];
        }
        if (active !== job || entry !== owner) return;
        owner.worker.postMessage(packet, transfer); owner.initialized = true;
      })().catch(() => finish(job, fail('scene_source_task_unavailable', 'Scene source worker could not start.'), null, true));
    });
  };
  return Object.freeze({
    inspect: (content, options) => run('inspect', content, undefined, options),
    patch: (content, changes, options) => run('patch', content, changes, options),
    describe: () => Object.freeze({ backend: 'web-worker', scope: 'sceneSource', capacity: 1, queued: 0,
      activeId: active?.id ?? null, generation, ...counts, disposed }),
    dispose() { if (disposed) return; disposed = true; if (active) finish(active, fail('scene_source_task_disposed', 'Scene source task host is disposed.'), null, true); else retire(entry); },
  });
}
export const sceneSourceTasks = createSceneSourceWorkerTasks();
