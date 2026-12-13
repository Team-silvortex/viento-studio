// Planning data is independent of playback, renderer, editor and publication.
import { parseJsonSource, locateJsonSource } from './json-source.mjs';
import { validateFilmCuts } from './film-timeline.mjs';
import { canonicalJson } from './canonical-json.mjs';

export { FILM_EPISODE_PATH } from './film-contract.mjs';
export const newFilmEpisode = () => ({
  format: 'viento-film-episode', schemaVersion: 1, episodeId: 'EP01', version: 'v1', title: '', language: '',
  width: 1080, height: 1920, budgetMs: 30000, goal: '', leadId: '', seriesId: '', previous: '', ending: '',
  shots: [], cues: [], noVoice: false, noMusic: false, assets: [], reviews: [],
});
export const newFilmShot = id => ({
  id, sceneId: '', required: true, durationMs: 3000, frame: '', before: '', action: '', result: '', camera: '',
  dialogue: '', speakerId: '', continuity: '', assetId: '', propId: '', locationId: '',
});
export const newFilmCue = id => ({ id, shotId: '', kind: 'dialogue', startMs: 0, endMs: 1000, fade: '', assetId: '', note: '' });
export const newFilmAsset = assetId => ({ assetId, version: '', origin: '', usage: '' });
const reviewShape = {
  version: '', fingerprint: '', assetId: '', assetRevision: '', silent: '', sound: '', decision: '', url: '', sources: [],
};
const rows = {
  shots: [256, newFilmShot('')], cues: [512, newFilmCue('')], assets: [512, newFilmAsset('')], reviews: [128, reviewShape],
};
export const FILM_DECISIONS = Object.freeze(['candidate', 'approved', 'master', 'authorized', 'published']);
const fail = reason => { throw Object.assign(new TypeError('Invalid film episode: ' + reason), { errorCode: 'film_episode_invalid', reason }); };
const revision = value => /^sha256:[a-f0-9]{64}$/.test(value);
const identifier = value => /^[^\s\u0000-\u001f\u007f]{1,64}$/u.test(value);
const validTime = ms => Number.isSafeInteger(ms) && ms > 0 && ms <= 86400000;
function row(value, shape) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== Object.keys(shape).length) fail('shape');
  for (const [key, initial] of Object.entries(shape)) {
    const field = value[key];
    if (!Object.hasOwn(value, key) || (Array.isArray(initial) ? !Array.isArray(field) : typeof initial !== typeof field)) fail(key);
    if (typeof field === 'number' && !Number.isSafeInteger(field)) fail(key);
    if (typeof field === 'string' && (field.length > 4096 || /[\u0000\uD800-\uDFFF]/u.test(field))) fail(key);
  }
}

function parse(content) {
  if (typeof content !== 'string' || content.length > 2 * 1024 * 1024) fail('size');
  const parsed = parseJsonSource(content);
  if (!parsed.ok) fail('json');
  const data = parsed.value;
  const shape = newFilmEpisode();
  if (data && Object.hasOwn(data, 'cuts')) {
    shape.cuts = [];
    validateFilmCuts(data.cuts);
  }
  row(data, shape);
  if (data.format !== 'viento-film-episode' || data.schemaVersion !== 1) fail('format');
  for (const [key, [max, shape]] of Object.entries(rows)) {
    if (data[key].length > max) fail('limit');
    for (const item of data[key]) row(item, shape);
  }
  for (const item of data.reviews) {
    if (!FILM_DECISIONS.includes(item.decision) || !revision(item.fingerprint) || !revision(item.assetRevision)
      || item.sources.length > 4096) fail('review');
    for (const source of item.sources) row(source, { id: '', revision: '' });
  }
  return parsed;
}

export function readFilmEpisode(content) { return parse(content).value; }

// Preserve BOM, line endings, spelling of unchanged tokens and author key order.
// Reorder the original row spans so escaped strings travel with their shot ID.
export function serializeFilmEpisode(content, episode) {
  const parsed = parse(content), before = parsed.value;
  const same = (a, b) => canonicalJson(a) === canonicalJson(b);
  const changes = [];
  const range = path => {
    const span = locateJsonSource(parsed, path);
    if (!span?.exact || span.encoding !== 'utf-16') fail('source');
    return span;
  };
  for (const [key, value] of Object.entries(episode)) {
    if (same(before[key], value)) continue;
    const path = '/' + key;
    if (key === 'cuts' || key === 'reviews') {
      // Append one version or receipt without rewriting prior token spelling.
      // Legacy episodes may have no cuts key.
      const prior = before[key] || [];
      if (!Array.isArray(value) || value.length !== prior.length + 1 || !same(prior, value.slice(0, -1))) fail('parent');
      const container = range(before[key] ? path : '');
      const last = content.slice(container.start, container.end - 1).trimEnd();
      const position = container.start + last.length;
      const newline = content.includes('\r\n') ? '\r\n' : '\n';
      const prefix = before[key] ? (prior.length ? ',' : '') : ',' + newline + '  "cuts": [';
      const record = JSON.stringify(value.at(-1), null, 2).replaceAll('\n', newline + '    ');
      const suffix = before[key] ? '' : newline + '  ]';
      changes.push({ start: position, end: position, replacement: prefix + newline + '    ' + record + suffix });
      continue;
    }
    if (Array.isArray(value) && value.length === before[key].length && (key === 'shots' || key === 'cues')) {
      const byId = new Map(before[key].map((item, i) => [item.id, i]));
      value.forEach((item, i) => {
        if (same(before[key][i], item)) return;
        const old = byId.get(item.id);
        const original = old === undefined ? null : range(path + '/' + old);
        const replacement = original && same(item, before[key][old]) ? content.slice(original.start, original.end) : JSON.stringify(item);
        changes.push({ ...range(path + '/' + i), replacement });
      });
    } else {
      const newline = content.includes('\r\n') ? '\r\n' : '\n';
      changes.push({ ...range(path), replacement: JSON.stringify(value, null, 2).replaceAll('\n', newline + '  ') });
    }
  }
  let next = content;
  for (const { start, end, replacement } of changes.sort((a, b) => b.start - a.start)) {
    next = next.slice(0, start) + replacement + next.slice(end);
  }
  if (!same(readFilmEpisode(next), episode)) fail('roundtrip');
  return next;
}

