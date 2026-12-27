import { PLAYTEST } from '../../engine/project-playtest.mjs';
import { createProjectPlaytestReader } from '../../engine/project-playtest-reader.mjs';
import { buildError, buildHash } from './node-build-files.mjs';
import { executionPhaseDiagnostics } from './node-execution-backends.mjs';

// The generic runner owns the frozen build, the temporary directory, import
// and session commit. This scope owns only a session overlay and its process.
export async function stageProjectPlaytest({ adapter, generated, bytes, record, signal }) {
  const overlay = await adapter.preparePlaytest({ files: generated.files,
    sessionId: record.sessionId, assemblyId: record.target.objectId });
  signal?.throwIfAborted();
  const invalid = () => { throw buildError('runtime_playtest_overlay_invalid', 'Invalid playtest session files.'); };
  if (!(overlay instanceof Map) || !overlay.size || overlay.size > 32) invalid();
  const files = [];
  for (const [file, content] of overlay) {
    if (typeof file !== 'string' || !/^[a-z][a-z0-9-]{0,63}\.(gd|json)$/.test(file)
      || bytes.has(file) && !generated.files.has(file) || !Buffer.isBuffer(content) || !content.length || content.length > 65536) invalid();
    files.push({ path: file, previous: bytes.has(file) ? buildHash(bytes.get(file)) : null, sha256: buildHash(content) });
  }
  for (const [file, content] of overlay) bytes.set(file, Buffer.from(content));
  record.playtestOverlay = { schemaVersion: PLAYTEST.protocol, files };
}

export async function runPlaytestWindow({ adapter, plan, record, publish, directory, tool, timeoutMs, signal, start }) {
  const controller = new AbortController();
  const combined = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  const issue = (code, message) => ({ severity: 'error', code, message,
    objectId: plan.assembly.objectId, sourcePath: plan.assembly.sourcePath, propertyPath: '' });
  let timer, stopped, accepting = true;
  function stop(reason) {
    if (combined.aborted) return;
    stopped = reason;
    controller.abort();
  }
  function heartbeat() {
    clearTimeout(timer);
    timer = setTimeout(() => stop('stalled'), PLAYTEST.stallMs);
  }
  const reader = createProjectPlaytestReader(plan, { sessionId: record.sessionId, onSample(snapshot) {
    if (!accepting || combined.aborted) return;
    heartbeat();
    record.playtest = snapshot;
    publish({ playtest: snapshot, phase: 'running' });
  } });
  record.status = 'running';
  record.playtest = reader.playtest;
  try {
    await start();
    combined.throwIfAborted();
    publish({ playtest: reader.playtest, phase: 'starting' });
    heartbeat();
    const outcome = await adapter.executePhase({ phase: 'run', targetKind: 'project', mode: 'windowPreview', smoke: false,
      directory, tool, timeoutMs, signal: combined, onOutput(output) {
        if (!accepting || combined.aborted) return;
        publish({ output });
        if (output.stream === 'stdout' && !combined.aborted) {
          reader.push(output.text);
          if (reader.diagnostics[0]?.code === 'runtime_playtest_invalid') stop('invalid');
        }
      } });
    const result = stopped ? { ...outcome, status: stopped === 'stalled' ? 'timeout' : 'failed' } : outcome;
    if (stopped === 'stalled') record.diagnostics.push(issue('runtime_playtest_stalled', 'No playtest heartbeat for 20 seconds.'));
    record.phases.push({ phase: 'run', ...result });
    reader.finish({ interrupted: combined.aborted || result.status !== 'succeeded' });
    record.diagnostics.push(...reader.diagnostics, ...executionPhaseDiagnostics(adapter, result, plan));
  } finally {
    accepting = false;
    clearTimeout(timer);
    reader.finish({ interrupted: true });
    record.playtest = reader.playtest;
    record.lifecycle = reader.lifecycle;
  }
}

export function finalizePlaytest(record, signal) {
  if (signal?.aborted && record.status !== 'cancelled') {
    record.status = 'cancelled';
    record.diagnostics.push({ severity: 'error', code: 'runtime_cancelled', message: 'Playtest cancelled.',
      objectId: record.target.objectId, sourcePath: '', propertyPath: '' });
  }
  if (record.playtest && record.status !== 'succeeded') {
    record.playtest.phase = 'incomplete';
    record.lifecycle.completed = false;
  }
}
