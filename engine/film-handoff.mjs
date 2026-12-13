import { filmCutTimeline, inspectFilmCut, projectFilmCues } from './film-timeline.mjs';
import { canonicalJson } from './canonical-json.mjs';
import { FILM_DECISIONS, inspectFilmEpisode, readFilmEpisode } from './film-episode.mjs';

const hash = async text => 'sha256:' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))]
  .map(byte => byte.toString(16).padStart(2, '0')).join('');
const error = reason => { throw Object.assign(new TypeError('Film handoff unavailable: ' + reason), { reason }); };
export const isReviewVideo = item => item.kind === 'video' && /\.mp4$/i.test(item.path) && /^sha256:[a-f0-9]{64}$/.test(item.revision);

// The production identity excludes the receipt history. It includes the order,
// author version and each referenced source/registration, not unrelated edits.
export async function prepareFilmHandoff(content, directory) {
  const { reviews, cuts, ...episode } = readFilmEpisode(content);
  const { totalMs, issues, references } = inspectFilmEpisode(episode, directory);
  if (issues.length) error('issues');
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

// Keep the original plan fingerprint independent of the edit. Each approval
// following a cut is bound to the exact clip sequence and its source hashes.
export async function prepareFilmTimeline(handoff, cut, directory) {
  if (inspectFilmCut(cut, handoff, directory).length) error('cut');
  const assets = new Set(cut.clips.map(clip => clip.assetId).filter(Boolean));
  const refs = new Map(handoff.references.map(entry => [entry.id, entry]));
  for (const item of directory.assets) if (assets.has(item.id)) refs.set(item.id, item);
  const references = [...refs.values()].sort((a, b) => a.id < b.id ? -1 : 1);
  const fingerprint = await hash(canonicalJson({ cut, format: 'viento-film-timeline', schemaVersion: 1 }));
  return { format: 'viento-film-timeline', schemaVersion: 1, fingerprint, cut,
    episode: handoff.episode, references,
    timing: { unit: 'frame', endExclusive: true, ...filmCutTimeline(cut) },
    cueProjection: projectFilmCues(cut, handoff.episode.cues) };
}

export function currentFilmReview(episode, handoff, directory) {
  if (episode.cuts?.at(-1)?.id !== handoff.cut?.id) return null;
  const last = episode.reviews.at(-1);
  if (last?.fingerprint !== handoff.fingerprint || last.version !== episode.version) return null;
  const video = directory.assets.find(asset => asset.id === last.assetId);
  return video && isReviewVideo(video) && last.assetRevision === video.revision ? last : null;
}

// Observations recorded by the review team. No status is inferred from media,
// and the record of a release does not perform a network request.
export async function addFilmReview(content, directory, input) {
  const episode = readFilmEpisode(content);
  const video = directory.assets.find(asset => asset.id === input.assetId);
  if (!video || !isReviewVideo(video)) error('video');
  const { decision, silent, sound, url } = input;
  if (![silent, sound, url].every(s => typeof s === 'string' && s.length <= 4096)) error('notes');
  const plan = await prepareFilmHandoff(content, directory);
  const cut = episode.cuts?.at(-1);
  const handoff = cut ? await prepareFilmTimeline(plan, cut, directory) : plan;
  if (input.fingerprint !== handoff.fingerprint) error('version');
  const current = currentFilmReview(episode, handoff, directory);
  if (decision !== 'candidate') {
    if (!current || current.assetId !== video.id || !FILM_DECISIONS.includes(decision)
      || FILM_DECISIONS.indexOf(decision) !== FILM_DECISIONS.indexOf(current.decision) + 1) error('sequence');
    if (!silent.trim() || !sound.trim()) error('notes');
  }
  if (decision === 'published') {
    let link;
    try { link = new URL(url); } catch { error('url'); }
    if (link.protocol !== 'https:' || link.username || link.password) error('url');
  } else if (url) error('url');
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