export function moveFilmShot(content, shotId, direction) {
  const episode = readFilmEpisode(content), shots = episode.shots;
  const index = shots.findIndex(item => item.id === shotId);
  const step = direction === 'up' ? -1 : direction === 'down' ? 1 : 0;
  if (!identifier(shotId) || !step || index < 0 || !shots[index + step] || new Set(shots.map(s => s.id)).size !== shots.length) fail('move');
  [shots[index], shots[index + step]] = [shots[index + step], shots[index]];
  return serializeFilmEpisode(content, episode);
}

// Planning issues are recoverable. They block handoff, not saving a work in progress.
export function inspectFilmEpisode(episode, directory) {
  const issues = [], refs = new Map(), assets = new Map(directory.assets.map(a => [a.id, a]));
  const docs = new Map(directory.documents.map(d => [d.id, d]));
  const shots = new Map(), cues = new Set(), credits = new Set();
  const report = (code, path) => issues.push({ code, path });
  function documentRef(id, type, path, optional = true) {
    if (!id && optional) return;
    const entry = docs.get(id);
    if (!entry || entry.type !== type || !revision(entry.revision)) report('document', path);
    else refs.set(id, entry);
  }
  function assetRef(id, kinds, path) {
    const entry = assets.get(id);
    if (!entry || !kinds.includes(entry.kind) || !revision(entry.revision)) report('asset', path);
    else refs.set(id, entry);
  }
  if (!identifier(episode.episodeId)) report('id', '/episodeId');
  if (!episode.version.trim()) report('version', '/version');
  if (!episode.title.trim()) report('title', '/title');
  for (const key of ['width', 'height']) if (episode[key] < 1 || episode[key] > 16384) report('size', '/' + key);
  if (!validTime(episode.budgetMs)) report('duration', '/budgetMs');
  documentRef(episode.seriesId, 'document', '/seriesId');
  documentRef(episode.leadId, 'character', '/leadId');
  if (!episode.shots.length) report('empty', '/shots');
  let totalMs = 0;
  episode.assets.forEach((credit, index) => {
    const key = '/assets/' + index;
    if (credits.has(credit.assetId)) report('duplicate', key + '/assetId');
    credits.add(credit.assetId);
    assetRef(credit.assetId, ['video', 'image', 'audio'], key + '/assetId');
  });
  episode.shots.forEach((shot, index) => {
    const key = '/shots/' + index;
    if (!identifier(shot.id)) report('id', key + '/id');
    if (shots.has(shot.id)) report('duplicate', key + '/id');
    shots.set(shot.id, shot);
    if (!validTime(shot.durationMs)) report('duration', key + '/durationMs');
    else totalMs += shot.durationMs;
    for (const field of ['action', 'result']) if (shot.required && !shot[field].trim()) report(field, key + '/' + field);
    documentRef(shot.sceneId, 'scene', key + '/sceneId', false);
    documentRef(shot.speakerId, 'character', key + '/speakerId');
    documentRef(shot.propId, 'prop', key + '/propId');
    documentRef(shot.locationId, 'location', key + '/locationId');
    if (shot.assetId) assetRef(shot.assetId, ['image', 'video'], key + '/assetId');
  });
  if (totalMs > episode.budgetMs) report('budget', '/budgetMs');
  episode.cues.forEach((cue, index) => {
    const key = '/cues/' + index, shot = shots.get(cue.shotId);
    if (!identifier(cue.id)) report('id', key + '/id');
    if (cues.has(cue.id)) report('duplicate', key + '/id');
    cues.add(cue.id);
    if (!shot) report('shot', key + '/shotId');
    if (!['dialogue', 'music', 'ambient', 'foley'].includes(cue.kind)) report('kind', key + '/kind');
    if (cue.startMs < 0 || !validTime(cue.endMs) || cue.endMs <= cue.startMs || cue.endMs > shot?.durationMs) report('range', key + '/endMs');
    if (cue.assetId) assetRef(cue.assetId, ['audio'], key + '/assetId');
    if (cue.kind === 'music' && episode.noMusic || cue.kind === 'dialogue' && episode.noVoice && cue.assetId) report('sound', key + '/kind');
  });
  return { totalMs, issues, references: [...refs.values()].sort((a, b) => a.id < b.id ? -1 : 1) };
}
