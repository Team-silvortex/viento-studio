// Strict inbound boundary for a private host. Regenerate the complete Studio
// card from its scalar parts. Nothing here can look up a target or mint a grant.
import { assistantCard, assistantInput, DRAFT_LIMITS } from './leselang-assistant-input.mjs';
import { discussionInstructions } from './leselang-assistant.mjs';
import { workloadInstructions, localWorkloadInstructions, workloadInput } from './leselang-workload.mjs';
import { propertyInstructions } from './leselang-property-harness.mjs';
import { captureLeseCard } from './leselang-model-port.mjs';
import { captureLeselangRecord, leselangText, leselangError } from './leselang-values.mjs';
import { canonicalJson } from './canonical-json.mjs';

const reject = () => { throw leselangError('leselang_model_card_invalid', 'Invalid Studio assistant card.', 422); };
const kinds = ['string', 'number', 'boolean'];

function readCorrection(rows) {
  const source = leselangText(rows[2].content, DRAFT_LIMITS.sourceBytes, { nonempty: true });
  const { compileError } = captureLeselangRecord(JSON.parse(rows[3].content), ['compileError']);
  const { code, start, end, unit } = captureLeselangRecord(compileError, ['code'], ['start', 'end', 'unit']);
  if (typeof code !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/.test(code)) reject();
  const located = unit === 'utf8' && Number.isInteger(start) && Number.isInteger(end) && start >= 0
    && end >= start && end <= new TextEncoder().encode(source).length;
  if (!located && Object.keys(compileError).length !== 1) reject();
  return { source, issue: located ? { code, start, end, unit } : { code } };
}

export function captureStudioAssistantCard(raw) {
  try {
    const card = captureLeseCard(raw);
    const { messages: rows } = card;
    if (![2, 3, 4].includes(rows.length)) reject();
    const instructions = rows[0].content;
    const workload = instructions === workloadInstructions || instructions === localWorkloadInstructions;
    const { goal, quote, fields } = workload
      ? captureLeselangRecord(JSON.parse(rows[1].content), ['goal', 'fields'])
      : captureLeselangRecord(JSON.parse(rows[1].content), ['goal'], ['quote']);
    const input = workload ? workloadInput(goal, fields) : assistantInput(goal, quote);
    let observation;
    if (instructions === discussionInstructions || workload) {
      if (rows.length === 3) reject();
    } else {
      const matches = (kind, read) => instructions === propertyInstructions(kind, quote !== undefined, read);
      const kind = kinds.find(key => matches(key, false) || matches(key, true));
      if (!kind) reject();
      if (rows.length === 3) {
        const { savedField } = captureLeselangRecord(JSON.parse(rows[2].content), ['savedField']);
        if (!matches(kind, false) || savedField?.kind !== kind) reject();
        observation = { kind, value: leselangText(savedField.value, DRAFT_LIMITS.valueBytes) };
      }
    }
    const correction = rows.length === 4 ? readCorrection(rows) : undefined;
    const rebuilt = assistantCard(instructions, input, { observation, correction });
    if (canonicalJson(card) !== canonicalJson(rebuilt)) reject();
    return rebuilt;
  } catch { reject(); }
}
