import { projectFilmMotion } from './film-motion.mjs';
import { projectFilmLayers } from './film-layers.mjs';
import { projectFilmAudio } from './film-audio-tracks.mjs';
import { filmCutTimeline, inspectFilmCut, projectFilmCues } from './film-timeline.mjs';
import { canonicalJson } from './canonical-json.mjs';
import { FILM_DECISIONS, inspectFilmEpisode, readFilmEpisode } from './film-episode.mjs';

const hash = async text => 'sha256:' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))]
  .map(byte => byte.toString(16).padStart(2, '0')).join('');
function error(reason, issues) {
  throw Object.assign(new TypeError('Film handoff unavailable: ' + reason), { reason, ...(issues && { issues }) });
}
export const isReviewVideo = item => item.kind === 'video' && /\.mp4$/i.test(item.path) && /^sha256:[a-f0-9]{64}$/.test(item.revision);

// The production identity excludes the receipt history. It includes the order,
// author version and each referenced source/registration, not unrelated edits.
export async function prepareFilmHandoff(content, directory) {
  return prepareFilmStoryboard(readFilmEpisode(content), directory);
}

// Rendering, recording receipts and packaging all select the same saved
// cut. Never fall back to the storyboard when the latest cut is invalid.
export async function prepareCurrentFilmHandoff(episode, directory) {
  const cut = episode.cuts?.at(-1);
  const plan = await prepareFilmStoryboard(episode, directory);
  return cut ? prepareFilmTimeline(plan, cut, directory) : plan;
}

export async function prepareFilmStoryboard({ reviews, cuts, ...episode }, directory) {
  const { totalMs, issues, references } = inspectFilmEpisode(episode, directory);
  if (issues.length) error('issues', issues);
  const sources = references.map(({ id, revision }) => ({ id, revision }));
  const fingerprint = await hash(canonicalJson({ episode, sources }));
  let startMs = 0;
  const timeline = episode.shots.map((shot, index) => {
    const entry = { order: index + 1, shotId: shot.id, startMs, endMs: startMs + shot.durationMs };
    startMs = entry.endMs;
    return entry;
  });
  return { format: 'viento-film-handoff', schemaVersion: 1, fingerprint, episode, references,
    timing: { basis: 'estimated', unit: 'ms', cueOrigin: 'shot-start', totalMs, timeline } };
}

// Reconstruct an older cut's identity without re-resolving it against the
// current storyboard. This must use the same version as the exported plan.
function timelineSchema(cut) {
  return cut.keyframes || cut.transitions ? 5 : cut.layers ? 4 : cut.audioTracks ? 3 : cut.mix ? 2 : 1;
}

export function filmTimelineFingerprint(cut) {
  return hash(canonicalJson({ cut, format: 'viento-film-timeline', schemaVersion: timelineSchema(cut) }));
}

// Keep the original plan fingerprint independent of the edit. Each approval
// following a cut is bound to the exact clip sequence and its source hashes.
export async function prepareFilmTimeline(handoff, cut, directory) {
  const issues = inspectFilmCut(cut, handoff, directory);
  if (issues.length) error('cut', issues);
  const assets = new Set(cut.clips.map(clip => clip.assetId).filter(Boolean));
  const timing = { unit: 'frame', endExclusive: true, ...filmCutTimeline(cut) };
  const layers = projectFilmLayers(cut, timing.totalFrames);
  for (const layer of layers) if (layer.assetId) assets.add(layer.assetId);
  const audio = projectFilmAudio(cut, timing.totalFrames);
  for (const clip of audio) assets.add(clip.assetId);
  const refs = new Map(handoff.references.map(entry => [entry.id, entry]));
  for (const item of directory.assets) if (assets.has(item.id)) refs.set(item.id, item);
  const references = [...refs.values()].sort((a, b) => a.id < b.id ? -1 : 1);
  // Keep old fingerprints stable. A mixer-aware reader must apply overrides
  // in the original cue clock, not restart fades at picture boundaries.
  const motion = cut.keyframes || cut.transitions;
  const schemaVersion = timelineSchema(cut);
  const fingerprint = await filmTimelineFingerprint(cut);
  return { format: 'viento-film-timeline', schemaVersion, fingerprint, cut,
    ...(cut.mix && { mixing: { origin: 'cue-start', curve: 'linear-amplitude', unityPercent: 100 } }),
    episode: handoff.episode, references,
    timing,
    ...(motion && { motionProjection: projectFilmMotion(cut, timing) }),
    ...(layers.length && { layerProjection: { origin: 'sequence-start', coordinates: 'top-left-percent',
      stack: 'back-to-front', fontUnit: 'canvas-pixel', width: handoff.episode.width, height: handoff.episode.height,
      videoAudio: 'muted', clips: layers } }),
    ...(audio.length && { audioProjection: { origin: 'sequence-start', fadeOrigin: 'trimmed-clip',
      curve: 'linear-amplitude', unityPercent: 100, clips: audio } }),
    cueProjection: projectFilmCues(cut, handoff.episode.cues) };
}

