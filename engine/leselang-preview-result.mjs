import { captureLeselangRecord, LESELANG_LIMITS, leselangError, leselangJson } from './leselang-control.mjs';
import { GODOT_PREVIEW_LIMITS } from './godot-project-preview.mjs';

const invalid = () => leselangError('leselang_task_invalid', 'Invalid preview result.', 422);
const encoder = new TextEncoder();
function record(value, fields, optional = []) {
  try { return captureLeselangRecord(value, fields, optional); }
  catch { throw invalid(); }
}

// A page contains at most one retained problem. An empty first page is
// useful too: an early failure can have an error code but no engine output.
export async function previewTaskResult(index, read, verifyTask) {
  const limit = GODOT_PREVIEW_LIMITS.diagnostics;
  if (typeof index !== 'bigint' || index < 0n || index >= BigInt(limit)) {
    throw leselangError('leselang_task_diagnostic_index', 'Invalid preview problem index.', 400);
  }
  const value = record(await read(Number(index)), ['task', 'version', 'errorCode', 'count', 'index', 'problem']);
  const { jobId, backendId, buildId, snapshotId, kind, status, phase } = verifyTask(value.task);
  const { count, version, errorCode } = value;
  if (kind !== 'godot-preview' || value.index !== Number(index)
    || version !== null && (typeof version !== 'string' || !/^4\.\d+[\w.+-]{0,120}$/.test(version))
    || errorCode !== null && (typeof errorCode !== 'string' || !/^godot_[a-z_]{1,72}$/.test(errorCode))
    || !Number.isSafeInteger(count) || count < 0 || count > limit || (value.index >= count) !== (value.problem === null)) throw invalid();
  const page = { jobId, backendId, buildId, snapshotId, kind, status, phase, version, errorCode, count,
    index: value.index, next: value.index + 1 < count ? value.index + 1 : null, problem: null, truncated: false };
  if (value.problem !== null) {
    const problem = record(value.problem, ['message'], ['sourcePath', 'line']);
    const { message, sourcePath, line } = problem;
    if (typeof message !== 'string' || !message || message.length > 2048) throw invalid();
    if (Object.hasOwn(problem, 'sourcePath') || Object.hasOwn(problem, 'line')) {
      if (typeof sourcePath !== 'string' || encoder.encode(sourcePath).length > GODOT_PREVIEW_LIMITS.pathBytes
        || /[\0-\x1f\\\x7f]/.test(sourcePath) || sourcePath.split('/').some(s => !s || s === '.' || s === '..')
        || !Number.isSafeInteger(line) || line < 1) throw invalid();
    }
    page.problem = problem;
    // Keep file and line intact. Shrink only the diagnostic text, on Unicode
    // character boundaries, including the JSON escaping cost.
    const fits = () => encoder.encode(JSON.stringify(page)).length <= LESELANG_LIMITS.scalarBytes;
    if (!fits()) {
      page.truncated = true;
      const chars = Array.from(message);
      let lo = 0, hi = chars.length;
      const prefix = length => ({ ...problem, message: chars.slice(0, length).join('') });
      while (lo + 1 < hi) {
        const mid = Math.floor((lo + hi) / 2);
        page.problem = prefix(mid);
        if (fits()) lo = mid;
        else hi = mid;
      }
      if (lo === 0) throw invalid();
      page.problem = prefix(lo);
    }
  }
  return leselangJson(page);
}
