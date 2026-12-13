// A linear picture edit on an explicit sequence time base. The plan is only
// sampled when generating a cut. Saved edits never reflow with the storyboard.
import { orderFilmTransitions, validateFilmMotion } from './film-motion.mjs';
import { filmLayerIssues, validateFilmLayers } from './film-layers.mjs';
import { validateFilmAudio, filmAudioIssues } from './film-audio-tracks.mjs';
import { filmMixIssues, validateFilmMix } from './film-mix.mjs';

export const FILM_RATES = Object.freeze([[24,1],[25,1],[30,1],[50,1],[60,1],[24000,1001],[30000,1001],[60000,1001]]
  .map(([numerator, denominator]) => Object.freeze({ numerator, denominator })));
export const FILM_CUT_LIMITS = Object.freeze({ versions: 128, clips: 512, sourceFrames: 60 * 86400 });

function fail(reason) {
  throw Object.assign(new TypeError('Invalid film cut: ' + reason), { errorCode: 'film_episode_invalid', reason });
}
const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const id = value => typeof value === 'string' && /^[^\s\u0000-\u001f\u007f\uD800-\uDFFF]{1,64}$/u.test(value);
const number = (prefix, n) => prefix + String(n).padStart(3, '0');
function shape(item, fields) {
  if (!item || typeof item !== 'object' || Array.isArray(item) || fields.length !== Object.keys(item).length
    || !fields.every(key => Object.hasOwn(item, key))) fail('shape');
}
function checkRate(rate) {
  shape(rate, ['numerator', 'denominator']);
  if (!FILM_RATES.some(r => r.numerator === rate.numerator && r.denominator === rate.denominator)) fail('rate');
}
function validateCut(cut) {
  const optional = ['mix', 'audioTracks', 'layers', 'keyframes', 'transitions'].filter(k => cut && Object.hasOwn(cut, k));
  shape(cut, ['id','parentId','planFingerprint','rate','clips', ...optional]);
  if (optional.includes('layers')) validateFilmLayers(cut.layers);
  if (optional.includes('mix')) validateFilmMix(cut.mix);
  if (!id(cut.id) || (cut.parentId !== '' && !id(cut.parentId)) || !revision(cut.planFingerprint)) fail('shape');
  checkRate(cut.rate);
  if (optional.includes('audioTracks')) validateFilmAudio(cut.audioTracks, cut.rate);
  if (!Array.isArray(cut.clips) || !cut.clips.length || cut.clips.length > FILM_CUT_LIMITS.clips) fail('limit');
  const seen = new Set();
  for (const clip of cut.clips) {
    shape(clip, ['id','shotId','assetId','assetRevision','sourceIn','sourceOut']);
    if (!id(clip.id) || seen.has(clip.id) || !id(clip.shotId)) fail('clip');
    seen.add(clip.id);
    if (clip.assetId === '' ? clip.assetRevision !== '' : !id(clip.assetId) || !revision(clip.assetRevision)) fail('asset');
    if (!Number.isSafeInteger(clip.sourceIn) || !Number.isSafeInteger(clip.sourceOut)
      || clip.sourceIn < 0 || clip.sourceOut <= clip.sourceIn || clip.sourceOut > FILM_CUT_LIMITS.sourceFrames) fail('range');
  }
  validateFilmMotion(cut);
  return cut;
}

export function validateFilmCuts(cuts) {
  if (!Array.isArray(cuts) || cuts.length > FILM_CUT_LIMITS.versions) fail('limit');
  cuts.forEach((cut, index) => {
    validateCut(cut);
    if (cut.id !== number('C', index + 1) || cut.parentId !== (index ? cuts[index - 1].id : '')) fail('parent');
  });
}

function picture(assetId, directory) {
  if (assetId === '') return { assetId, assetRevision: '' };
  const item = directory.assets.find(a => a.id === assetId);
  if (!item || !['image','video'].includes(item.kind) || !revision(item.revision)) fail('asset');
  return { assetId, assetRevision: item.revision };
}

export function nextFilmCut(edited, parent = null) {
  const index = parent ? Number(parent.id.slice(1)) + 1 : 1;
  if (!Number.isSafeInteger(index) || index < 1 || index > FILM_CUT_LIMITS.versions) fail('limit');
  return validateCut({ ...edited, id: number('C', index), parentId: parent?.id ?? '',
    rate: { ...edited.rate }, clips: edited.clips.map(clip => ({ ...clip })),
    ...(edited.keyframes && { keyframes: edited.keyframes.map(key => ({ ...key })) }),
    ...(edited.transitions && { transitions: edited.transitions.map(row => ({ ...row })) }),
    ...(edited.layers && { layers: edited.layers.map(layer => ({ ...layer })) }),
    ...(edited.mix && { mix: edited.mix.map(row => ({ ...row })) }),
    ...(edited.audioTracks && { audioTracks: edited.audioTracks.map(track =>
      ({ ...track, clips: track.clips.map(clip => ({ ...clip })) })) }) });
}

