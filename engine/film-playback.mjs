import { filmTransitionAtFrame } from './film-motion.mjs';
import { filmLayersAtFrame } from './film-layers.mjs';
import { filmCutTimeline } from './film-timeline.mjs';
import { projectFilmAudio } from './film-audio-tracks.mjs';
import { filmGainAt, filmMixIssues } from './film-mix.mjs';

// Authoring shows whole-frame cue coverage. Playback needs actual subframe
// onset and offset, including when a split or trim enters mid-recording.
// Use integer ticks while intersecting ranges, then convert to seconds.
export function createFilmPlayback(cut, cues) {
  const { totalFrames, clips } = filmCutTimeline(cut);
  if (filmMixIssues(cut, cues).length) {
    throw Object.assign(new TypeError('Invalid film cue mix.'), { errorCode: 'film_episode_invalid', reason: 'mix' });
  }
  const mixes = new Map(cut.mix?.map(row => [row.cueId, { ...row }]));
  const rate = { ...cut.rate };
  const ticksPerSecond = rate.numerator * 1000, ticksPerFrame = rate.denominator * 1000;
  const byShot = new Map(), audio = [], byClip = [];
  for (const cue of cues) {
    if (!cue.assetId) continue;
    if (!byShot.has(cue.shotId)) byShot.set(cue.shotId, []);
    byShot.get(cue.shotId).push(cue);
  }
  for (const clip of clips) {
    const start = clip.sourceIn * ticksPerFrame, end = clip.sourceOut * ticksPerFrame;
    const shift = clip.startFrame * ticksPerFrame - start;
    const items = [];
    for (const cue of byShot.get(clip.shotId) || []) {
      const origin = cue.startMs * rate.numerator;
      const from = Math.max(start, origin), to = Math.min(end, cue.endMs * rate.numerator);
      if (to <= from) continue;
      items.push({ clipId: clip.id, cueId: cue.id, kind: cue.kind, assetId: cue.assetId,
        startSeconds: (from + shift) / ticksPerSecond, endSeconds: (to + shift) / ticksPerSecond,
        offsetSeconds: (from - origin) / ticksPerSecond,
        ...(mixes.has(cue.id) && { mix: mixes.get(cue.id), cueDurationSeconds: (cue.endMs - cue.startMs) / 1000 }) });
    }
    items.sort((a,b) => a.startSeconds - b.startSeconds);
    byClip.push(items);
    audio.push(...items);
  }
  // A track clip schedules ONE source, even across many picture changes.
  // byClip only indexes shot cues. Keep the bounded sequence list separate.
  const seconds = n => n * rate.denominator / rate.numerator;
  const independent = [];
  for (const clip of projectFilmAudio(cut, totalFrames)) {
    if (!clip.durationFrames) continue;
    const { id: audioClipId, kind, trackMuted, assetId, startFrame, sourceIn, sourceOut,
      gainPercent, muted, fadeInMs, fadeOutMs } = clip;
    independent.push({ audioClipId, kind, trackMuted, assetId,
      startSeconds: seconds(startFrame), endSeconds: seconds(startFrame + clip.durationFrames),
      offsetSeconds: seconds(sourceIn), envelopeOriginSeconds: seconds(sourceIn),
      cueDurationSeconds: seconds(sourceOut - sourceIn), mix: { gainPercent, muted, fadeInMs, fadeOutMs } });
  }
  if (independent.length) {
    const order = (a, b) => a.startSeconds - b.startSeconds;
    independent.sort(order);
    audio.push(...independent);
    audio.sort(order);
  }
  return { rate, totalFrames, durationSeconds: seconds(totalFrames), clips, audio, byClip, independent,
    ...(cut.keyframes && { keyframes: cut.keyframes.map(key => ({ ...key })) }),
    ...(cut.transitions && { transitions: cut.transitions.map(row => ({ ...row })) }),
    ...(cut.layers && { layers: cut.layers.map(layer => ({ ...layer })) }) };
}

export function filmPlaybackFrame(plan, frame) {
  if (!Number.isSafeInteger(frame) || frame < 0 || frame >= plan.totalFrames) {
    throw Object.assign(new RangeError('Frame outside the saved edit.'), { errorCode: 'film_episode_invalid', reason: 'range' });
  }
  let low = 0, high = plan.clips.length;
  while (low + 1 < high) {
    const mid = Math.floor((low + high) / 2);
    if (plan.clips[mid].startFrame <= frame) low = mid;
    else high = mid;
  }
  const clip = plan.clips[low];
  const { numerator, denominator } = plan.rate;
  const sourceFrame = clip.sourceIn + frame - clip.startFrame;
  const timeSeconds = frame * denominator / numerator;
  const audio = [];
  for (const spans of [plan.byClip[low], plan.independent]) {
    for (const span of spans) {
      if (span.startSeconds > timeSeconds) break;
      if (span.endSeconds <= timeSeconds) continue;
      const identity = span.audioClipId ? { audioClipId: span.audioClipId, trackMuted: span.trackMuted }
        : { clipId: span.clipId, cueId: span.cueId };
      const offsetSeconds = span.offsetSeconds + (timeSeconds - span.startSeconds);
      audio.push({ ...identity, assetId: span.assetId, kind: span.kind, offsetSeconds,
        ...(span.mix && { mix: { ...span.mix }, gain: filmGainAt(span, offsetSeconds) }),
        remainingSeconds: span.endSeconds - timeSeconds });
    }
  }
  const transition = filmTransitionAtFrame(plan, clip, frame);
  return { frame, clipId: clip.id, shotId: clip.shotId, assetId: clip.assetId, assetRevision: clip.assetRevision,
    index: clip.index, sourceFrame, timeSeconds, sourceSeconds: sourceFrame * denominator / numerator, audio,
    ...(transition && { transition }),
    ...(plan.layers && { layers: filmLayersAtFrame(plan, frame) }) };
}

// Animation callbacks can skip frames. Sample the shared clock directly so
// slow draws never stretch the cut or accumulate frame interval error.
export function playbackFrameAtTime(plan, seconds) {
  if (!Number.isFinite(seconds)) throw new RangeError('Invalid playback clock.');
  const { numerator, denominator } = plan.rate;
  const frame = Math.floor(seconds * numerator / denominator);
  // Compare against exact rational boundaries to resolve round-trip ulps.
  const corrected = (frame + 1) * denominator / numerator <= seconds ? frame + 1
    : frame * denominator / numerator > seconds ? frame - 1 : frame;
  return Math.max(0, Math.min(plan.totalFrames - 1, corrected));
}
