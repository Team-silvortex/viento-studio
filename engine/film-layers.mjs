// Sequence-relative, back to front. Captions occupy one dedicated lane
// above the composited pictures and titles. No decoder or DOM dependencies.
import { sampleFilmPose, validateFilmMotion } from './film-motion.mjs';

export const FILM_LAYER_LIMIT = 512;
const maxFrame = 60 * 86400;
const boxKeys = ['id', 'kind', 'startFrame', 'endFrame', 'x', 'y', 'width', 'height', 'opacity'];
const textKeys = ['text', 'fontSize', 'color', 'backdrop'];
const pictureKeys = ['assetId', 'sourceIn', 'fit'];
const integer = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
const picture = kind => kind === 'image' || kind === 'video';

function fail(reason = 'layer') {
  throw Object.assign(new TypeError('Invalid film layer: ' + reason), { errorCode: 'film_episode_invalid', reason });
}
function shape(row, keys) {
  if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).length !== keys.length
    || !keys.every(key => Object.hasOwn(row, key))) fail();
}
function fields(kind) {
  if (picture(kind)) return [...boxKeys, ...pictureKeys];
  if (kind === 'caption' || kind === 'text') return [...boxKeys, ...textKeys];
  fail();
}

export function newFilmLayer(kind, startFrame, endFrame, episode) {
  const common = { type: 'put', id: '', kind, startFrame, endFrame, opacity: 100 };
  if (picture(kind)) return { ...common, x: 55, y: 30, width: 40, height: 40,
    assetId: '', sourceIn: 0, fit: 'contain' };
  if (kind !== 'caption' && kind !== 'text') fail();
  const caption = kind === 'caption';
  const size = Math.min(episode.width, episode.height);
  return { ...common, x: 5, y: caption ? 75 : 5, width: 90, height: 20, text: '',
    fontSize: Math.max(1, Math.round(size * (caption ? 0.055 : 0.075))), color: '#ffffff', backdrop: caption };
}

export function validateFilmLayers(layers) {
  if (!Array.isArray(layers) || !layers.length) fail();
  if (layers.length > FILM_LAYER_LIMIT) fail('limit');
  const ids = new Set(), events = [];
  let captionEnd = -1;
  for (const row of layers) {
    const keys = fields(row?.kind);
    if (picture(row.kind)) keys.push('assetRevision');
    shape(row, keys);
    const { id, kind, startFrame, endFrame, x, y, width, height, opacity } = row;
    if (typeof id !== 'string' || !/^L[0-9]{3}$/.test(id) || id === 'L000' || ids.has(id)) fail();
    ids.add(id);
    if (!integer(startFrame, 0, maxFrame - 1) || !integer(endFrame, startFrame + 1, maxFrame)) fail('range');
    if (!integer(x, 0, 99) || !integer(y, 0, 99) || !integer(width, 1, 100 - x)
      || !integer(height, 1, 100 - y) || !integer(opacity, 0, 100)) fail('bounds');
    if (picture(kind)) {
      if (typeof row.assetId !== 'string' || !/^[^\s\u0000-\u001f\u007f\uD800-\uDFFF]{1,64}$/u.test(row.assetId)
        || typeof row.assetRevision !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(row.assetRevision)) fail('asset');
      if (!integer(row.sourceIn, 0, kind === 'image' ? 0 : maxFrame - (endFrame - startFrame))) fail('range');
      if (!['contain', 'cover'].includes(row.fit)) fail('bounds');
    } else if (typeof row.text !== 'string' || row.text.length > 1024 || !row.text.trim()
      || /[\u0000\uD800-\uDFFF]/u.test(row.text) || !integer(row.fontSize, 1, 2048)
      || typeof row.color !== 'string' || !/^#[a-f0-9]{6}$/i.test(row.color) || typeof row.backdrop !== 'boolean') fail('text');
    if (kind === 'caption') {
      if (startFrame < captionEnd) fail('overlap');
      captionEnd = endFrame;
    } else {
      if (captionEnd !== -1) fail();
      const video = kind === 'video' ? 1 : 0;
      events.push([startFrame, 1, video], [endFrame, -1, -video]);
    }
  }
  // Release ending clips before admitting starts on the same frame.
  let count = 0, videos = 0;
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [, change, video] of events) {
    count += change;
    videos += video;
    if (count > 8 || videos > 3) fail('limit');
  }
}

