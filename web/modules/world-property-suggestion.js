import { t } from '../i18n/index.js';
import { showPropertyChange, setupComparisonPane } from './world-property-comparison.js';
import { DRAFT_LIMITS } from '../../engine/leselang-property-draft.mjs';
import { leselangErrorCode } from '../../engine/leselang-values.mjs';
import { validInput, suggestionFeedback } from './leselang-suggestion-feedback.js';

// The host already maps compiler bytes to offsets in the submitted input.
function selectIssue(field, submitted, diagnostic) {
  const { start, end } = diagnostic?.utf16 ?? {};
  if (diagnostic?.phase !== 'compile' || field.value !== submitted || typeof field.setSelectionRange !== 'function'
    || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start || end > submitted.length) return;
  field.setSelectionRange(start, end);
}

// Local replay and a host-supplied driver use exactly the same visit.
// The only outgoing editor action is a deliberate handoff of plain text.
export function setupPropertySuggestion({ parent, port, target, original, label, kind, current, take, occupancy }) {
  const manual = port.mode === 'manual';
  const panel = document.createElement('details');
  panel.id = 'worldSuggestion'; panel.className = 'world-suggestion';
  panel.innerHTML = `<summary></summary>
    <p class="world-suggestion-hint"></p>
    <strong id="worldSuggestionModel" hidden></strong>
    <label for="worldSuggestionGoal"></label><textarea id="worldSuggestionGoal" rows="2" aria-describedby="worldSuggestionGoalHint"></textarea>
    <p id="worldSuggestionGoalHint" role="status" hidden></p>
    <label class="world-suggestion-option"><input id="worldSuggestionObserve" type="checkbox"><span></span></label>
    <label class="world-suggestion-option"><input id="worldSuggestionRepair" type="checkbox"><span></span></label>
    <p id="worldSuggestionBudget" class="world-suggestion-hint" hidden></p>
    <div class="world-actions"><button type="button" class="doc-btn" id="worldSuggestionStart"></button>
      <button type="button" class="doc-btn doc-btn-ghost" id="worldSuggestionStop" hidden></button></div>
    <div id="worldSuggestionReceipt">
      <p id="worldSuggestionStatus" role="status" aria-live="polite"></p>
      <p id="worldSuggestionUsage" class="world-suggestion-hint" hidden></p>
    </div>
    <details id="worldSuggestionRequest" hidden><summary></summary>
      <textarea id="worldSuggestionCard" readonly rows="6" spellcheck="false"></textarea></details>
    <div id="worldSuggestionReply" hidden><label for="worldSuggestionSource"></label>
      <textarea id="worldSuggestionSource" rows="4" spellcheck="false" aria-describedby="worldSuggestionSourceHint"></textarea>
      <p id="worldSuggestionSourceHint" role="status" hidden></p>
      <button type="button" class="doc-btn" id="worldSuggestionCheck"></button></div>
    <div id="worldSuggestionResult" class="world-property-diff" hidden>
      <h5></h5><div class="world-suggestion-values" id="worldSuggestionValues">
        <div><label for="worldSuggestionBefore"></label><output id="worldSuggestionBefore" aria-describedby="worldSuggestionBeforeHint"></output>
          <small class="world-property-space" id="worldSuggestionBeforeHint" hidden></small></div>
        <div><label for="worldSuggestionAfter"></label><output id="worldSuggestionAfter" aria-describedby="worldSuggestionAfterHint"></output>
          <small class="world-property-space" id="worldSuggestionAfterHint" hidden></small></div>
      </div><button type="button" class="doc-btn" id="worldSuggestionTake"></button></div>`;
  parent.append(panel);
  const el = suffix => panel.querySelector('#worldSuggestion' + suffix);
  const goal = el('Goal'), source = el('Source'), card = el('Card'), status = el('Status');
  panel.querySelector('summary').textContent = t('Lese 字段建议');
  panel.querySelector('.world-suggestion-hint').textContent = manual
    ? t('本地回放。填写目标，查看能力卡，再粘贴 Lese 回复。不会连接外部模型。')
    : t('默认只发送目标、字段类型和操作说明。请勿在目标中填写私密内容。');
  if (!manual) {
    el('Model').hidden = false;
    el('Model').textContent = port.modelLabel ? t('发送至 {0}', port.modelLabel) : t('由当前宿主提供模型');
    el('Start').setAttribute('aria-describedby', 'worldSuggestionModel worldSuggestionBudget');
  }
  panel.querySelector('label[for="worldSuggestionGoal"]').textContent = t('修改目标');
  el('Observe').nextElementSibling.textContent = t('允许读取一次当前字段的已保存值，并用于下一轮');
  el('Repair').nextElementSibling.textContent = t('允许编译失败时发送本次回复和错误位置，再请求一次修正');
  const startLabel = manual ? t('准备能力卡') : t('请求字段建议');
  el('Stop').textContent = t('取消建议');
  el('Request').querySelector('summary').textContent = t('查看本轮能力卡');
  card.setAttribute('aria-label', t('本轮能力卡'));
  el('Reply').querySelector('label').textContent = t('Lese 回复');
  el('Check').textContent = t('验证回复');
  el('Result').querySelector('h5').textContent = label;
  for (const [side, caption] of [['Before', t('已保存的值')], ['After', t('建议值（未采用）')]]) {
    panel.querySelector('label[for="worldSuggestion' + side + '"]').textContent = caption;
    setupComparisonPane(el(side), caption);
  }
  el('Take').setAttribute('aria-describedby', status.id);
  el('Take').setAttribute('aria-details', 'worldSuggestionValues');
  el('Stop').setAttribute('aria-describedby', status.id);
  el('Take').textContent = t('采用到草稿');

  const validGoal = () => validInput(goal, el('GoalHint'), DRAFT_LIMITS.goalBytes, t('输入修改目标后即可开始。'));
  const validReply = () => validInput(source, el('SourceHint'), DRAFT_LIMITS.sourceBytes, t('请先粘贴完整的 Lese 回复。'));
  let active = null, submit = null, disposed = false, retained = false;
  const available = () => !disposed && current() && port.available();
  const hasSession = () => active || retained || el('Observe').checked || el('Repair').checked;
  function refresh() {
    panel.hidden = !available();
    if (!manual) {
      el('Budget').hidden = false;
      const max = 1 + Number(el('Observe').checked) + Number(el('Repair').checked);
      el('Budget').textContent = t('仅本次建议生效。最多请求 {0} 次，取消后仍可能计费。采用后需手动保存。', max);
    }
    if (panel.hidden && hasSession()) { clear(); return; }
    const name = retained ? t('重新准备能力卡') : startLabel;
    if (el('Start').textContent !== name) el('Start').textContent = name;
    el('Start').disabled = panel.hidden || Boolean(active) || !validGoal();
    el('Check').disabled = !submit || !validReply();
    if (retained) validReply();
    occupancy?.(Boolean(hasSession()));
  }
  function clear(message = '', correction = null, starting = false) {
    const previous = active;
    retained = correction !== null;
    active = submit = null;
    previous?.cancel();
    if (!starting) el('Observe').checked = el('Repair').checked = false;
    goal.disabled = el('Observe').disabled = el('Repair').disabled = false;
    el('Request').hidden = el('Result').hidden = el('Check').hidden = true;
    el('Stop').hidden = el('Reply').hidden = !retained;
    source.value = correction ?? '';
    source.readOnly = !retained;
    card.value = el('Before').textContent = el('After').textContent = '';
    el('BeforeHint').textContent = el('AfterHint').textContent = '';
    status.textContent = retained ? t('{0} 回复已保留。修改后请重新准备能力卡，再验证。', message) : message;
    refresh();
    if (retained) source.focus();
    if (!manual && message && panel.open && !panel.hidden
      && (document.activeElement === document.body || panel.contains(document.activeElement))) {
      // A disabled request button can lose focus while waiting. Keep the
      // reason and counts in view without interrupting work elsewhere.
      if (document.activeElement === document.body) el('Start').focus({ preventScroll: true });
      el('Receipt').scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  function stop() {
    clear(t('建议已取消，字段草稿保持原样。'));
    goal.focus();
  }
  async function start() {
    if (active || !available() || !validGoal()) return;
    // Retain manual text only. Reopening always prepares a new card and
    // requires another explicit Check, even for a corrected program.
    let retryText = retained ? source.value : null;
    clear('', null, true);
    const usage = el('Usage');
    usage.hidden = true;
    usage.textContent = '';
    let rounds = 0, reported = 0, input = 0, output = 0;
    function showUsage() {
      usage.hidden = false;
      usage.textContent = reported
        ? t('已发起 {0} 轮，{1} 轮已回报用量。输入 {2}、输出 {3} 个 token。', rounds, reported, input, output)
        : t('已发起 {0} 轮，尚无用量回执。', rounds);
    }
    let task, entered = null;
    const owns = () => active === task && available();
    try {
      task = port.create({ target, goal: goal.value, allowObservation: el('Observe').checked,
        allowRepair: el('Repair').checked, current: available,
        onCard(request) {
          if (!owns()) return;
          if (!manual) { rounds++; showUsage(); }
          card.value = request.messages.map(row => row.role + '\n' + row.content).join('\n\n');
          el('Request').hidden = false;
        },
        manual(_request, { signal }) {
          return new Promise((resolve, reject) => {
            const cancel = () => reject(Error('Cancelled'));
            if (signal.aborted || !owns()) return cancel();
            signal.addEventListener('abort', cancel, { once: true });
            submit = text => {
              entered = text;
              signal.removeEventListener('abort', cancel);
              resolve({ finish: 'complete', text });
            };
            el('Reply').hidden = el('Check').hidden = false;
            source.readOnly = false; source.value = retryText ?? '';
            retryText = null;
            refresh(); source.focus();
          });
        },
        onEvent(event) {
          if (!owns()) return;
          if (event.phase === 'preparing') status.textContent = t('正在核对已保存的字段…');
          if (event.phase === 'requesting') status.textContent = manual
            ? t('第 {0} 轮，请粘贴完整的 Lese 回复。', event.round) : t('第 {0} 轮，正在等待模型回复…', event.round);
          if (event.step === 'connecting') status.textContent = t('第 {0} 轮，正在连接模型…', event.round);
          if (event.step === 'receiving') status.textContent = t('第 {0} 轮，正在接收回复…', event.round);
          if (!manual && event.usage && Number.isSafeInteger(input + event.usage.inputTokens)
            && Number.isSafeInteger(output + event.usage.outputTokens)) {
            input += event.usage.inputTokens;
            output += event.usage.outputTokens;
            reported++;
            showUsage();
          }
          if (event.phase === 'checking') status.textContent = t('正在验证 Lese 回复…');
        },
      });
      active = task;
      goal.disabled = el('Observe').disabled = el('Repair').disabled = true;
      el('Stop').hidden = false;
      refresh();
      const outcome = await task.run();
      if (!owns()) return;
      if (outcome.phase !== 'review') {
        clear(outcome.phase === 'ask' ? t('需要补充信息。{0}', outcome.note) : t('无法完成此目标。{0}', outcome.note));
        return;
      }
      if (outcome.preview.beforeValue !== original) { clear(t('已保存的字段发生变化。请刷新后重新选择。')); return; }
      el('Check').hidden = true;
      source.readOnly = true; source.value = outcome.source;
      el('Reply').hidden = el('Result').hidden = false;
      showPropertyChange(el('Before'), el('After'), original, outcome.value);
      el('Take').disabled = outcome.value === original;
      status.textContent = el('Take').disabled ? t('建议值与原值相同。可取消建议，修改目标后再试。') : t('建议已验证。采用后仍需预览并应用。');
      el(el('Take').disabled ? 'Stop' : 'Take').focus();
    } catch (error) {
      if (task ? active !== task : active) return;
      const correctable = ['leselang_execution_failed', 'world_property_value_invalid', 'world_property_roundtrip',
        'world_projection_invalid', 'leselang_draft_unverified', 'leselang_worker_unavailable'].includes(leselangErrorCode(error));
      const keep = manual && available() && correctable ? entered ?? retryText : null;
      clear(suggestionFeedback(error, kind), keep);
      if (retained && keep === entered) selectIssue(source, entered, error?.payload?.diagnostics?.[0]);
    }
  }
  async function accept() {
    const task = active;
    if (!task || el('Take').disabled || !available()) return;
    el('Take').disabled = true;
    status.textContent = t('正在核对已保存的字段…');
    try {
      const text = await task.take();
      if (task !== active || !available()) return;
      clear();
      take(text);
    } catch (error) { if (task === active) clear(suggestionFeedback(error, kind)); }
  }

  goal.addEventListener('input', refresh);
  el('Observe').addEventListener('change', refresh);
  el('Repair').addEventListener('change', refresh);
  source.addEventListener('input', refresh);
  el('Start').addEventListener('click', start);
  el('Stop').addEventListener('click', stop);
  el('Check').addEventListener('click', () => {
    if (!submit || !available() || !validReply()) return;
    const reply = submit;
    submit = null; source.readOnly = true;
    refresh(); reply(source.value);
  });
  el('Take').addEventListener('click', accept);
  const leave = () => { if (hasSession()) clear(); };
  panel.addEventListener('toggle', () => { if (!panel.open) leave(); });
  window.addEventListener('pagehide', leave);
  refresh();
  return { refresh, dispose() { disposed = true; leave(); window.removeEventListener('pagehide', leave); } };
}
