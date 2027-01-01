import { t } from '../i18n/index.js';
import { MAX_PROPERTY_VALUE_LENGTH } from '../../engine/world-command-contract.mjs';
import { setupPropertySuggestion } from './world-property-suggestion.js';
import { showPropertyChange, setupComparisonPane, revealChange, propertyWhitespace } from './world-property-comparison.js';

function valueControl(draft, node) {
  if (draft.kind === 'boolean') {
    const input = document.createElement('select');
    for (const [value, label] of [['true', '是'], ['false', '否']]) {
      const option = node('option', t(label) + ' · ' + value);
      option.value = value; input.append(option);
    }
    return input;
  }
  const input = document.createElement('textarea');
  // A native maxlength would silently cut the end off a pasted edit.
  input.rows = 3;
  return input;
}

function sourceDiff(node, review, undo) {
  const diff = node('div', '', 'world-property-diff'); diff.id = 'worldPropertyDiff';
  if (review) {
    const { sourcePath, beforeText, afterText } = review.change;
    const columns = node('div', '', 'world-suggestion-values');
    const sides = [t('已保存的原文'), undo ? t('撤销后的原文') : t('草稿原文（未保存）')].map(label => {
      const column = node('div', ''), value = node('pre', '');
      setupComparisonPane(value, label);
      column.append(node('h5', label), value);
      columns.append(column);
      return value;
    });
    showPropertyChange(sides[0], sides[1], beforeText, afterText);
    diff.append(node('p', sourcePath, 'world-source'), columns);
  }
  return diff;
}

