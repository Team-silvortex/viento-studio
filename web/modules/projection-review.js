// Review the same form values on reload and before Save. Nothing here can
// open a source file, change the World or submit a command.
export function projectionReviewView({ el, node, t, decide }) {
  const label = row => t(row.id === null ? '投影名称' : row.label);
  const text = (row, value) => {
    if (value === '') return t('（空）');
    if (row.type === 'boolean') return t(value ? '是' : '否');
    if (row.controls) return t(value === 'arrows' ? '方向键' : '无内置控制');
    return String(value);
  };
  function values(row) {
    const item = node('li');
    item.dataset.path = row.path;
    item.append(node('strong', label(row)), node('span', t('已保存：{0}', text(row, row.before))),
      node('span', t('草稿：{0}', text(row, row.after))));
    return item;
  }
  function conflicts(rows, disabled) {
    el('objectProjectionConflicts').hidden = !rows.length;
    const list = el('objectProjectionChoices');
    const active = list.ownerDocument.activeElement;
    const focused = list.contains(active) ? active : null;
    const path = focused?.parentElement?.dataset.path;
    let restore;
    list.replaceChildren();
    for (const row of rows) {
      const item = values(row);
      for (const useSaved of [false, true]) {
        const title = t(useSaved ? '采用已保存值' : '保留我的修改');
        const btn = node('button', title, 'doc-btn doc-btn-ghost');
        btn.type = 'button'; btn.disabled = disabled;
        btn.dataset.choice = useSaved ? 'saved' : 'draft';
        btn.setAttribute('aria-label', t('{0} · {1}', label(row), title));
        btn.addEventListener('click', () => decide(row, useSaved));
        item.append(btn);
        if (path === row.path && btn.dataset.choice === focused?.dataset.choice && !disabled) restore = btn;
      }
      list.append(item);
    }
    restore?.focus();
  }
  function preview(review, instanceActions) {
    const list = el('objectProjectionDiff'), panel = el('objectProjectionImpact');
    list.replaceChildren();
    list.hidden = !review?.changes?.length;
    if (!list.hidden) for (const row of review.changes) list.append(values(row));
    renderProjectionImpact(panel, review?.impact, node, t, instanceActions);
  }
  return { conflicts, preview };
}

export function focusProjectionOccurrence(panel, { projectionScene, projectionInstance, projectionField }) {
  for (const button of panel.querySelectorAll('[data-projection-field]')) {
    const data = button.dataset;
    if (data.projectionScene === projectionScene && data.projectionInstance === projectionInstance
      && data.projectionField === projectionField) {
      button.focus({ preventScroll: true });
      return;
    }
  }
}

// Keep hundreds of instance actions from trapping Tab inside the review.
// The list itself retains native scrolling, including Home and End.
function navigateInstances(entries, hint) {
  const buttons = [...entries.querySelectorAll('[data-projection-field]')].filter(button => !button.disabled);
  if (buttons.length < 2) return;
  let cursor = buttons[0];
  for (const button of buttons) {
    button.tabIndex = button === cursor ? 0 : -1;
    button.setAttribute('aria-describedby', hint.id);
    button.addEventListener('focus', () => {
      cursor.tabIndex = -1;
      cursor = button;
      button.tabIndex = 0;
    });
  }
  entries.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
    const i = buttons.indexOf(event.target);
    if (i < 0) return;
    const last = buttons.length - 1;
    const next = { ArrowUp: Math.max(0, i - 1), ArrowDown: Math.min(last, i + 1), Home: 0, End: last }[event.key];
    if (!Number.isInteger(next)) return;
    event.preventDefault();
    buttons[next].focus();
    buttons[next].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  hint.hidden = false;
}

export function renderProjectionImpact(panel, impact, node, t, instanceActions) {
  const previous = panel.querySelector('ul'), top = previous?.scrollTop;
  const focused = panel.ownerDocument.activeElement;
  const restore = previous?.contains(focused) && focused.dataset.projectionField ? focused.dataset : null;
  panel.replaceChildren();
  panel.hidden = !impact;
  if (!impact) return;
  panel.className = 'projection-impact';
  const { pending, affected, fields } = impact;
  panel.append(node('h4', t('共享配置对场景的影响')));
  if (pending) return panel.append(node('p', t('正在核对使用这些配置的实例…')));
  if (!affected) return panel.append(node('p', t('无法核对场景引用，保存后可能影响其他实例。'), 'projection-warning'));
  panel.append(node('p', t('仅核对已登记的普通 2D 场景，不含组合配方。'), 'build-hint'));
  if (impact.incomplete) {
    panel.append(node('p', t('清单不完整，还有文档未能核实。以下仅列出已确认的影响。'), 'projection-warning'));
  }
  let hint;
  if (instanceActions) {
    hint = node('p', t('在实例按钮上用 ↑ ↓ 切换，Home 和 End 跳到首尾，Tab 离开列表。'), 'build-hint');
    hint.id = 'projectionActionKeys'; hint.hidden = true;
    panel.append(hint);
  }
  panel.append(node('p', t('跟随修改的实例：{0} · 保持原值的实例：{1}', affected.length, impact.unchanged)));
  if (!affected.length) return;
  const labels = new Map(fields.map(row => [row.id, t(row.label)]));
  const entries = node('ul'); entries.tabIndex = 0;
  for (const row of affected) {
    const entry = node('li');
    entry.append(node('b', t('{0} · 实例 {1}', row.sceneName || row.sourcePath, row.actorIndex + 1)),
      node('strong', row.keys.map(key => labels.get(key)).join(' · ')),
      node('span', row.sourcePath), node('code', row.instanceId));
    instanceActions?.(entry, row);
    entries.append(entry);
  }
  panel.append(entries);
  if (hint) navigateInstances(entries, hint);
  if (top) entries.scrollTop = top;
  if (restore) focusProjectionOccurrence(entries, restore);
  else if (previous && focused === previous) entries.focus({ preventScroll: true });
}
