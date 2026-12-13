import { FILM_LAYER_LIMIT, editFilmLayer, newFilmLayer } from '../../engine/film-layers.mjs';
import { FILM_CUT_LIMITS } from '../../engine/film-timeline.mjs';

const kinds = { caption:'字幕', text:'文字叠层', image:'图片叠层', video:'视频叠层' };
const itemLabels = { caption:'{0} · 字幕 · {1}', text:'{0} · 文字 · {1}', image:'{0} · 图片 · {1}', video:'{0} · 视频 · {1}' };
const isText = kind => kind === 'caption' || kind === 'text';
const range = row => row.startFrame + '–' + row.endFrame + 'f';

// Use the audio lanes' frame scale and playhead. Captions have a dedicated
// track. Overlapping pictures stack in visual order, front to back.
function drawLanes({ panel, timeline, captions, overlays, title, node, bind, listen, select, onLocate }) {
  const lanes = node(panel, 'div', 'LayerLanes', 'cut-audio-lanes');
  const end = Math.max(timeline.totalFrames, ...captions.map(c => c.endFrame), ...overlays.map(c => c.endFrame));
  const percent = frames => 100 * frames / end + '%';
  lanes.style.setProperty('--audio-picture-width', percent(timeline.totalFrames));
  lanes.dataset.truncated = String(end > timeline.totalFrames);
  lanes.dataset.transport = String(Boolean(onLocate));
  const axis = node(lanes, 'div', '', 'cut-audio-axis');
  bind(node(axis, 'small'), '时间线帧');
  const ruler = node(axis, 'div');
  for (const frame of [0,Math.floor(end / 2),end]) node(ruler, 'small').textContent = frame + 'f';
  const tiles = [];
  for (const [group, key, rows] of [['Caption','字幕轨',captions],['Overlay','叠层',overlays]]) {
    const lane = node(lanes, 'div', 'LayerLane' + group, 'cut-audio-lane');
    bind(node(lane, 'strong', '', 'cut-layer-key'), key);
    const region = node(lane, 'div', '', 'cut-audio-region');
    const levels = [];
    for (const row of rows) {
      let level = 0;
      if (group === 'Overlay') {
        for (const other of levels) {
          if (other.startFrame < row.endFrame && row.startFrame < other.endFrame) level = Math.max(level, other.level + 1);
        }
      }
      levels.push({ startFrame:row.startFrame, endFrame:row.endFrame, level });
      const tile = node(region, 'button', 'LayerClip' + row.id);
      tile.type = 'button';
      tile.dataset.kind = row.kind;
      tile.title = [row.id,title(row),range(row)].join(' · ');
      tile.setAttribute('aria-label', tile.title);
      tile.style.left = percent(row.startFrame);
      tile.style.width = percent(row.endFrame - row.startFrame);
      tile.style.top = (4 + level * 34) + 'px';
      node(tile, 'span', '', 'audio-number').textContent = String(Number(row.id.slice(1)));
      node(tile, 'span', '', 'audio-id').textContent = row.id;
      node(tile, 'span', '', 'audio-name').textContent = ' · ' + title(row);
      listen(tile, 'click', () => select(row.id));
      tiles.push({ tile, id:row.id });
    }
    region.style.height = (40 + 34 * Math.max(0, ...levels.map(item => item.level))) + 'px';
  }
  return (selected, locked) => {
    for (const { tile, id } of tiles) {
      tile.disabled = locked;
      tile.setAttribute('aria-pressed', String(id === selected));
    }
  };
}

