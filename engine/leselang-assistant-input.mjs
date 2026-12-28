import { captureLeselangRecord, leselangText } from './leselang-values.mjs';

export const DRAFT_LIMITS = Object.freeze({ sourceBytes: 8192, goalBytes: 2048, valueBytes: 4096, noteBytes: 1024 });

// Quotes are explicitly selected plain text. Never serialize a transcript,
// source program, permission, saved-value receipt or local object identity.
export function assistantInput(goal, quote) {
  const input = { goal: leselangText(goal, DRAFT_LIMITS.goalBytes, { nonempty: true }) };
  if (quote !== undefined) {
    const data = captureLeselangRecord(quote, ['goal', 'text']);
    input.quote = { goal: leselangText(data.goal, DRAFT_LIMITS.goalBytes, { nonempty: true }),
      text: leselangText(data.text, DRAFT_LIMITS.valueBytes) };
  }
  return JSON.stringify(input);
}

const message = (role, content) => Object.freeze({ role, content });
export function assistantCard(instructions, input, { observation, correction } = {}) {
  const messages = [message('system', instructions), message('user', input)];
  // A repair receives the failed program and compiler position only. Do not
  // send the saved field twice when the second turn failed to compile.
  if (observation && !correction) messages.push(message('user', JSON.stringify({ savedField: observation })));
  if (correction) messages.push(message('assistant', correction.source),
    message('user', JSON.stringify({ compileError: correction.issue })));
  return Object.freeze({ output: 'lese', messages: Object.freeze(messages), maxOutputBytes: DRAFT_LIMITS.sourceBytes });
}
