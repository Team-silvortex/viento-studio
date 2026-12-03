import { initializeStudioCore, dispatchStudioCoreSource } from '../../engine/studio-core.mjs';
import { captureSceneSourceTaskRequest, validateSceneSourceTaskResult } from '../../engine/scene-source-task.mjs';

let initialized = false, active = false;
const invalid = () => { throw Object.assign(new Error('Invalid scene source worker request.'), { errorCode: 'studio_core_request_invalid' }); };
const record = (value, keys) => value && Object.getPrototypeOf(value) === Object.prototype
  && Reflect.ownKeys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
self.addEventListener('message', async ({ data }) => {
  const id = data?.id;
  if (!Number.isSafeInteger(id) || id <= 0) return;
  try {
    if (active) invalid();
    if (!record(data, initialized ? ['kind', 'id', 'request'] : ['kind', 'id', 'request', 'moduleBytes']) || data.kind !== 'sceneSource.run') invalid();
    const request = captureSceneSourceTaskRequest(data.request);
    active = true;
    try {
      if (!initialized) {
        if (!(data.moduleBytes instanceof ArrayBuffer) || !data.moduleBytes.byteLength || data.moduleBytes.byteLength > 4 * 1024 * 1024) invalid();
        const metadata = await initializeStudioCore(() => new Uint8Array(data.moduleBytes));
        if (!metadata.ready) throw Object.assign(new Error('The Rust scene source core is unavailable.'), { errorCode: 'studio_core_unavailable' });
        initialized = true;
      }
      const source = validateSceneSourceTaskResult(dispatchStudioCoreSource(request), request);
      self.postMessage({ kind: 'sceneSource.result', id, source });
    } finally { active = false; }
  } catch (error) {
    self.postMessage({ kind: 'sceneSource.error', id, error: {
      errorCode: typeof error.errorCode === 'string' && /^[a-z][a-z0-9_]{0,127}$/.test(error.errorCode) ? error.errorCode : 'studio_core_unavailable',
      message: typeof error.message === 'string' ? error.message.slice(0, 1024) : 'The Rust scene source task failed.',
    } });
  }
});
