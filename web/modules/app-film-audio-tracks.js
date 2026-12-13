import { FILM_CUT_LIMITS } from '../../engine/film-timeline.mjs';
import { FILM_AUDIO_KINDS, FILM_AUDIO_LIMIT, editFilmAudio, filmAudioClips } from '../../engine/film-audio-tracks.mjs';

const names = { dialogue: '对白', music: '配乐', ambient: '环境声', foley: '拟音' };
const suffix = kind => kind[0].toUpperCase() + kind.slice(1);
const rangeText = clip => clip.startFrame + '–' + clip.endFrame + 'f';

// Capture on the clip, but measure deltas against the full sequence lane.
// Only pointerup transfers a snapped position to the pending form.
function attachAudioDrag(tile, region, clip, frames, move) {
  tile.classList.add('audio-movable');
  let drag;
  function reset() {
    if (!drag) return;
    tile.style.left = drag.left;
    tile.classList.remove('audio-moving');
    drag = null;
  }
  tile.addEventListener('pointerdown', e => {
    if (drag || tile.disabled || e.button !== 0 || e.isPrimary === false) return;
    const width = region.getBoundingClientRect().width;
    if (!width) return;
    tile.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, width, left: tile.style.left };
  });
  function position(e) {
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) < 3) return clip.startFrame;
    const frame = clip.startFrame + Math.round(dx * frames / drag.width);
    return Math.max(0, Math.min(frame, frames - 1, FILM_CUT_LIMITS.sourceFrames - 1));
  }
  tile.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return;
    if (tile.disabled) { reset(); return; }
    const next = position(e);
    tile.classList.toggle('audio-moving', next !== clip.startFrame);
    tile.style.left = 100 * next / frames + '%';
  });
  tile.addEventListener('pointerup', e => {
    if (drag?.id !== e.pointerId) return;
    const next = position(e);
    reset();
    if (next !== clip.startFrame && !tile.disabled) move(clip.id, next);
  });
  for (const name of ['pointercancel','lostpointercapture']) {
    tile.addEventListener(name, e => { if (drag?.id === e.pointerId) reset(); });
  }
}

// A clip occupies its actual sequence interval. Stack overlapping intervals
// within a lane, including two uses of the same recording. No DOM measurement
// or changes to the picture track are required to resize the view.
function drawLanes({ panel, timeline, clips, assets, bind, listen, node, select, move, onApply, onLocate }) {
  const lanes = node(panel, 'div', 'AudioLanes', 'cut-audio-lanes');
  const end = Math.max(timeline.totalFrames, ...clips.map(clip => clip.endFrame));
  const percent = frames => 100 * frames / end + '%';
  lanes.style.setProperty('--audio-picture-width', percent(timeline.totalFrames));
  lanes.dataset.truncated = String(end > timeline.totalFrames);
  lanes.dataset.transport = String(Boolean(onLocate));
  const keys = [], tiles = [];
  const axis = node(lanes, 'div', '', 'cut-audio-axis');
  bind(node(axis, 'small'), '时间线帧');
  const ruler = node(axis, 'div');
  for (const f of [0, Math.floor(end / 2), end]) node(ruler, 'small').textContent = f + 'f';
  for (const kind of FILM_AUDIO_KINDS) {
    const rows = clips.filter(c => c.kind === kind).sort((a, b) => a.startFrame - b.startFrame);
    const muted = Boolean(rows[0]?.trackMuted);
    const lane = node(lanes, 'div', 'AudioLane' + suffix(kind), 'cut-audio-lane');
    lane.dataset.kind = kind;
    const key = node(lane, 'button', 'AudioMute' + suffix(kind), 'cut-audio-key');
    key.type = 'button';
    key.setAttribute('aria-pressed', String(muted));
    bind(node(key, 'strong'), names[kind]);
    bind(node(key, 'small'), muted ? '取消轨道静音' : '静音轨道');
    listen(key, 'click', () => onApply({ type:'mute', kind, muted: !muted }));
    keys.push({ key, empty: !rows.length });
    const region = node(lane, 'div', '', 'cut-audio-region');
    const ends = [];
    for (const clip of rows) {
      let level = ends.findIndex(last => last <= clip.startFrame);
      if (level < 0) level = ends.length;
      ends[level] = clip.endFrame;
      const tile = node(region, 'button', 'AudioClip' + clip.id);
      tile.type = 'button';
      const name = assets.get(clip.assetId)?.name || clip.assetId;
      tile.title = [clip.id, name, rangeText(clip)].join(' · ');
      node(tile, 'span', '', 'audio-number').textContent = String(Number(clip.id.slice(1)));
      node(tile, 'span', '', 'audio-id').textContent = clip.id;
      node(tile, 'span', '', 'audio-name').textContent = ' · ' + name;
      tile.setAttribute('aria-label', tile.title);
      tile.dataset.silent = String(muted || clip.muted || !clip.gainPercent);
      tile.style.left = percent(clip.startFrame);
      tile.style.width = percent(clip.endFrame - clip.startFrame);
      tile.style.top = (4 + level * 34) + 'px';
      listen(tile, 'click', () => select(clip.id));
      if (move) attachAudioDrag(tile, region, clip, end, move);
      tiles.push({ tile, id:clip.id, start:clip.startFrame });
    }
    region.style.height = (6 + Math.max(1, ends.length) * 34) + 'px';
  }
  return (selected, lock, readonly, pendingStart) => {
    for (const { key, empty } of keys) key.disabled = lock || readonly || empty;
    for (const { tile, id, start } of tiles) {
      tile.disabled = lock;
      const moved = selected === id && pendingStart != null && pendingStart < end && pendingStart !== start;
      tile.classList.toggle('audio-pending', moved);
      tile.style.left = percent(moved ? pendingStart : start);
      tile.setAttribute('aria-pressed', String(id === selected));
    }
  };
}

