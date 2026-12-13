import { editFilmMix, getFilmMix } from '../../engine/film-mix.mjs';
import { editFilmLayer, newFilmLayer, projectFilmLayers } from '../../engine/film-layers.mjs';
import { editFilmAudio, filmAudioClips, projectFilmAudio } from '../../engine/film-audio-tracks.mjs';
import { createFilmCut, editFilmCut, filmCutTimeline, nextFilmCut } from '../../engine/film-timeline.mjs';
import { leselangError, leselangJson, leselangPage } from '../../engine/leselang-control.mjs';
import { layerJson } from './leselang-film-timeline.mjs';

// Return bounded previews of a new cut. No preview replaces the saved cut.
export function filmEditHandlers({ read, select, missing, plan, summarize, requireCurrent, locate }) {
  const placements = cut => projectFilmAudio(cut, filmCutTimeline(cut).totalFrames);
  function describe(entry, cut, handoff, preview) {
    const { summary, clips } = summarize(entry, cut, handoff);
    if (preview.type === 'mix') {
      return leselangJson({ ...summary, preview: true, mix: getFilmMix(cut, preview.settings.cueId) });
    }
    if (preview.type === 'layer') {
      const { index } = preview;
      const row = projectFilmLayers(cut, summary.totalFrames)[index] ?? missing();
      return layerJson(row, index, layer => ({ ...summary, preview: true, layer }));
    }
    if (preview.change) return leselangJson({ ...summary, preview: true, ...preview.change });
    // Return the exact affected range, never a truncated episode or cut.
    const start = preview.type === 'create' ? 0 : clips.findIndex(row => row.id === preview.clipId);
    return leselangJson({ ...summary, preview: true, clips: clips.slice(start, start + (preview.type === 'split' ? 2 : 1)) });
  }
  // Placement may explicitly rebind changed media. Level edits use the pinned
  // asset only after checking that it still matches its saved revision.
  function audioPreview(entry, parent, handoff, command) {
    const before = filmAudioClips(parent);
    const prior = command.id && before.find(row => row.id === command.id);
    let edit = command;
    if (command.type === 'mix') {
      requireCurrent(entry, parent, handoff);
      if (!prior) missing();
      const { id, assetId, kind, startFrame, sourceIn, sourceOut } = prior;
      edit = { type: 'put', id, assetId, kind, startFrame, sourceIn, sourceOut, ...command.levels };
    } else if (command.type === 'put') {
      const { gainPercent, muted, fadeInMs, fadeOutMs } = prior || { gainPercent: 100, muted: false, fadeInMs: 0, fadeOutMs: 0 };
      edit = { ...command, gainPercent, muted, fadeInMs, fadeOutMs };
    }
    const cut = nextFilmCut(editFilmAudio(parent, edit, entry.directory, handoff.episode), parent);
    let change;
    if (edit.type === 'remove') change = { removedAudioClipId: edit.id };
    else if (edit.type === 'mute') change = { track: { kind: edit.kind, muted: edit.muted } };
    else {
      const ids = new Set(before.map(row => row.id));
      const audioClip = placements(cut).find(row => edit.id ? row.id === edit.id : !ids.has(row.id)) ?? missing();
      change = { audioClip };
    }
    return describe(entry, cut, handoff, { type: 'audio', change });
  }
  function layerPreview(entry, parent, handoff, edit) {
    const before = parent.layers ?? [];
    let command = edit;
    if (edit.type === 'put' || edit.type === 'place' || edit.type === 'style') {
      // Only an explicit media edit may replace a saved asset revision.
      if (edit.assetId === undefined) requireCurrent(entry, parent, handoff);
      const prior = edit.id === '' && edit.type === 'put'
        ? newFilmLayer(edit.kind, edit.startFrame, edit.endFrame, entry.episode)
        : before.find(row => row.id === edit.id) ?? missing();
      const { assetRevision, ...fields } = prior;
      command = { ...fields, ...edit, type: 'put' };
    }
    const cut = nextFilmCut(editFilmLayer(parent, command, entry.directory), parent);
    if (edit.type === 'remove') return describe(entry, cut, handoff, { change: { removedLayerId: edit.id } });
    const ids = new Set(before.map(row => row.id));
    const index = cut.layers.findIndex(row => edit.id ? row.id === edit.id : !ids.has(row.id));
    return describe(entry, cut, handoff, { type: 'layer', index });
  }
  async function preview(id, command) {
    const entry = await read(id);
    const handoff = await plan(entry);
    if (!handoff) throw leselangError('leselang_film_plan_invalid', 'Resolve the episode diagnostics before editing.', 422);
    if (command.type === 'create') {
      const cut = createFilmCut(handoff, entry.directory, command.rate, entry.episode.cuts?.at(-1));
      return describe(entry, cut, handoff, command);
    }
    const parent = select(entry);
    if (command.type === 'mix') {
      requireCurrent(entry, parent, handoff);
      const edited = editFilmMix(parent, entry.episode.cues, command.settings);
      return describe(entry, nextFilmCut(edited, parent), handoff, command);
    }
    if (parent.planFingerprint !== handoff.fingerprint) {
      throw leselangError('leselang_film_cut_stale', 'The plan changed. Generate a new cut first.', 409);
    }
    if (command.type === 'audio') return audioPreview(entry, parent, handoff, command.edit);
    if (command.type === 'layer') return layerPreview(entry, parent, handoff, command.edit);
    const cut = nextFilmCut(editFilmCut(parent, command, entry.directory), parent);
    return describe(entry, cut, handoff, command);
  }
  return {
    'studio.film.cut.create': ({ episode_object_id: id, numerator, denominator }) =>
      preview(id, { type: 'create', rate: { numerator: Number(numerator), denominator: Number(denominator) } }),
    'studio.film.clip.trim': ({ episode_object_id: id, clip_id: clipId, source_in, source_out }) =>
      preview(id, { type: 'trim', clipId, sourceIn: Number(source_in), sourceOut: Number(source_out) }),
    'studio.film.clip.move': ({ episode_object_id: id, clip_id: clipId, direction }) =>
      preview(id, { type: 'move', clipId, direction }),
    'studio.film.clip.replace': ({ episode_object_id: id, clip_id: clipId, asset_id: assetId }) =>
      preview(id, { type: 'replace', clipId, assetId }),
    'studio.film.clip.split': ({ episode_object_id: id, clip_id: clipId, at }) =>
      preview(id, { type: 'split', clipId, at: Number(at) }),
    'studio.film.cut.audio.page': async args =>
      leselangPage((await locate(args)).audio.map(leselangJson), args.offset),
    'studio.film.cue.summary': async ({ episode_object_id: id, cut_id, cue_id }) => {
      const entry = await read(id), cut = select(entry, cut_id);
      requireCurrent(entry, cut, await plan(entry));
      const cue = entry.episode.cues.find(row => row.id === cue_id);
      if (!cue?.assetId) throw leselangError('leselang_directory_entry_missing', 'Select a saved cue with recorded audio.', 404);
      const { shotId, kind, assetId, startMs, endMs } = cue;
      return leselangJson({ cutId: cut.id, sourceRevision: entry.sourceRevision, shotId, kind, assetId, startMs, endMs,
        mix: getFilmMix(cut, cue_id) });
    },
    'studio.film.cue.mix': ({ episode_object_id: id, cue_id, gain_percent, muted, fade_in_ms, fade_out_ms }) =>
      preview(id, { type: 'mix', settings: { cueId: cue_id, gainPercent: Number(gain_percent), muted,
        fadeInMs: Number(fade_in_ms), fadeOutMs: Number(fade_out_ms) } }),
    'studio.film.audio.page': async ({ episode_object_id: id, cut_id, offset }) => {
      const entry = await read(id), cut = select(entry, cut_id);
      // Saved placements remain inspectable when media is missing, like picture clips.
      return leselangPage(placements(cut).map(clip =>
        leselangJson({ cutId: cut.id, sourceRevision: entry.sourceRevision, ...clip })), offset);
    },
    'studio.film.audio.put': ({ episode_object_id, audio_clip_id: id, kind, asset_id, start_frame, source_in, source_out }) =>
      preview(episode_object_id, { type: 'audio', edit: { type: 'put', id, kind, assetId: asset_id,
        startFrame: Number(start_frame), sourceIn: Number(source_in), sourceOut: Number(source_out) } }),
    'studio.film.audio.mix': ({ episode_object_id, audio_clip_id: id, gain_percent, muted, fade_in_ms, fade_out_ms }) =>
      preview(episode_object_id, { type: 'audio', edit: { type: 'mix', id, levels: { gainPercent: Number(gain_percent),
        muted, fadeInMs: Number(fade_in_ms), fadeOutMs: Number(fade_out_ms) } } }),
    'studio.film.audio.remove': ({ episode_object_id, audio_clip_id: id }) =>
      preview(episode_object_id, { type: 'audio', edit: { type: 'remove', id } }),
    'studio.film.audio.mute': ({ episode_object_id, kind, muted }) =>
      preview(episode_object_id, { type: 'audio', edit: { type: 'mute', kind, muted } }),
    'studio.film.layer.text': ({ episode_object_id, layer_id: id, kind, text, start_frame, end_frame }) =>
      preview(episode_object_id, { type: 'layer', edit: { type: 'put', id, kind, text,
        startFrame: Number(start_frame), endFrame: Number(end_frame) } }),
    'studio.film.layer.media': ({ episode_object_id, layer_id: id, kind, asset_id, start_frame, end_frame, source_in, fit }) =>
      preview(episode_object_id, { type: 'layer', edit: { type: 'put', id, kind, assetId: asset_id,
        startFrame: Number(start_frame), endFrame: Number(end_frame), sourceIn: Number(source_in), fit } }),
    'studio.film.layer.place': ({ episode_object_id, layer_id: id, x, y, width, height, opacity }) =>
      preview(episode_object_id, { type: 'layer', edit: { type: 'place', id, x: Number(x), y: Number(y),
        width: Number(width), height: Number(height), opacity: Number(opacity) } }),
    'studio.film.layer.style': ({ episode_object_id, layer_id: id, font_size, color, backdrop }) =>
      preview(episode_object_id, { type: 'layer', edit: { type: 'style', id, fontSize: Number(font_size), color, backdrop } }),
    'studio.film.layer.move': ({ episode_object_id, layer_id: id, direction }) =>
      preview(episode_object_id, { type: 'layer', edit: { type: 'move', id, direction } }),
    'studio.film.layer.remove': ({ episode_object_id, layer_id: id }) =>
      preview(episode_object_id, { type: 'layer', edit: { type: 'remove', id } }),
  };
}
