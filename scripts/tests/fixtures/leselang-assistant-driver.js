// Synthetic browser host only. This file is never imported by a shipped editor.
import { initApp } from '/web/modules/app-runtime.js';

export const visits = [];
let resolve;
export function finishLate() { resolve(); }

async function requestModel(card, { signal, onProgress }) {
  const { messages } = card, { goal } = JSON.parse(messages[1].content);
  const turn = { card, aborted: false };
  visits.push(turn);
  signal.addEventListener('abort', () => { turn.aborted = true; }, { once: true });
  onProgress('receiving');
  const finish = text => ({ finish: 'complete', text: 'fn main() = ' + text,
    usage: { inputTokens: 88, outputTokens: 24 } });
  if (goal === 'Wait') {
    await new Promise(done => { resolve = done; });
    return finish('studio.assistant.reply(text: "Late result")');
  }
  if (goal === 'Refuse') return { finish: 'refused', usage: { inputTokens: 17, outputTokens: 6 } };
  if (messages[0].content.includes('studio.assistant.reply')) {
    if (goal === 'Repair' && messages.length === 2) return finish('studio.assistant.reply(text: 7)');
    if (goal === 'Long') return finish('studio.assistant.reply(text: "' + '海'.repeat(1200) + '")');
    return finish('studio.assistant.reply(text: "渡船离岸时，两盏灯依然亮着。")');
  }
  if (goal === 'Ask') return finish('studio.draft.ask(note: "想增加多少？")');
  if (goal === 'Read' && messages.length === 2) return finish('studio.draft.observe()');
  return finish('studio.draft.replace(value: "125")');
}
initApp({ modelLabel: 'Local test · Ferry', requestModel });
