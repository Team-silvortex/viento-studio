// Audio placement is absolute on the sequence clock. A picture edit must
// never move or destroy an audio clip, even if the picture gets shorter.
import { validFilmMix } from './film-mix.mjs';

export const FILM_AUDIO_KINDS = Object.freeze(['dialogue', 'music', 'ambient', 'foley']);
export const FILM_AUDIO_LIMIT = 512;
const maxFrame = 60 * 86400;
const mixKeys = ['gainPercent', 'muted', 'fadeInMs', 'fadeOutMs'];
const clipKeys = ['id', 'assetId', 'startFrame', 'sourceIn', 'sourceOut', ...mixKeys];

function fail(reason = 'audio') {
  throw Object.assign(new TypeError('Invalid film audio track: ' + reason), { errorCode: 'film_episode_invalid', reason });
}
function shape(row, keys) {
  if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).length !== keys.length
    || !keys.every(k => Object.hasOwn(row, k))) fail();
}
const frame = n => Number.isSafeInteger(n) && n >= 0 && n <= maxFrame;
const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const forbidden = (kind, episode) => (kind === 'dialogue' && episode?.noVoice) || (kind === 'music' && episode?.noMusic);

export function validateFilmAudio(tracks, rate) {
  if (!Array.isArray(tracks) || !tracks.length || tracks.length > FILM_AUDIO_KINDS.length) fail();
  const kinds = new Set(), ids = new Set();
  for (const track of tracks) {
    shape(track, ['kind','muted','clips']);
    if (!FILM_AUDIO_KINDS.includes(track.kind) || kinds.has(track.kind) || typeof track.muted !== 'boolean'
      || !Array.isArray(track.clips) || !track.clips.length) fail();
    if (ids.size + track.clips.length > FILM_AUDIO_LIMIT) fail('limit');
    kinds.add(track.kind);
    for (const clip of track.clips) {
      shape(clip, [...clipKeys, 'assetRevision']);
      const { id, assetId, startFrame, sourceIn, sourceOut, gainPercent, muted, fadeInMs, fadeOutMs } = clip;
      if (typeof id !== 'string' || !/^A[0-9]{3}$/.test(id) || id === 'A000' || ids.has(id)) fail();
      ids.add(id);
      if (typeof assetId !== 'string' || !/^[^\s\u0000-\u001f\u007f\uD800-\uDFFF]{1,64}$/u.test(assetId) || !revision(clip.assetRevision)) fail('asset');
      if (!frame(startFrame) || startFrame === maxFrame || !frame(sourceIn) || !frame(sourceOut) || sourceIn >= sourceOut) fail();
      const durationMs = (sourceOut - sourceIn) * rate.denominator * 1000 / rate.numerator;
      if (!validFilmMix({ cueId: id, gainPercent, muted, fadeInMs, fadeOutMs }, durationMs)) fail();
    }
  }
}

export function filmAudioIssues(cut, episode, assets) {
  const issues = [];
  cut.audioTracks?.forEach((track, i) => {
    const path = '/audioTracks/' + i;
    if (forbidden(track.kind, episode)) issues.push({ code: 'sound', path: path + '/kind' });
    track.clips.forEach((clip, index) => {
      const asset = assets.get(clip.assetId);
      if (asset?.kind !== 'audio' || asset.revision !== clip.assetRevision) {
        issues.push({ code: 'asset', path: path + '/clips/' + index + '/assetId' });
      }
    });
  });
  return issues;
}

export function filmAudioClips(cut) {
  return (cut.audioTracks ?? []).flatMap(track => track.clips.map(clip => ({
    ...clip, kind: track.kind, trackMuted: track.muted, endFrame: clip.startFrame + clip.sourceOut - clip.sourceIn,
  })));
}

// This projection is also the handoff contract. Preserve the authored out
// point while exposing exactly which frames survive the picture boundary.
export function projectFilmAudio(cut, totalFrames) {
  return filmAudioClips(cut).map(clip => {
    const durationFrames = Math.max(0, Math.min(clip.endFrame, totalFrames) - clip.startFrame);
    return { ...clip, durationFrames, playedSourceOut: clip.sourceIn + durationFrames };
  });
}

export function editFilmAudio(cut, command, directory, episode) {
  if (cut.audioTracks !== undefined) validateFilmAudio(cut.audioTracks, cut.rate);
  const { audioTracks = [], ...rest } = cut;
  const tracks = audioTracks.map(track => ({ ...track, clips: track.clips.map(clip => ({ ...clip })) }));
  const find = kind => tracks.find(track => track.kind === kind);
  const remove = id => {
    const track = tracks.find(t => t.clips.some(c => c.id === id));
    if (!track) fail();
    track.clips.splice(track.clips.findIndex(c => c.id === id), 1);
  };
  switch (command?.type) {
    case 'put': {
      shape(command, ['type', 'kind', ...clipKeys]);
      const { type, kind, ...clip } = command;
      if (!FILM_AUDIO_KINDS.includes(kind)) fail();
      if (forbidden(kind, episode)) fail('sound');
      const asset = directory.assets.find(item => item.id === clip.assetId);
      if (asset?.kind !== 'audio' || !revision(asset.revision)) fail('asset');
      clip.assetRevision = asset.revision;
      if (clip.id === '') {
        const ids = new Set(audioTracks.flatMap(track => track.clips.map(item => item.id)));
        if (ids.size >= FILM_AUDIO_LIMIT) fail('limit');
        let n = 1;
        do { clip.id = 'A' + String(n++).padStart(3, '0'); } while (ids.has(clip.id));
      } else remove(clip.id);
      if (!find(kind)) tracks.push({ kind, muted: false, clips: [] });
      find(kind).clips.push(clip);
      break;
    }
    case 'remove':
      shape(command, ['type', 'id']);
      remove(command.id);
      break;
    case 'mute': {
      shape(command, ['type', 'kind', 'muted']);
      const track = find(command.kind);
      if (!track) fail();
      track.muted = command.muted;
      break;
    }
    default: fail();
  }
  const next = FILM_AUDIO_KINDS.map(find).filter(track => track?.clips.length);
  if (!next.length) return rest;
  validateFilmAudio(next, cut.rate);
  for (const track of next) track.clips.sort((a,b) => a.startFrame - b.startFrame || (a.id < b.id ? -1 : 1));
  return { ...rest, audioTracks: next };
}
