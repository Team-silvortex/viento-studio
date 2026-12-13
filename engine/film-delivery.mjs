// Delivery is a projection of saved author decisions. A render, an import
// and a file download have no authority to advance a review.
import { readFilmEpisode, FILM_DECISIONS } from './film-episode.mjs';
import { currentFilmReview, filmTimelineFingerprint, isReviewVideo,
  prepareCurrentFilmHandoff } from './film-handoff.mjs';
import { createError } from './service-error.mjs';

export { FILM_DELIVERY_PATH, FILM_DELIVERY_MAX_BYTES } from './film-contract.mjs';

const invalid = () => createError(400, 'Invalid review selection.', {}, 'film_delivery_invalid');
const conflict = () => createError(409, 'Check the saved episode, sources and review movie.', {}, 'film_delivery_conflict');
const ineligible = () => createError(409, 'Save a complete master review first.', {}, 'film_delivery_ineligible');

// Hash historical cuts as written. They can outlive their shots or asset
// registrations. Never infer a cut from a filename, version label or order.
// A caller already checking this draft may pass its projection (null if
// invalid). Only the host's fresh saved-source check can authorize a ZIP.
export async function filmReviewHistory(episode, directory, review) {
  if (!episode.reviews.length) return [];
  let current = null, plan = review;
  try {
    if (plan === undefined) plan = await prepareCurrentFilmHandoff(episode, directory);
    if (plan) current = currentFilmReview(episode, plan, directory);
  } catch (error) {
    // Keep old reviews inspectable when a source disappears or a recut
    // becomes necessary. No row in this case represents the current edit.
    if (!['issues', 'cut'].includes(error.reason)) throw error;
  }
  const cuts = new Map();
  for (const cut of episode.cuts || []) {
    const fingerprint = plan?.cut === cut ? plan.fingerprint : await filmTimelineFingerprint(cut);
    cuts.set(fingerprint, cut.id);
  }
  const videos = new Map(directory.assets.filter(isReviewVideo).map(asset => [asset.id, asset]));
  return episode.reviews.map((row, index) => {
    const { version, fingerprint, decision, assetId, assetRevision } = row;
    const asset = videos.get(assetId);
    const available = asset?.revision === assetRevision;
    return { index, cutId: cuts.get(fingerprint) || '', version, fingerprint, decision, assetId, assetRevision,
      current: row === current, available, name: available ? asset.name || assetId : '' };
  });
}

export async function compareFilmReviews(episode, directory, leftIndex, rightIndex) {
  if (leftIndex === rightIndex || ![leftIndex, rightIndex].every(i =>
    Number.isSafeInteger(i) && i >= 0 && i < episode.reviews.length)) throw invalid();
  const history = await filmReviewHistory(episode, directory);
  const left = history[leftIndex], right = history[rightIndex];
  if (!left.available || !right.available) throw conflict();
  return { left, right, sameMovie: left.assetRevision === right.assetRevision,
    sameEdit: left.fingerprint === right.fingerprint };
}

function hasMaster(episode) {
  return FILM_DECISIONS.indexOf(episode.reviews.at(-1)?.decision) >= FILM_DECISIONS.indexOf('master');
}

function deliveryForReview(episode, directory, handoff) {
  if (!handoff) throw conflict();
  const receipt = currentFilmReview(episode, handoff, directory);
  if (!receipt) throw conflict();
  const { decision, fingerprint, assetId, assetRevision, version } = receipt;
  // Only include the current candidate cycle. Prior edits and unrelated
  // review notes stay in the author project.
  const chain = episode.reviews.slice(-1 - FILM_DECISIONS.indexOf(decision));
  const manifest = { format: 'viento-film-delivery', schemaVersion: 1,
    episodeId: episode.episodeId, version, cutId: handoff.cut?.id || '', fingerprint,
    sourceRevision: directory.sourceRevision, decision, assetId, assetRevision, reviewCount: chain.length,
    movie: 'movie.mp4', plan: handoff.cut ? 'timeline.json' : 'handoff.json', reviews: 'reviews.json' };
  return { handoff, receipt, chain, manifest };
}

// Read-only projection for the editor. Never use a client-supplied plan to
// package media. The host must start with prepareFilmDelivery instead.
export function filmDeliveryManifest(episode, directory, review) {
  if (!hasMaster(episode)) return undefined;
  return deliveryForReview(episode, directory, review).manifest;
}

export async function prepareFilmDelivery(directory) {
  try {
    const episode = readFilmEpisode(directory.content);
    if (!hasMaster(episode)) throw ineligible();
    const handoff = await prepareCurrentFilmHandoff(episode, directory);
    return deliveryForReview(episode, directory, handoff);
  } catch (error) {
    if (error.errorCode === 'film_episode_invalid') throw invalid();
    if (error.reason === 'issues' || error.reason === 'cut') throw conflict();
    throw error;
  }
}
