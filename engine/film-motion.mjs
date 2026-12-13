// Author keys on the layer's own clock. Transitions begin at the incoming
// clip without changing picture length, cue projection or the audio clock.
export const FILM_MOTION_LIMITS = Object.freeze({ keys: 4096, perLayer: 256, transitionFrames: 600 });
const channels = ['x', 'y', 'width', 'height', 'opacity'];
const keyFields = ['layerId', 'offset', ...channels, 'easing'];
const transitionFields = ['clipId', 'kind', 'durationFrames', 'tail'];
const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
function fail(reason) {
  throw Object.assign(new TypeError('Invalid film motion: ' + reason), { errorCode: 'film_episode_invalid', reason });
}
function shape(row, fields, reason) {
  if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).length !== fields.length
    || !fields.every(k => Object.hasOwn(row, k))) fail(reason);
}
function compare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}
const keyOrder = (a, b) => compare(a.layerId, b.layerId) || a.offset - b.offset;

export function validateFilmMotion(cut) {
  if (Object.hasOwn(cut, 'keyframes')) {
    const keys = cut.keyframes;
    if (!Array.isArray(keys) || !keys.length) fail('keyframe');
    if (keys.length > FILM_MOTION_LIMITS.keys) fail('limit');
    const layers = new Map(cut.layers?.map(row => [row.id, row]));
    let previous, count = 0;
    for (const key of keys) {
      shape(key, keyFields, 'keyframe');
      const { layerId, offset, easing, x, y, width, height, opacity } = key;
      const layer = layers.get(layerId);
      if (!layer || !integer(offset, 0, layer.endFrame - layer.startFrame - 1)
        || !['linear', 'smooth', 'hold'].includes(easing) || (previous && keyOrder(previous, key) >= 0)) fail('keyframe');
      if (!integer(x, 0, 99) || !integer(y, 0, 99) || !integer(width, 1, 100 - x)
        || !integer(height, 1, 100 - y) || !integer(opacity, 0, 100)) fail('bounds');
      count = previous?.layerId === layerId ? count + 1 : 1;
      if (count > FILM_MOTION_LIMITS.perLayer) fail('limit');
      previous = key;
    }
  }
  if (Object.hasOwn(cut, 'transitions')) {
    if (!Array.isArray(cut.transitions) || !cut.transitions.length || cut.transitions.length >= cut.clips.length) fail('transition');
    const indices = new Map(cut.clips.map((clip, index) => [clip.id, index]));
    let previous = 0;
    for (const row of cut.transitions) {
      shape(row, transitionFields, 'transition');
      const { clipId, kind, durationFrames, tail } = row;
      const index = indices.get(clipId);
      if (!index || index <= previous || !['dissolve', 'wipe'].includes(kind) || !['hold', 'continue'].includes(tail)
        || !integer(durationFrames, 1, Math.min(FILM_MOTION_LIMITS.transitionFrames,
          cut.clips[index].sourceOut - cut.clips[index].sourceIn))
        || (tail === 'continue' && cut.clips[index - 1].sourceOut + durationFrames > 60 * 86400)) fail('transition');
      previous = index;
    }
  }
}

export function orderFilmTransitions(clips, transitions) {
  const order = new Map(clips.map((clip, index) => [clip.id, index]));
  return [...transitions].sort((a,b) => order.get(a.clipId) - order.get(b.clipId));
}

export function editFilmMotion(cut, command) {
  validateFilmMotion(cut);
  const result = { ...cut };
  switch (command?.type) {
    case 'key':
    case 'unkey': {
      const put = command.type === 'key';
      shape(command, put ? ['type', ...keyFields] : ['type', 'layerId', 'offset'], 'keyframe');
      const { type, ...row } = command;
      const keys = (cut.keyframes ?? []).filter(k => k.layerId !== row.layerId || k.offset !== row.offset);
      if (!put && keys.length === (cut.keyframes?.length ?? 0)) fail('keyframe');
      if (put) {
        if (typeof row.layerId !== 'string' || !Number.isSafeInteger(row.offset)) fail('keyframe');
        keys.push(row);
        keys.sort(keyOrder);
      }
      if (keys.length) result.keyframes = keys;
      else delete result.keyframes;
      break;
    }
    case 'transition':
    case 'cut': {
      const put = command.type === 'transition';
      shape(command, put ? ['type', ...transitionFields] : ['type', 'clipId'], 'transition');
      const { type, ...row } = command;
      const transitions = (cut.transitions ?? []).filter(t => t.clipId !== row.clipId);
      if (!put && transitions.length === (cut.transitions?.length ?? 0)) fail('transition');
      if (put) transitions.push(row);
      if (transitions.length) result.transitions = orderFilmTransitions(cut.clips, transitions);
      else delete result.transitions;
      break;
    }
    default: fail('keyframe');
  }
  validateFilmMotion(result);
  return result;
}

// Upper bound in the canonical (layerId, offset) order. Sampling is stateless
// for reverse scrubs and skipped frames. Do not round interpolated positions.
export function sampleFilmPose(cut, layer, offset) {
  const keys = cut.keyframes ?? [];
  const target = { layerId: layer.id, offset };
  let low = 0, high = keys.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (keyOrder(keys[mid], target) <= 0) low = mid + 1;
    else high = mid;
  }
  const from = keys[low-1]?.layerId === layer.id ? keys[low-1] : layer;
  const to = keys[low]?.layerId === layer.id ? keys[low] : null;
  const start = from === layer ? 0 : from.offset;
  const pose = {};
  if (!to || offset <= start || to.easing === 'hold') {
    for (const key of channels) pose[key] = from[key];
    return pose;
  }
  const t = (offset - start) / (to.offset - start);
  const fraction = to.easing === 'smooth' ? t * t * (3 - 2 * t) : t;
  for (const key of channels) pose[key] = from[key] + (to[key] - from[key]) * fraction;
  return pose;
}

function outgoingFrame(transition, clip, index) {
  return transition.tail === 'hold' ? clip.sourceOut - 1 : clip.sourceOut + index;
}

export function filmTransitionAtFrame(plan, clip, frame) {
  const transition = plan.transitions?.find(item => item.clipId === clip.id);
  const index = frame - clip.startFrame;
  if (!transition || index < 0 || index >= transition.durationFrames) return;
  const from = plan.clips[clip.index - 1];
  // Neighbouring unblended frames supply the two endpoints. A single
  // transition frame is a half blend rather than a redundant hard cut.
  return { ...transition, progress: (index + 1) / (transition.durationFrames + 1),
    fromClipId: from.id, sourceFrame: outgoingFrame(transition, from, index) };
}

export function projectFilmMotion(cut, timing) {
  const layers = new Map(cut.layers?.map(layer => [layer.id, layer]));
  const clips = new Map(timing.clips.map(clip => [clip.id, clip]));
  return { keyframeOrigin: 'layer-start', easing: 'to-key', smooth: 'smoothstep',
    transitionOrigin: 'incoming-start', progress: '(index+1)/(durationFrames+1)', audio: 'unchanged',
    keyframes: (cut.keyframes ?? []).map(key => ({ ...key, frame: layers.get(key.layerId).startFrame + key.offset })),
    transitions: (cut.transitions ?? []).map(t => {
      const { index, startFrame } = clips.get(t.clipId);
      const from = timing.clips[index - 1];
      return { ...t, fromClipId: from.id, startFrame, endFrame: startFrame + t.durationFrames,
        sourceFrame: outgoingFrame(t, from, 0) };
    }) };
}
