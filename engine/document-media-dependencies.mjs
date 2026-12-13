import { collectDocumentMedia, mediaUrl } from './media-format.mjs';
import { readFilmEpisode } from './film-episode.mjs';

// A document share and the saved index must agree about its attachments.
// Only the typed episode format gives a bare UUID media semantics. Resource
// package import/export owns a separate, remappable dependency contract.
export function collectDocumentMediaDependencies(blocks, sourcePath, raw) {
  const media = collectDocumentMedia(blocks);
  const data = blocks[0]?.type === 'json' ? blocks[0].value : null;
  if (data?.format !== 'viento-film-episode' || data.schemaVersion !== 1 || !/\.json$/i.test(sourcePath)) return media;
  let episode;
  try { episode = readFilmEpisode(raw); }
  catch (error) {
    if (error.errorCode !== 'film_episode_invalid') throw error;
    return media;
  }
  const urls = new Set(media.urls);
  for (const rows of [episode.shots, episode.assets, episode.cues, episode.reviews, ...(episode.cuts || []).flatMap(cut =>
    [cut.clips, cut.layers || [], ...(cut.audioTracks || []).map(track => track.clips)])]) {
    for (const { assetId } of rows) {
      if (assetId?.length !== 36) continue;
      const url = mediaUrl('asset:' + assetId);
      if (url) urls.add(url);
    }
  }
  return { ...media, urls: [...urls] };
}