// This view owns its input and assistance lifetime. The World controller
// retains the selected draft, user confirmation and ordinary command ports.
export function mountPropertyEditor({ parent, node, draft, busy, current, canSuggest, port, attachAssistant, objectName, change, preview, apply, recheck, cancel, stage }) {
  const section = node('section', '', 'world-property-editor');
  const title = draft.localized ? t(draft.label) : draft.label;
  const undo = Boolean(draft.undoOf);
  section.append(node('h4', undo ? t('预览撤销「{0}」的修改', title) : t('修改属性：{0}', title)));
  const message = node('p', t(draft.message)); message.id = 'worldPropertyMessage';
  message.setAttribute('role', 'status'); message.tabIndex = -1;
  const actions = node('div', '', 'world-actions');
  let disposed = false, suggestion, reset, state, blank, assistant, ask;
  function openAssistant() {
    return Boolean(ask && !ask.disabled && !ask.hidden && editable() && assistant?.open(ask));
  }
  const owns = () => !disposed && current();
  function button(id, text, handler, ghost = false) {
    const control = node('button', text, ghost ? 'doc-btn doc-btn-ghost' : 'doc-btn');
    control.type = 'button'; control.id = id; control.disabled = busy;
    control.addEventListener('click', () => { if (owns() && !control.disabled && !control.hidden) handler(); });
    actions.append(control);
    return control;
  }
  const input = undo ? null : valueControl(draft, node);
  if (input) {
    const caption = node('div', '', 'world-field-caption');
    const label = node('label', t('当前草稿')); label.htmlFor = 'worldPropertyValue';
    state = node('span', ''); state.id = 'worldPropertyState';
    blank = node('small', '', 'world-property-space'); blank.id = 'worldPropertyBlank';
    blank.hidden = true;
    caption.append(label, state);
    if (attachAssistant && port) {
      ask = node('button', t('AI 助手'), 'doc-btn world-assistant-open');
      ask.id = 'worldPropertyAssistant'; ask.type = 'button'; ask.hidden = true;
      ask.setAttribute('aria-haspopup', 'dialog'); ask.setAttribute('aria-controls', 'studioAssistantDialog');
      ask.addEventListener('click', openAssistant);
      caption.append(ask);
    }
    input.id = label.htmlFor; input.value = draft.value; input.disabled = busy;
    input.setAttribute('aria-describedby', 'worldPropertyState worldPropertyBlank worldPropertyMessage');
    section.append(caption, input, blank);
    input.addEventListener('input', () => {
      if (!owns()) return;
      draft.redo = undefined;
      change(input.value, draft.pending ? '后续编辑已保留。请先核对上次提交。' : '');
    });
  }
  if (draft.pending) button('worldPropertyRecheck', t('核对已保存的值'), recheck);
  const reviewButton = button('worldPropertyPreview', t('预览修改'), preview);
  reviewButton.hidden = undo && Boolean(draft.preview || draft.pending || draft.retired);
  const confirm = button('worldPropertyApply', undo ? t('确认撤销') : t('应用修改'), apply);
  if (input && !draft.pending) {
    reset = button('worldPropertyReset', t('还原草稿'), () => {
      const value = draft.redo ?? draft.original;
      draft.redo = draft.redo === undefined ? draft.value : undefined;
      input.value = value;
      change(value, draft.redo === undefined ? '草稿已恢复，请重新预览。' : '已还原为已保存的值。');
      input.focus();
    }, true);
  }
  button('worldPropertyCancel', undo ? t('取消撤销') : t('取消修改'), cancel, true);
  const stageButton = stage && button('worldPropertyStage', t('加入待提交修改'), stage, true);
  const reviewActions = stageButton ? [confirm, stageButton] : [confirm];
  for (const action of reviewActions) {
    action.setAttribute('aria-describedby', message.id);
    if (draft.preview) action.setAttribute('aria-details', 'worldPropertyDiff');
  }
  section.append(message, sourceDiff(node, draft.preview, undo), actions);
  parent.append(section);
  // Browser zoom can wrap the same text again without a focus change.
  const reflow = () => {
    for (const pane of section.querySelectorAll('pre, output')) revealChange(pane);
    // At the narrow breakpoint the dialog takes over scrolling from the inspector.
    // Keep the keyboard target in sight without moving a visible control.
    const active = document.activeElement;
    if (!section.contains(active) || !active.matches(':focus-visible')) return;
    const { left, top, width, height } = active.getBoundingClientRect();
    if (width && height && !active.contains(document.elementFromPoint(left + width / 2, top + height / 2))) {
      active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };
  window.addEventListener('resize', reflow);

  const editable = () => owns() && canSuggest() && draft.original === draft.value && input.value === draft.original.replace(/\r\n?/g, '\n');
  function refresh(checkingImpact = false) {
    if (disposed) return;
    if (!draft.preview) for (const action of reviewActions) action.removeAttribute('aria-details');
    if (!input || checkingImpact) {
      message.textContent = t(checkingImpact ? '正在核对使用这些配置的实例…' : draft.message);
      return;
    }
    const edited = draft.value !== draft.original;
    const uncertain = draft.pending || draft.retired;
    const label = uncertain ? t('待核对') : edited ? t('未保存') : t('与已保存值一致');
    if (state.textContent !== label) state.textContent = label;
    state.dataset.state = uncertain ? 'pending' : edited ? 'edited' : 'saved';
    const whitespace = propertyWhitespace(draft.value);
    if (blank.textContent !== whitespace) blank.textContent = whitespace;
    blank.hidden = !whitespace;
    if (busy) return;
    const excess = draft.value.length - MAX_PROPERTY_VALUE_LENGTH;
    input.setAttribute('aria-invalid', String(excess > 0));
    let status = draft.message && t(draft.message);
    if (excess > 0 && !uncertain) {
      status = t('草稿已完整保留。请缩短 {0} 个 UTF-16 单位后再预览，最多 {1} 个。', excess, MAX_PROPERTY_VALUE_LENGTH);
    } else if (draft.preview && confirm.disabled && stageButton) {
      status = stageButton.disabled ? t('当前无法应用此预览。请核对待提交修改和编辑状态。') : t('预览已就绪。请加入待提交修改，再一起预览和保存。');
    } else if (!status) {
      status = edited ? t('请先预览差异，再决定是否保存。') : t('输入新值后可预览差异。');
    }
    if (message.textContent !== status) message.textContent = status;
    if (reset) {
      reset.hidden = draft.original === draft.value && draft.redo === undefined;
      const label = draft.redo === undefined ? t('还原草稿') : t('恢复草稿');
      if (reset.textContent !== label) reset.textContent = label;
    }
    if (!port) return;
    if (!suggestion && editable() && port.available()) {
      const { worldId, baseRevision, objectId, objectRevision, sourceRevision, propertyPath } = draft.request;
      const target = { worldId, baseRevision, objectId, objectRevision, sourceRevision, propertyPath };
      function adopt(value) {
        if (!editable()) return false;
        draft.redo = undefined;
        input.value = value;
        change(value, '已采用到草稿。请预览后再应用。');
        input.focus();
      }
      const selection = { port, original: draft.original, current: editable, target, label: title, kind: draft.kind };
      assistant = attachAssistant?.({ ...selection, objectName, adopt });
      suggestion = setupPropertySuggestion({ ...selection, parent: section, take: adopt, occupancy(occupied) {
        if (!ask) return;
        ask.disabled = occupied;
        ask.title = occupied ? t('请先结束下方的 Lese 字段建议。') : '';
      } });
    }
    suggestion?.refresh();
    if (ask) ask.hidden = !assistant?.refresh();
  }
  function dispose() {
    disposed = true;
    window.removeEventListener('resize', reflow);
    assistant?.dispose();
    suggestion?.dispose();
  }
  return { refresh, dispose, openAssistant };
}
