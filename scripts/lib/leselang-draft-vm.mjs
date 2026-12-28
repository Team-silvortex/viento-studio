// This host has no World, file, editor or publisher. It can seal one intent.
// A successful program must return this visit's receipt as its final result.
import { randomUUID } from 'node:crypto';
import { createOperationRegistry } from '../vendor/leselang/operations/index.js';
import { LESELANG_PROFILE, leselangError } from '../../engine/leselang-control.mjs';
import { checkSignal, freeze } from './leselang-execution.mjs';

const rejected = () => leselangError('leselang_draft_unverified', 'The draft did not return one verified receipt.', 422);

export async function runLeseDraft({ runtime, timeoutMs, operations, decide, source, allowed, inputs = {} }, { signal, adopt }) {
  let intent, proof, attempted = false;
  const granted = () => !signal.aborted && allowed() === true;
  const registry = createOperationRegistry(operations.map(schema => ({
    ...schema,
    handle(args, context) {
      if (attempted) throw rejected();
      attempted = true;
      const value = decide(schema.name, args);
      return context.commit(() => {
        if (!granted() || context.signal.aborted || !value) throw rejected();
        intent = value;
        proof = randomUUID();
        return proof;
      });
    },
  })));
  const plan = freeze({ summary: 'Check one isolated Studio draft', source, arguments: inputs, inputMode: 'named_strings' });
  const grants = [...new Set(operations.map(schema => schema.capability))];
  const matches = report => Boolean(intent && proof && report?.profile === LESELANG_PROFILE && report.effects === 1
    && report.result?.type === 'string' && report.result.value === proof);
  const host = await runtime.createHost({ profile: LESELANG_PROFILE, registry, signal, timeoutMs,
    grants: () => granted() ? grants : [],
    observe: () => ({ sealed: Boolean(intent) }),
    verify: ({ report, before, after, signal: verifying }) => !verifying.aborted && granted()
      && before.sealed === false && after.sealed === true && matches(report),
  });
  if (!host || !['execute', 'verify', 'close'].every(key => typeof host[key] === 'function')) {
    if (typeof host?.close === 'function') host.close();
    throw leselangError('leselang_runtime_invalid', 'Invalid Lese draft host.', 422);
  }
  adopt(host);
  checkSignal(signal);
  try {
    const raw = await host.execute(plan, signal);
    checkSignal(signal);
    if (await host.verify(raw, plan, signal) !== true || !granted() || !matches(JSON.parse(raw))) throw rejected();
    return intent;
  } catch (error) {
    checkSignal(signal);
    // Only trusted compiler diagnostics before any dispatch qualify for repair.
    if (!attempted && error?.errorCode === 'leselang_execution_failed'
      && error.payload?.diagnostics?.[0]?.phase === 'compile') {
      throw leselangError('leselang_execution_failed', 'Lese compilation failed.', 422,
        { dispatched: false, diagnostics: [error.payload.diagnostics[0]] });
    }
    throw rejected();
  }
}
