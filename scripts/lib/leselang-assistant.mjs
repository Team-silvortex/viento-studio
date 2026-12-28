import { ASSISTANT_SCOPE, ASSISTANT_OPERATIONS, captureAssistantCommand, captureAssistantReply } from '../../engine/leselang-assistant.mjs';
import { WORKLOAD_SCOPE, captureWorkloadCommand, workloadOperations, captureWorkloadReply } from '../../engine/leselang-workload-inspection.mjs';
import { leselangError } from '../../engine/leselang-values.mjs';
import { runLeseDraft } from './leselang-draft-vm.mjs';
import { captureLeselangRuntimeDescription } from './leselang-runtime.mjs';
import { checkSignal } from './leselang-execution.mjs';

// This host never receives a saved World reader, a proposal ledger, a
// provider or a publisher. An operation can only seal one response.
export function createAssistantInspector(ports) {
  return (raw, session) => inspect(ports, session, captureAssistantCommand(raw), ASSISTANT_SCOPE,
    ASSISTANT_OPERATIONS, captureAssistantReply, 'leselang_reply_forbidden');
}

export function createWorkloadInspector(ports) {
  return (raw, session) => {
    const command = captureWorkloadCommand(raw);
    return inspect(ports, session, command, WORKLOAD_SCOPE, workloadOperations(command.kinds, command.localInputs),
      (name, args) => captureWorkloadReply(command.kinds, name, args, command.localInputs), 'leselang_workload_forbidden');
  };
}

async function inspect({ runtime, timeoutMs, allowed: granted, canBindInputs }, session, command, scope, operations, decide, code) {
  const { step, source, localInputs, arguments: inputs } = command;
  const allowed = () => granted() === true && (!localInputs || canBindInputs?.() === true);
  const mode = localInputs ? { localInputs: true } : {};
  const check = () => {
    checkSignal(session.signal);
    if (allowed() !== true) throw leselangError(code, 'This visit is unavailable.', 403);
  };
  check();
  const execution = captureLeselangRuntimeDescription(await runtime.describe({ signal: session.signal }));
  check();
  if (!execution.available) throw leselangError('leselang_worker_unavailable', 'The Lese worker is unavailable.', 422);
  if (step === 'inspect') return { scope, status: 'ready', operations, ...mode };
  const reply = await runLeseDraft({ runtime, timeoutMs, allowed, source,
    operations, decide, inputs }, session);
  check();
  return { scope, status: 'verified', ...mode, ...reply };
}
