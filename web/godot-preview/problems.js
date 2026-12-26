import { t } from '/i18n/index.js';

const el = id => document.getElementById(id);

// A row, the task reader and keyboard navigation use the original problem
// index. Entries without an indexed source stay readable but cannot navigate.
export function setupProblems({ beforeNavigate, reveal, activate }) {
  const list = el('problems'), select = el('problemIndex');
  let owner, cache, items = [], linked = [], current = -1;
  function mark(index, scroll = false) {
    current = index;
    list.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const row = list.children[index];
    if (!row || !items[index]) return;
    select.value = String(index);
    row.setAttribute('aria-current', 'true');
    if (scroll) row.scrollIntoView({ block: 'nearest' });
  }
  function open(index, automatic = false) {
    const expected = owner, target = items[index];
    if (!target?.sourcePath) return;
    const resume = () => {
      if (owner !== expected || items[index]?.sourcePath !== target.sourcePath || items[index].line !== target.line) return;
      activate();
      mark(index, true);
      reveal(target.sourcePath, target.line, true);
    };
    if (automatic || !beforeNavigate(resume)) resume();
  }
  function move(delta) {
    if (!linked.length) return;
    const next = delta > 0 ? linked.find(i => i > current) ?? linked[0]
      : linked.findLast(i => i < current) ?? linked.at(-1);
    open(next);
  }
  select.onchange = () => mark(Number(select.value));
  el('prevProblem').onclick = () => move(-1);
  el('nextProblem').onclick = () => move(1);
  document.addEventListener('keydown', event => {
    if (event.key !== 'F8' || event.metaKey || event.altKey || event.ctrlKey || event.isComposing
      || !linked.length || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    move(event.shiftKey ? -1 : 1);
  });
  function render(job) {
    const data = job?.diagnostics || [];
    const key = JSON.stringify(data);
    if (owner === job?.jobId && cache === key) return;
    if (owner !== job?.jobId) { current = -1; list.scrollTop = 0; }
    owner = job?.jobId;
    cache = key;
    items = data;
    linked = [];
    el('problemCount').textContent = items.length;
    el('problemCount').classList.toggle('alert', items.length > 0);
    select.replaceChildren(...items.map((_, i) => new Option(t('问题 {0}', i + 1), String(i))));
    select.hidden = items.length < 2;
    list.replaceChildren();
    if (!items.length) {
      const note = document.createElement('p');
      note.textContent = t('暂无问题');
      list.append(note);
    }
    items.forEach(({ message, sourcePath, line }, index) => {
      const row = document.createElement(sourcePath ? 'button' : 'div');
      row.className = 'problem';
      row.textContent = message;
      if (sourcePath) {
        linked.push(index);
        const location = document.createElement('code');
        location.textContent = sourcePath + ':' + line;
        row.append(location);
        row.onclick = () => open(index);
      }
      list.append(row);
    });
    el('prevProblem').hidden = el('nextProblem').hidden = linked.length < 2;
    el('prevProblem').title = t('上一个问题') + ' (Shift+F8)';
    el('nextProblem').title = t('下一个问题') + ' (F8)';
    mark(current);
  }
  return { render, open, translate() { cache = null; } };
}
