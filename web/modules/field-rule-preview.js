import { FIELD_RULE_LIMIT } from '../../engine/leselang-field-rule.mjs';
import { workloadReview } from './studio-assistant-workload.js';
import { assistantFailure } from './leselang-suggestion-feedback.js';

// A diff opens above the author. Keep a visible input in place across that
// layout change, without pulling an offscreen field back into view. Narrow
// layouts scroll the outer editor instead of the field list.
function trackInput(document, panel, previous) {
  const input = document.activeElement;
  if (!input?.classList.contains('doc-field-input') || !panel.parentElement.contains(input)) return;
  const box = input.getBoundingClientRect();
  for (let view = panel.parentElement; view; view = view.parentElement) {
    if (!['auto', 'scroll'].includes(document.defaultView.getComputedStyle(view).overflowY)) continue;
    const bounds = view.getBoundingClientRect();
    const top = Math.max(box.top, bounds.top), bottom = Math.min(box.bottom, bounds.bottom);
    if (bottom <= top || document.elementFromPoint(box.left + box.width / 2, (top + bottom) / 2) !== input) return;
    // The scroll offset may round to whole pixels. Keep the original
    // subpixel target across status changes until the author moves the view.
    const target = previous?.input === input && previous.view === view && previous.after === box.top
      ? previous.target : box.top;
    return () => {
      const shift = input.getBoundingClientRect().top - target;
      if (shift) view.scrollTop += shift;
      const after = input.getBoundingClientRect().top;
      if (Math.abs(after - target) <= 1) return { input, view, target, after };
    };
  }
}

