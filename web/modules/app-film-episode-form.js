import { newFilmAsset, newFilmCue, newFilmShot } from '../../engine/film-episode.mjs';

const CUE_KINDS = { dialogue: '对白', music: '配乐', ambient: '环境声', foley: '拟音' };
const SECTIONS = {
  episode: { label: '单集制作卡' },
  shots: { label: '镜头编排', row: 'Shot', list: '镜头顺序', add: '添加镜头', remove: '移除镜头', max: 256,
    empty: '添加第一个镜头。可用上移和下移调整顺序，声音提示会跟随镜头。',
    note: '镜头标识用于关联声音。更改标识或移除镜头后，请检查对应的声音提示。' },
  cues: { label: '声音提示', row: 'Cue', list: '提示列表', add: '添加声音提示', remove: '移除声音提示', max: 512,
    empty: '添加后可填写声音类别和起止时间。', note: '起止时间以所属镜头的开头为零点。' },
  assets: { label: '素材登记', row: 'Asset', list: '素材清单', add: '添加素材登记', remove: '移除素材登记', max: 512,
    empty: '尚未登记素材。', note: '选择画面或声音素材时会自动添加登记。替换素材后，旧登记仍保留。' },
};
const upper = text => text[0].toUpperCase() + text.slice(1);
const seconds = ms => ms / 1000;
const validMs = ms => Number.isInteger(ms) && ms > 0 && ms <= 86400000;

