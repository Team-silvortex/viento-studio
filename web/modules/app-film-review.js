import { t } from '../i18n/index.js';
import { renderMedia } from './app-media-render.js';
import { createFilmComparison } from './app-film-delivery.js';

// Comparison is read-only. A different monitor selection must never change
// the MP4 or the approval being entered in the review form.
export function setupFilmReview({ panel, node, button, option, stages, read }) {
  const choices = node(panel, 'div', 'Compare');
  const picker = (target, id, key) => {
    const label = node(target, 'label');
    node(label, 'span', '', key);
    return node(label, 'select', id);
  };
  const left = picker(choices, 'CompareLeft', '版本 A');
  const right = picker(choices, 'CompareRight', '对照版本 B');
  const preview = node(panel, 'div', 'Preview');
  const toolbar = node(panel, 'div', 'CompareTools');
  const play = button(toolbar, 'ComparePlay');
  const seek = node(toolbar, 'input', 'CompareSeek');
  seek.type = 'range'; seek.min = '0'; seek.step = '.001'; seek.value = '0';
  const time = node(toolbar, 'output', 'CompareTime');
  const audio = picker(toolbar, 'CompareAudio', '监听');
  const hint = node(panel, 'small', 'CompareHint');
  hint.setAttribute('role','status');
  let session, selection, monitor, request, rows = [];
  let currentHint = '';
  function show(key) { currentHint = key; hint.hidden = !key; hint.textContent = key ? t(key) : ''; }
  function clear() {
    request?.abort(); request = null;
    monitor?.pause(); monitor = null;
    for (const player of preview.querySelectorAll('video')) {
      player.pause(); player.removeAttribute('src'); player.load();
    }
    preview.replaceChildren();
    toolbar.hidden = true;
    show('');
  }
  function pause() {
    monitor?.pause();
    for (const player of preview.querySelectorAll('video')) player.pause();
  }
  function controls({ running, time:at, duration }) {
    play.textContent = t(running ? '暂停对比' : '同步播放');
    play.disabled = seek.disabled = !duration;
    seek.max = String(duration);
    seek.value = String(at);
    time.textContent = at.toFixed(3) + ' / ' + duration.toFixed(3) + ' s';
  }
  const label = row => [row.cutId || row.version, t(stages[row.decision]), row.name || row.assetId,
    '#' + (row.index + 1), row.available ? '' : t('素材不可用')].filter(Boolean).join(' · ');
  function selected(field) {
    if (field.value === 'selection') return selection;
    const item = rows.find(row => String(row.index) === field.value);
    return item?.available ? item : null;
  }
  async function load() {
    clear();
    const a = selected(left), b = selected(right);
    right.disabled = !a;
    for (const entry of right.options) {
      const item = rows.find(row => String(row.index) === entry.value);
      entry.disabled = Boolean(item && (!item.available || left.value === entry.value));
    }
    if (!a) return;
    const pending = request = new AbortController();
    show('正在核对审片视频…');
    try {
      const ids = [...new Set([a.assetId, b?.assetId].filter(Boolean))];
      const fresh = await read(session.id, { signal:pending.signal, verifyAssetIds:ids });
      if (request !== pending) return;
      if (fresh.worldId !== session.directory.worldId || fresh.revision !== session.directory.revision
        || fresh.content !== session.owner.content || [a,b].some(row => row && !fresh.assets.some(
          asset => asset.id === row.assetId && asset.revision === row.assetRevision))) throw Error('stale');
      const pictures = [a,b].filter(Boolean).map(row => {
        const figure = renderMedia({ type:'video', src:'asset:' + row.assetId, caption:row.name });
        preview.append(figure);
        const player = figure.querySelector('video');
        player.controls = !b;
        return player;
      });
      show('');
      if (!b) return;
      const [first, second] = pictures;
      toolbar.hidden = false;
      audio.value = 'mute';
      monitor = createFilmComparison({ left:first, right:second, changed:controls,
        failed() { show('同步播放失败，请检查两个版本是否可以播放。'); } });
      monitor.refresh();
      for (const player of pictures) {
        player.addEventListener('loadedmetadata', () => monitor?.refresh(), { signal:pending.signal });
        player.addEventListener('error', () => monitor?.pause(), { signal:pending.signal });
      }
      show(a.assetRevision === b.assetRevision ? '两个版本的视频内容相同。' : '按相同播放时间对比，到较短版本末尾停止。');
    } catch {
      if (request === pending) {
        clear();
        show('审片视频或来源已变化。请核对素材并重新打开制作卡。');
      }
    }
  }
  function sync(s, video, history) {
    const priorLeft = left.value, priorRight = right.value, source = selection?.assetId;
    const switched = s !== session || source !== video?.id;
    session = s;
    selection = video && { ...video, assetId:video.id, assetRevision:video.revision };
    rows = history || [];
    choices.hidden = !rows.length;
    left.disabled = Boolean(selection);
    left.replaceChildren(); right.replaceChildren();
    if (selection) option(left, t('当前选择') + ' · ' + video.name, 'selection');
    option(right, t('单独预览'), '');
    for (const row of [...rows].reverse()) {
      for (const field of [left, right]) {
        option(field, label(row), String(row.index));
        field.lastElementChild.disabled = !row.available;
      }
    }
    const latest = rows.findLast(row => row.available);
    left.value = !switched && priorLeft && (priorLeft === 'selection' ? selection : rows[Number(priorLeft)]?.available)
      ? priorLeft : selection ? 'selection' : latest ? String(latest.index) : '';
    right.value = !switched && rows.find(row => String(row.index) === priorRight)?.available && priorRight !== left.value
      ? priorRight : '';
    const listener = audio.value;
    audio.replaceChildren();
    option(audio, t('静音对比'), 'mute');
    option(audio, t('听版本 A'), 'left');
    option(audio, t('听版本 B'), 'right');
    audio.value = listener || 'mute';
    seek.setAttribute('aria-label', t('对比播放位置'));
    if (switched || priorLeft !== left.value || priorRight !== right.value || !request) void load();
    else { monitor?.refresh(); show(currentHint); }
  }
  left.addEventListener('change', () => { if (left.value === right.value) right.value = ''; void load(); });
  right.addEventListener('change', load);
  play.addEventListener('click', () => monitor?.toggle());
  seek.addEventListener('input', () => monitor?.seek(Number(seek.value)));
  audio.addEventListener('change', () => monitor?.sound(audio.value));
  return { sync, pause, reset() { clear(); session = null; selection = null; rows = []; choices.hidden = true; } };
}
