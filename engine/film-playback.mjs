import { filmCutTimeline } from './film-timeline.mjs';

// Authoring shows whole-frame cue coverage. Playback needs actual subframe
// onset and offset, including when a split or trim enters mid-recording.
// Use integer ticks while intersecting ranges, then convert to seconds.
export function createFilmPlayback(cut, cues) {
  const { totalFrames, clips } = filmCutTimeline(cut);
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
        offsetSeconds: (from - origin) / ticksPerSecond });
    }
    items.sort((a,b) => a.startSeconds - b.startSeconds);
    byClip.push(items);
    audio.push(...items);
  }
  return { rate, totalFrames, durationSeconds: totalFrames * rate.denominator / rate.numerator, clips, audio, byClip };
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
  for (const span of plan.byClip[low]) {
    if (span.startSeconds > timeSeconds) break;
    if (span.endSeconds <= timeSeconds) continue;
    const { clipId, cueId, assetId, kind } = span;
    audio.push({ clipId, cueId, assetId, kind, offsetSeconds: span.offsetSeconds + (timeSeconds - span.startSeconds),
      remainingSeconds: span.endSeconds - timeSeconds });
  }
  return { frame, clipId: clip.id, shotId: clip.shotId, assetId: clip.assetId, assetRevision: clip.assetRevision,
    index: clip.index, sourceFrame, timeSeconds, sourceSeconds: sourceFrame * denominator / numerator, audio };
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
