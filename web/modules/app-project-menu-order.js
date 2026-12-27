import { setupProjectMenuButtons } from './app-project-menu-buttons.js';
import { parseProjectMenuItems } from '../../engine/project-menu.mjs';

// Scene mode retains its existing directory-assisted diagnostics. In paused
// mode expose button editing only for a valid resume/finish menu.
export function supportsProjectMenuOrder(mode, itemsJson) {
  if (mode === 'scene') return true;
  if (mode !== 'paused') return false;
  try { parseProjectMenuItems(itemsJson, { displayMode: mode }); return true; }
  catch { return false; }
}

// The order picker owns only its selection. Hosts recheck the exact directory
// and draft before asking the ordinary parameter editor to apply one move.
export function setupProjectMenuOrder({ container, prefix, translate, isDirty, onMove, onEdit, onDirtyChange }) {
  const document = container.ownerDocument;
  const node = tag => document.createElement(tag);
  const label = node('label'), caption = node('span'), select = node('select'), note = node('p');
  const up = node('button'), down = node('button');
  container.className = 'project-menu-order';
  select.id = prefix + 'Order'; label.append(caption, select); container.append(label, up, down, note);
  let selected = '', signature = '', locked = true, serial = 0;
  const attached = () => document.body.contains(container) && [select, up, down].every(element => container.contains(element));
  const options = () => Array.from(select.children, option => option.value);
  const current = () => attached() && select.value === selected;
  const editor = node('section');
  container.append(editor);
  let entries = [], mode = '';
  const buttons = setupProjectMenuButtons({ container: editor, prefix, translate, onEdit, onDirtyChange,
    getSelection: () => {
      const item = entries.find(row => row.id === selected);
      return current() && item && { itemId: selected, item, items: entries, mode, signature };
    } });
  function update() {
    const ids = options(), index = ids.indexOf(selected);
    select.disabled = locked || !ids.length;
    up.disabled = locked || index <= 0;
    down.disabled = locked || index < 0 || index === ids.length - 1;
  }
  select.addEventListener('change', () => {
    serial++;
    if (!locked && attached() && options().includes(select.value)) selected = select.value;
    else select.value = selected;
    update();
  });
  for (const [button, suffix, direction] of [[up, 'MoveUp', 'up'], [down, 'MoveDown', 'down']]) {
    button.id = prefix + suffix; button.type = 'button'; button.className = 'doc-btn doc-btn-ghost';
    button.addEventListener('click', () => {
      if (locked || button.disabled || !current() || isDirty() || buttons.dirty()) return;
      const itemId = selected, ticket = ++serial;
      const isCurrent = () => ticket === serial && selected === itemId && current() && !isDirty() && !buttons.dirty();
      void onMove({ itemId, direction }, { isCurrent });
    });
  }
  function refresh(items, disabled, displayMode) {
    entries = items; mode = displayMode;
    const key = JSON.stringify(items.map(item => [item.id, item.label, item.command]));
    if (signature !== key) {
      signature = key; serial++; select.replaceChildren();
      for (const [index, item] of items.entries()) {
        const option = node('option');
        option.value = item.id; option.textContent = (index + 1) + '. ' + item.label + ' · ' + item.id + (item.id === item.command ? '' : ' · ' + item.command);
        select.append(option);
      }
      select.size = Math.max(2, items.length);
      if (!items.some(item => item.id === selected)) selected = items[0]?.id || '';
      select.value = selected;
    }
    container.hidden = !items.length && !buttons.dirty();
    caption.textContent = translate('菜单按钮顺序');
    up.textContent = translate('上移'); down.textContent = translate('下移');
    const dirty = isDirty();
    note.textContent = translate(dirty ? '请先填入或放弃未应用的状态值，再调整菜单。' : '可修改按钮文字、添加操作或调整顺序。修改只填入当前草稿。');
    note.hidden = buttons.dirty();
    locked = disabled || dirty || buttons.dirty();
    buttons.refresh(!disabled && !dirty && Boolean(items.length));
    update();
  }
  function restore(itemId, focus) {
    if (locked || !attached() || !options().includes(itemId)) return;
    select.value = selected = itemId;
    update(); if (focus) select.focus();
  }
  return Object.freeze({ refresh, restore, dirty: buttons.dirty });
}