// Round cumulative boundaries once, not every duration independently. A very
// short shot must still receive at least one frame. Inputs fit safe integers.
export function createFilmCut(handoff, directory, rate, parent = null) {
  checkRate(rate);
  let ms = 0, head = 0;
  const clips = handoff.episode.shots.map((shot, index) => {
    ms += shot.durationMs;
    const end = Math.max(head + 1, Math.round(ms * rate.numerator / (1000 * rate.denominator)));
    const clip = { id: number('V', index + 1), shotId: shot.id, ...picture(shot.assetId, directory),
      sourceIn: 0, sourceOut: end - head };
    head = end;
    return clip;
  });
  const cut = nextFilmCut({ planFingerprint: handoff.fingerprint, rate, clips }, parent);
  if (inspectFilmCut(cut, handoff, directory).length) fail('clip');
  return cut;
}

export function editFilmCut(cut, command, directory) {
  validateCut(cut);
  const clips = cut.clips.map(clip => ({ ...clip }));
  const index = clips.findIndex(clip => clip.id === command.clipId);
  if (index < 0) fail('clip');
  const clip = clips[index];
  switch (command.type) {
    case 'trim':
      shape(command, ['type','clipId','sourceIn','sourceOut']);
      clip.sourceIn = command.sourceIn;
      clip.sourceOut = command.sourceOut;
      break;
    case 'move': {
      shape(command, ['type','clipId','direction']);
      const step = command.direction === 'up' ? -1 : command.direction === 'down' ? 1 : 0;
      if (!step || !clips[index + step]) fail('move');
      [clips[index], clips[index + step]] = [clips[index + step], clip];
      break;
    }
    case 'split': {
      shape(command, ['type','clipId','at']);
      if (!Number.isSafeInteger(command.at) || command.at <= clip.sourceIn || command.at >= clip.sourceOut) fail('split');
      const ids = new Set(clips.map(c => c.id));
      let n = clips.length + 1;
      while (ids.has(number('V', n))) n++;
      clips.splice(index + 1, 0, { ...clip, id: number('V', n), sourceIn: command.at });
      clip.sourceOut = command.at;
      break;
    }
    case 'replace':
      shape(command, ['type','clipId','assetId']);
      Object.assign(clip, picture(command.assetId, directory));
      break;
    default: fail('shape');
  }
  return validateCut({ ...cut, rate: { ...cut.rate }, clips,
    ...(cut.transitions && { transitions: orderFilmTransitions(clips, cut.transitions) }) });
}

export function inspectFilmCut(cut, handoff, directory) {
  validateCut(cut);
  const issues = [];
  const shots = new Set(handoff.episode.shots.map(shot => shot.id));
  const assets = new Map(directory.assets.map(item => [item.id, item]));
  issues.push(...filmLayerIssues(cut, assets));
  if (cut.planFingerprint !== handoff.fingerprint) issues.push({ code: 'stale', path: '/planFingerprint' });
  else issues.push(...filmMixIssues(cut, handoff.episode.cues), ...filmAudioIssues(cut, handoff.episode, assets));
  cut.clips.forEach((clip, index) => {
    if (!shots.has(clip.shotId)) issues.push({ code: 'shot', path: '/clips/' + index + '/shotId' });
    if (!clip.assetId) return;
    const item = assets.get(clip.assetId);
    if (!item || !['image','video'].includes(item.kind) || item.revision !== clip.assetRevision) {
      issues.push({ code: 'asset', path: '/clips/' + index + '/assetId' });
    }
  });
  return issues;
}

export function filmCutTimeline(cut) {
  validateCut(cut);
  let totalFrames = 0;
  const clips = cut.clips.map((clip, index) => {
    const startFrame = totalFrames, durationFrames = clip.sourceOut - clip.sourceIn;
    totalFrames += durationFrames;
    return { ...clip, index, startFrame, endFrame: totalFrames, durationFrames };
  });
  return { totalFrames, clips };
}

// Cue intent follows the shot. Keep the original definitions in the plan.
// A split intersects each cue with each source range and a move relocates it.
export function projectFilmCues(cut, cues) {
  const { numerator, denominator } = cut.rate;
  const frame = ms => ms * numerator / (1000 * denominator);
  const spans = [], used = new Set();
  for (const clip of filmCutTimeline(cut).clips) {
    for (const cue of cues) {
      if (cue.shotId !== clip.shotId) continue;
      const start = Math.max(clip.sourceIn, Math.floor(frame(cue.startMs)));
      const end = Math.min(clip.sourceOut, Math.ceil(frame(cue.endMs)));
      if (start >= end) continue;
      used.add(cue.id);
      spans.push({ cueId: cue.id, clipId: clip.id, startFrame: clip.startFrame + start - clip.sourceIn,
        endFrame: clip.startFrame + end - clip.sourceIn });
    }
  }
  return { spans, omittedCueIds: cues.filter(cue => !used.has(cue.id)).map(cue => cue.id) };
}
