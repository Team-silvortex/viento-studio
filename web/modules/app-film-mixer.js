import { getFilmMix, validFilmMix, filmGainPoints } from '../../engine/film-mix.mjs';

// A pending field belongs to this inspector until applied or cancelled.
// Applying stages one undoable edit in the surrounding timeline.
export function setupFilmMixer({ container, cut, cues, directory, projection, index, readonly, state,
  node, button, field, option, listen, translate, integer, onInput, onApply, onLocate }) {
  const recorded = cues.filter(cue => cue.assetId);
  if (!recorded.length) return null;
  const assets = new Map(directory.assets.map(asset => [asset.id, asset.name]));
  const ids = new Set(recorded.map(cue => cue.id));
  const selected = projection.spans.find(span => span.clipId === cut.clips[index].id && ids.has(span.cueId));
  const firstFrames = new Map();
  for (const span of projection.spans) {
    if (!firstFrames.has(span.cueId)) firstFrames.set(span.cueId, span.startFrame);
  }
  const wrapper = node(container, 'section', '', 'cut-mix');
  const bar = node(wrapper, 'div', '', 'cut-mix-bar');
  const open = button(bar, 'MixOpen', '调整声音', () => { state.open = !state.open; refresh(); });
  const summary = node(bar, 'span');
  const panel = node(wrapper, 'div', 'Mixer', 'cut-mix-panel');
  open.setAttribute('aria-controls', panel.id);
  const list = field(panel, 'select', 'MixCue', '选择声音提示');
  for (const cue of recorded) {
    option(list, cue.id, [cue.shotId, cue.id, assets.get(cue.assetId) || cue.assetId].join(' · '));
  }
  list.value = recorded.find(cue => cue.id === state.cueId)?.id || selected?.cueId || recorded[0].id;
  const controls = node(panel, 'div', '', 'cut-mix-controls');
  function numeric(id, title) {
    const el = field(controls, 'input', id, title);
    el.type = 'text';
    el.inputMode = 'numeric';
    listen(el, 'input', onInput);
    return el;
  }
  const gain = numeric('MixGain', '音量（0–200%）');
  const fadeIn = numeric('MixIn', '淡入（毫秒）');
  const fadeOut = numeric('MixOut', '淡出（毫秒）');
  const mute = field(controls, 'input', 'MixMuted', '静音此提示');
  mute.type = 'checkbox';
  listen(mute, 'change', onInput);
  const envelope = createEnvelope(panel, translate);
  const hint = node(panel, 'p', 'MixHint');
  hint.setAttribute('role', 'status');
  const actions = node(panel, 'div', '', 'cut-actions');
  const apply = button(actions, 'MixApply', '应用混音', () => onApply(current()), true);
  const locate = button(actions, 'MixLocate', '定位到声音起点', () => onLocate(firstFrames.get(list.value)));
  const reset = button(actions, 'MixReset', '恢复原始音量和淡入淡出', () => fill(getFilmMix({}, list.value)));
  const cancel = button(actions, 'MixCancel', '取消混音修改', () => fill(getFilmMix(cut, list.value)));
  function current() {
    return { cueId: list.value, gainPercent: integer(gain), muted: mute.checked,
      fadeInMs: integer(fadeIn), fadeOutMs: integer(fadeOut) };
  }
  function fill(row, notify = true) {
    gain.value = String(row.gainPercent);
    fadeIn.value = String(row.fadeInMs);
    fadeOut.value = String(row.fadeOutMs);
    mute.checked = row.muted;
    if (notify) onInput();
  }
  listen(list, 'change', () => {
    state.cueId = list.value;
    fill(getFilmMix(cut, list.value));
  });
  fill(getFilmMix(cut, list.value), false);
  function refresh(trimming = false) {
    const cue = recorded.find(cue => cue.id === list.value);
    const saved = getFilmMix(cut, cue.id), next = current();
    const dirty = !readonly && Object.keys(saved).some(k => saved[k] !== next[k]);
    const ms = cue.endMs - cue.startMs;
    const valid = validFilmMix(next, ms);
    const badGain = !(next.gainPercent >= 0 && next.gainPercent <= 200);
    const badFade = !(next.fadeInMs + next.fadeOutMs <= ms);
    const omitted = !firstFrames.has(cue.id);
    envelope(next, ms, valid);
    locate.disabled = !onLocate || omitted || trimming || dirty;
    panel.hidden = !state.open;
    open.setAttribute('aria-expanded', String(state.open));
    open.disabled = list.disabled = trimming || dirty;
    gain.disabled = fadeIn.disabled = fadeOut.disabled = mute.disabled = reset.disabled = readonly || trimming;
    apply.disabled = readonly || trimming || !valid || !dirty;
    cancel.hidden = !dirty;
    gain.setAttribute('aria-invalid', String(badGain));
    for (const field of [fadeIn, fadeOut]) field.setAttribute('aria-invalid', String(badFade));
    summary.textContent = dirty ? translate('尚未应用 · {0}', cue.id)
      : translate('已调整 {0} / {1} 条声音提示', cut.mix?.length || 0, recorded.length);
    hint.className = valid && !omitted ? '' : 'cut-warning';
    hint.textContent = badGain ? translate('音量须为 0 至 200 的整数。')
      : badFade ? translate('淡入和淡出须为非负整数，合计不能超过 {0} 毫秒。', ms)
      : omitted ? translate('此声音提示已被裁掉，当前剪辑中听不到。')
      : translate('原始时长 {0} 毫秒。设置影响此剪辑中该提示的所有片段。', ms);
    return dirty;
  }
  return { refresh };
}

// Plot gain over the full authored interval. The dashed reference is unity.
// Decoding and the preview both sample these same breakpoints.
function createEnvelope(parent, translate) {
  const node = (owner, name, attrs) => {
    const el = parent.ownerDocument.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    owner.append(el);
    return el;
  };
  const graph = node(parent, 'svg', { viewBox: '0 0 600 60', preserveAspectRatio: 'none',
    id: 'filmCutMixEnvelope', role: 'img' });
  node(graph, 'path', { d:'M0 30H600', stroke:'#94b2c7', 'stroke-dasharray':'4 5' });
  const area = node(graph, 'polygon', { fill:'#87debf30' });
  const line = node(graph, 'polyline', { fill:'none', stroke:'var(--cut-focus)', 'stroke-width':'2',
    'vector-effect':'non-scaling-stroke' });
  return (mix, durationMs, valid) => {
    graph.style.display = valid ? '' : 'none';
    if (!valid) return;
    const cueDurationSeconds = durationMs / 1000;
    const points = filmGainPoints({ mix, cueDurationSeconds }, 0, cueDurationSeconds)
      .map(({ time, gain }) => [600 * time / cueDurationSeconds, 58 - gain * 28].join(',')).join(' ');
    line.setAttribute('points', points);
    area.setAttribute('points', '0,58 ' + points + ' 600,58');
    graph.setAttribute('aria-label', translate('音量曲线，时长 {0} 毫秒，虚线代表原始音量。', durationMs));
  };
}
