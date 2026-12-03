// Explicit test-only async port. Production always uses the worker singleton.
import { dispatchStudioCoreSource, STUDIO_CORE_PROTOCOL_VERSION } from '../../../engine/studio-core.mjs';
export function inProcessSceneSourceTasks({ before = async () => {} } = {}) {
  const calls = [];
  const run = async (operation, content, changes, { signal } = {}) => {
    const call = { operation, content, changes, signal }; calls.push(call);
    const check = () => { if (signal?.aborted) throw Object.assign(new Error('Test source task cancelled'), { name: 'AbortError', errorCode: 'scene_source_layout_cancelled' }); };
    check(); await before(call); check();
    return dispatchStudioCoreSource({ protocolVersion: STUDIO_CORE_PROTOCOL_VERSION, operation: 'sceneSource.' + operation, content, ...(operation === 'patch' ? { changes } : {}) });
  };
  return { calls, inspect: (content, options) => run('inspect', content, undefined, options), patch: (content, changes, options) => run('patch', content, changes, options) };
}
