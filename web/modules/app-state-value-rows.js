// The menu and behavior forms own distinct drafts. They share only scalar
// input mechanics and captions. Preserve the original value when a textarea
// normalizes CRLF on display and a different key is edited.
export function createStateValueRows({ node, list, translate, enabled, onEdit, multiline = false }) {
  let serial = 0;
  const rows = [];
  const rawValue = row => row.value.input.value === row.display ? row.raw : row.value.input.value;
  const owns = row => rows.includes(row) && list.contains(row.wrapper);
  function field(wrapper, suffix, tag = 'input') {
    const label = node('label'), caption = node('span'), input = node(tag, suffix); label.append(caption, input); wrapper.append(label); return { caption, input };
  }
  function addRow(key = '', value, type = '') {
    const index = serial++, wrapper = node('div'); wrapper.className = 'state-value-row';
    const row = { serial: index, wrapper, key: field(wrapper, `Row${index}Key`), type: field(wrapper, `Row${index}Type`, 'select'), value: field(wrapper, `Row${index}Value`, type === 'boolean' ? 'select' : 'input'), remove: node('button', `Row${index}Remove`) };
    for (const [value, label] of [['', '请选择值类型'], ['boolean', '布尔值'], ['number', '数值'], ['string', '文本']]) { const option = node('option'); option.value = value; option.dataset.label = label; row.type.input.append(option); }
    row.type.input.value = type; row.key.input.value = key; row.key.input.maxLength = 64;
    function configureValue(nextType, nextValue = '') {
      const area = multiline && nextType === 'string';
      const replacement = node(nextType === 'boolean' ? 'select' : area ? 'textarea' : 'input', `Row${index}Value`);
      if (nextType === 'boolean') for (const value of ['', 'true', 'false']) { const option = node('option'); option.value = value; option.textContent = value || translate('请选择布尔值'); replacement.append(option); }
      else { if (area) replacement.rows = 2; else replacement.type = 'text'; replacement.spellcheck = false; replacement.maxLength = 4096; }
      const previous = row.value.input; previous.parentElement.replaceChildren(row.value.caption, replacement); row.value.input = replacement; replacement.value = nextValue;
      row.raw = nextValue; row.display = replacement.value;
      replacement.addEventListener(nextType === 'boolean' ? 'change' : 'input', () => {
        if (owns(row) && row.value.input === replacement) onEdit();
      });
    }
    configureValue(type, value === undefined ? '' : String(value));
    row.remove.type = 'button'; row.remove.className = 'doc-btn doc-btn-ghost'; wrapper.append(row.remove); list.append(wrapper); rows.push(row);
    row.key.input.addEventListener('input', () => { if (owns(row)) onEdit(); });
    row.type.input.addEventListener('change', () => {
      if (!owns(row)) return;
      if (enabled()) configureValue(row.type.input.value);
      onEdit();
    });
    row.remove.addEventListener('click', () => {
      if (!owns(row) || !enabled()) return;
      rows.splice(rows.indexOf(row), 1); wrapper.remove(); onEdit('remove');
    });
    return row;
  }
  function replaceRows(values) {
    rows.splice(0).forEach(row => row.wrapper.remove());
    for (const [key, value] of Object.entries(values)) addRow(key, value, typeof value);
  }
  function refreshRows(locked) {
    for (const row of rows) {
      row.key.caption.textContent = translate('状态键'); row.type.caption.textContent = translate('值类型'); row.value.caption.textContent = translate('状态值'); row.remove.textContent = translate('移除此值');
      for (const option of row.type.input.children) option.textContent = translate(option.dataset.label);
      if (row.value.input.tagName === 'SELECT') row.value.input.children[0].textContent = translate('请选择布尔值');
      for (const element of [row.key.input, row.type.input, row.value.input, row.remove]) element.disabled = locked;
    }
  }
  return Object.freeze({ rows, field, addRow, replaceRows, refreshRows, rawValue });
}
