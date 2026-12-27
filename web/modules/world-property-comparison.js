import { t } from '../i18n/index.js';

// Describe invisible characters separately. The author's text, selection
// and the exact source diff must still contain the original characters.
export function propertyWhitespace(value) {
  if (!value) return t('（空字符串）');
  if (value.trim()) return '';
  let spaces = 0, tabs = 0, breaks = 0, other = 0;
  for (const ch of value.replace(/\r\n/g, '\n')) {
    if (ch === ' ') spaces++;
    else if (ch === '\t') tabs++;
    else if (ch === '\r' || ch === '\n') breaks++;
    else other++;
  }
  return [spaces && t('空格 {0}', spaces), tabs && t('制表符 {0}', tabs),
    breaks && t('换行 {0}', breaks), other && t('其他空白 {0}', other)].filter(Boolean).join(' · ');
}

function emptyValue() {
  const empty = document.createElement('span');
  empty.className = 'world-property-empty';
  empty.textContent = t('（空字符串）');
  return empty;
}

export function propertyValueCell(node, label, value) {
  const cell = node('td', '');
  if (!value) { cell.append(emptyValue()); return cell; }
  if (!value.trim()) {
    cell.append(node('span', propertyWhitespace(value), 'world-property-empty'));
    return cell;
  }
  if (value.length > 64 || value.split('\n', 4).length > 3) {
    const toggle = node('button', '', 'doc-btn doc-btn-ghost world-field-toggle');
    toggle.type = 'button';
    function expand(open) {
      toggle.textContent = open ? t('收起全文') : t('展开全文');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', toggle.textContent + ' · ' + label);
    }
    expand(false);
    toggle.addEventListener('click', () => expand(toggle.getAttribute('aria-expanded') !== 'true'));
    cell.append(toggle);
  }
  cell.append(node('span', value));
  return cell;
}

// Scroll only the value pane, never the surrounding editor or page.
// A long shared prefix otherwise hides a change at the end of a paragraph.
export function revealChange(target) {
  const point = target.querySelector('mark');
  if (!point || !target.clientHeight || target.scrollHeight <= target.clientHeight) return;
  const rect = point.getBoundingClientRect();
  const offset = rect.top - target.getBoundingClientRect().top;
  if (rect.height <= target.clientHeight
    ? offset >= 0 && offset + rect.height <= target.clientHeight
    : offset <= 0 && offset + rect.height >= target.clientHeight) return;
  target.scrollTop += offset - target.clientHeight / 3;
}

export function setupComparisonPane(target, label) {
  target.tabIndex = 0;
  target.setAttribute('aria-label', label);
  if (target.tagName === 'PRE') target.setAttribute('role', 'region');
  else target.setAttribute('aria-live', 'off');
  // Recalculate after wrapping changes at a different zoom level.
  target.addEventListener('focus', () => revealChange(target));
}

// Keep the original strings intact. Highlight the changed span between the
// common prefix and suffix without splitting Unicode surrogate pairs.
export function showPropertyChange(before, after, left, right) {
  const a = Array.from(left), b = Array.from(right);
  let start = 0, end = 0;
  while (start < a.length && a[start] === b[start]) start++;
  while (end < Math.min(a.length, b.length) - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  for (const [target, chars] of [[before, a], [after, b]]) {
    target.replaceChildren();
    const hint = target.parentElement?.querySelector('.world-property-space');
    if (hint) {
      const text = chars.length ? propertyWhitespace(target === before ? left : right) : '';
      hint.textContent = text;
      hint.hidden = !text;
    }
    if (!chars.length) {
      target.append(emptyValue());
      continue;
    }
    const append = (tag, from, to) => {
      if (from >= to && tag !== 'mark') return;
      const part = document.createElement(tag);
      part.textContent = chars.slice(from, to).join('');
      target.append(part);
      if (tag === 'mark') target.ownerDocument?.defaultView?.requestAnimationFrame?.(() => revealChange(target));
    };
    append('span', 0, start);
    if (left !== right) append('mark', start, chars.length - end);
    append('span', chars.length - end, chars.length);
  }
}
