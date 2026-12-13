import { filmReviewHistory, compareFilmReviews, prepareFilmDelivery } from '../../engine/film-delivery.mjs';
import { prepareFilmRender } from '../../engine/film-render.mjs';
import { leselangError, leselangJson, leselangPage } from '../../engine/leselang-control.mjs';

// Reuse only the saved plan within a run. Progress is read live, without
// binding start, cancellation or file access to the VM.
export function renderHandlers(read, filmRenderStatus, signal) {
  async function plan(id) {
    const entry = await read(id);
    entry.render ??= prepareFilmRender(entry.directory);
    const { summary } = await entry.render;
    signal.throwIfAborted();
    return summary;
  }
  const missing = () => leselangError('leselang_directory_entry_missing', 'Select a render job for this episode.', 404);
  const unavailable = () => leselangError('leselang_domain_unavailable', 'Film render status is unavailable.', 422);
  return {
    'studio.film.render.plan': async ({ episode_object_id: id }) => {
      const { cutId, sourceRevision, fingerprint, totalFrames, rate, durationSeconds, width, height,
        assetIds, worldId, revision } = await plan(id);
      return leselangJson({ cutId, sourceRevision, fingerprint, totalFrames, rate, durationSeconds, width, height,
        assetCount: assetIds.length, worldId, revision });
    },
    'studio.film.render.status': async ({ episode_object_id: id, job_id: jobId }) => {
      if (!filmRenderStatus) throw unavailable();
      const { cutId, sourceRevision, fingerprint, totalFrames } = await plan(id);
      let job;
      try { job = await filmRenderStatus(jobId); }
      catch (error) {
        if (['film_render_invalid', 'film_render_missing'].includes(error?.errorCode)) throw missing();
        throw unavailable();
      }
      signal.throwIfAborted();
      if (job?.jobId !== jobId || job.episodeObjectId !== id) throw missing();
      if (job.cutId !== cutId || job.sourceRevision !== sourceRevision
        || job.fingerprint !== fingerprint || job.totalFrames !== totalFrames) {
        throw leselangError('film_render_conflict', 'The render job does not match the latest saved cut.', 409);
      }
      const { status, completedFrames, bytes, sha256, errorCode } = job;
      if (!['running', 'completed', 'failed', 'cancelled'].includes(status)
        || !Number.isSafeInteger(completedFrames) || completedFrames < 0 || completedFrames > totalFrames) throw unavailable();
      const result = { status, cutId, sourceRevision, fingerprint, completedFrames, totalFrames };
      if (status === 'completed') {
        if (completedFrames !== totalFrames || !Number.isSafeInteger(bytes) || bytes < 1
          || typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)) throw unavailable();
        return leselangJson({ ...result, bytes, sha256 });
      }
      if (status === 'failed' && typeof errorCode === 'string' && /^film_render_[a-z_]{1,48}$/.test(errorCode)) {
        result.errorCode = errorCode;
      }
      return leselangJson(result);
    },
  };
}

// The VM can inspect saved receipt identities. Review notes, publication
// links, media names, storage paths and archive bytes stay in the editor.
export function deliveryHandlers(read, signal) {
  function summary({ index, cutId, assetId, assetRevision, decision, version, fingerprint, current, available }) {
    return { index, cutId, assetId, assetRevision, decision, version, fingerprint, current, available };
  }
  return {
    'studio.film.reviews.page': async ({ episode_object_id: id, offset }) => {
      const entry = await read(id);
      entry.history ??= filmReviewHistory(entry.episode, entry.directory);
      const rows = await entry.history;
      signal.throwIfAborted();
      return leselangPage(rows, offset, row => leselangJson({ sourceRevision: entry.sourceRevision, ...summary(row) }));
    },
    'studio.film.review.compare': async ({ episode_object_id: id, left_index, right_index }) => {
      const { episode, directory, sourceRevision } = await read(id);
      const { left, right, sameMovie, sameEdit } = await compareFilmReviews(episode, directory,
        Number(left_index), Number(right_index));
      signal.throwIfAborted();
      return leselangJson({ sourceRevision, left: summary(left), right: summary(right), sameMovie, sameEdit });
    },
    'studio.film.delivery.plan': async ({ episode_object_id: id }) => {
      const entry = await read(id);
      const { worldId, revision, sourceRevision } = entry.directory;
      const saved = { worldId, revision, sourceRevision };
      entry.delivery ??= prepareFilmDelivery(entry.directory);
      try {
        const { manifest } = await entry.delivery;
        signal.throwIfAborted();
        const { cutId, fingerprint, decision, assetId, assetRevision, reviewCount } = manifest;
        return leselangJson({ ...saved, eligible: true, cutId, fingerprint, decision, assetId, assetRevision, reviewCount });
      } catch (error) {
        signal.throwIfAborted();
        if (error.errorCode !== 'film_delivery_ineligible') throw error;
        return leselangJson({ ...saved, eligible: false, reason: error.errorCode });
      }
    },
  };
}
