import { t } from '../i18n/index.js';
import { ASSISTANT_HISTORY_LIMIT } from '../../engine/leselang-assistant-session.mjs';
import { setupComparisonPane, showPropertyChange, propertyWhitespace } from './world-property-comparison.js';
import { workloadReview } from './studio-assistant-workload.js';
import { suggestionFeedback } from './leselang-suggestion-feedback.js';

const node = (tag, className, text = '') => {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
};
function action(label, command, id) {
  const button = node('button', 'assistant-action', label);
  button.type = 'button'; button.dataset.action = command;
  if (id !== undefined) button.dataset.turn = String(id);
  return button;
}

export function starterPrompts(kind) {
  switch (kind) {
    case 'boolean': return [t('反转当前开关'), t('设为开启'), t('设为关闭')];
    case 'number': return [t('在原值上加 10'), t('将原值减半'), t('设为 0')];
    case 'string': return [t('保留原意，精简措辞'), t('让语气更自然'), t('把原文译成日语')];
    default: return [t('构思场景'), t('打磨对白'), t('寻找冲突')];
  }
}
export function starterText(kind, index) {
  if (kind) return starterPrompts(kind)[index];
  return [
    t('为雨后即将停运的渡口写三个不同的开场，每个只用一句话。'),
    t('给我两句克制的告别对白。让人物谈论天气，避开“再见”二字。'),
    t('两位主角有同一个目标，却必须分开行动。有哪些可信的理由？'),
  ][index];
}

function failure(code, kind) {
  if (code === 'leselang_workload_inputs') return t('本地参数每项最多 4096 字节，合计最多 16384 字节。请减少字段或关闭本地参数。');
  if (code === 'leselang_workload_source_changed') return t('无法确认原文件仍是同一版本。草稿已保留，请核对文件后再试。');
  if (code === 'leselang_workload_forbidden') return t('当前模板填写不可用，请重新选择字段。');
  if (code === 'leselang_workload_structure') return t('建议会改变字段结构，未采用。请检查字段类型和格式。');
  if (code === 'leselang_workload_selection') return t('请选择可填写的普通字段。');
  if (code === 'leselang_handoff_stale') return t('草稿已变化，请重新选择字段。');
  if (code === 'leselang_assistant_handoff') return t('未能确认交接结果。请核对字段草稿，这条建议不会重复采用。');
  if (code === 'leselang_reply_forbidden') return t('当前未获准讨论，请检查宿主权限。');
  if (code === 'leselang_busy') return t('Lese 正在处理另一次操作，请稍后再试。');
  if (code === 'leselang_execution_failed') return t('Lese 编译未通过。请检查回复中的函数名和引号。');
  if (code === 'leselang_draft_unverified') return t('未能验证这条回复，请检查后再试。');
  return suggestionFeedback({ errorCode: code }, kind);
}

function progress(turn, state, manual) {
  if (state.accepting) return turn.values ? t('正在核对模板和草稿…') : t('正在核对已保存的字段…');
  if (state.card) return t('等待你粘贴本轮的 Lese 回复。');
  if (turn.phase === 'checking') return t('正在验证 Lese 回复…');
  if (turn.phase === 'observed') return t('已读取当前字段，正在准备下一轮…');
  if (turn.phase === 'correcting') return t('正在请求一次编译修正…');
  if (turn.phase === 'requesting' && !manual) return t('第 {0} 轮，正在等待模型回复…', turn.round);
  return t('正在准备能力卡…');
}

function comparison(field, turn, current) {
  const group = node('div', 'assistant-diff');
  const panes = [t('已保存的值'), current ? t('建议值（未采用）') : t('历史建议')].map(label => {
    const col = node('div', ''), panel = node('pre', '');
    setupComparisonPane(panel, label);
    col.append(node('span', 'assistant-caption', label), panel, node('small', 'world-property-space'));
    group.append(col);
    return panel;
  });
  showPropertyChange(panes[0], panes[1], field.original, turn.text);
  return group;
}

