import { t } from '../i18n/index.js';
import { showPropertyChange, setupComparisonPane } from './world-property-comparison.js';
import { DRAFT_LIMITS } from '../../engine/leselang-property-draft.mjs';
import { leselangTextIssue } from '../../engine/leselang-values.mjs';

// HTML maxlength silently drops a paste's tail in UTF-16 code units. A valid
// prefix is not the program the author supplied. Keep the full input editable.
function validInput(input, hint, bytes, emptyHint) {
  const issue = leselangTextIssue(input.value, bytes, { nonempty: true });
  const message = issue === 'too-long' ? t('输入已保留，请缩短至 {0} 字节以内（UTF-8）。', bytes)
    : issue === 'invalid' ? t('文本中有无效字符，请检查后再试。') : '';
  const show = Boolean(message) && input.getAttribute('aria-invalid') !== 'true';
  const note = issue === 'empty' ? emptyHint : message;
  hint.hidden = !note;
  if (hint.textContent !== note) hint.textContent = note;
  input.setAttribute('aria-invalid', String(Boolean(message)));
  if (show && document.activeElement === input) hint.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  return !issue;
}

const errorCode = error => error?.payload?.errorCode || error?.payload?.data?.errorCode || error?.errorCode || error?.code;

// The host already maps compiler bytes to offsets in the submitted input.
function selectIssue(field, submitted, diagnostic) {
  const { start, end } = diagnostic?.utf16 ?? {};
  if (diagnostic?.phase !== 'compile' || field.value !== submitted || typeof field.setSelectionRange !== 'function'
    || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start || end > submitted.length) return;
  field.setSelectionRange(start, end);
}

function feedback(error, kind) {
  const code = errorCode(error);
  if (code === 'leselang_world_changed') return t('已保存的字段发生变化。请刷新后重新选择。');
  if (code === 'leselang_worker_unavailable') return t('需要本地 Lese 运行环境才能验证建议。');
  if (code === 'leselang_model_timeout') return t('等待回复超时，本次建议已取消。');
  if (code === 'leselang_model_unavailable') return t('未收到模型回复。请检查连接。');
  if (code === 'leselang_execution_failed') {
    const diagnostic = error?.payload?.diagnostics?.[0];
    if (diagnostic?.phase === 'compile' && diagnostic.code === 'argument_type_mismatch')
      return t('Lese 编译失败（{0}）。请用双引号包住参数值，数字和开关也一样。', diagnostic.code);
    if (diagnostic?.phase === 'compile' && diagnostic.code) return t('Lese 编译失败（{0}）。', diagnostic.code);
  }
  if (['leselang_editor_unavailable', 'leselang_proposal_forbidden', 'leselang_handoff_stale'].includes(code))
    return t('当前字段已无法接收建议，请重新选择。');
  if (code === 'world_property_value_invalid') return kind === 'boolean'
    ? t('请用字符串 "true" 或 "false" 表示开关。') : t('值与属性类型不符，请检查数字或布尔值。');
  if (code === 'world_property_roundtrip') return t('此值会改变其他字段或文档结构，请使用原文编辑器。');
  if (code === 'world_projection_invalid') return t('建议值不符合投影模板，请检查字段要求。');
  return t('未能验证单条 Lese 建议。字段草稿保持原样。');
}

// Local replay and a future host-supplied driver use exactly the same visit.
// The only outgoing editor action is a deliberate handoff of plain text.
export function setupPropertySuggestion({ parent, port, target, original, label, kind, current, take }) {
  const manual = port.mode === 'manual';
  const panel = document.createElement('details');
  panel.id = 'worldSuggestion'; panel.className = 'world-suggestion';
  panel.innerHTML = `<summary></summary>
    <p class="world-suggestion-hint"></p>
    <label for="worldSuggestionGoal"></label><textarea id="worldSuggestionGoal" rows="2" aria-describedby="worldSuggestionGoalHint"></textarea>
    <p id="worldSuggestionGoalHint" role="status" hidden></p>
    <label class="world-suggestion-option"><input id="worldSuggestionObserve" type="checkbox"><span></span></label>
    <label class="world-suggestion-option"><input id="worldSuggestionRepair" type="checkbox"><span></span></label>
    <p id="worldSuggestionBudget" class="world-suggestion-hint" hidden></p>
    <div class="world-actions"><button type="button" class="doc-btn" id="worldSuggestionStart"></button>
      <button type="button" class="doc-btn doc-btn-ghost" id="worldSuggestionStop" hidden></button></div>
    <p id="worldSuggestionStatus" role="status" aria-live="polite"></p>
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
      el('Budget').textContent = t('仅本次建议生效。最多请求 {0} 次，采用后仍需手动保存。', max);
    }
    if (panel.hidden && hasSession()) { clear(); return; }
    const name = retained ? t('重新准备能力卡') : startLabel;
    if (el('Start').textContent !== name) el('Start').textContent = name;
    el('Start').disabled = panel.hidden || Boolean(active) || !validGoal();
    el('Check').disabled = !submit || !validReply();
    if (retained) validReply();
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
    let task, entered = null;
    const owns = () => active === task && available();
    try {
      task = port.create({ target, goal: goal.value, allowObservation: el('Observe').checked,
        allowRepair: el('Repair').checked, current: available,
        onCard(request) {
          if (!owns()) return;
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
        'world_projection_invalid', 'leselang_draft_unverified', 'leselang_worker_unavailable'].includes(errorCode(error));
      const keep = manual && available() && correctable ? entered ?? retryText : null;
      clear(feedback(error, kind), keep);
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
    } catch (error) { if (task === active) clear(feedback(error, kind)); }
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
