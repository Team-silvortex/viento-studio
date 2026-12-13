import { FILM_MOTION_LIMITS, editFilmMotion, sampleFilmPose } from '../../engine/film-motion.mjs';

const layerTypes = { caption:'{0} · 字幕 · {1}', text:'{0} · 文字 · {1}', image:'{0} · 图片 · {1}', video:'{0} · 视频 · {1}' };
const changed = (value, baseline) => Object.keys(value).some(key => value[key] !== baseline[key]);

// Both rows share the monitor clock, including when a layer extends past the picture.
function motionLanes({ cut, timeline, node, bind, onLocate }, panel) {
  const lanes = node(panel, 'div', 'MotionLanes', 'cut-audio-lanes');
  const end = Math.max(timeline.totalFrames, ...(cut.layers || []).map(row => row.endFrame));
  const percent = frame => frame / end * 100 + '%';
  lanes.style.setProperty('--audio-picture-width', percent(timeline.totalFrames));
  lanes.dataset.truncated = String(end > timeline.totalFrames);
  lanes.dataset.transport = String(Boolean(onLocate));
  const axis = node(lanes, 'div', '', 'cut-audio-axis');
  bind(node(axis, 'small'), '时间线帧');
  const ruler = node(axis, 'div');
  for (const frame of [0,Math.floor(end / 2),end]) node(ruler, 'small').textContent = frame + 'f';
  function lane(id, label) {
    const row = node(lanes, 'div', id, 'cut-audio-lane');
    bind(node(row, 'strong', '', 'cut-layer-key'), label);
    return node(row, 'div', '', 'cut-audio-region');
  }
  return { percent, keys:cut.layers && lane('MotionLane', '关键帧'),
    transitions:timeline.clips.length > 1 && lane('TransitionLane', '转场') };
}