// The panel owns presentation only. Ordinary inputs retain their focus,
// selection and dirty baselines while the rule evaluates a new draft.
export function mountFieldRule({ document, panel, toolbar, rows, binding, create, focusDraft, close, stage, t }) {
  const node = (name, cls, id) => {
    const result = document.createElement(name);
    result.className = cls;
    if (id) result.id = id;
    if (name === 'button') result.type = 'button';
    return result;
  };
  const jump = node('button', 'doc-btn doc-btn-ghost', 'docFieldRuleJump');
  const header = node('div', 'field-rule-head'), title = node('strong', '', 'docFieldRuleTitle');
  const count = node('small', 'field-rule-count'), stop = node('button', 'doc-btn doc-btn-ghost', 'docFieldRuleStop');
  const toggle = node('button', 'doc-btn doc-btn-ghost', 'docFieldRulePause');
  const controls = node('div', 'field-rule-controls');
  const choices = node('fieldset', 'field-rule-choices', 'docFieldRulePreserve'), legend = node('legend', '');
  const held = node('p', 'field-rule-held');
  const info = node('details', 'field-rule-source'), summary = node('summary', '');
  const program = node('pre', ''), diff = node('div', 'field-rule-diff');
  const status = node('p', 'field-rule-status', 'docFieldRuleStatus'), actions = node('div', 'field-rule-actions');
  const retry = node('button', 'doc-btn', 'docFieldRuleCheck');
  const selected = binding.indices.map(i => rows[i]);
  let restore = false, anchor;
  toolbar.append(jump);
  panel.id = 'docFieldRule';
  jump.setAttribute('aria-controls', panel.id);
  panel.setAttribute('aria-labelledby', title.id);
  status.tabIndex = -1;
  status.setAttribute('role', 'status');
  status.setAttribute('aria-atomic', 'true');
  program.textContent = binding.source;
  info.append(summary, program);
  const remember = node('button', 'doc-btn doc-btn-ghost', 'docFieldRuleStage');
  const staged = node('p', 'field-rule-status');
  if (stage) {
    staged.setAttribute('role', 'status');
    info.append(remember, staged);
    remember.addEventListener('click', () => {
      if (remember.disabled || !remember.isConnected) return;
      if (stage()) {
        remember.disabled = true;
        staged.textContent = t('已暂存源码和字段路径。结束当前草稿后，在“项目类型与模板”中添加并保存。');
      } else staged.textContent = t('草稿已变化，请重新选择字段。');
    });
  }
  toggle.setAttribute('aria-controls', choices.id);
  controls.append(toggle, stop);
  header.append(title, count, controls);
  panel.replaceChildren(header, info, status, choices, held, diff, actions);
  panel.hidden = false;
  const labels = binding.fields.map(f => f.slot + ' · ' + [f.group, f.label].filter(Boolean).join(' / '));
  choices.append(legend);
  const boxes = labels.map((name, i) => {
    const label = node('label', ''), box = node('input', '');
    box.type = 'checkbox';
    box.value = binding.fields[i].slot;
    label.append(box, document.createTextNode(name));
    choices.append(label);
    return box;
  });
  function updateResume() {
    toggle.disabled = boxes.every(box => box.checked);
    status.textContent = toggle.disabled ? t('全部字段已保留。取消勾选至少一项才能继续。')
      : t('已暂停，可直接编辑。继续时，本机规则会读取最新草稿，只建议修改未勾选的字段。');
  }
  choices.addEventListener('change', updateResume);
  const tags = selected.map((row, i) => {
    const tag = node('small', 'field-rule-slot');
    tag.textContent = binding.fields[i].slot;
    row.node.classList.add('has-field-rule');
    row.kind.after(tag);
    return tag;
  });
  function message(state) {
    switch (state.phase) {
      case 'keep': return t('保持草稿原样') + ' · ' + state.note;
      case 'unchanged': return t('与当前草稿一致');
      case 'applied': return t('已采用到草稿。继续编辑可更新预览。');
      case 'composing': return t('等待输入完成…');
      case 'pending': case 'checking': return t('正在本机更新预览…');
      case 'accepting': return t('正在核对草稿和原文件…');
      case 'review': return t('有 {0} 项建议，尚未采用。', state.values.filter((v, i) => state.original[i] !== v).length);
      case 'limit': return t('本次联动次数已用完。请停止后重新选择字段。');
      case 'failed':
        if (state.code === 'leselang_template_changed') return t('模板规则或文档归属已变化。请重新打开字段编辑并核对规则。');
        if (state.code === 'leselang_template_slots') return t('选中的字段已不适用，请检查字段值和类型。');
        if (binding.template && state.code === 'leselang_execution_failed') return t('本机 Lese 未能执行此规则，请在“项目类型与模板”中检查源码和参数。');
        if (state.code === 'leselang_rule_invalid') return t('请先修正标出的无效值。草稿已保留。');
        if (state.code === 'leselang_rule_timeout') return t('本地预览超时，草稿未变。');
        return assistantFailure(state.code);
      default: return '';
    }
  }
  function render(state) {
    if (state.phase === 'stopped') {
      panel.hidden = true;
      panel.replaceChildren();
      delete panel.dataset.phase;
      jump.remove();
      tags.forEach((tag, i) => { tag.remove(); selected[i].node.classList.remove('has-field-rule'); });
      close(restore);
      return;
    }
    const keepInput = trackInput(document, panel, anchor);
    const wasPaused = panel.dataset.phase === 'paused';
    panel.dataset.phase = state.phase;
    const paused = state.phase === 'paused';
    const review = state.phase === 'review';
    jump.textContent = paused ? t('联动已暂停') : review ? t('查看联动建议') : t('本地联动');
    count.textContent = t('运行 {0} / {1} 次', state.runs, FIELD_RULE_LIMIT);
    toggle.hidden = state.runs >= FIELD_RULE_LIMIT || state.phase === 'failed';
    toggle.textContent = paused ? t('继续联动') : t('暂停联动');
    toggle.setAttribute('aria-expanded', String(paused));
    choices.hidden = !paused;
    held.hidden = paused || !state.preserved?.length;
    held.textContent = held.hidden ? '' : t('保留我的内容：{0}', labels.filter((_, i) => state.preserved.includes(boxes[i].value)).join(' · '));
    if (paused) {
      if (!wasPaused) for (const box of boxes) box.checked = state.preserved.includes(box.value);
      updateResume();
    } else {
      toggle.disabled = false;
      const text = message(state);
      if (status.textContent !== text) status.textContent = text;
    }
    diff.replaceChildren();
    actions.replaceChildren();
    if (review) {
      diff.append(workloadReview({ fields: binding.fields, original: state.original }, state.values, true, true));
      const take = node('button', 'doc-btn', 'docFieldRuleTake');
      take.textContent = t('采用到字段草稿');
      take.setAttribute('aria-describedby', status.id);
      take.addEventListener('click', async () => {
        if (take.disabled || !take.isConnected) return;
        take.disabled = true;
        status.focus({ preventScroll: true });
        if (await rule.take(state.id) && document.activeElement === status) focusDraft();
      });
      actions.append(take);
    } else if (state.phase === 'failed' && state.retryable) actions.append(retry);
    anchor = keepInput?.();
  }
  const rule = create(render);
  function relabel() {
    title.textContent = binding.template ? t('模板联动') + ' · ' + binding.template.label : t('本地联动');
    remember.textContent = t('暂存到模板编辑器');
    stop.textContent = t('停止联动');
    legend.textContent = t('保留我的内容（可选）');
    retry.textContent = t('重新检查');
    summary.textContent = t('查看规则') + ' · ' + labels.join('  /  ');
    render(rule.snapshot());
  }
  function locate() {
    status.focus({ preventScroll: true });
    panel.scrollIntoView({ block: 'start' });
    // Fit the action above the sticky footer when possible. For a long
    // comparison keep the first changed row and its status in view.
    if (panel.dataset.phase === 'review') {
      actions.scrollIntoView({ block: 'nearest' });
      status.scrollIntoView({ block: 'nearest' });
    }
  }
  jump.addEventListener('click', locate);
  toggle.addEventListener('click', () => {
    if (rule.snapshot().phase === 'paused') rule.resume(boxes.filter(box => box.checked).map(box => box.value));
    else rule.pause();
  });
  retry.addEventListener('click', () => { status.focus({ preventScroll: true }); rule.check(); });
  stop.addEventListener('click', () => { restore = true; rule.stop(); });
  return Object.freeze({
    start() { relabel(); locate(); rule.check(); },
    changed: rule.changed, stop: rule.stop, refresh: rule.refresh, relabel,
  });
}
