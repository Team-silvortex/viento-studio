import { Worker } from 'node:worker_threads';
import { isAbsolute } from 'node:path';
import { scriptLanguages } from '../../engine/source-declarations.mjs';
import { sourceError } from '../../engine/source-limits.mjs';

export function typescriptLanguage(library) {
  if (!library || !isAbsolute(library)) return null;
  return {
    id: 'typescript', languages: scriptLanguages,
    actions: ['symbols', 'definition', 'diagnostics', 'format'], related: ['definition', 'diagnostics'],
    async analyze({ document, action, documents, offset, signal }) {
      signal.throwIfAborted();
      const result = Promise.withResolvers();
      const worker = new Worker(new URL('./typescript-worker.mjs', import.meta.url), {
        workerData: { library, index: document.index, action, documents, offset },
        env: {}, execArgv: [], resourceLimits: { maxOldGenerationSizeMb: 320, maxYoungGenerationSizeMb: 32 },
      });
      const abort = () => result.reject(signal.reason);
      const fail = () => result.reject(sourceError('workspace_language_failed'));
      worker.once('message', data => data?.unavailable ? result.reject(sourceError('workspace_language_unavailable')) : result.resolve(data));
      worker.once('error', fail);
      worker.once('exit', fail);
      signal.addEventListener('abort', abort, { once: true });
      try { return await result.promise; }
      finally {
        signal.removeEventListener('abort', abort);
        await worker.terminate();
      }
    },
  };
}
