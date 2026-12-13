import { editFilmMotion } from '../../engine/film-motion.mjs';
import { setupFilmMotion } from './app-film-motion.js';
import { editFilmLayer } from '../../engine/film-layers.mjs';
import { setupFilmLayers } from './app-film-layers.js';
import { editFilmAudio } from '../../engine/film-audio-tracks.mjs';
import { setupFilmAudioTracks } from './app-film-audio-tracks.js';
import { editFilmMix } from '../../engine/film-mix.mjs';
import { setupFilmMixer } from './app-film-mixer.js';
import { setupFilmPlayback } from './app-film-playback.js';
import { mediaUrl } from '../../engine/media-format.mjs';
import { FILM_RATES, createFilmCut, editFilmCut, filmCutTimeline, inspectFilmCut, projectFilmCues, FILM_CUT_LIMITS } from '../../engine/film-timeline.mjs';

const errors = {
  transition: '请检查转场。入镜片段不能排在第一位，长度也不能短于转场。',
  audio: '请检查音频片段的素材、位置、裁剪和淡入淡出。',
  sound: '该音轨与本集的配音或配乐设置冲突。',
  range: '源帧从 0 开始。出点必须大于入点。',
  asset: '素材缺失或版本不同，请重新选择素材。',
  rate: '请选择支持的帧率。',
  limit: '时间线已达数量或时长上限。',
  move: '片段已在此方向的边界。',
  clip: '未找到选中的片段。',
  split: '拆分点须位于片段内部。',
  shape: '无法更新剪辑。请检查时间线和分镜。',
};
const keyOf = rate => rate.numerator + '/' + rate.denominator;
const showRate = rate => (rate.denominator === 1 ? rate.numerator : keyOf(rate)) + ' fps';
const integer = field => /^\d+$/.test(field.value) && Number.isSafeInteger(Number(field.value)) ? Number(field.value) : NaN;
const duration = (frames, rate) => Number((frames * rate.denominator / rate.numerator).toFixed(3));