// The caller owns the draft and its review lifecycle. Selection, focus, locale
// changes and the first click on Remove are local UI state only.
export function setupFilmEpisodeForm({ container, episode, directory, translate, onChange }) {
  const document = container.ownerDocument;
  const selected = { shots: 0, cues: 0, assets: 0 };
  const used = new Set([...episode.shots.map(row => row.id), ...episode.cues.flatMap(row => [row.id, row.shotId])]);
  const assetNames = new Map(directory.assets.map(asset => [asset.id, asset.name]));
  let section = 'episode', disposed = false;
  let captions = [], updateList = () => {}, cancelRemoval = () => {};
  function element(parent, tag, className = '', id = '') {
    const child = document.createElement(tag);
    if (className) child.className = className;
    if (id) child.id = 'filmEdit' + id;
    parent.append(child);
    return child;
  }
  function caption(control, key, ...args) {
    const refresh = () => { control.textContent = translate(key, ...args); };
    captions.push(refresh); refresh();
  }
  function listen(control, event, handler) {
    control.addEventListener(event, () => {
      if (disposed || control.disabled || control.closest?.('fieldset[disabled]')) return;
      if (document.body.contains(container) && container.contains(control)) handler();
    });
  }
  function button(parent, suffix, key, handler) {
    const control = element(parent, 'button', 'doc-btn doc-btn-ghost', suffix);
    control.type = 'button';
    caption(control, key);
    listen(control, 'click', handler);
    return control;
  }
  function optionsFor(rows) {
    const counts = new Map();
    for (const { name } of rows) counts.set(name, (counts.get(name) || 0) + 1);
    return rows.map(({ id, name }) => [id, name && counts.get(name) === 1 ? name : [name, id].filter(Boolean).join(' · ')]);
  }
  const documents = type => optionsFor(directory.documents.filter(row => row.type === type));
  const media = (...kinds) => optionsFor(directory.assets.filter(row => !kinds.length || kinds.includes(row.kind)));
  function linkAsset(assetId) {
    if (!assetId || episode.assets.length >= SECTIONS.assets.max || episode.assets.some(row => row.assetId === assetId)) return;
    episode.assets.push(newFilmAsset(assetId));
  }
  function fields(parent, row, prefix = '') {
    const grid = element(parent, 'div', 'film-fields');
    function field(key, label, options = {}) {
      const { choices, multi, check, max, min = 1, wide = false } = options;
      const wrapper = element(grid, 'label', wide ? 'film-span' : '');
      caption(element(wrapper, 'span'), label);
      const input = element(wrapper, choices ? 'select' : multi ? 'textarea' : 'input', '', prefix + upper(key));
      if (choices) {
        function option(value, text, localize = false) {
          const entry = element(input, 'option');
          entry.value = value;
          if (localize) caption(entry, text);
          else entry.textContent = text;
          return entry;
        }
        if (key !== 'kind') option('', '未选择', true);
        for (const [value, name] of choices) option(value, name, key === 'kind');
        // Never coerce a missing reference to another choice on open.
        if (row[key] && !choices.some(([id]) => id === row[key])) {
          caption(option(row[key], ''), '引用失效 · {0}', row[key]);
        }
      } else if (check) {
        wrapper.className = 'film-checkbox';
        input.type = 'checkbox';
        input.checked = row[key];
      } else if (max) {
        input.type = 'text';
        input.inputMode = 'numeric';
      } else {
        input.maxLength = key === 'id' || key === 'episodeId' ? 64 : multi ? 4096 : 160;
        if (multi) input.rows = 2;
      }
      if (!check) input.value = String(row[key] ?? '');
      function validity() {
        if (max) input.setAttribute('aria-invalid', String(!Number.isInteger(row[key]) || row[key] < min || row[key] > max));
      }
      validity();
      listen(input, choices || check ? 'change' : 'input', () => {
        // Preserve partial numeric input across row/tab switches. The domain
        // rejects unfinished values, including a blank start time.
        let next = check ? input.checked : input.value;
        if (max && /^\d+$/.test(next) && Number.isSafeInteger(Number(next))) next = Number(next);
        if (next === row[key]) return;
        if (key === 'id') used.add(next);
        row[key] = next;
        if (key === 'assetId' && prefix !== 'Asset') linkAsset(next);
        validity(); cancelRemoval();
        if (['id', 'assetId', 'durationMs', 'frame', 'action', 'kind', 'shotId'].includes(key)) updateList();
        if (['budgetMs', 'durationMs', 'assetId', 'id'].includes(key)) updateSummary();
        onChange();
      });
    }
    return {
      field,
      note: (key, label, wide = false) => field(key, label, { multi: true, wide }),
      choose: (key, label, choices) => field(key, label, { choices }),
      time: (key, label, min = 1) => field(key, label, { min, max: 86400000 }),
      check: (key, label) => field(key, label, { check: true }),
    };
  }
  function overview() {
    const { field, note, choose, time } = fields(panel, episode);
    field('title', '单集标题', { wide: true });
    field('episodeId', '单集标识'); field('version', '单集版本');
    field('language', '对白语言'); time('budgetMs', '时长预算（毫秒）');
    field('width', '画面宽度（像素）', { max: 16384 }); field('height', '画面高度（像素）', { max: 16384 });
    choose('leadId', '主角', documents('character')); choose('seriesId', '系列手册（可选）', documents('document'));
    note('goal', '一句话目标', true); note('previous', '前情提要'); note('ending', '结局');
  }
  function details(parent, row) {
    const { field, note, choose, time, check } = fields(parent, row, SECTIONS[section].row);
    if (section === 'shots') {
      field('id', '镜头标识'); choose('sceneId', '剧本场次', documents('scene'));
      time('durationMs', '预计时长（毫秒）'); check('required', '必拍镜头');
      note('before', '前置状态', true); note('action', '动作'); note('result', '结果');
      choose('assetId', '画面素材', media('image', 'video')); choose('propId', '道具', documents('prop'));
      note('frame', '画面描述'); note('camera', '取景与运镜');
      choose('locationId', '拍摄地点', documents('location')); choose('speakerId', '说话人', documents('character'));
      note('dialogue', '对白或字幕'); note('continuity', '连续性备注');
    } else if (section === 'cues') {
      field('id', '提示标识');
      choose('shotId', '所属镜头', episode.shots.flatMap((shot, i) => shot.id ? [[shot.id, (i + 1) + '. ' + shot.id]] : []));
      choose('kind', '声音类别', Object.entries(CUE_KINDS)); choose('assetId', '音频素材', media('audio'));
      time('startMs', '起点（毫秒）', 0); time('endMs', '终点（毫秒）');
      note('fade', '淡入淡出意图'); note('note', '声音备注');
    } else {
      choose('assetId', '已登记素材', media()); field('version', '素材版本');
      note('origin', '素材出处', true); note('usage', '使用范围', true);
    }
  }
  function nextId(prefix) {
    for (let i = 1; ; i++) {
      const id = prefix + String(i).padStart(2, '0');
      if (!used.has(id)) { used.add(id); return id; }
    }
  }
  function addRow() {
    if (section === 'shots') return newFilmShot(nextId('S'));
    if (section === 'assets') return newFilmAsset('');
    const cue = newFilmCue(nextId('C'));
    const shot = episode.shots[selected.shots];
    if (shot) {
      cue.shotId = shot.id;
      if (validMs(shot.durationMs)) cue.endMs = Math.min(shot.durationMs, cue.endMs);
    }
    return cue;
  }
  function rowName(row, index) {
    let name;
    if (section === 'shots') {
      const length = validMs(row.durationMs) ? seconds(row.durationMs) + ' s' : '—';
      name = [row.id || translate('未命名镜头'), length, row.action || row.frame].filter(Boolean).join(' · ');
    } else if (section === 'cues') {
      name = [row.id || translate('未命名提示'), Object.hasOwn(CUE_KINDS, row.kind) ? translate(CUE_KINDS[row.kind]) : row.kind, row.shotId].filter(Boolean).join(' · ');
    } else name = assetNames.get(row.assetId) || row.assetId || translate('未选择');
    return (index + 1) + '. ' + name.slice(0, 120);
  }
  function collection() {
    const config = SECTIONS[section], rows = episode[section], index = selected[section], row = rows[index];
    if (section === 'cues') {
      const { check } = fields(panel, episode);
      check('noVoice', '本集无配音'); check('noMusic', '本集无配乐');
    }
    const body = element(panel, 'div', 'film-collection');
    const sidebar = element(body, 'div', 'film-sidebar');
    const label = element(sidebar, 'label');
    caption(element(label, 'span'), config.list);
    const list = element(label, 'select', 'film-list', config.row + 'List');
    list.size = 7;
    list.disabled = !rows.length;
    rows.forEach((item, i) => {
      const option = element(list, 'option');
      option.value = String(i); option.textContent = rowName(item, i);
    });
    list.value = String(index);
    updateList = () => { if (row) list.children[index].textContent = rowName(row, index); };
    const focusList = () => container.querySelector('#filmEdit' + config.row + 'List')?.focus();
    listen(list, 'change', () => {
      const target = Number(list.value);
      if (rows[target] && index !== target) {
        selected[section] = target; renderPanel(); updateSummary(); focusList();
      }
    });
    const actions = element(sidebar, 'div', 'film-actions');
    function changed(at) {
      selected[section] = Math.max(0, at);
      renderPanel(); updateSummary(); onChange();
      if (rows.length) focusList();
      else container.querySelector('#filmEditAdd' + config.row)?.focus();
    }
    button(actions, 'Add' + config.row, config.add, () => {
      rows.push(addRow()); changed(rows.length - 1);
    }).disabled = rows.length >= config.max;
    if (section === 'shots') {
      for (const [suffix, text, direction] of [['Up', '上移', -1], ['Down', '下移', 1]]) {
        const other = index + direction;
        button(actions, config.row + suffix, text, () => {
          [rows[index], rows[other]] = [rows[other], row];
          changed(other);
        }).disabled = !row || !rows[other];
      }
    }
    const remove = button(actions, config.row + 'Remove', config.remove, () => {
      remove.hidden = true; confirm.hidden = keep.hidden = false; keep.focus();
    });
    remove.disabled = !row;
    const confirm = button(actions, config.row + 'ConfirmRemove', '确认移除', () => {
      if (confirm.hidden || !row) return;
      rows.splice(index, 1);
      changed(Math.min(index, rows.length - 1));
    });
    const keep = button(actions, config.row + 'Keep', '保留此项', () => { cancelRemoval(); remove.focus(); });
    cancelRemoval = () => { remove.hidden = false; confirm.hidden = keep.hidden = true; };
    cancelRemoval();
    caption(element(sidebar, 'p', 'film-hint'), config.note);
    if (row) details(body, row);
    else caption(element(body, 'p', 'film-empty'), config.empty);
  }
  function renderPanel() {
    captions = []; updateList = cancelRemoval = () => {};
    panel.replaceChildren();
    if (section === 'episode') overview();
    else collection();
    for (const [key, tab] of tabs) tab.setAttribute('aria-pressed', String(key === section));
  }
  // A planning ruler, never an executable media clock. Its start offsets use
  // the same integer millisecond accumulation as the exported edit list.
  function sequence() {
    ruler.hidden = section !== 'shots' || !episode.shots.length;
    if (ruler.hidden) return;
    ruler.setAttribute('aria-label', translate('预计镜头顺序'));
    const scroll = ruler.scrollLeft;
    ruler.replaceChildren();
    let at = 0;
    episode.shots.forEach((shot, i) => {
      const link = element(ruler, 'button', '', 'Jump' + i);
      link.type = 'button';
      link.setAttribute('aria-pressed', String(i === selected.shots));
      const ms = validMs(shot.durationMs) ? shot.durationMs : 0;
      link.style.flexGrow = String(ms);
      link.textContent = (shot.id || '—') + ' · ' + seconds(at) + 's';
      link.title = link.textContent + ' – ' + seconds(at + ms) + 's';
      at += ms;
      listen(link, 'click', () => {
        selected.shots = i; renderPanel(); updateSummary();
        container.querySelector('#filmEditJump' + i)?.focus();
      });
    });
    ruler.scrollLeft = scroll;
  }
  function updateSummary() {
    sequence();
    for (const [key, tab] of tabs) {
      const count = key === 'episode' ? '' : ' · ' + episode[key].length;
      const label = translate(SECTIONS[key].label) + count;
      if (tab.textContent !== label) tab.textContent = label;
    }
    const valid = validMs(episode.budgetMs) && episode.shots.every(shot => validMs(shot.durationMs));
    const ms = valid ? episode.shots.reduce((sum, shot) => sum + shot.durationMs, 0) : 0;
    const over = valid && ms > episode.budgetMs;
    summary.dataset.over = String(over);
    const text = valid ? translate('镜头 {0} · 预计 {1} 秒 / 预算 {2} 秒',
      episode.shots.length, seconds(ms), seconds(episode.budgetMs)) + (over ? ' · ' + translate('已超出时长预算') : '')
      : translate('请检查镜头时长和预算。');
    if (summary.textContent !== text) summary.textContent = text;
  }
  function refresh() {
    if (disposed) return;
    nav.setAttribute('aria-label', translate('单集制作'));
    captions.forEach(set => set());
    if (section !== 'episode') {
      const list = container.querySelector('#filmEdit' + SECTIONS[section].row + 'List');
      episode[section].forEach((row, i) => { list.children[i].textContent = rowName(row, i); });
    }
    updateSummary();
  }
  container.classList.add('film-episode-form');
  container.replaceChildren();
  const nav = element(container, 'nav', 'film-nav');
  const summary = element(container, 'p', 'film-time', 'Time');
  summary.setAttribute('role', 'status');
  const ruler = element(container, 'nav', 'film-ruler', 'Ruler');
  const panel = element(container, 'div', 'film-panel');
  const tabs = Object.keys(SECTIONS).map(key => [key, button(nav, upper(key) + 'Tab', SECTIONS[key].label, () => {
    if (section !== key) { section = key; renderPanel(); updateSummary(); }
  })]);
  renderPanel(); refresh();
  return Object.freeze({ refresh, dispose() { disposed = true; container.replaceChildren(); } });
}