export function setupFilmMotion(options) {
  const { container, cut, timeline, directory, index, readonly, state, node, button, field, option,
    listen, bind, translate, integer, onInput, onApply, onLocate, getFrame } = options;
  const { layers = [], keyframes = [], transitions = [] } = cut;
  const { clips, totalFrames } = timeline;
  const wrapper = node(container, 'section', '', 'cut-mix cut-motion');
  const bar = node(wrapper, 'div', '', 'cut-mix-bar');
  const open = button(bar, 'MotionOpen', '关键帧与转场', () => { state.open = !state.open; refresh(); });
  const summary = node(bar, 'span');
  const panel = node(wrapper, 'div', 'MotionPanel', 'cut-mix-panel');
  open.setAttribute('aria-controls', panel.id);
  const lanes = motionLanes(options, panel);
  function numeric(parent, id, key) {
    const input = field(parent, 'input', id, key);
    input.type = 'text';
    input.inputMode = 'numeric';
    listen(input, 'input', onInput);
    return input;
  }
  function choice(parent, id, key, values) {
    const input = field(parent, 'select', id, key);
    for (const [value, label] of Object.entries(values)) bind(option(input, value, ''), label);
    listen(input, 'change', onInput);
    return input;
  }
  function check(command) {
    try { editFilmMotion(cut, command); return ''; }
    catch (error) { return error.reason || 'shape'; }
  }

  function keyEditor() {
    if (!layers.length) {
      bind(node(panel, 'p'), '请先在“字幕与画面合成”中添加图层，再设置关键帧。');
      return;
    }
    const tools = node(panel, 'div', '', 'cut-motion-tools');
    const list = field(tools, 'select', 'MotionLayer', '选择字幕或叠层');
    const assets = new Map(directory.assets.map(row => [row.id,row.name]));
    for (const row of layers) {
      const name = row.text?.replace(/\s+/g,' ') || assets.get(row.assetId) || row.assetId;
      bind(option(list, row.id, ''), layerTypes[row.kind], row.id,
        row.startFrame + '–' + (row.endFrame - 1) + 'f · ' + Array.from(name).slice(0,60).join(''));
    }
    listen(list, 'change', () => { selectLayer(layers.find(row => row.id === list.value)); refresh(); });
    const keys = field(tools, 'select', 'MotionKeys', '已有关键帧');
    listen(keys, 'change', () => { selectKey(integer(keys)); refresh(); });
    const sample = button(tools, 'MotionAtPlayhead', '读取播放头处的值', () => {
      const offset = getFrame() - layer.startFrame;
      if (offset < 0 || offset >= layer.endFrame - layer.startFrame) {
        outside = true;
        refresh();
        return;
      }
      if (byOffset.has(offset)) selectKey(offset);
      else { populate(offset); sampled = true; }
      onInput();
      frame.focus();
    });
    const form = node(panel, 'div', '', 'cut-motion-values');
    const frame = numeric(form, 'MotionFrame', '时间线帧号');
    const easing = choice(form, 'MotionEasing', '到此帧的插值', { linear:'线性插值', smooth:'缓入缓出', hold:'到此帧再切换' });
    const fields = { x:numeric(form, 'MotionX', '距左（%）'), y:numeric(form, 'MotionY', '距上（%）'),
      width:numeric(form, 'MotionWidth', '宽度（%）'), height:numeric(form, 'MotionHeight', '高度（%）'),
      opacity:numeric(form, 'MotionOpacity', '不透明度（%）') };
    bind(node(panel, 'p'), '从图层初始值或上一个关键帧插值到此帧。最后一个关键帧的值保持到图层结束。');
    const hint = node(panel, 'p', 'MotionHint');
    hint.setAttribute('role', 'status');
    const actions = node(panel, 'div', '', 'cut-actions');
    const apply = button(actions, 'MotionApply', '添加关键帧', () => {
      const command = read();
      state.offset = command.offset;
      onApply(command);
    }, true);
    const cancel = button(actions, 'MotionCancel', '取消修改', () => { selectKey(state.offset); onInput(); });
    const locate = button(actions, 'MotionLocate', '定位到此帧', () => onLocate(integer(frame)));
    const remove = button(actions, 'MotionRemove', '移除关键帧', () => onApply({ type:'unkey', layerId:layer.id, offset:state.offset }));

    let layer, byOffset, baseline, sampled, outside, placeholder;
    const marks = new Map();
    function read() {
      const command = { type:'key', layerId:layer.id, offset:integer(frame) - layer.startFrame, easing:easing.value };
      for (const [key, input] of Object.entries(fields)) command[key] = integer(input);
      return command;
    }
    function populate(offset) {
      outside = false;
      frame.value = String(layer.startFrame + offset);
      const key = byOffset.get(offset);
      const pose = key || sampleFilmPose(cut, layer, offset);
      // At a half-percent edge, rounding both size and origin up can push a
      // valid sampled box off the canvas. Preserve its rounded size first.
      for (const [name, input] of Object.entries(fields)) input.value = String(Math.round(pose[name]));
      fields.x.value = String(Math.min(integer(fields.x), 100 - integer(fields.width)));
      fields.y.value = String(Math.min(integer(fields.y), 100 - integer(fields.height)));
      easing.value = key?.easing || 'linear';
    }
    function selectKey(offset) {
      state.offset = offset;
      sampled = false;
      populate(offset);
      baseline = read();
    }
    function selectLayer(row, offset) {
      layer = row;
      state.layerId = list.value = layer.id;
      byOffset = new Map(keyframes.filter(key => key.layerId === layer.id).map(key => [key.offset,key]));
      keys.replaceChildren();
      placeholder = option(keys, '', '');
      placeholder.disabled = true;
      marks.clear();
      lanes.keys.replaceChildren();
      const span = node(lanes.keys, 'span', '', 'motion-span');
      span.style.left = lanes.percent(layer.startFrame);
      span.style.width = lanes.percent(layer.endFrame - layer.startFrame);
      for (const point of byOffset.keys()) {
        const at = layer.startFrame + point;
        option(keys, String(point), at + 'f');
        const mark = node(lanes.keys, 'button', 'MotionMark' + point, 'motion-mark');
        mark.type = 'button';
        mark.style.left = lanes.percent(at);
        listen(mark, 'click', () => {
          selectKey(point);
          refresh();
          if (at < totalFrames) onLocate?.(at);
        });
        marks.set(point, mark);
      }
      const playhead = getFrame?.() - layer.startFrame;
      const inside = value => value >= 0 && value < layer.endFrame - layer.startFrame;
      selectKey(inside(offset) ? offset : byOffset.keys().next().value ?? (inside(playhead) ? playhead : 0));
    }
    const initial = layers.find(row => row.id === state.layerId);
    selectLayer(initial || layers[0], initial && state.offset);

    return {
      pending:() => !readonly && (sampled || changed(read(), baseline)),
      update(locked, dirty) {
        const input = read(), at = integer(frame), existing = byOffset.has(input.offset);
        const full = byOffset.size >= FILM_MOTION_LIMITS.perLayer || keyframes.length >= FILM_MOTION_LIMITS.keys;
        const error = dirty ? check(input) : !existing && full ? 'limit' : '';
        const validFrame = at >= layer.startFrame && at < layer.endFrame;
        const validX = input.x >= 0 && input.width >= 1 && input.x + input.width <= 100;
        const validY = input.y >= 0 && input.height >= 1 && input.y + input.height <= 100;
        const validOpacity = input.opacity >= 0 && input.opacity <= 100;
        const disabled = locked || readonly;
        for (const el of [frame,easing,...Object.values(fields)]) el.disabled = disabled;
        for (const [el,valid] of [[frame,validFrame],[fields.x,validX],[fields.width,validX],[fields.y,validY],
          [fields.height,validY],[fields.opacity,validOpacity]]) el.setAttribute('aria-invalid', String(!valid));
        list.disabled = locked || dirty;
        keys.disabled = locked || dirty || !byOffset.size;
        keys.value = existing ? String(input.offset) : '';
        placeholder.textContent = translate('未选择');
        for (const [offset, mark] of marks) {
          mark.disabled = locked || dirty;
          mark.title = translate('关键帧 · 第 {0} 帧', layer.startFrame + offset);
          mark.setAttribute('aria-label', mark.title);
          mark.setAttribute('aria-pressed', String(input.offset === offset));
        }
        sample.disabled = disabled || dirty || !getFrame || !onLocate;
        locate.disabled = locked || dirty || !onLocate || at >= totalFrames;
        apply.disabled = disabled || Boolean(error) || existing && !dirty;
        apply.textContent = translate(existing ? '更新关键帧' : '添加关键帧');
        remove.disabled = disabled || dirty || !existing;
        cancel.hidden = !dirty;
        cancel.disabled = locked || !dirty;
        if (dirty) outside = false;
        const warning = !validFrame || outside ? translate('请将时间线帧或播放头设在第 {0} 至 {1} 帧之间。', layer.startFrame, layer.endFrame - 1)
          : !validX || !validY ? translate('图层须在画面内。位置从左上角算起，宽高为 1–100%。')
          : !validOpacity ? translate('不透明度须为 0 至 100 的整数。')
          : error === 'limit' ? translate('每层最多 {0} 个关键帧，每版剪辑最多 {1} 个。', FILM_MOTION_LIMITS.perLayer, FILM_MOTION_LIMITS.keys)
          : error ? translate('请检查关键帧的时间、位置和插值方式。')
          : at >= totalFrames ? translate('该帧超出画面范围，可以保存但无法预览。') : '';
        hint.className = warning ? 'cut-warning' : '';
        hint.textContent = warning || translate('图层 {0} · 第 {1} 至 {2} 帧 · 偏移 {3} 帧', layer.id, layer.startFrame, layer.endFrame - 1, input.offset);
      },
    };
  }

  function transitionEditor() {
    if (clips.length < 2) {
      bind(node(panel, 'p'), '至少需要两个画面片段才能设置转场。');
      return;
    }
    const form = node(panel, 'div', '', 'cut-transition-values');
    const list = field(form, 'select', 'TransitionClip', '转入片段');
    const byId = new Map(transitions.map(row => [row.clipId,row]));
    const incoming = clips.slice(1);
    const marks = [];
    for (const clip of incoming) {
      const previous = clips[clip.index - 1];
      const transition = byId.get(clip.id);
      const label = previous.shotId + ' → ' + clip.shotId + ' · ' + clip.id + ' · ' + clip.startFrame + 'f';
      option(list, clip.id, (transition ? '◆ ' : '') + label);
      const mark = node(lanes.transitions, 'button', 'TransitionMark' + clip.index, 'transition-mark');
      mark.type = 'button';
      mark.style.left = lanes.percent(clip.startFrame);
      mark.style.width = lanes.percent(transition?.durationFrames || 0);
      mark.dataset.kind = transition?.kind || 'cut';
      mark.title = label;
      mark.setAttribute('aria-label', label);
      listen(mark, 'click', () => { select(clip); refresh(); onLocate?.(clip.startFrame); });
      marks.push({ mark, clip });
    }
    listen(list, 'change', () => { select(incoming.find(clip => clip.id === list.value)); refresh(); });
    const kind = choice(form, 'TransitionKind', '转场方式', { dissolve:'叠化', wipe:'划像' });
    const duration = numeric(form, 'TransitionDuration', '转场时长（帧）');
    const tail = choice(form, 'TransitionTail', '前一片段的画面', { hold:'定格末帧', continue:'从源出点继续播放' });
    const hint = node(panel, 'p', 'TransitionHint');
    hint.setAttribute('role', 'status');
    const actions = node(panel, 'div', '', 'cut-actions');
    const apply = button(actions, 'TransitionApply', '应用转场', () => onApply(read()), true);
    const cancel = button(actions, 'TransitionCancel', '取消修改', () => { select(current); onInput(); });
    const locate = button(actions, 'TransitionLocate', '定位到切点', () => onLocate(current.startFrame));
    const remove = button(actions, 'TransitionRemove', '移除转场', () => onApply({ type:'cut', clipId:current.id }));
    let current, baseline, limit;
    function read() {
      return { type:'transition', clipId:current.id, kind:kind.value, durationFrames:integer(duration), tail:tail.value };
    }
    function select(clip) {
      current = clip;
      state.clipId = list.value = clip.id;
      const saved = byId.get(clip.id);
      const halfSecond = Math.round(cut.rate.numerator / cut.rate.denominator / 2);
      limit = Math.min(clip.durationFrames, FILM_MOTION_LIMITS.transitionFrames);
      kind.value = saved?.kind || 'dissolve';
      duration.value = String(saved?.durationFrames ?? Math.min(limit, halfSecond));
      tail.value = saved?.tail || 'hold';
      baseline = read();
    }
    select(incoming.find(clip => clip.id === state.clipId) || clips[index || 1]);

    return {
      pending:() => !readonly && changed(read(), baseline),
      update(locked, dirty) {
        const input = read(), existing = byId.has(current.id);
        const valid = input.durationFrames >= 1 && input.durationFrames <= limit;
        const error = dirty && check(input);
        const disabled = locked || readonly;
        kind.disabled = duration.disabled = tail.disabled = disabled;
        duration.setAttribute('aria-invalid', String(!valid));
        tail.setAttribute('aria-invalid', String(valid && Boolean(error)));
        list.disabled = locked || dirty;
        for (const { mark, clip } of marks) {
          mark.disabled = locked || dirty;
          mark.setAttribute('aria-pressed', String(clip === current));
        }
        apply.disabled = disabled || Boolean(error) || existing && !dirty;
        cancel.hidden = !dirty;
        cancel.disabled = locked || !dirty;
        locate.disabled = locked || dirty || !onLocate;
        remove.disabled = disabled || dirty || !existing;
        const warning = !valid ? translate('转场时长须为 1 至 {0} 帧的整数。', limit)
          : error ? translate('源出点后没有足够的帧，请缩短转场或定格末帧。')
          : input.tail === 'continue' ? translate('将从前一片段源出点起读取 {0} 帧，请确认素材足够长。', input.durationFrames) : '';
        const timing = translate('从第 {0} 帧转入。时间线长度和声音不变。', current.startFrame);
        hint.className = warning ? 'cut-warning' : '';
        hint.textContent = (!existing ? translate('当前为硬切。') + ' ' : '') + timing + (warning ? ' ' + warning : '');
      },
    };
  }

  const key = keyEditor(), transition = transitionEditor();
  function refresh(locked = false) {
    const editingKey = key?.pending(), editingTransition = transition?.pending();
    const dirty = Boolean(editingKey || editingTransition);
    panel.hidden = !state.open;
    open.disabled = locked || dirty;
    open.setAttribute('aria-expanded', String(Boolean(state.open)));
    summary.textContent = dirty ? translate('尚未应用 · {0}', editingKey ? state.layerId : state.clipId)
      : translate('关键帧 {0} · 转场 {1}', keyframes.length, transitions.length);
    key?.update(locked || Boolean(editingTransition), editingKey);
    transition?.update(locked || Boolean(editingKey), editingTransition);
    return dirty;
  }
  return { refresh };
}