// The host owns the saved versions and the outer review/save transaction.
// Navigation, scrubbing and tentative trim text never publish a cut.
export function setupFilmTimeline({ container, episode, directory, handoff, translate, onChange, onPending = () => {}, onHistory = () => {} }) {
  const document = container.ownerDocument;
  const archive = [...(episode.cuts || [])], base = archive.at(-1) ?? null;
  const media = directory.assets.filter(row => row.kind === 'image' || row.kind === 'video');
  const shots = new Map(handoff.episode.shots.map(s => [s.id, s]));
  const undo = [], redo = [];
  let player = null, muted = false;
  const audioState = {}, layerState = {}, motionState = {};
  const mixState = { open: false, cueId: '' };
  let draft = { cut: base, index: 0 }, rate = base?.rate || FILM_RATES.find(r => keyOf(r) === '24/1') || FILM_RATES[0];
  let saved = null, savedIndex = 0, pending = false, disposed = false, labels = [], message;
  container.classList.add('film-timeline');

  function node(parent, tag, id = '', cls = '') {
    const el = document.createElement(tag);
    if (id) el.id = 'filmCut' + id;
    if (cls) el.className = cls;
    parent.append(el);
    return el;
  }
  function bind(el, key, ...args) {
    const update = () => { el.textContent = translate(key, ...args); };
    labels.push(update);
    update();
  }
  function listen(el, type, run) {
    el.addEventListener(type, () => {
      if (disposed || el.disabled || !document.body.contains(container) || !container.contains(el)) return;
      if (!container.inert && !container.hidden) run();
    });
  }
  function button(parent, id, key, run, primary = false) {
    const el = node(parent, 'button', id, 'doc-btn ' + (primary ? 'doc-btn-success' : 'doc-btn-ghost'));
    el.type = 'button';
    bind(el, key);
    listen(el, 'click', run);
    return el;
  }
  function field(parent, tag, id, key) {
    const label = node(parent, 'label');
    bind(node(label, 'span'), key);
    return node(label, tag, id);
  }
  function option(el, value, text) {
    const opt = node(el, 'option');
    opt.value = value;
    opt.textContent = text;
    return opt;
  }
  function notice(key) {
    if (key) bind(node(container, 'p', '', 'cut-warning'), key);
  }
  function setPending(next, kind) {
    if (next === pending) return;
    pending = next;
    player?.setLocked(pending);
    onPending(next, kind);
  }
  function showError(error) {
    const key = errors[error.reason] || errors.shape;
    message.textContent = translate(key);
    message.hidden = false;
    message.dataset.error = key;
  }
  function clearMedia() {
    const player = container.querySelector('video');
    if (player) { player.pause(); player.removeAttribute('src'); player.load?.(); }
  }
  function refresh() {
    if (!disposed) labels.forEach(update => update());
  }
  function focus(id) {
    const target = container.querySelector('#filmCut' + id);
    if (target && !target.disabled) target.focus({ preventScroll: true });
  }
  function change(next) {
    draft = next;
    draw();
    onChange(draft.cut === base ? null : draft.cut);
    focus(draft.cut ? 'Clip' + draft.index : 'Generate');
  }
  function commit(make, index) {
    let cut;
    try { cut = make(); } catch (error) { showError(error); return; }
    undo.push(draft);
    if (undo.length > 100) undo.shift();
    redo.length = 0;
    change({ cut, index });
  }
  function restore(from, to) {
    to.push(draft);
    change(from.pop());
  }
  function choose(index, sourceFrame) {
    mixState.cueId = '';
    if (saved) savedIndex = index;
    else draft = { ...draft, index };
    draw(sourceFrame);
  }
  function toolbar(lock) {
    const bar = node(container, 'div', '', 'cut-tools');
    const versions = field(bar, 'select', 'Version', '剪辑版本');
    const title = !draft.cut ? '未生成时间线' : draft.cut === base ? '当前剪辑' : '时间线草稿';
    bind(option(versions, 'current', ''), title);
    for (const cut of [...archive].reverse()) option(versions, cut.id, cut.id + ' · ' + showRate(cut.rate));
    versions.value = saved?.id || 'current';
    versions.disabled = !archive.length;
    listen(versions, 'change', () => {
      saved = archive.find(cut => cut.id === versions.value) || null;
      savedIndex = 0; draw(); onHistory(Boolean(saved)); focus('Version');
    });
    const rates = field(bar, 'select', 'Rate', '新时间线帧率');
    for (const value of FILM_RATES) option(rates, keyOf(value), showRate(value));
    rates.value = keyOf(rate);
    rates.disabled = Boolean(saved);
    listen(rates, 'change', () => { rate = FILM_RATES.find(value => keyOf(value) === rates.value) || rate; });
    const tools = node(bar, 'div', '', 'cut-actions');
    function generate() { commit(() => createFilmCut(handoff, directory, rate, base), 0); }
    const start = button(tools, 'Generate', draft.cut ? '从分镜重新生成' : '从分镜生成', () => {
      if (!draft.cut) { generate(); return; }
      confirm.hidden = false; focus('CancelGenerate');
    }, !draft.cut);
    start.disabled = Boolean(saved);
    const back = button(tools, 'Undo', '撤销剪辑', () => restore(undo, redo));
    const forward = button(tools, 'Redo', '重做剪辑', () => restore(redo, undo));
    back.disabled = Boolean(saved) || !undo.length;
    forward.disabled = Boolean(saved) || !redo.length;
    lock.push(versions, rates, start, back, forward);
    const confirm = node(container, 'div', '', 'cut-actions cut-confirm');
    confirm.hidden = true;
    bind(node(confirm, 'span'), '使用分镜重新生成将替换当前草稿。已保存的版本会保留。');
    lock.push(button(confirm, 'ConfirmGenerate', '确认重新生成', generate, true));
    button(confirm, 'CancelGenerate', '保留当前剪辑', () => { confirm.hidden = true; start.focus(); });
  }

  function track(cut, timeline, index, lock) {
    const meta = node(container, 'div', '', 'cut-meta');
    const { clips, totalFrames } = timeline;
    bind(node(meta, 'strong', 'Summary'), '{0} 个片段 · {1} 帧 · {2} 秒', clips.length, totalFrames, duration(totalFrames, cut.rate));
    node(meta, 'span').textContent = showRate(cut.rate);
    const row = node(container, 'nav', 'Track', 'cut-track');
    labels.push(() => row.setAttribute('aria-label', translate('画面轨')));
    for (const [i, clip] of clips.entries()) {
      const tile = node(row, 'button', 'Clip' + i);
      tile.type = 'button';
      tile.style.flexGrow = String(clip.durationFrames);
      tile.setAttribute('aria-pressed', String(i === index));
      tile.dataset.blank = String(!clip.assetId);
      node(tile, 'small').textContent = clip.startFrame + 'f';
      node(tile, 'strong').textContent = clip.shotId;
      node(tile, 'span').textContent = clip.durationFrames + 'f';
      labels.push(() => { tile.title = clip.shotId + ' · ' + translate('第 {0} 帧开始，共 {1} 帧', clip.startFrame, clip.durationFrames); });
      listen(tile, 'click', () => { choose(i); focus('Clip' + i); });
      lock.push(tile);
      if (i === index) tile.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  function preview(parent, clip, asset, rate, stale) {
    const screen = node(parent, 'div', 'Preview', 'cut-screen');
    const note = node(parent, 'p', 'MediaNote', 'cut-warning');
    note.hidden = true;
    let issue = '';
    const warn = key => { issue = key; note.textContent = translate(key); note.hidden = false; };
    labels.push(() => { if (issue) warn(issue); });
    const url = asset && mediaUrl('asset:' + asset.id);
    if (!url) {
      const shot = !stale && shots.get(clip.shotId);
      bind(node(screen, 'small'), clip.assetId ? errors.asset : '空镜占位卡');
      node(screen, 'strong').textContent = clip.shotId;
      if (shot) node(screen, 'span').textContent = shot.frame || shot.action;
      return () => {};
    }
    const source = node(screen, asset.kind === 'image' ? 'img' : 'video');
    source.setAttribute('aria-label', asset.name || asset.id);
    listen(source, 'error', () => warn('此素材暂时无法预览。'));
    const seconds = frame => frame * rate.denominator / rate.numerator;
    let frame = clip.sourceIn;
    function seek() {
      if (source.tagName !== 'VIDEO' || !source.readyState) return;
      if (seconds(clip.sourceOut) > source.duration + 0.001) warn('预览已超出视频长度。请调整入出点。');
      try { source.currentTime = Math.min(seconds(frame), source.duration); }
      catch { warn('此素材暂时无法预览。'); }
    }
    if (asset.kind === 'video') {
      source.muted = true;
      source.preload = 'auto';
      source.setAttribute('playsinline', '');
      listen(source, 'loadedmetadata', seek);
    } else source.alt = asset.name;
    source.src = url;
    return value => { frame = value; seek(); };
  }

  function inspector(cut, timeline, index, lock, stale, sourceFrame, projection) {
    const { clips } = timeline, clip = clips[index];
    const readonly = Boolean(saved) || stale;
    function edit(command, next = index) {
      commit(() => editFilmCut(cut, { ...command, clipId: clip.id }, directory), next);
    }
    const motion = setupFilmMotion({ container, cut, episode: handoff.episode, directory, timeline, index,
      readonly, state: motionState, node, button, field, option, listen, bind, translate, integer,
      onInput: adjust, onLocate: player?.locate, getFrame: () => player?.getFrame() ?? clip.startFrame,
      onApply(command) {
        const layer = cut.layers?.find(row => row.id === command.layerId);
        const target = clips.find(row => row.id === command.clipId);
        const frame = layer ? layer.startFrame + command.offset
          : target.startFrame + Math.floor(((command.durationFrames ?? 1) - 1) / 2);
        commit(() => editFilmMotion(cut, command), index);
        if (frame < timeline.totalFrames) player?.locate(frame);
        focus(layer ? 'MotionFrame' : 'TransitionClip');
      } });
    const layers = setupFilmLayers({ container, cut, directory, timeline, episode: handoff.episode,
      readonly, state: layerState, node, button, field, option, listen, bind, translate, integer,
      onInput: adjust, onLocate: player?.locate, getFrame: () => player?.getFrame() ?? clip.startFrame,
      onApply(command) {
        // Keep the overlap in view when changing style or placement.
        const at = player?.getFrame() ?? clip.startFrame;
        const frame = command.type === 'put' && (at < command.startFrame || at >= command.endFrame)
          ? command.startFrame : at;
        commit(() => editFilmLayer(cut, command, directory), index);
        if (frame < timeline.totalFrames) player?.locate(frame, command.type === 'put');
        focus(draft.cut.layers ? 'LayerList' : 'LayerAddCaption');
      } });
    const tracks = setupFilmAudioTracks({ container, cut, directory, timeline, episode: handoff.episode,
      readonly, state: audioState, node, button, field, option, listen, bind, translate, integer,
      onInput: adjust, onLocate: player?.locate, getFrame: () => player?.getFrame() ?? clip.startFrame,
      onApply(command) {
        commit(() => editFilmAudio(cut, command, directory, handoff.episode), index);
        if (command.type === 'mute') focus('AudioMute' + command.kind[0].toUpperCase() + command.kind.slice(1));
        else focus(container.querySelector('#filmCutAudioList')?.disabled === false ? 'AudioList' : 'AudioAdd');
      } });
    const mixer = projection && setupFilmMixer({ container, cut, cues: episode.cues, directory, projection,
      index, readonly: readonly || !player, state: mixState, node, button, field, option, listen, translate, integer,
      onInput: adjust, onLocate: player?.locate,
      onApply(row) {
        mixState.cueId = row.cueId;
        commit(() => editFilmMix(cut, episode.cues, row), index);
        focus('MixGain');
      } });
    const grid = node(container, 'div', '', 'cut-grid');
    const left = node(grid, 'div', '', 'cut-panel'), right = node(grid, 'div', '', 'cut-panel');
    const asset = media.find(row => row.id === clip.assetId && row.revision === clip.assetRevision);
    const seek = preview(left, clip, asset, cut.rate, stale);
    const position = node(left, 'output', 'Position');
    const scrub = node(left, 'input', 'Scrub');
    scrub.type = 'range'; scrub.step = '1';
    scrub.min = String(clip.sourceIn); scrub.max = String(clip.sourceOut - 1);
    labels.push(() => scrub.setAttribute('aria-label', translate('当前源帧')));
    const list = field(right, 'select', 'ClipList', '选择时间线片段');
    clips.forEach((c, i) => option(list, String(i), (i + 1) + '. ' + c.shotId + ' · ' + c.id + ' · ' + c.startFrame + '–' + c.endFrame + 'f'));
    list.value = String(index);
    listen(list, 'change', () => {
      const i = Number(list.value);
      if (clips[i]) { choose(i); focus('ClipList'); }
    });
    const assetSelect = field(right, 'select', 'AssetId', '片段素材');
    bind(option(assetSelect, '', ''), '空镜占位卡');
    const names = new Set(), duplicated = new Set();
    for (const row of media) {
      if (names.has(row.name)) duplicated.add(row.name);
      names.add(row.name);
    }
    for (const row of media) option(assetSelect, row.id, row.name && !duplicated.has(row.name) ? row.name : row.name + ' · ' + row.id);
    if (clip.assetId && !asset) {
      bind(option(assetSelect, 'missing', ''), '引用失效 · {0}', clip.assetId);
      assetSelect.value = 'missing';
    } else assetSelect.value = clip.assetId;
    assetSelect.disabled = readonly;
    listen(assetSelect, 'change', () => {
      const id = assetSelect.value;
      if (id !== 'missing' && (id !== clip.assetId || !asset && id)) edit({ type: 'replace', assetId: id });
      if (container.contains(assetSelect)) assetSelect.value = clip.assetId && !asset ? 'missing' : clip.assetId;
    });
    function frameInput(parent, id, key, value) {
      const input = field(parent, 'input', id, key);
      input.inputMode = 'numeric'; input.type = 'text';
      input.value = String(value);
      return input;
    }
    const range = node(right, 'div', '', 'cut-pair');
    const start = frameInput(range, 'In', '源入点（帧）', clip.sourceIn);
    const end = frameInput(range, 'Out', '源出点（不含）', clip.sourceOut);
    start.disabled = end.disabled = readonly;
    const trimControls = node(right, 'div', '', 'cut-actions');
    const trim = button(trimControls, 'Trim', '应用裁剪', () => edit({ type: 'trim', sourceIn: integer(start), sourceOut: integer(end) }), true);
    const reset = button(trimControls, 'Reset', '还原入出点', () => {
      start.value = String(clip.sourceIn); end.value = String(clip.sourceOut); adjust(); start.focus();
    });
    const earlier = button(trimControls, 'Up', '前移片段', () => edit({ type: 'move', direction: 'up' }, index - 1));
    const later = button(trimControls, 'Down', '后移片段', () => edit({ type: 'move', direction: 'down' }, index + 1));
    earlier.disabled = readonly || !index;
    later.disabled = readonly || index === clips.length - 1;
    lock.push(list, assetSelect, earlier, later);
    const disabled = lock.map(el => Boolean(el.disabled));
    const hint = node(right, 'p', 'Hint', 'cut-warning');
    const seekControls = node(left, 'div', '', 'cut-actions');
    const at = frameInput(seekControls, 'At', '当前源帧', sourceFrame ?? clip.sourceIn);
    const split = button(seekControls, 'Split', '按当前帧拆分', () => edit({ type: 'split', at: integer(at) }, index + 1));
    const setIn = button(seekControls, 'SetIn', '设为入点', () => { start.value = at.value; adjust(); });
    const setLast = button(seekControls, 'SetLast', '设为末帧', () => { end.value = String(integer(at) + 1); adjust(); });
    const panels = [['motion', motion], ['layer', layers], ['audio', tracks], ['mix', mixer]];
    let editing = '';
    function locate() {
      const frame = integer(at);
      const valid = frame >= clip.sourceIn && frame < clip.sourceOut;
      at.setAttribute('aria-invalid', String(!valid));
      setIn.disabled = setLast.disabled = readonly || Boolean(editing) || !valid;
      split.disabled = readonly || pending || !valid || frame === clip.sourceIn;
      position.textContent = valid ? translate('源帧 {0} · 时间线第 {1} 帧', frame, frame - clip.sourceIn + clip.startFrame) : translate(errors.split);
      if (valid) {
        scrub.value = String(frame);
        seek(frame);
        player?.followSource(frame - clip.sourceIn + clip.startFrame);
      }
    }
    function adjust() {
      const a = integer(start), b = integer(end);
      const valid = a >= 0 && b > a && b <= FILM_CUT_LIMITS.sourceFrames;
      const changed = a !== clip.sourceIn || b !== clip.sourceOut;
      // Exactly one subeditor owns the unapplied form. Refresh every panel
      // on both acquiring and releasing the lock, including on cancellation.
      let active = '';
      for (const [kind, panel] of panels) {
        if (panel?.refresh(changed || Boolean(editing && editing !== kind))) active = kind;
      }
      if (active !== editing) {
        editing = active;
        for (const [kind, panel] of panels) {
          if (kind !== editing) panel?.refresh(changed || Boolean(editing));
        }
      }
      setPending(changed || Boolean(editing), editing || 'trim');
      start.disabled = end.disabled = readonly || Boolean(editing);
      at.disabled = scrub.disabled = Boolean(editing);
      start.setAttribute('aria-invalid', String(!(a >= 0)));
      end.setAttribute('aria-invalid', String(!valid));
      trim.disabled = readonly || !changed || !valid;
      reset.hidden = !changed;
      hint.hidden = !changed;
      hint.textContent = translate(valid ? '请应用裁剪或还原入出点后继续。' : b > FILM_CUT_LIMITS.sourceFrames ? errors.limit : errors.range);
      lock.forEach((el, i) => { el.disabled = pending || disabled[i]; });
      locate();
    }
    listen(start, 'input', adjust);
    listen(end, 'input', adjust);
    listen(at, 'input', locate);
    listen(scrub, 'input', () => { at.value = scrub.value; locate(); });
    labels.push(adjust);
  }

  function draw(sourceFrame) {
    player?.dispose(); player = null;
    clearMedia();
    labels = [];
    container.replaceChildren();
    const lock = [];
    toolbar(lock);
    message = node(container, 'p', 'Error', 'cut-warning');
    message.setAttribute('role', 'alert');
    message.hidden = true;
    labels.push(() => { if (message.dataset.error) message.textContent = translate(message.dataset.error); });
    const cut = saved || draft.cut;
    if (cut) {
      const index = saved ? savedIndex : draft.index;
      const issues = inspectFilmCut(cut, handoff, directory);
      const stale = issues.some(issue => issue.code === 'stale' || issue.code === 'shot' || issue.code === 'mix');
      if (saved) notice('浏览已保存的版本。选择当前版本可继续编辑。');
      if (stale) notice('分镜或引用已经变化。请从分镜重新生成时间线。');
      if (issues.some(issue => issue.code === 'asset')) notice(errors.asset);
      if (issues.some(issue => issue.code === 'sound')) notice(errors.sound);
      const timeline = filmCutTimeline(cut);
      track(cut, timeline, index, lock);
      if (!issues.length) {
        player = setupFilmPlayback({ container, cut, episode: handoff.episode, cues: episode.cues, directory, shots, translate, index, muted, layerState,
          track: container.querySelector('#filmCutTrack'),
          onMute(value) { muted = value; },
          onEdit(position) { choose(position.index, position.sourceFrame); focus('At'); } });
        labels.push(() => player.refresh());
      }
      const projection = !stale && episode.cues.length ? projectFilmCues(cut, episode.cues) : null;
      if (projection) {
        const { spans, omittedCueIds } = projection;
        const line = node(container, 'div', 'Cues', 'cut-cues');
        bind(node(line, 'strong'), '声音提示');
        for (const cue of spans.filter(s => s.clipId === timeline.clips[index].id)) {
          node(line, 'span').textContent = cue.cueId + ' · ' + cue.startFrame + '–' + cue.endFrame + 'f';
        }
        if (line.children.length === 1) node(line, 'span').textContent = '—';
        if (omittedCueIds.length) bind(node(line, 'strong', 'Omitted', 'cut-warning'), '裁剪后未覆盖的声音提示（{0}）', omittedCueIds.length);
      }
      inspector(cut, timeline, index, lock, stale, sourceFrame, projection);
    } else {
      bind(node(container, 'p', '', 'cut-note'), '按已保存的分镜顺序和预计时长建立画面轨。没有画面素材的镜头会显示占位卡。');
      const planned = node(container, 'div', '', 'cut-plan');
      bind(node(planned, 'strong'), '分镜顺序');
      for (const shot of shots.values()) node(planned, 'span').textContent = shot.id + ' · ' + shot.durationMs / 1000 + 's';
    }
    refresh();
  }

  draw();
  return Object.freeze({ refresh, pause() { player?.pause(); }, dispose() {
    disposed = true; player?.dispose(); player = null;
    clearMedia(); container.replaceChildren();
  } });
}
