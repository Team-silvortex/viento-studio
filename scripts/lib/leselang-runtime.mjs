// Trusted execution adapters own tool selection. Public requests can supply a
// program and arguments, never a runtime, executable or fallback policy.
import path from 'node:path';
import { Buffer } from 'node:buffer';
import { createNodeOperationHost, NodeOperationCompileError, NodeOperationCompileReasonError } from '../vendor/leselang/node/index.js';
import { getLeselangTool, LESELANG_PROTOCOL_VERSION, LESELANG_SOURCE_REVISION, LESELANG_VERSION } from './leselang-tool.mjs';
import { LESELANG_PROFILE, captureLeselangRecord, leselangError } from '../../engine/leselang-control.mjs';

const invalid = () => leselangError('leselang_runtime_invalid', 'The trusted Leselang execution runtime is invalid.', 422);
const unavailable = () => leselangError('leselang_worker_unavailable', 'A verified Leselang worker v4 is required.', 422);
const reasons = new Set(['invalid_executable', 'not_executable', 'not_installed', 'tool_unavailable', 'invalid_worker']);
const cancelled = signal => { if (signal?.aborted) throw leselangError('leselang_cancelled', 'Leselang execution was cancelled.', 409); };
const validTool = tool => tool?.available === true && tool.protocolVersion === LESELANG_PROTOCOL_VERSION
  && typeof tool.executable === 'string' && path.isAbsolute(tool.executable) && !tool.executable.includes('\0');

// Return a detached public description. Extra fields (including native paths),
// accessors and a different execution profile fail closed. Protocol metadata
// belongs to a carrier; native worker v4 is not the domain control protocol.
export function captureLeselangRuntimeDescription(value) {
  let data;
  try { data = captureLeselangRecord(value, ['id', 'profile', 'available'], ['protocolVersion', 'sdkVersion', 'reason']); }
  catch { throw invalid(); }
  if (typeof data.id !== 'string' || !/^[a-z][a-z0-9.-]{0,63}$/.test(data.id)
    || data.profile !== LESELANG_PROFILE || typeof data.available !== 'boolean'
    || Object.hasOwn(data, 'protocolVersion') && (!Number.isSafeInteger(data.protocolVersion) || data.protocolVersion <= 0)
    || Object.hasOwn(data, 'sdkVersion') && (typeof data.sdkVersion !== 'string' || !/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(data.sdkVersion))
    || Object.hasOwn(data, 'reason') && (typeof data.reason !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/.test(data.reason))) throw invalid();
  return Object.freeze({ id: data.id, profile: data.profile, available: data.available,
    ...(Object.hasOwn(data, 'protocolVersion') ? { protocolVersion: data.protocolVersion } : {}),
    ...(Object.hasOwn(data, 'sdkVersion') ? { sdkVersion: data.sdkVersion } : {}),
    ...(Object.hasOwn(data, 'reason') ? { reason: data.reason } : {}) });
}

// SDK diagnostics refer to half-open UTF-8 byte spans. Return the original
// span to automation and a UTF-16 selection for editors on the identical source.
function compilerFailure(error, source) {
  if (error instanceof NodeOperationCompileReasonError) return error.diagnostic;
  if (!(error instanceof NodeOperationCompileError)) throw error;
  const { span } = error.diagnostic;
  const bytes = Buffer.from(source);
  const before = bytes.toString('utf8', 0, span.start);
  const start = before.length;
  const end = start + bytes.toString('utf8', span.start, span.end).length;
  return { ...error.diagnostic, utf16: { start, end } };
}

function nativeHost(options) {
  const host = createNodeOperationHost(options);
  if (!options.compileDiagnostics) return host;
  return {
    ...host,
    async execute(plan, signal) {
      try { return await host.execute(plan, signal); }
      catch (error) {
        cancelled(signal);
        const detail = compilerFailure(error, plan.source);
        throw leselangError('leselang_execution_failed', 'Lese compilation failed.', 422, { diagnostics: [detail] });
      }
    },
  };
}

export function createNodeLeselangRuntime({ resolveTool = getLeselangTool, createHost = nativeHost } = {}) {
  if (typeof resolveTool !== 'function' || typeof createHost !== 'function') throw new TypeError('Leselang native runtime requires trusted tool and host ports.');
  return Object.freeze({
    // Presence discovery never starts a worker, downloads dependencies or
    // exposes executable paths. Run admission resolves and checks again.
    async describe({ signal } = {}) {
      cancelled(signal);
      const tool = await resolveTool({ signal }); cancelled(signal);
      const available = validTool(tool);
      return captureLeselangRuntimeDescription({ id: 'native-worker', profile: LESELANG_PROFILE,
        // Describes the SDK shipped by this adapter, even with a custom executable.
        sdkVersion: LESELANG_VERSION, protocolVersion: LESELANG_PROTOCOL_VERSION, available,
        ...(!available ? { reason: reasons.has(tool?.reason) ? tool.reason : 'invalid_worker' } : {}) });
    },
    async createHost({ signal, ...options } = {}) {
      cancelled(signal);
      if (options.profile !== LESELANG_PROFILE) throw invalid();
      const tool = await resolveTool({ signal }); cancelled(signal);
      if (!validTool(tool)) throw unavailable();
      // Protocol 4 predates compile diagnostics. An explicit executable has
      // unknown capabilities and keeps its original single-dispatch request.
      return createHost({ ...options, executable: tool.executable,
        compileDiagnostics: tool.sourceRevision === LESELANG_SOURCE_REVISION ? 'v2' : undefined });
    },
  });
}
