// Provider-specific protocols, connections and secrets stay in the injected
// adapter. A stream is never an executable program until it ends cleanly.
import { captureLeselangRecord, leselangError, leselangText } from './leselang-values.mjs';

const invalid = () => leselangError('leselang_model_reply_invalid', 'A complete Lese reply is required.', 422);
const stopped = () => leselangError('leselang_cancelled', 'The Lese request was cancelled.', 409);

export function assistantModelLabel(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 120
    || /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(value)) throw TypeError('Invalid model label.');
  return value.trim();
}

const fitsOutput = n => Number.isSafeInteger(n) && n > 0 && n <= 32768;
const utf8 = new TextEncoder();

// Snapshot only neutral message data. A new visit cannot accidentally pass
// its target, callback, SDK options or transport settings to a driver.
export function captureLeseCard(raw) {
  try {
    const { output, messages, maxOutputBytes } = captureLeselangRecord(raw, ['output', 'messages', 'maxOutputBytes']);
    if (output !== 'lese' || !fitsOutput(maxOutputBytes) || !Array.isArray(messages) || !messages.length
      || messages.length > 8 || Reflect.ownKeys(messages).length !== messages.length + 1) throw invalid();
    let remaining = 65536;
    const rows = [];
    for (let i = 0; i < messages.length; i++) {
      const row = Object.getOwnPropertyDescriptor(messages, i);
      if (!row?.enumerable || !Object.hasOwn(row, 'value')) throw invalid();
      const message = captureLeselangRecord(row.value, ['role', 'content']);
      if (!['system', 'user', 'assistant'].includes(message.role)) throw invalid();
      leselangText(message.content, remaining, { nonempty: true });
      remaining -= utf8.encode(message.content).length;
      rows.push(Object.freeze(message));
    }
    return Object.freeze({ output, messages: Object.freeze(rows), maxOutputBytes });
  } catch { throw leselangError('leselang_model_card_invalid', 'Invalid Lese model request.', 422); }
}

function captureUsage(raw) {
  const usage = captureLeselangRecord(raw, ['inputTokens', 'outputTokens']);
  for (const count of Object.values(usage)) if (!Number.isSafeInteger(count) || count < 0) throw invalid();
  return Object.freeze(usage);
}

// An adapter can report a terminal stop without disclosing provider text.
// Only the exact no-text shape may carry usage on a rejected turn.
const stops = new Map([
  ['incomplete', 'leselang_model_incomplete'],
  ['refused', 'leselang_model_refused'],
  ['invalid', 'leselang_model_reply_invalid'],
  ['denied', 'leselang_model_denied'],
  ['limited', 'leselang_model_limited'],
]);

// A trusted bridge can carry terminal usage without serializing exceptions.
export function captureLeseOutcome(raw, maxOutputBytes) {
  try {
    const reply = captureLeselangRecord(raw, ['finish'], ['text', 'usage']);
    if (!fitsOutput(maxOutputBytes)) throw invalid();
    const counts = Object.hasOwn(reply, 'usage') ? { usage: captureUsage(reply.usage) } : {};
    if (reply.finish === 'complete') {
      const text = leselangText(reply.text, maxOutputBytes, { nonempty: true });
      return Object.freeze({ text, finish: 'complete', ...counts });
    }
    if (!stops.has(reply.finish) || Object.hasOwn(reply, 'text')) throw invalid();
    return Object.freeze({ finish: reply.finish, ...counts });
  } catch { throw invalid(); }
}

export function captureLeseReply(raw, maxOutputBytes) {
  const reply = captureLeseOutcome(raw, maxOutputBytes);
  if (reply.finish === 'complete') return reply;
  throw leselangError(stops.get(reply.finish), 'The model did not return an executable reply.', 422,
    reply.usage ? { usage: reply.usage } : {});
}

// Optional helper after decoding a provider's wire format. Wait for EOF too,
// so a second final message or a truncated tail cannot authorize a visit.
export async function collectLeseReply(events, { maxOutputBytes, signal }) {
  let text = '', reply;
  if (!fitsOutput(maxOutputBytes)) throw invalid();
  if (signal?.aborted) throw stopped();
  for await (const raw of events) {
    if (signal?.aborted) throw stopped();
    if (reply) throw invalid();
    try {
      const part = captureLeselangRecord(raw, [], ['delta', 'finish', 'usage']);
      if (Object.hasOwn(part, 'delta')) {
        if (Object.keys(part).length !== 1 || typeof part.delta !== 'string' || !part.delta
          || text.length + part.delta.length > maxOutputBytes) throw invalid();
        text += part.delta;
      } else reply = captureLeseReply({ text, ...part }, maxOutputBytes);
    } catch { throw invalid(); }
  }
  if (signal?.aborted) throw stopped();
  if (!reply) throw invalid();
  return reply;
}

// Bound even an adapter that ignores cancellation. Late events and results
// have no route back to the task. No retry or fallback lives at this boundary.
export async function requestLeseReply(request, input, { signal, timeoutMs, progress = () => {}, beforeRequest = () => {} }) {
  if (signal.aborted) throw stopped();
  const card = captureLeseCard(input);
  const controller = new AbortController();
  let active = true, timeout, cancel;
  const interrupted = new Promise((_, reject) => {
    cancel = () => { reject(stopped()); controller.abort(); };
    signal.addEventListener('abort', cancel, { once: true });
    timeout = setTimeout(() => {
      reject(leselangError('leselang_model_timeout', 'The model deadline elapsed.', 408));
      controller.abort();
    }, timeoutMs);
  });
  const onProgress = stage => {
    if (active && !controller.signal.aborted && ['connecting', 'requesting', 'receiving'].includes(stage)) progress(stage);
  };
  try {
    const result = Promise.resolve().then(async () => {
      if (controller.signal.aborted) throw stopped();
      beforeRequest();
      try { return await request(card, { signal: controller.signal, onProgress }); }
      catch { throw leselangError('leselang_model_unavailable', 'No completed model reply was received.', 502); }
    });
    const reply = await Promise.race([interrupted, result]);
    if (signal.aborted) throw stopped();
    return captureLeseReply(reply, card.maxOutputBytes);
  } finally {
    active = false;
    clearTimeout(timeout);
    signal.removeEventListener('abort', cancel);
  }
}
