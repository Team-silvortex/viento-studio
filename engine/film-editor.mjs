// The editor snapshots a proposed change before the host re-reads the World.
// Resolution only returns data. Applying a draft never saves the episode.
import { readFilmEpisode, serializeFilmEpisode } from './film-episode.mjs';
import { nextFilmCut } from './film-timeline.mjs';
import { addFilmReview, isReviewVideo, prepareFilmStoryboard, prepareFilmTimeline } from './film-handoff.mjs';
import { filmDeliveryManifest, filmReviewHistory } from './film-delivery.mjs';

const stale = () => Object.assign(Error('Stale film editor selection.'), { reason: 'stale' });

export function filmEditorTarget(source, directory) {
  const doc = !source.creating && directory.documents.find(row => row.type === 'episode' && row.sourcePath === source.path);
  if (!source.creating && (!doc || source.version?.startsWith('sha256:') && source.version !== doc.revision)) throw stale();
  return { episodeObjectId: doc ? doc.id : null, expectedWorldId: directory.worldId,
    expectedRevision: directory.revision, sourceRevision: doc ? doc.revision : undefined };
}

// Only operations consuming saved media request byte verification. A check
// may still describe an incomplete or entirely unsaved episode.
export function prepareFilmEditorAction(action, { source, directory, episode, cutDraft, reviewAsset, report, values }) {
  const target = filmEditorTarget(source, directory);
  const cuts = episode.cuts || [];
  const working = cutDraft ? { ...episode, cuts: [...cuts, nextFilmCut(cutDraft, cuts.at(-1))] } : episode;
  const content = serializeFilmEpisode(source.content, working);
  const plan = { action, target, content, original: source.content, baseline: source.baseline,
    expectedAssets: JSON.stringify(directory.assets), verifyAssetIds: [] };
  if (action === 'check') return plan;
  if (report?.content !== content || Object.keys(target).some(key => report.target?.[key] !== target[key])) throw stale();
  if (action === 'apply' && !cutDraft && !reviewAsset) return plan;
  if (action !== 'apply' && (!report.saved || source.content !== content)) throw stale();
  const selection = action === 'manifest' || action === 'board' ? report.handoff : report.review;
  if (!selection || (action === 'cut' || cutDraft) && !selection.cut) throw stale();
  const ids = new Set(selection.references.filter(item => item.kind).map(item => item.id));
  switch (action) {
    case 'record':
      ids.add(values.assetId);
      plan.input = { ...values, fingerprint: selection.fingerprint };
      break;
    case 'apply':
      if (reviewAsset) ids.add(reviewAsset);
      break;
    case 'board': case 'manifest': case 'cut':
      plan.handoff = selection;
      break;
    default:
      throw new TypeError('Unknown film editor action.');
  }
  plan.verifyAssetIds = [...ids];
  return plan;
}

async function check({ content, target }, directory, saved) {
  const episode = readFilmEpisode(content);
  const cut = episode.cuts?.at(-1);
  let issues = [], handoff = null, timeline = null;
  try {
    handoff = await prepareFilmStoryboard(episode, directory);
    if (cut) timeline = await prepareFilmTimeline(handoff, cut, directory);
  } catch (error) {
    if (error.reason === 'issues') issues = error.issues;
    else if (error.reason === 'cut') issues = error.issues.map(issue => ({
      code: issue.code === 'shot' ? 'cutShot' : issue.code,
      path: '/cuts/' + (episode.cuts.length - 1) + issue.path,
    }));
    else throw error;
  }
  const review = cut ? timeline : handoff;
  const history = await filmReviewHistory(episode, directory, review);
  const last = history.at(-1);
  const delivery = saved && last?.current
    ? filmDeliveryManifest(episode, directory, review) : undefined;
  return { content, target, issues, handoff, timeline, review, history, delivery, saved };
}

export async function resolveFilmEditorAction(plan, fresh) {
  const { action, target, content } = plan;
  const existing = target.episodeObjectId !== null;
  if (fresh.worldId !== target.expectedWorldId || fresh.revision !== target.expectedRevision
    || existing && (fresh.sourceRevision !== target.sourceRevision || fresh.content !== plan.baseline)
    || JSON.stringify(fresh.assets) !== plan.expectedAssets) throw stale();
  const saved = existing && plan.original === fresh.content;
  if (action === 'check') return { action, report: await check(plan, fresh, saved && content === fresh.content) };
  if (action === 'apply') return { action, content };
  if (!saved || content !== fresh.content) throw stale();
  if (action === 'record') return { action, receipt: await addFilmReview(content, fresh, plan.input) };
  return { action, handoff: plan.handoff };
}

const importConflict = () => Object.assign(Error('Stale film review.'), { code: 'film_render_conflict' });

// Snapshot the target before the single registration request. A new asset
// can advance the World revision, but must not change the saved cut.
export function prepareFilmImport({ input, job, content, references, sourcePath }) {
  if (!input || job?.status !== 'completed' || !job.jobId || !/^[a-f0-9]{64}$/.test(job.sha256)
    || ['episodeObjectId', 'sourceRevision', 'cutId', 'fingerprint'].some(key => job[key] !== input[key])) throw importConflict();
  return { input: { ...input }, content, sourcePath, jobId: job.jobId, assetRevision: 'sha256:' + job.sha256,
    mediaIds: references.filter(item => item.kind).map(item => item.id) };
}

export function filmImportSelection(plan, result) {
  if (!result?.assetId || result.assetRevision !== plan.assetRevision) throw importConflict();
  return { assetId: result.assetId, reused: result.reused,
    verifyAssetIds: [...new Set([...plan.mediaIds, result.assetId])] };
}

export async function resolveFilmImport(plan, selection, directory) {
  const { input, content, sourcePath } = plan;
  const video = directory.assets.find(asset => asset.id === selection.assetId);
  if (directory.worldId !== input.expectedWorldId || directory.sourceRevision !== input.sourceRevision
    || directory.content !== content || !video || !isReviewVideo(video) || video.revision !== plan.assetRevision) throw importConflict();
  const target = { episodeObjectId: input.episodeObjectId, expectedWorldId: directory.worldId,
    expectedRevision: directory.revision, sourceRevision: directory.sourceRevision };
  if (sourcePath && !directory.documents.some(doc => doc.type === 'episode' && doc.id === target.episodeObjectId
    && doc.sourcePath === sourcePath && doc.revision === target.sourceRevision)) throw importConflict();
  const report = await check({ content, target }, directory, true);
  if (!report.timeline || report.timeline.cut.id !== input.cutId || report.timeline.fingerprint !== input.fingerprint) throw importConflict();
  return report;
}
