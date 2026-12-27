// The menu dialog owns the saved reference check. This subform owns only an
// unapplied button edit and a guard for its precise selection and input.
import { PROJECT_MENU_LIMITS } from '../../engine/project-menu.mjs';
import { projectMenuButtonCommands, projectMenuButtonLabelValid, projectMenuButtonIdValid } from '../../engine/project-menu-item-edit.mjs';

export function setupProjectMenuButtons({ container, prefix, translate, getSelection, onDirtyChange, onEdit }) {
  const document = container.ownerDocument;
  const node = tag => document.createElement(tag);
  const form = node('div'), tools = node('div'), note = node('p');
  container.className = 'project-menu-buttons';
  tools.className = 'project-menu-button-actions';
  form.className = 'project-menu-button-form';
  note.setAttribute('role', 'status');
  function button(parent, suffix) {
    const control = node('button');
    control.type = 'button'; control.className = 'doc-btn doc-btn-ghost';
    control.id = prefix + suffix; parent.append(control);
    return control;
  }
  function field(suffix, tag) {
    const label = node('label'), caption = node('span'), input = node(tag);
    input.id = prefix + suffix;
    label.append(caption, input); form.append(label);
    return { label, caption, input };
  }
  const rename = button(tools, 'EditLabel'), add = button(tools, 'AddAction'), remove = button(tools, 'Remove');
  const command = field('Action', 'select'), id = field('ActionId', 'input'), title = field('Label', 'input');
  id.input.type = title.input.type = 'text';
  id.input.maxLength = 48; id.input.spellcheck = false; title.input.maxLength = 320;
  const actions = node('div'); actions.className = tools.className;
  const apply = button(actions, 'UseButton'), cancel = button(actions, 'CancelButton');
  form.append(note, actions);
  container.append(tools, form);
  let draft = null, serial = 0, busy = false, available = false;
  const connected = () => document.body.contains(container)
    && [rename, add, remove, apply, cancel, id.input, title.input, command.input].every(control => container.contains(control));
  const dirty = () => Boolean(draft);
  const current = () => connected() && getSelection();
  const same = (a, b) => Boolean(a && b && a.itemId === b.itemId && a.signature === b.signature && a.mode === b.mode);
  function values() {
    const { action, source } = draft;
    if (action === 'remove') return { itemId: source.itemId };
    if (action === 'label') return { itemId: source.itemId, label: title.input.value };
    return { itemId: id.input.value, label: title.input.value, command: command.input.value };
  }
  function problem() {
    if (!same(current(), draft.source)) return '菜单来源已变化。请保留需要的输入，取消后重新读取。';
    if (draft.action === 'remove') return '';
    const { itemId, label, command } = values();
    if (draft.action === 'append') {
      if (!projectMenuButtonCommands(draft.source.mode).includes(command)) return '请选择按钮操作。';
      if (!projectMenuButtonIdValid(itemId) || draft.source.items.some(row => row.id === itemId))
        return '请输入唯一的按钮标识，以小写字母开头，最多 48 个小写字母、数字或下划线。';
    }
    if (!projectMenuButtonLabelValid(label)) return '按钮文字需含非空白字符，最多 160 个字符，不能包含控制字符。';
    return '';
  }
  function render() {
    const selected = current();
    tools.hidden = dirty(); form.hidden = !dirty();
    rename.textContent = translate('修改按钮文字');
    add.textContent = translate('添加操作按钮');
    remove.textContent = translate('移除按钮');
    rename.disabled = busy || !available || !selected || dirty();
    add.disabled = rename.disabled || selected.items.length >= PROJECT_MENU_LIMITS.items;
    remove.disabled = rename.disabled || selected.items.length <= 1;
    if (!draft) return;
    const { action, source } = draft;
    const adding = action === 'append', removing = action === 'remove';
    command.label.hidden = id.label.hidden = !adding;
    title.label.hidden = removing;
    title.caption.textContent = adding ? translate('按钮文字') : translate('按钮文字 · {0}', source.itemId);
    id.caption.textContent = translate('操作按钮标识');
    command.caption.textContent = translate('新按钮操作');
    if (adding) {
      const labels = { resume: '继续游戏', finish: '结束游戏', restart: '重新开始（默认空覆盖）' };
      for (const option of command.input.children) option.textContent = translate(labels[option.value] || '请选择按钮操作');
    }
    const issue = problem();
    note.textContent = issue ? translate(issue) : removing ? translate('从草稿中移除「{0}」及其操作？', source.item.label)
      : translate('修改只填入当前草稿，仍需审阅并保存。');
    apply.textContent = translate(removing ? '确认移除' : '填入按钮');
    apply.disabled = busy || Boolean(issue) || !available || (action === 'label' && title.input.value === source.item.label);
    cancel.textContent = translate('取消'); cancel.disabled = busy;
    id.input.disabled = command.input.disabled = busy || !adding;
    title.input.disabled = busy || removing;
  }
  function begin(action, button) {
    const source = current();
    if (!source || !available || busy || draft || button.disabled) return;
    draft = { action, source, button }; serial++;
    title.input.value = action === 'label' ? source.item.label : '';
    id.input.value = '';
    command.input.replaceChildren();
    if (action === 'append') {
      for (const value of ['', ...projectMenuButtonCommands(source.mode)]) {
        const option = node('option'); option.value = value; command.input.append(option);
      }
      command.input.value = '';
    }
    onDirtyChange();
    (action === 'append' ? command.input : action === 'remove' ? cancel : title.input).focus();
  }
  for (const [control, action] of [[rename, 'label'], [add, 'append'], [remove, 'remove']]) {
    control.addEventListener('click', () => begin(action, control));
  }
  for (const control of [id.input, command.input, title.input]) {
    control.addEventListener(control === command.input ? 'change' : 'input', () => {
      if (!draft || !connected()) return;
      serial++; render();
    });
  }
  function clear() {
    serial++; draft = null; id.input.value = title.input.value = '';
    command.input.replaceChildren(); onDirtyChange();
  }
  cancel.addEventListener('click', () => {
    if (!draft || busy || !connected()) return;
    const origin = draft.button;
    clear(); if (connected() && !origin.disabled) origin.focus();
  });
  apply.addEventListener('click', async () => {
    if (!draft || busy || !available || apply.disabled || problem()) return;
    const input = values(), original = draft, ticket = ++serial;
    const isCurrent = () => ticket === serial && original === draft && same(current(), original.source)
      && JSON.stringify(values()) === JSON.stringify(input);
    busy = true; render();
    try {
      const applied = await onEdit(original.action, input, { isCurrent });
      if (applied && isCurrent()) clear();
    } finally {
      busy = false;
      if (connected()) render();
    }
  });
  return Object.freeze({ dirty, refresh(enabled) { available = enabled; render(); } });
}