// Own tentative fields only. The timeline applies one validated command,
// redraws from the new cut and owns its existing undo/redo and save workflow.
export function setupFilmAudioTracks({ container, cut, episode, directory, timeline, readonly, state,
  node, button, field, option, listen, bind, translate, integer, onInput, onApply, onLocate, getFrame }) {
  const clips = filmAudioClips(cut), byId = new Map(clips.map(c => [c.id, c]));
  const media = directory.assets.filter(a => a.kind === 'audio');
  const assets = new Map(media.map(a => [a.id, a]));
  const allowed = kind => !(kind === 'dialogue' && episode?.noVoice || kind === 'music' && episode?.noMusic);
  const wrapper = node(container, 'section', '', 'cut-mix cut-audio');
  const bar = node(wrapper, 'div', '', 'cut-mix-bar');
  const open = button(bar, 'AudioOpen', '独立音轨', () => { state.open = !state.open; refresh(); });
  const summary = node(bar, 'span');
  const panel = node(wrapper, 'div', 'AudioPanel', 'cut-mix-panel');
  open.setAttribute('aria-controls', panel.id);
  function move(id, frame) {
    if (!container.contains(panel) || container.inert || container.hidden || panel.hidden) return;
    select(id);
    start.value = String(frame);
    onInput();
  }
  const lanes = drawLanes({ panel, timeline, clips, assets, bind, listen, node, select, onApply, onLocate,
    move: readonly ? null : move });
  const tools = node(panel, 'div', '', 'cut-audio-tools');
  const list = field(tools, 'select', 'AudioList', '音频片段');
  const placeholder = option(list, '', '');
  placeholder.disabled = true;
  for (const clip of clips) option(list, clip.id, [clip.id, assets.get(clip.assetId)?.name || clip.assetId, rangeText(clip)].join(' · '));
  listen(list, 'change', () => select(list.value));
  const add = button(tools, 'AudioAdd', '添加音频片段', () => {
    const startFrame = getFrame?.() ?? 0;
    fill({ id:'', kind:FILM_AUDIO_KINDS.find(allowed), assetId:media[0].id, startFrame,
      sourceIn:0, sourceOut:Math.max(1, Math.min(timeline.totalFrames - startFrame, Math.round(cut.rate.numerator / cut.rate.denominator))),
      gainPercent:100, muted:false, fadeInMs:0, fadeOutMs:0 });
    onInput();
    kind.focus();
  });
  const form = node(panel, 'div', '', 'cut-audio-form');
  const kind = field(form, 'select', 'AudioKind', '所属音轨');
  for (const key of FILM_AUDIO_KINDS) {
    const item = option(kind, key, '');
    bind(item, names[key]);
    item.disabled = !allowed(key);
  }
  const asset = field(form, 'select', 'AudioAsset', '音频素材');
  const missing = option(asset, '', '');
  missing.disabled = true;
  const seen = new Set(), repeated = new Set();
  for (const a of media) {
    if (seen.has(a.name)) repeated.add(a.name);
    seen.add(a.name);
  }
  for (const a of media) option(asset, a.id, a.name && !repeated.has(a.name) ? a.name : [a.name,a.id].filter(Boolean).join(' · '));
  const muted = field(form, 'input', 'AudioMuted', '静音此片段');
  muted.type = 'checkbox';
  function numeric(id, key) {
    const input = field(form, 'input', 'Audio' + id, key);
    input.type = 'text';
    input.inputMode = 'numeric';
    listen(input, 'input', onInput);
    return input;
  }
  const start = numeric('Start', '时间线起点（帧）');
  const sourceIn = numeric('In', '源入点（帧）'), sourceOut = numeric('Out', '源出点（不含）');
  const at = button(form, 'AudioAtPlayhead', '起点对齐播放头', () => {
    start.value = String(getFrame());
    onInput();
  });
  const gain = numeric('Gain', '音量（0–200%）');
  const fadeIn = numeric('FadeIn', '淡入（毫秒）'), fadeOut = numeric('FadeOut', '淡出（毫秒）');
  for (const input of [kind, asset, muted]) listen(input, 'change', onInput);
  const hint = node(panel, 'p', 'AudioHint');
  hint.setAttribute('role', 'status');
  const actions = node(panel, 'div', '', 'cut-actions');
  const apply = button(actions, 'AudioApply', '应用音频片段', () => {
    state.clipId = nextId;
    onApply(read());
  }, true);
  const cancel = button(actions, 'AudioCancel', '取消修改', () => { fill(selected); onInput(); });
  const locate = button(actions, 'AudioLocate', '定位到音频起点', () => onLocate(selected.startFrame));
  const remove = button(actions, 'AudioRemove', '移除音频片段', () => onApply({ type:'remove', id:selected.id }));

  let selected = byId.get(state.clipId) || clips[0], adding = false, nextId;
  function select(id) {
    selected = byId.get(id);
    state.clipId = id;
    fill(selected);
    baseline = read();
    onInput();
  }
  function fill(row) {
    adding = Boolean(row && !row.id);
    list.value = row?.id || '';
    if (!row) return;
    kind.value = row.kind;
    // A changed registration requires explicitly choosing the new revision.
    asset.value = !adding && row.assetRevision !== assets.get(row.assetId)?.revision ? '' : row.assetId;
    start.value = String(row.startFrame);
    sourceIn.value = String(row.sourceIn);
    sourceOut.value = String(row.sourceOut);
    gain.value = String(row.gainPercent);
    muted.checked = row.muted;
    fadeIn.value = String(row.fadeInMs);
    fadeOut.value = String(row.fadeOutMs);
  }
  function read() {
    return { type:'put', id:list.value, kind:kind.value, assetId:asset.value, startFrame:integer(start),
      sourceIn:integer(sourceIn), sourceOut:integer(sourceOut), gainPercent:integer(gain),
      muted:muted.checked, fadeInMs:integer(fadeIn), fadeOutMs:integer(fadeOut) };
  }
  fill(selected);
  let baseline = read();
  function refresh(locked = false) {
    const editing = adding || Boolean(selected);
    const input = read();
    const dirty = !readonly && (adding || Boolean(selected && Object.keys(input).some(key => input[key] !== baseline[key])));
    const disabled = locked || readonly;
    const duration = input.sourceOut - input.sourceIn;
    const ms = Math.floor(duration * 1000 * cut.rate.denominator / cut.rate.numerator);
    const validStart = input.startFrame >= 0 && input.startFrame < FILM_CUT_LIMITS.sourceFrames;
    const validRange = input.sourceIn >= 0 && duration > 0 && input.sourceOut <= FILM_CUT_LIMITS.sourceFrames;
    const validGain = input.gainPercent >= 0 && input.gainPercent <= 200;
    const validFades = input.fadeInMs + input.fadeOutMs <= ms;
    const end = input.startFrame + duration;
    let error = '';
    nextId = input.id;
    if (dirty) {
      try {
        const preview = editFilmAudio(cut, input, directory, episode);
        if (adding) nextId = filmAudioClips(preview).find(clip => !byId.has(clip.id)).id;
      } catch (failure) { error = failure.reason || 'audio'; }
    }
    panel.hidden = !state.open;
    open.setAttribute('aria-expanded', String(state.open));
    open.disabled = locked || dirty;
    list.disabled = locked || dirty || !clips.length;
    add.disabled = disabled || dirty || !media.length || clips.length >= FILM_AUDIO_LIMIT;
    lanes(input.id, locked || dirty, readonly, dirty && validStart ? input.startFrame : null);
    form.hidden = actions.hidden = !editing;
    for (const el of [kind,asset,muted,start,sourceIn,sourceOut,gain,fadeIn,fadeOut]) el.disabled = disabled;
    at.disabled = disabled || !getFrame;
    locate.disabled = locked || dirty || !onLocate || !selected || selected.startFrame >= timeline.totalFrames;
    remove.disabled = disabled || dirty || !selected;
    apply.disabled = disabled || !dirty || Boolean(error);
    cancel.disabled = locked || !dirty;
    cancel.hidden = !dirty;
    placeholder.textContent = translate(adding ? '新音频片段' : '未选择');
    missing.textContent = translate('引用失效 · {0}', selected?.assetId || '');
    summary.textContent = dirty ? translate('尚未应用 · {0}', adding ? translate('新音频片段') : input.id)
      : translate('音频片段 {0} · 画面结束于 {1} 帧', clips.length, timeline.totalFrames);
    for (const [el,valid] of [[start,validStart],[sourceIn,validRange],[sourceOut,validRange],[gain,validGain],
      [fadeIn,validFades],[fadeOut,validFades],[asset,Boolean(input.assetId)]]) el.setAttribute('aria-invalid', String(!valid));
    const warning = !media.length ? translate('请先在素材管理中添加音频，再重新打开制作卡。')
      : !editing ? '' : !input.assetId || error === 'asset' ? translate('素材缺失或版本不同，请重新选择素材。')
      : error === 'sound' ? translate('该音轨与本集的配音或配乐设置冲突。')
      : !validStart ? translate('请填写有效的时间线起始帧。')
      : !validRange ? translate('源帧从 0 开始。出点必须大于入点。')
      : !validGain ? translate('音量须为 0 至 200 的整数。')
      : !validFades ? translate('淡入和淡出须为非负整数，合计不能超过 {0} 毫秒。', ms)
      : error ? translate('请检查音频片段的素材、位置、裁剪和淡入淡出。')
      : input.startFrame >= timeline.totalFrames ? translate('片段位于画面结束之后，已保留但不会播放。')
      : end > timeline.totalFrames ? translate('已保留完整片段，画面结束后有 {0} 帧不会播放。', end - timeline.totalFrames)
      : '';
    hint.className = warning ? 'cut-warning' : '';
    hint.textContent = warning || (editing ? translate('第 {0} 帧开始，共 {1} 帧', input.startFrame, duration)
      : translate('音频片段按时间线定位，可跨镜头播放。'));
    return dirty;
  }
  return { refresh };
}
