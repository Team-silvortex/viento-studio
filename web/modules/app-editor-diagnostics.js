import { createEditorDiagnostics } from '../../engine/editor-diagnostics.mjs';

const stamp = time => time.replace('T', ' ').replace(/\..*$/, '');

// Keep the log independent of list redraws and of the current UI language.
export function createEditorDiagnosticsView({ document, elements, requests, t, asUiMessage, messages }) {
  const { runtimeErrorPanelEl: panel, runtimeErrorListEl: list, runtimeErrorClearBtnEl: clearButton } = elements;
  const history = createEditorDiagnostics();
  // Keep static source labels independent of the transient translation
  // cache. Document names and raw request details never enter this set.
  const sourceLabels = new Set();
  function sourceKey(context) {
    const message = asUiMessage(context);
    if (!message?.key || message.values.length) return context;
    sourceLabels.add(message.key);
    return message.key;
  }
  const label = item => item.errorCode || (item.status ? 'HTTP ' + item.status : t('未标记'));

  function node(tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    if (text) element.textContent = text;
    return element;
  }

  function button(className, key, value, title, active) {
    const button = node('button', className, value);
    button.type = 'button';
    button.dataset.runtimeErrorFilter = key;
    button.title = title;
    if (active !== undefined) {
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    return button;
  }

  function summary({ count, groups, filter }) {
    const root = node('div', 'runtime-error-code-summary');
    root.appendChild(node('div', 'runtime-error-code-summary-title', t`错误码统计（${count}）`));
    const body = node('div', 'runtime-error-code-summary-body');
    const selected = groups.find(group => group.key === filter);
    if (selected) {
      const clear = button('runtime-error-code-summary-clear', '', t`清除筛选：${label(selected)}`, t('取消筛选'));
      clear.dataset.returnFilter = selected.key;
      body.appendChild(clear);
    }
    function buttons(entries) {
      const items = node('ul', 'runtime-error-code-summary-list');
      for (const group of entries) {
        const li = node('li', '');
        const active = group.key === filter;
        li.appendChild(button('runtime-error-code-summary-item', group.key, `${label(group)}（${group.count}）`,
          active ? t('取消筛选') : t('按该错误码筛选'), active));
        items.appendChild(li);
      }
      return items;
    }
    groups.sort((a, b) => b.count - a.count || label(a).localeCompare(label(b)));
    body.appendChild(buttons(groups.slice(0, 4)));
    if (groups.length > 4) {
      const more = node('details', 'runtime-error-code-summary-more');
      more.open = groups.slice(4).includes(selected) || Boolean(list.querySelector('.runtime-error-code-summary-more')?.open);
      more.appendChild(node('summary', 'runtime-error-code-summary-more-title', t`其余 ${groups.length - 4} 项`));
      more.appendChild(buttons(groups.slice(4)));
      body.appendChild(more);
    }
    root.appendChild(body);
    return root;
  }

  function row(item, filter) {
    const { error, contexts, status, errorCode, recent, requestId } = item;
    const entry = node('div', 'runtime-error-item');
    const source = contexts.map(key => sourceLabels.has(key) ? t(key) : key).join('，') || messages.runtimeContextDefault;
    entry.appendChild(node('div', 'runtime-error-item-context', t`来源：${source}`));
    const message = requests.getFriendlyRequestError(error, { includeAttempts: false });
    const count = item.count > 1 ? `（x${item.count}）` : '';
    const time = t`首次：${stamp(item.firstAt)}；最近：${stamp(item.lastAt)}`;
    entry.appendChild(node('div', 'runtime-error-item-summary', `${message}${count} · ${time}`));

    const parts = [
      status && t`状态：HTTP ${status}`, error?.statusText,
      requestId && !message.includes(requestId) && t`请求ID：${requestId}`,
      requests.extractRequestErrorPayloadMessage(error), error?.message,
      requests.summarizeRequestAttempts(error?.attempts), requests.summarizeAttemptFailureMeta(error?.attempts),
      t`最近${recent.length}次失败：${recent.map(stamp).join(' | ')}`,
    ];
    const detail = node('div', 'runtime-error-item-detail');
    const data = [...new Set(parts.filter(value => value && !message.includes(value)))];
    if (data.length) detail.textContent = data.join('；') + '；';
    const tag = errorCode ? t`错误码：${errorCode}` : status ? t`状态：HTTP ${status}` : t`代码：${label(item)}`;
    detail.appendChild(button('runtime-error-filter-tag', item.key, tag, t`按${tag}筛选`, item.key === filter));
    entry.appendChild(detail);
    return entry;
  }

  function render() {
    if (!panel || !list) return;
    const state = history.snapshot();
    const empty = !state.count;
    const active = document.activeElement;
    const key = active && list.contains(active) && (active.dataset.returnFilter || active.dataset.runtimeErrorFilter);
    const leaving = empty && active && panel.contains(active);
    panel.hidden = empty;
    panel.classList.toggle('is-hidden', empty);
    if (clearButton) clearButton.disabled = empty;
    if (empty) list.replaceChildren();
    else list.replaceChildren(summary(state), ...state.rows.map(item => row(item, state.filter)));
    // The code identifies the same filter across translated labels and
    // reordered rows. A background diagnostic must not steal editor focus.
    if (leaving) {
      const retry = elements.loadRetryBtnEl;
      (retry && !retry.hidden && !retry.disabled ? retry : elements.searchInput)?.focus();
    } else if (key) {
      const buttons = Array.from(list.querySelectorAll('.runtime-error-code-summary-item'));
      const next = buttons.find(item => item.dataset.runtimeErrorFilter === key);
      const more = next?.closest('details');
      if (more) more.open = true;
      (next || clearButton)?.focus();
    }
  }

  function report(context, error) {
    if (error == null) return '';
    const message = requests.getFriendlyRequestError(error);
    if (message) {
      history.record(sourceKey(context || messages.runtimeContextDefault), error);
      render();
    }
    return message;
  }

  function inspect(event) {
    const target = event.target?.closest('[data-runtime-error-filter]');
    if (!target || !list?.contains(target)) return;
    history.toggle(target.dataset.runtimeErrorFilter);
    render();
  }

  function clear() {
    history.clear();
    sourceLabels.clear();
    render();
  }

  return { report, inspect, render, clear };
}