export function filmLayerIssues(cut, assets) {
  const issues = [];
  cut.layers?.forEach((layer, index) => {
    if (!picture(layer.kind)) return;
    const asset = assets.get(layer.assetId);
    if (asset?.kind !== layer.kind || asset.revision !== layer.assetRevision) {
      issues.push({ code: 'asset', path: '/layers/' + index + '/assetId' });
    }
  });
  return issues;
}

export function editFilmLayer(cut, command, directory) {
  if (cut.layers !== undefined) validateFilmLayers(cut.layers);
  validateFilmMotion(cut);
  const { layers: prior = [], ...rest } = cut;
  const layers = prior.map(row => ({ ...row }));
  const index = layers.findIndex(row => row.id === command?.id);
  switch (command?.type) {
    case 'put': {
      shape(command, ['type', ...fields(command.kind)]);
      const { type, ...row } = command;
      if (row.id === '') {
        const ids = new Set(layers.map(layer => layer.id));
        let n = 1;
        do { row.id = 'L' + String(n++).padStart(3, '0'); } while (ids.has(row.id));
      } else if (layers[index]?.kind !== row.kind) fail();
      if (picture(row.kind)) {
        const asset = directory.assets.find(item => item.id === row.assetId);
        if (asset?.kind !== row.kind) fail('asset');
        row.assetRevision = asset.revision;
      }
      if (index >= 0) layers[index] = row;
      else layers.push(row);
      // Stable sort keeps every authored overlay in its existing stack slot.
      layers.sort((a, b) => a.kind === 'caption' ? (b.kind === 'caption' ? a.startFrame - b.startFrame : 1)
        : b.kind === 'caption' ? -1 : 0);
      break;
    }
    case 'move': {
      shape(command, ['type', 'id', 'direction']);
      const step = command.direction === 'front' ? 1 : command.direction === 'back' ? -1 : 0;
      const other = index + step;
      if (index < 0 || !step || !layers[other] || layers[index].kind === 'caption' || layers[other].kind === 'caption') fail('move');
      [layers[index], layers[other]] = [layers[other], layers[index]];
      break;
    }
    case 'remove':
      shape(command, ['type', 'id']);
      if (index < 0) fail();
      layers.splice(index, 1);
      if (cut.keyframes) {
        rest.keyframes = cut.keyframes.filter(key => key.layerId !== command.id);
        if (!rest.keyframes.length) delete rest.keyframes;
      }
      break;
    default: fail();
  }
  if (!layers.length) return rest;
  validateFilmLayers(layers);
  const result = { ...rest, layers };
  validateFilmMotion(result);
  return result;
}

export function projectFilmLayers(cut, totalFrames) {
  return (cut.layers ?? []).map(row => {
    const durationFrames = Math.max(0, Math.min(row.endFrame, totalFrames) - row.startFrame);
    return { ...row, durationFrames, ...(row.kind === 'video' && { playedSourceOut: row.sourceIn + durationFrames }) };
  });
}

export function filmLayersAtFrame(cut, frame) {
  return (cut.layers ?? []).filter(row => row.startFrame <= frame && frame < row.endFrame)
    .map(row => ({ ...row, ...(cut.keyframes && sampleFilmPose(cut, row, frame - row.startFrame)),
      ...(picture(row.kind) && { sourceFrame: row.kind === 'video' ? row.sourceIn + frame - row.startFrame : 0 }) }));
}