// Only Apply publishes a put. Selection, timing and style drafts stay local,
// sharing the timeline's pending lock, history and explicit save transaction.
export function setupFilmLayers({ container, cut, episode, directory, timeline, readonly, state,
  node, button, field, option, listen, bind, translate, integer, onInput, onApply, onLocate, getFrame }) {
  const rows = cut.layers || [];
  const byId = new Map(rows.map(row => [row.id,row]));
  const captions = rows.filter(row => row.kind === 'caption').sort((a,b) => a.startFrame - b.startFrame);
  const overlays = rows.filter(row => row.kind !== 'caption').reverse();
  const media = directory.assets.filter(a => a.kind === 'image' || a.kind === 'video');
  const assets = new Map(media.map(a => [a.id,a]));
  const title = row => isText(row.kind) ? Array.from(row.text.replace(/\s+/g, ' ')).slice(0,80).join('') : assets.get(row.assetId)?.name || row.assetId;
  const wrapper = node(container, 'section', '', 'cut-mix cut-layers');
  const bar = node(wrapper, 'div', '', 'cut-mix-bar');
  const open = button(bar, 'LayerOpen', '字幕与画面合成', () => { state.open = !state.open; refresh(); });
  const summary = node(bar, 'span');
  const panel = node(wrapper, 'div', 'LayerPanel', 'cut-mix-panel');
  open.setAttribute('aria-controls', panel.id);
  const lanes = drawLanes({ panel, timeline, captions, overlays, title, node, bind, listen, select, onLocate });
  const tools = node(panel, 'div', '', 'cut-layer-tools');
  const list = field(tools, 'select', 'LayerList', '选择字幕或叠层');
  const placeholder = option(list, '', '');
  placeholder.disabled = true;
  for (const row of [...captions,...overlays]) {
    bind(option(list, row.id, ''), itemLabels[row.kind], row.id, range(row) + ' · ' + title(row));
  }
  listen(list, 'change', () => select(list.value));
  const additions = node(tools, 'div', '', 'cut-layer-add');
  const addButtons = [];
  for (const [kind, key] of Object.entries({ caption:'添加字幕', text:'添加文字', image:'添加图片', video:'添加视频' })) {
    const first = media.find(a => a.kind === kind);
    const add = button(additions, 'LayerAdd' + kind[0].toUpperCase() + kind.slice(1), key, () => {
      const firstFrame = getFrame?.() ?? 0;
      let last = Math.min(timeline.totalFrames, firstFrame + Math.round(2 * cut.rate.numerator / cut.rate.denominator));
      const next = kind === 'caption' && captions.find(c => c.startFrame > firstFrame);
      if (next) last = Math.min(last, next.startFrame);
      const row = newFilmLayer(kind, firstFrame, last, episode);
      fill(first ? { ...row, assetId:first.id } : row);
      onInput();
      (isText(kind) ? text : asset).focus();
    });
    addButtons.push({ add, missing:!isText(kind) && !first });
  }

  if (addButtons.some(item => item.missing)) bind(node(panel, 'p'), '要添加图片或视频，请先在素材管理中导入，再重新打开制作卡。');
  const form = node(panel, 'div', 'LayerForm', 'cut-layer-form');
  function numeric(id, key) {
    const input = field(form, 'input', 'Layer' + id, key);
    input.type = 'text';
    input.inputMode = 'numeric';
    listen(input, 'input', onInput);
    return input;
  }
  const start = numeric('Start','时间线起点（帧）'), end = numeric('End','终点帧（不含）');
  const at = button(form, 'LayerAtPlayhead', '起点对齐播放头', () => {
    const frame = getFrame(), duration = integer(end) - integer(start);
    start.value = String(frame);
    if (duration > 0) end.value = String(frame + duration);
    onInput();
  });
  const opacity = numeric('Opacity','不透明度（%）');
  const text = field(form, 'textarea', 'LayerText', '显示文字');
  text.rows = 2;
  text.parentElement.className = 'cut-layer-text';
  const fontSize = numeric('FontSize','字号（像素）');
  const color = field(form, 'input', 'LayerColor', '文字颜色');
  color.type = 'color';
  const backdrop = field(form, 'input', 'LayerBackdrop', '深色底板');
  backdrop.type = 'checkbox';
  const asset = field(form, 'select', 'LayerAsset', '画面素材');
  asset.parentElement.className = 'cut-layer-asset';
  const fit = field(form, 'select', 'LayerFit', '画面适配');
  bind(option(fit, 'contain', ''), '完整显示');
  bind(option(fit, 'cover', ''), '裁切填满');
  const sourceIn = numeric('SourceIn','源入点（帧）');
  const x = numeric('X','距左（%）'), y = numeric('Y','距上（%）');
  x.parentElement.className = 'cut-layer-offset';
  const width = numeric('Width','宽度（%）'), height = numeric('Height','高度（%）');
  for (const input of [text,color]) listen(input, 'input', onInput);
  for (const input of [backdrop,asset,fit]) listen(input, 'change', onInput);
  const hint = node(panel, 'p', 'LayerHint');
  hint.setAttribute('role', 'status');
  const actions = node(panel, 'div', '', 'cut-actions');
  const apply = button(actions, 'LayerApply', '应用图层', () => {
    state.clipId = nextId;
    onApply(read());
  }, true);
  const cancel = button(actions, 'LayerCancel', '取消修改', () => { fill(selected); onInput(); });
  const locate = button(actions, 'LayerLocate', '定位到图层起点', () => onLocate(selected.startFrame));
  function move(direction) { state.clipId = selected.id; onApply({ type:'move', id:selected.id, direction }); }
  const front = button(actions, 'LayerFront', '上移一层', () => move('front'));
  const back = button(actions, 'LayerBack', '下移一层', () => move('back'));
  const remove = button(actions, 'LayerRemove', '移除图层', () => onApply({ type:'remove', id:selected.id }));

  let selected = byId.get(state.clipId) || captions[0] || overlays[0], current, baseline, nextId, missing;
  function select(id) {
    selected = byId.get(id);
    state.clipId = id;
    fill(selected);
    refresh();
  }
  function fill(row) {
    current = row;
    list.value = row?.id || '';
    if (!row) return;
    const literal = isText(row.kind);
    for (const input of [text,fontSize,color,backdrop]) input.parentElement.hidden = !literal;
    for (const input of [asset,fit]) input.parentElement.hidden = literal;
    sourceIn.parentElement.hidden = row.kind !== 'video';
    for (const [key,input] of Object.entries({ startFrame:start,endFrame:end,x,y,width,height,opacity })) input.value = String(row[key]);
    if (literal) {
      text.value = row.text;
      fontSize.value = String(row.fontSize);
      color.value = row.color;
      backdrop.checked = row.backdrop;
    } else {
      asset.replaceChildren();
      missing = option(asset, '', '');
      missing.disabled = true;
      for (const a of media) if (a.kind === row.kind) option(asset, a.id, [a.name,a.id].filter(Boolean).join(' · '));
      // Make changed content an explicit author choice, even for the same ID.
      const source = assets.get(row.assetId);
      asset.value = row.id && (source?.kind !== row.kind || source.revision !== row.assetRevision) ? '' : row.assetId;
      missing.hidden = Boolean(asset.value);
      fit.value = row.fit;
      sourceIn.value = String(row.sourceIn);
    }
    baseline = read();
  }
  function read() {
    if (!current) return null;
    const { id,kind } = current;
    // Textarea and color controls normalize CRLF and hex case. Preserve
    // the author's original spelling when only geometry or timing changes.
    const content = isText(kind)
      ? { text:text.value === current.text.replace(/\r\n?/g, '\n') ? current.text : text.value,
          fontSize:integer(fontSize), color:color.value === current.color.toLowerCase() ? current.color : color.value,
          backdrop:backdrop.checked }
      : { assetId:asset.value, sourceIn:kind === 'video' ? integer(sourceIn) : 0, fit:fit.value };
    return { type:'put', id, kind, startFrame:integer(start), endFrame:integer(end), x:integer(x), y:integer(y),
      width:integer(width), height:integer(height), opacity:integer(opacity), ...content };
  }
  fill(selected);

  function refresh(locked = false) {
    const input = read(), adding = input && !input.id;
    const dirty = Boolean(!readonly && input && (adding || Object.keys(input).some(key => input[key] !== baseline[key])));
    const disabled = locked || readonly;
    let error = '';
    nextId = input?.id;
    if (dirty) {
      try {
        const preview = editFilmLayer(cut, input, directory);
        if (adding) nextId = preview.layers.find(row => !byId.has(row.id)).id;
      } catch (failure) { error = failure.reason || 'layer'; }
    }
    panel.hidden = !state.open;
    open.setAttribute('aria-expanded', String(Boolean(state.open)));
    open.disabled = locked || dirty;
    list.disabled = locked || dirty || !rows.length;
    lanes(input?.id, locked || dirty);
    for (const { add,missing } of addButtons) add.disabled = disabled || dirty || missing || rows.length >= FILM_LAYER_LIMIT;
    form.hidden = actions.hidden = !input;
    for (const el of [start,end,opacity,text,fontSize,color,backdrop,asset,fit,sourceIn,x,y,width,height]) el.disabled = disabled || !input;
    at.disabled = disabled || !getFrame || !input;
    locate.disabled = locked || dirty || !onLocate || !selected || selected.startFrame >= timeline.totalFrames;
    const index = overlays.indexOf(selected);
    front.hidden = back.hidden = Boolean(adding || index < 0);
    front.disabled = disabled || dirty || index < 1;
    back.disabled = disabled || dirty || index < 0 || index === overlays.length - 1;
    remove.disabled = disabled || dirty || !selected;
    const keyCount = cut.keyframes?.filter(key => key.layerId === input?.id).length;
    remove.textContent = keyCount ? translate('移除图层及其 {0} 个关键帧', keyCount) : translate('移除图层');
    apply.disabled = disabled || !dirty || Boolean(error);
    cancel.disabled = locked || !dirty;
    cancel.hidden = !dirty;
    placeholder.textContent = adding ? translate(kinds[input.kind]) : translate('未选择');
    summary.textContent = dirty ? translate('尚未应用 · {0}', input.id || translate(kinds[input.kind]))
      : translate('字幕 {0} · 叠层 {1}', captions.length, overlays.length);
    hint.className = '';
    if (!input) {
      hint.textContent = translate('从播放头添加图层。字幕始终显示在最上方。');
      return false;
    }
    if (missing) missing.textContent = translate('引用失效 · {0}', current.assetId || '');
    const literal = isText(input.kind);
    const validRange = input.startFrame >= 0 && input.endFrame > input.startFrame && input.endFrame <= FILM_CUT_LIMITS.sourceFrames;
    const duration = input.endFrame - input.startFrame;
    const validSource = literal || input.sourceIn >= 0 && input.sourceIn + duration <= FILM_CUT_LIMITS.sourceFrames;
    const validX = input.x >= 0 && input.width > 0 && input.x + input.width <= 100;
    const validY = input.y >= 0 && input.height > 0 && input.y + input.height <= 100;
    const validOpacity = input.opacity >= 0 && input.opacity <= 100;
    const validSize = !literal || input.fontSize >= 1 && input.fontSize <= 2048;
    const validTime = validRange && error !== 'overlap';
    for (const [el,valid] of [[start,validTime],[end,validTime],[x,validX],[width,validX],[y,validY],[height,validY],
      [opacity,validOpacity],[asset,literal || Boolean(input.assetId)],[sourceIn,validSource],
      [fontSize,validSize],[text,!literal || error !== 'text' || !validSize]]) el.setAttribute('aria-invalid', String(!valid));
    const warning = (!literal && !input.assetId) || error === 'asset' ? translate('素材缺失或版本不同，请重新选择素材。')
      : !validRange || !validSource || error === 'range' ? translate('请核对起止帧和源入点。终点帧必须大于起点帧。')
      : !validX || !validY ? translate('图层须在画面内。位置从左上角算起，宽高为 1–100%。')
      : !validOpacity ? translate('不透明度须为 0 至 100 的整数。')
      : !validSize ? translate('字号须为 1 至 2048 的整数。')
      : error === 'text' ? translate('请输入 1 至 1024 个字符的文字。')
      : error === 'keyframe' ? translate('缩短图层前，请先移除超出新范围的关键帧。')
      : error === 'overlap' ? translate('字幕不能重叠，请调整起止帧。')
      : error === 'limit' ? translate('最多 512 个图层，同时最多显示 8 个叠层，其中视频最多 3 个。')
      : error ? translate('请检查图层的时间、位置和内容。')
      : input.startFrame >= timeline.totalFrames ? translate('图层位于画面结束之后，已保留但不会显示。')
      : input.endFrame > timeline.totalFrames ? translate('画面结束后有 {0} 帧不会显示。', input.endFrame - timeline.totalFrames)
      : '';
    hint.className = warning ? 'cut-warning' : '';
    hint.textContent = warning || translate('第 {0} 帧开始，共 {1} 帧', input.startFrame, duration);
    return dirty;
  }
  return { refresh };
}