function validReviewUrl(decision, url) {
  if (decision !== 'published') return url === '';
  try {
    const link = new URL(url);
    return link.protocol === 'https:' && !link.username && !link.password;
  } catch { return false; }
}

export function currentFilmReview(episode, handoff, directory) {
  if (episode.cuts?.at(-1)?.id !== handoff.cut?.id) return null;
  const last = episode.reviews.at(-1);
  if (last?.fingerprint !== handoff.fingerprint || last.version !== episode.version) return null;
  const video = directory.assets.find(asset => asset.id === last.assetId);
  if (!video || !isReviewVideo(video) || last.assetRevision !== video.revision) return null;
  // Raw source edits may have changed an earlier approval. Require a
  // contiguous candidate cycle for exactly this media and reference set.
  const count = FILM_DECISIONS.indexOf(last.decision) + 1;
  if (!count || episode.reviews.length < count) return null;
  const sources = handoff.references;
  for (const [index, row] of episode.reviews.slice(-count).entries()) {
    if (row.decision !== FILM_DECISIONS[index] || row.version !== last.version
      || row.assetId !== last.assetId || row.assetRevision !== last.assetRevision
      || row.fingerprint !== last.fingerprint || !validReviewUrl(row.decision, row.url)
      || (index && (!row.silent.trim() || !row.sound.trim()))
      || row.sources.length !== sources.length
      || row.sources.some(({ id, revision }, i) => id !== sources[i].id || revision !== sources[i].revision)) return null;
  }
  return last;
}

// Observations recorded by the review team. No status is inferred from media,
// and the record of a release does not perform a network request.
export async function addFilmReview(content, directory, input) {
  const episode = readFilmEpisode(content);
  const video = directory.assets.find(asset => asset.id === input.assetId);
  if (!video || !isReviewVideo(video)) error('video');
  const { decision, silent, sound, url } = input;
  if (![silent, sound, url].every(s => typeof s === 'string' && s.length <= 4096)) error('notes');
  const handoff = await prepareCurrentFilmHandoff(episode, directory);
  if (input.fingerprint !== handoff.fingerprint) error('version');
  const current = currentFilmReview(episode, handoff, directory);
  if (decision !== 'candidate') {
    if (!current || current.assetId !== video.id || !FILM_DECISIONS.includes(decision)
      || FILM_DECISIONS.indexOf(decision) !== FILM_DECISIONS.indexOf(current.decision) + 1) error('sequence');
    if (!silent.trim() || !sound.trim()) error('notes');
  }
  if (!validReviewUrl(decision, url)) error('url');
  const receipt = { version: episode.version, fingerprint: handoff.fingerprint, assetId: video.id, assetRevision: video.revision,
    silent, sound, decision, url, sources: handoff.references.map(({ id, revision }) => ({ id, revision })) };
  episode.reviews.push(receipt);
  readFilmEpisode(JSON.stringify(episode));
  return receipt;
}

const cell = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replace(/[\\|`*_[\]#!]/g, '\\$&').replace(/\r\n?|\n/g, '<br>');
const table = (head, rows) => [head, head.map(() => '---'), ...rows].map(row => '| ' + row.map(cell).join(' | ') + ' |').join('\n');

export function filmStoryboard({ episode, references, timing, fingerprint }) {
  const labels = new Map(references.map(entry => [entry.id, entry.name]));
  const label = id => labels.get(id) || id;
  return [
    '# ' + cell(episode.title) + ' · ' + cell(episode.episodeId) + ' · ' + cell(episode.version),
    [episode.width + ' × ' + episode.height, episode.language, 'Estimated ' + timing.totalMs + ' / ' + episode.budgetMs + ' ms'].filter(Boolean).map(cell).join(' · '),
    cell(episode.goal), fingerprint,
    '## Storyboard',
    table(['Order', 'ID', 'Scene', 'Planned ms', 'Required', 'Frame', 'Before', 'Action', 'Result', 'Camera', 'Speaker', 'Dialogue', 'Location', 'Prop', 'Media', 'Continuity'],
      episode.shots.map((s, i) => [i + 1, s.id, label(s.sceneId), s.durationMs, s.required ? 'Yes' : 'No', s.frame, s.before, s.action, s.result,
        s.camera, label(s.speakerId), s.dialogue, label(s.locationId), label(s.propId), label(s.assetId), s.continuity])),
    '## Sound cues · milliseconds from shot start',
    [episode.noVoice && 'No voice recording', episode.noMusic && 'No music'].filter(Boolean).join(' · '),
    table(['Shot', 'ID', 'Track', 'In', 'Out', 'Fade', 'Media', 'Notes'],
      episode.cues.map(c => [c.shotId, c.id, c.kind, c.startMs, c.endMs, c.fade, label(c.assetId), c.note])),
    '## Media',
    table(['ID', 'Name', 'Version', 'Origin', 'Usage'], episode.assets.map(a => [a.assetId, label(a.assetId), a.version, a.origin, a.usage])),
  ].filter(Boolean).join('\n\n') + '\n';
}
