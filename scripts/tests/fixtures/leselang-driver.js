// Browser-only smoke fixture. The real entry point never imports this file.
import { initApp } from '/web/modules/app-runtime.js';
import { collectLeseReply } from '/engine/leselang-model-port.mjs';

export const trace = [];
let release;
export function releaseReply() { release(); }

async function requestModel(card, { signal, onProgress }) {
  const { messages, maxOutputBytes } = card;
  const { goal } = JSON.parse(messages[1].content);
  const entry = { card, aborted: false };
  trace.push(entry);
  onProgress('connecting');
  signal.addEventListener('abort', () => { entry.aborted = true; }, { once: true });
  const source = 'fn main() = studio.draft.replace(value: " 159 ")';
  const stream = (program, finished) => collectLeseReply([
    { delta: program.slice(0, 12) }, { delta: program.slice(12) }, ...(finished ?
      [{ finish: 'complete', usage: { inputTokens: 17, outputTokens: 12 } }] : []),
  ], { maxOutputBytes, signal });
  if (goal === 'Wait') {
    onProgress('receiving');
    // The adapter deliberately ignores cancellation and eventually completes.
    await new Promise(resolve => { release = resolve; });
    onProgress('receiving');
    return { finish: 'complete', text: source };
  }
  if (goal === 'Incomplete') return stream(source, false);
  if (goal === 'Truncated') return { finish: 'incomplete', usage: { inputTokens: 92, outputTokens: 16 } };
  if (goal === 'Set 159') return stream(source, true);
  if (goal !== 'Add 25') throw Error('Unexpected test goal');
  onProgress('receiving');
  const response = JSON.parse(messages.at(-1).content);
  if (response.compileError?.code === 'argument_type_mismatch') return stream(source, true);
  if (response.savedField?.value === '134') return stream('fn main() = studio.draft.replace(value: 159)', true);
  return stream('fn main() = studio.draft.observe()', true);
}

initApp({ requestModel, modelLabel: 'Studio · Offline fixture' });
