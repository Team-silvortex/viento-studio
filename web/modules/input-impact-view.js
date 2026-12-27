// Plain text and semantic list items shared by the two review surfaces.
export function renderInputImpact(container, comparison, t, document) {
  container.hidden = !comparison;
  container.replaceChildren();
  if (!comparison) return;
  const section = (tag, text, className) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  };
  const add = (...args) => container.append(section(...args));
  add('h4', t('按键变化'));
  if (comparison.membersChanged) {
    add('p', t('场景成员已改动。请保存后在构建审阅中核对按键引用。'));
    return;
  }
  const { summary, changes } = comparison;
  if (summary.checkpoint === 'blocked') add('p', t('检查点的保存和继续将同时失效。请为两个动作分别设置独立按键。'), 'impact-warning');
  if (summary.checkpoint === 'ready') add('p', t('检查点保存和继续已分配独立按键。'));
  if (summary.changedReferences === null) add('p', t('场景计划不完整。仅比较按键，无法核对行为引用。'), 'impact-warning');
  else add('p', t('{0} 项变化，涉及 {1} 处已识别的动作引用。', summary.changeCount, summary.changedReferences));
  if (!summary.changeCount) add('p', t('两份映射的按键相同。'));
  if (changes.length) {
    const list = section('ul');
    const keys = items => items.length ? items.join(', ') : t('未绑定');
    for (const row of changes) {
      const item = section('li'), blocked = row.exclusive && row.status !== 'ready';
      const info = row.references === null ? [] : [t('{0} 处引用', row.references)];
      const sameKeys = row.before.length === row.after.length && row.before.every((key, i) => key === row.after[i]);
      const display = sameKeys ? keys(row.after) : keys(row.before) + ' → ' + keys(row.after);
      item.append(section('code', row.name), section('span', display,
        blocked || row.references && row.status === 'missing' ? 'impact-warning' : ''));
      if (info.length) item.append(section('small', info.join(' · ')));
      for (const shared of row.sharedKeys || []) {
        const { key, action, additional } = shared;
        item.append(section('small', additional
          ? t('{0} 与 {1} 及另外 {2} 个动作共用。', key, action, additional)
          : t('{0} 与 {1} 共用。', key, action), 'impact-conflict impact-warning'));
      }
      list.append(item);
    }
    container.append(list);
  }
  if (summary.unexaminedBindings) add('p', t('{0} 个行为绑定不在本次检查范围内。', summary.unexaminedBindings), 'impact-note');
}
