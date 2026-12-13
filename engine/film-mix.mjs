// Mix overrides belong to the cut. The original cue clock continues through
// trims and splits, even when a picture edit moves the surviving fragments.
const defaults = Object.freeze({ gainPercent: 100, muted: false, fadeInMs: 0, fadeOutMs: 0 });
const isDefault = row => Object.keys(defaults).every(key => row[key] === defaults[key]);
const time = n => Number.isSafeInteger(n) && n >= 0;
function invalid() {
  throw Object.assign(new TypeError('Invalid film cue mix.'), { errorCode: 'film_episode_invalid', reason: 'mix' });
}

export function validFilmMix(row, durationMs) {
  return row && typeof row === 'object' && !Array.isArray(row) && Object.keys(row).length === 5
    && Object.hasOwn(row, 'cueId') && Object.keys(defaults).every(key => Object.hasOwn(row, key))
    && typeof row.cueId === 'string' && /^[^\s\u0000-\u001f\u007f\uD800-\uDFFF]{1,64}$/u.test(row.cueId)
    && Number.isSafeInteger(row.gainPercent) && row.gainPercent >= 0 && row.gainPercent <= 200
    && typeof row.muted === 'boolean' && time(row.fadeInMs) && time(row.fadeOutMs)
    && row.fadeInMs + row.fadeOutMs <= durationMs;
}

// Historical versions may outlive the storyboard they were cut from. Check
// structural bounds at parse time and resolve cue IDs only for current plans.
export function validateFilmMix(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 512) invalid();
  const seen = new Set();
  for (const row of rows) {
    if (!validFilmMix(row, 86400000) || seen.has(row.cueId)) invalid();
    seen.add(row.cueId);
  }
}

export function filmMixIssues(cut, cues) {
  if (!cut.mix) return [];
  const byId = new Map(cues.map(cue => [cue.id, cue]));
  const issues = [];
  cut.mix.forEach((row, i) => {
    const cue = byId.get(row.cueId);
    if (!cue?.assetId || !validFilmMix(row, cue.endMs - cue.startMs)) {
      issues.push({ code: 'mix', path: '/mix/' + i });
    }
  });
  return issues;
}

export function getFilmMix(cut, cueId) {
  return { cueId, ...defaults, ...cut.mix?.find(row => row.cueId === cueId) };
}

export function editFilmMix(cut, cues, input) {
  const matches = cues.filter(cue => cue.id === input?.cueId);
  const cue = matches[0];
  if (matches.length !== 1 || !cue.assetId || !validFilmMix(input, cue.endMs - cue.startMs)) invalid();
  const { mix = [], ...result } = cut;
  const rows = mix.filter(row => row.cueId !== input.cueId).map(row => ({ ...row }));
  if (!isDefault(input)) rows.push({ ...input });
  if (rows.length) {
    validateFilmMix(rows);
    result.mix = rows.sort((a, b) => a.cueId < b.cueId ? -1 : 1);
  }
  return result;
}

// Linear amplitude, referenced to the entire recording interval in the plan.
// A value of 100% is unity. Muting never discards the authored gain or fades.
export function filmGainAt(span, offsetSeconds) {
  if (span.trackMuted) return 0;
  if (!span.mix) return 1;
  // Cue fades use the recording clock. Absolute clips start their envelope
  // at the trimmed source in point, independently of the picture.
  offsetSeconds -= span.envelopeOriginSeconds ?? 0;
  const { muted, gainPercent, fadeInMs, fadeOutMs } = span.mix;
  if (muted) return 0;
  const rising = fadeInMs ? offsetSeconds * 1000 / fadeInMs : 1;
  const falling = fadeOutMs ? (span.cueDurationSeconds - offsetSeconds) * 1000 / fadeOutMs : 1;
  return gainPercent / 100 * Math.max(0, Math.min(1, rising, falling));
}

export function filmGainPoints(span, offsetSeconds, lengthSeconds) {
  const points = [{ time: 0, gain: filmGainAt(span, offsetSeconds) }];
  if (!span.mix || !(lengthSeconds > 0)) return points;
  const { fadeInMs, fadeOutMs } = span.mix;
  const end = offsetSeconds + lengthSeconds;
  const origin = span.envelopeOriginSeconds ?? 0;
  const durationMs = span.cueDurationSeconds * 1000;
  const tail = span.audioClipId ? durationMs : Math.round(durationMs);
  for (const offset of [origin + fadeInMs / 1000, origin + (tail - fadeOutMs) / 1000]) {
    const time = offset - offsetSeconds;
    if (offset > offsetSeconds && offset < end && time > points.at(-1).time) {
      points.push({ time, gain: filmGainAt(span, offset) });
    }
  }
  points.push({ time: lengthSeconds, gain: filmGainAt(span, end) });
  return points;
}