function exchange(turn, state, field, manual) {
  const row = node('article', 'assistant-exchange'), answer = node('div', 'assistant-answer');
  row.dataset.turn = String(turn.id); row.dataset.phase = turn.phase;
  const author = node('div', 'assistant-prompt');
  const context = [turn.localInputs && t('仅本机使用所选原值'), turn.quoted && t('已附问答'), turn.allowObservation && t('已允许读取一次'),
    turn.allowRepair && t('已允许修正一次')].filter(Boolean);
  if (context.length) author.append(node('span', 'assistant-caption', context.join(' · ')));
  author.append(node('div', 'assistant-text', turn.goal));
  author.setAttribute('aria-label', t('你的消息'));
  row.append(author, answer);
  const pending = state.busy && state.turns.at(-1).id === turn.id;
  const review = state.reviewId === turn.id;
  if (Object.hasOwn(turn, 'modelKey')) manual = !turn.modelKey;
  const heading = turn.modelLabel || (manual ? t('本地验证') : t('AI 助手'));
  const title = node('strong', 'assistant-byline', heading);
  answer.append(title);
  const actions = node('div', 'assistant-actions');
  if (pending) answer.append(node('p', 'assistant-progress', progress(turn, state, manual)));
  else if (turn.phase === 'cancelled') answer.append(node('p', '', manual || !turn.sent
    ? t('本轮已取消。') : t('已停止接收回复。已发出的请求仍可能计费。')));
  else if (turn.phase === 'failed') answer.append(node('p', 'assistant-issue', failure(turn.code, field?.kind)));
  else {
    if (turn.phase === 'review') {
      answer.append(turn.values ? workloadReview(field, turn.values, review) : comparison(field, turn, review));
      if (review && !turn.values) {
        const take = action(t('采用到草稿'), 'take', turn.id);
        take.id = 'studioAssistantTake';
        actions.append(take);
        answer.append(node('small', 'assistant-caption', t('采用后仍需预览并应用。发起新一轮会让这条建议失效。')));
      } else if (turn.values && turn.values.every((value, i) => value === field.original[i])) {
        answer.append(node('small', 'assistant-caption', t('与当前草稿一致')));
      } else if (field.original === turn.text) answer.append(node('small', 'assistant-caption', t('与已保存值一致')));
    } else {
      if (turn.phase === 'ask') title.textContent = t('需要补充信息');
      if (turn.phase === 'unsupported') title.textContent = t('超出本次范围');
      answer.append(node('div', 'assistant-text', turn.text));
      actions.append(action(t('复制回复'), 'copy', turn.id));
    }
    if (!turn.values) actions.append(action(t('引用这轮'), 'quote', turn.id));
  }
  if (!pending && (turn.pasted || turn.source)) {
    const source = node('details', 'assistant-trace');
    source.append(node('summary', '', turn.pasted ? t('查看粘贴的代码') : t('查看 Lese 回复')),
      node('pre', '', turn.pasted || turn.source));
    if (turn.values && turn.source && !turn.pasted) source.append(action(t('复制 Lese 程序'), 'copy-program', turn.id));
    actions.append(source);
  }
  if (turn.sent) {
    const usage = turn.reported ? t('已发起 {0} 轮，{1} 轮已回报用量。输入 {2}、输出 {3} 个 token。',
      turn.sent, turn.reported, turn.input, turn.output) : t('已发起 {0} 轮，尚无用量回执。', turn.sent);
    answer.append(node('small', 'assistant-caption', usage));
  }
  if (!pending && ['failed', 'cancelled'].includes(turn.phase)) actions.append(action(t('重新编辑消息'), 'edit', turn.id));
  if (actions.childElementCount) answer.append(actions);
  return row;
}

// Keep old DOM nodes, selections and expanded source details across new turns.
export function createThreadView({ log, empty, starters, dropped }) {
  let rendered = new Map();
  function reset(field) {
    rendered.clear(); log.replaceChildren();
    starters.replaceChildren(...starterPrompts(field?.kind).map((text, id) => action(text, 'starter', id)));
  }
  function render(state, field, manual) {
    empty.hidden = Boolean(state.turns.length);
    dropped.hidden = !state.dropped;
    if (state.dropped) dropped.textContent = t('仅保留最近 {0} 轮对话。', ASSISTANT_HISTORY_LIMIT);
    const last = state.turns.at(-1);
    for (const [id, old] of rendered) {
      if (!state.turns.some(turn => turn.id === id)) { old.node.remove(); rendered.delete(id); }
    }
    for (const turn of state.turns) {
      const previous = rendered.get(turn.id);
      const variant = state.reviewId === turn.id ? 'review' : turn === last && state.busy ? (state.card ? 'manual' : 'waiting') : '';
      if (previous?.turn === turn && previous.variant === variant) continue;
      const element = exchange(turn, state, field, manual);
      if (previous) previous.node.replaceWith(element);
      else log.append(element);
      rendered.set(turn.id, { node: element, variant });
    }
    for (const button of log.querySelectorAll('button')) button.disabled = state.busy;
    return !last ? '' : state.busy ? progress(last, state, manual)
      : last.phase === 'failed' ? failure(last.code, field?.kind)
      : last.phase === 'cancelled' ? t('本轮已取消。') : t('回复已就绪。');
  }
  return { reset, render };
}

export function quotePreview(row) { return row.goal + '\n\n' + (propertyWhitespace(row.text) || row.text); }
