// Opt-in Node host adapter. Neither the editor nor the property visit imports it.
import { captureLeseCard, captureLeseReply } from '../../engine/leselang-model-port.mjs';
import { parseJsonSource } from '../../engine/json-source.mjs';

const endpoint = 'https://api.openai.com/v1/responses';
const maximumBytes = 256 * 1024;
const invalid = () => new Error('No complete OpenAI text response.');

async function readResponse(response, signal) {
  if (response.redirected || !/^application\/json(?:;|$)/i.test(response.headers.get('content-type'))
    || Number(response.headers.get('content-length')) > maximumBytes) {
    await response.body?.cancel();
    throw invalid();
  }
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, text = '';
  for await (const chunk of response.body) {
    signal.throwIfAborted();
    bytes += chunk.byteLength;
    if (bytes > maximumBytes) throw invalid();
    text += decoder.decode(chunk, { stream: true });
  }
  signal.throwIfAborted();
  const parsed = parseJsonSource(text + decoder.decode());
  if (!parsed.ok) throw invalid();
  return parsed.value;
}

function decodeReply(data, model, maxOutputTokens, maxOutputBytes) {
  // A model alias may be returned as a dated snapshot. Trust counts only for
  // this response and this model, even if the answer itself is unusable.
  const name = data?.model;
  if (data?.object !== 'response' || name !== model && !(typeof name === 'string' && name.startsWith(model + '-')
    && /^\d{4}-\d{2}-\d{2}$/.test(name.slice(model.length + 1)))) return { finish: 'invalid' };
  const inputTokens = data.usage?.input_tokens, outputTokens = data.usage?.output_tokens;
  const counted = Number.isSafeInteger(inputTokens) && inputTokens >= 0
    && Number.isSafeInteger(outputTokens) && outputTokens >= 0 && outputTokens <= maxOutputTokens;
  const counts = counted ? { usage: { inputTokens, outputTokens } } : {};
  const unusable = { finish: 'invalid', ...counts };
  if (data.error != null || data.store === true || data.service_tier != null && data.service_tier !== 'default') return unusable;
  if (data.status === 'incomplete') return { finish: 'incomplete', ...counts };
  if (data.status !== 'completed' || data.incomplete_details != null || !Array.isArray(data.output)) return unusable;
  // A reasoning item can precede the answer. Never expose its contents or
  // concatenate a tool call, refusal, commentary or second answer into Lese.
  const message = data.output.at(-1);
  if (!data.output.slice(0, -1).every(row => row?.type === 'reasoning' && (row.status == null || row.status === 'completed'))
    || message?.type !== 'message' || message.role !== 'assistant' || message.status !== 'completed'
    || message.phase != null && message.phase !== 'final_answer' || !Array.isArray(message.content)
    || message.content.length !== 1) return unusable;
  const [part] = message.content;
  if (part?.type === 'refusal') return { finish: 'refused', ...counts };
  if (!counted || part?.type !== 'output_text') return unusable;
  try { return captureLeseReply({ text: part.text, finish: 'complete', ...counts }, maxOutputBytes); }
  catch { return unusable; }
}

export function createOpenAIResponsesDriver({ model, readApiKey, maxOutputTokens = 1536, fetchImpl = globalThis.fetch }) {
  if (typeof model !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/.test(model)
    || typeof readApiKey !== 'function' || typeof fetchImpl !== 'function'
    || !Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 16 || maxOutputTokens > 8192) {
    throw TypeError('Invalid OpenAI host settings.');
  }
  return async function requestModel(input, { signal, onProgress = () => {} }) {
    const card = captureLeseCard(input);
    signal.throwIfAborted();
    try {
      onProgress('connecting');
      signal.throwIfAborted();
      let key;
      try { key = await readApiKey({ signal }); }
      catch { signal.throwIfAborted(); return { finish: 'denied' }; }
      signal.throwIfAborted();
      if (typeof key !== 'string' || !key || key.length > 1024 || /[^\x21-\x7e]/.test(key)) return { finish: 'denied' };
      onProgress('requesting');
      signal.throwIfAborted();
      const response = await fetchImpl(endpoint, {
        method: 'POST', signal, redirect: 'error', credentials: 'omit',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({ model, input: card.messages, store: false, stream: false, service_tier: 'default',
          reasoning: { effort: 'low' }, max_output_tokens: maxOutputTokens }),
      });
      onProgress('receiving');
      signal.throwIfAborted();
      if (response.status !== 200) {
        await response.body?.cancel();
        signal.throwIfAborted();
        if ([401, 403].includes(response.status)) return { finish: 'denied' };
        if (response.status === 429) return { finish: 'limited' };
        throw invalid();
      }
      try {
        const data = await readResponse(response, signal);
        return decodeReply(data, model, maxOutputTokens, card.maxOutputBytes);
      } catch {
        signal.throwIfAborted();
        return { finish: 'invalid' };
      }
    } catch {
      // HTTP errors and credential callbacks can include private text.
      signal.throwIfAborted();
      throw invalid();
    }
  };
}
