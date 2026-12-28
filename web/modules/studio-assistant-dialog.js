import { t, translatePage } from '../i18n/index.js';
import { DRAFT_LIMITS } from '../../engine/leselang-assistant-input.mjs';
import { validInput } from './leselang-suggestion-feedback.js';
import { fieldNames } from './studio-assistant-workload.js';
import { createThreadView, quotePreview } from './studio-assistant-messages.js';

const sparkle = `<svg aria-hidden="true" viewBox="0 0 28 28" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">
  <path d="M12 4C13.5 13 14 13.5 23 15C14 16.5 13.5 17 12 26C10.5 17 10 16.5 1 15C10 13.5 10.5 13 12 4Z"/>
  <path d="M22 1C22.5 5 23 5.5 27 6C23 6.5 22.5 7 22 11C21.5 7 21 6.5 17 6C21 5.5 21.5 5 22 1Z" fill="currentColor"/>
</svg>`;

export function createAssistantDialog() {
  const dialog = document.createElement('dialog');
  dialog.id = 'studioAssistantDialog';
  dialog.className = 'studio-assistant';
  dialog.setAttribute('aria-labelledby', 'studioAssistantTitle');
  dialog.setAttribute('data-viento-close-guard', 'true');
  dialog.innerHTML = `<header class="assistant-heading">
    <div class="assistant-heading-main"><span class="assistant-symbol">${sparkle}</span>
      <div><h2 id="studioAssistantTitle" data-i18n="AI 助手"></h2><p id="studioAssistantModel"></p></div>
    </div>
    <select id="studioAssistantModelPicker" data-i18n-aria-label="选择模型" aria-describedby="studioAssistantModel" hidden></select>
    <button id="studioAssistantClear" type="button" data-i18n="新对话"></button>
    <button id="studioAssistantClose" type="button" data-i18n-aria-label="关闭助手">
      <svg viewBox="0 0 20 20" width="19" height="19" stroke="currentColor" stroke-width="1.6" fill="none" aria-hidden="true"><path d="M4 4L16 16M16 4L4 16"/></svg>
    </button>
  </header>
  <div class="assistant-target">
    <span id="studioAssistantScope"></span>
    <button type="button" id="studioAssistantFill" data-i18n="填写模板" hidden></button>
    <button type="button" id="studioAssistantPick" data-i18n="选择字段"></button>
  </div>
  <section id="studioAssistantBody" tabindex="0" data-i18n-aria-label="对话记录">
    <div id="studioAssistantEmpty">
      <div class="assistant-hero">${sparkle}</div>
      <h3 id="studioAssistantWelcome"></h3>
      <p id="studioAssistantIntro"></p>
      <div id="studioAssistantStarters"></div>
    </div>
    <p id="studioAssistantDropped" class="assistant-caption" hidden></p>
    <div id="studioAssistantLog"></div>
  </section>
  <footer class="assistant-bottom">
    <p id="studioAssistantStatus" class="assistant-sr" role="status" aria-live="polite"></p>
    <section id="studioAssistantManual" hidden>
      <div class="assistant-card-tools">
        <details id="studioAssistantCardPanel"><summary data-i18n="查看本轮能力卡"></summary>
          <textarea id="studioAssistantCard" data-i18n-aria-label="本轮能力卡" readonly rows="4" spellcheck="false"></textarea>
        </details>
        <button type="button" id="studioAssistantCopy" data-i18n="复制能力卡"></button>
      </div>
      <p id="studioAssistantCopyStatus" role="status" class="assistant-caption"></p>
      <label for="studioAssistantReply" data-i18n="粘贴外部模型返回的 Lese 源码"></label>
      <textarea id="studioAssistantReply" rows="3" spellcheck="false" aria-describedby="studioAssistantReplyHint" autocapitalize="off"></textarea>
      <p id="studioAssistantReplyHint" class="assistant-issue" role="status" hidden></p>
    </section>
    <div id="studioAssistantBatch" hidden>
      <p class="assistant-caption" id="studioAssistantBatchHint" data-i18n="采用后可以继续编辑或撤销本批填写。只有点击保存才会写入文档。"></p>
      <p class="assistant-caption" id="studioAssistantRuleHint" hidden></p>
      <div class="assistant-sendbar">
        <button type="button" id="studioAssistantRevise" data-i18n="修改本轮目标"></button>
        <button type="button" id="studioAssistantFollowFields" aria-describedby="studioAssistantRuleHint"
          data-i18n="开启联动预览" hidden disabled></button>
        <button type="button" id="studioAssistantTakeFields" class="assistant-primary"
          aria-describedby="studioAssistantBatchHint" data-i18n="采用到字段草稿"></button>
      </div>
    </div>
    <div id="studioAssistantCompose">
      <div id="studioAssistantQuote" hidden>
        <details><summary data-i18n="将附上这轮问答"></summary><pre></pre></details>
        <button type="button" id="studioAssistantUnquote" data-i18n="移除引用"></button>
      </div>
      <textarea id="studioAssistantGoal" rows="2" autofocus data-i18n-aria-label="消息"
        aria-describedby="studioAssistantGoalHint studioAssistantPrivacy"></textarea>
      <p id="studioAssistantGoalHint" class="assistant-issue" role="status" hidden></p>
      <div class="assistant-options">
        <label id="studioAssistantInputGrant" hidden><input type="checkbox" id="studioAssistantLocalInputs"/><span data-i18n="让 Lese 在本机使用所选原值，模型只写规则"></span></label>
        <label id="studioAssistantRead"><input type="checkbox" id="studioAssistantObserve"/><span data-i18n="本轮可读取一次已保存值"></span></label>
        <label><input type="checkbox" id="studioAssistantRepair"/><span data-i18n="编译出错时可回传代码和位置，修正一次"></span></label>
      </div>
    </div>
    <div class="assistant-sendbar">
      <span class="assistant-caption" id="studioAssistantPrivacy"></span>
      <button type="button" id="studioAssistantStop" data-i18n="停止" hidden></button>
      <button type="button" id="studioAssistantCheck" class="assistant-primary" data-i18n="验证回复" hidden></button>
      <button type="button" id="studioAssistantSend" class="assistant-primary" aria-describedby="studioAssistantModel studioAssistantPrivacy"></button>
    </div>
  </footer>`;
  document.body.append(dialog);
  const el = key => dialog.querySelector('#studioAssistant' + key);
  const view = createThreadView({ log: el('Log'), empty: el('Empty'), starters: el('Starters'), dropped: el('Dropped') });
  let lastCard = null;
  function setup(thread) {
    const { field, workload, models, unsent, pick, fill } = thread;
    translatePage(dialog);
    view.reset(field);
    if (workload) el('Starters').replaceChildren(...fieldNames(workload));
    el('Fill').hidden = field || workload || !fill;
    el('Pick').hidden = field || workload || !pick;
    el('Read').hidden = !field;
    el('InputGrant').hidden = !workload || thread.canBindInputs?.() !== true;
    el('Goal').value = unsent;
    el('LocalInputs').checked = el('Observe').checked = el('Repair').checked = false;
    const picker = el('ModelPicker');
    picker.hidden = !models;
    picker.replaceChildren();
    if (models) {
      picker.add(new Option(t('手动验证'), ''));
      let group;
      for (const { provider, label, key } of models) {
        if (group?.label !== provider) {
          group = document.createElement('optgroup');
          group.label = provider;
          picker.append(group);
        }
        group.append(new Option(label, key));
      }
      picker.value = thread.session.snapshot().modelKey;
    }
    destination(thread);
    for (const key of ['Send', 'Check']) el(key).title = t('按 Ctrl 或 ⌘ 加回车提交，回车换行');
    lastCard = null;
  }
  function destination({ field, workload, manual, modelLabel }) {
    el('Model').textContent = manual ? t('手动模式 · 未连接模型')
      : modelLabel ? t('发送至 {0}', modelLabel) : t('由当前宿主提供模型');
    el('Scope').textContent = field ? t('字段建议 · {0} / {1}', field.objectName, field.label) : t('创意讨论 · 不读取工程');
    el('Welcome').textContent = field ? t('想怎样修改这个字段？') : t('从一个想法开始');
    el('Intro').textContent = manual ? t('填写目标，复制能力卡到外部模型，再把 Lese 回复粘贴回来验证。')
      : field ? t('只发送目标、字段类型和你选择的引用。建议需由你采用，原文不会自动修改。')
      : t('一起构思场景、推敲对白或梳理设计。只发送你的消息和你选择的引用。');
    el('Goal').placeholder = field ? t('描述希望得到的值…') : t('和助手聊聊你的创意…');
    if (workload) {
      el('Scope').textContent = t('填写模板 · {0} 个字段 · 仅生成草稿', workload.fields.length);
      el('Welcome').textContent = t('这些字段要表达什么？');
      el('Intro').textContent = manual ? t('填写目标，复制能力卡到外部模型，再把 Lese 回复粘贴回来验证。')
        : t('仅分享所选字段的名称、分组、类型和你的目标。当前值留在本机。');
      el('Goal').placeholder = t('描述对象、情境和约束…');
    }
    el('Send').textContent = manual ? t('准备能力卡') : t('发送');
  }
  function update({ session, quoteId, manual, workload }, state = session.snapshot()) {
    const quoted = state.turns.find(row => row.id === quoteId);
    el('Quote').hidden = !quoted;
    const preview = el('Quote').querySelector('pre'), next = quoted ? quotePreview(quoted) : '';
    if (preview.textContent !== next) preview.textContent = next;
    el('Check').disabled = !state.card || !validInput(el('Reply'), el('ReplyHint'), DRAFT_LIMITS.sourceBytes);
    const goalReady = validInput(el('Goal'), el('GoalHint'), DRAFT_LIMITS.goalBytes);
    el('Send').disabled = state.busy || !goalReady || state.retired;
    for (const button of el('Starters').querySelectorAll('button')) button.disabled = Boolean(el('Goal').value);
    const max = 1 + Number(el('Observe').checked) + Number(el('Repair').checked);
    const safety = manual ? t('本机验证，不连接外部模型。')
      : state.busy ? t('停止接收后，已发出的请求仍可能计费。')
      : max === 1 ? t('本轮最多请求 1 次，取消后仍可能计费。') : t('本轮最多请求 {0} 次，取消后仍可能计费。', max);
    const context = workload ? t('只附上字段名、分组和类型。') : !state.busy && !quoted && state.turns.some(row => ['answer', 'ask', 'review', 'unsupported'].includes(row.phase))
      ? t('追问时请先选“引用这轮”。') : '';
    el('Privacy').textContent = [context, safety].filter(Boolean).join(' ');
  }
  function render(thread, state) {
    const { field, manual } = thread;
    el('Log').setAttribute('aria-busy', String(state.busy));
    const scroller = el('Body');
    const atEnd = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 72;
    const changedCard = lastCard !== state.card;
    const message = view.render(state, field ?? thread.workload, manual);
    if (el('Status').textContent !== message) el('Status').textContent = message;
    if (changedCard) {
      lastCard = state.card;
      el('CopyStatus').textContent = el('Reply').value = '';
      el('CardPanel').open = false;
      el('Card').value = state.card?.messages.map(m => m.role + '\n' + m.content).join('\n\n') ?? '';
    }
    el('Manual').hidden = el('Check').hidden = !state.card;
    const follow = Boolean(thread.follow && state.ruleId != null && !state.busy && thread.canBindInputs?.());
    const batch = Boolean(thread.workload && (state.reviewId !== null || follow) && !state.busy);
    el('Batch').hidden = !batch;
    el('Revise').disabled = !batch;
    el('TakeFields').hidden = el('TakeFields').disabled = !batch || state.reviewId === null;
    el('BatchHint').hidden = follow;
    el('FollowFields').hidden = el('FollowFields').disabled = el('RuleHint').hidden = !follow;
    el('RuleHint').textContent = follow ? t('联动会在编辑时用所选值在本机重新运行此规则，不再请求模型。仅预览，保存或退出字段编辑时结束。') : '';
    el('Compose').hidden = Boolean(state.card) || batch;
    el('Privacy').parentElement.hidden = batch;
    el('Stop').hidden = !state.busy;
    el('Send').hidden = state.busy;
    el('Goal').disabled = el('LocalInputs').disabled = el('Observe').disabled = el('Repair').disabled = state.busy;
    el('Clear').disabled = state.busy || !state.turns.length;
    el('Fill').disabled = el('Pick').disabled = state.busy;
    el('ModelPicker').disabled = state.busy;
    update(thread, state);
    if (atEnd || changedCard) {
      scroller.scrollTop = scroller.scrollHeight;
      // Show the beginning of a long answer, preserving a reader who scrolled up.
      const latest = el('Log').lastElementChild?.querySelector('.assistant-answer');
      if (!state.busy && latest?.clientHeight > scroller.clientHeight) {
        scroller.scrollTop += latest.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 12;
      }
    }
    if (changedCard && state.card) el('Reply').focus();
    else if (!state.busy && !batch && dialog.open && !dialog.contains(document.activeElement)) el('Goal').focus();
  }
  function reset() {
    lastCard = null;
    view.reset();
    for (const name of ['Goal', 'Reply', 'Card']) el(name).value = '';
    el('LocalInputs').checked = el('Observe').checked = el('Repair').checked = false;
    el('Quote').querySelector('pre').textContent = '';
    for (const name of ['Scope', 'Model', 'Status', 'CopyStatus']) el(name).textContent = '';
  }
  return { dialog, el, setup, destination, render, update, reset };
}
