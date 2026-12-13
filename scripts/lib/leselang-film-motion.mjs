import { editFilmMotion } from '../../engine/film-motion.mjs';
import { nextFilmCut } from '../../engine/film-timeline.mjs';
import { leselangJson, leselangPage } from '../../engine/leselang-control.mjs';

export function filmMotionHandlers({ read, select, plan, summarize, requireCurrent, locate }) {
  // Stored rows stay inspectable for older cuts. Evaluating a pose requires
  // the same current source and media checks as the playback cursor.
  const motionPage = field => async ({ episode_object_id: id, cut_id, offset }) => {
    const entry = await read(id), cut = select(entry, cut_id);
    return leselangPage(cut[field] ?? [], offset, row =>
      leselangJson({ cutId: cut.id, sourceRevision: entry.sourceRevision, ...row }));
  };
  async function motionPreview(id, edit) {
    const entry = await read(id), parent = select(entry), handoff = await plan(entry);
    requireCurrent(entry, parent, handoff);
    const cut = nextFilmCut(editFilmMotion(parent, edit), parent);
    const { type, ...row } = edit;
    const change = type === 'key' ? { keyframe: row } : type === 'unkey' ? { removedKeyframe: row }
      : type === 'transition' ? { transition: row } : { removedTransitionClipId: row.clipId };
    const { summary } = summarize(entry, cut, handoff);
    return leselangJson({ ...summary, preview: true, ...change });
  }
  const keyframe = easing => ({ episode_object_id, layer_id, offset, x, y, width, height, opacity }) =>
    motionPreview(episode_object_id, { type: 'key', layerId: layer_id, offset: Number(offset), easing,
      x: Number(x), y: Number(y), width: Number(width), height: Number(height), opacity: Number(opacity) });
  return {
    'studio.film.keyframes.page': motionPage('keyframes'),
    'studio.film.transitions.page': motionPage('transitions'),
    'studio.film.poses.page': async args => {
      const { cutId, sourceRevision, frame, layers = [] } = await locate(args);
      return leselangPage(layers, args.offset, ({ id, kind, x, y, width, height, opacity, sourceFrame }) =>
        leselangJson({ cutId, sourceRevision, frame, id, kind, x, y, width, height, opacity, sourceFrame }));
    },
    'studio.film.keyframe.linear': keyframe('linear'),
    'studio.film.keyframe.smooth': keyframe('smooth'),
    'studio.film.keyframe.hold': keyframe('hold'),
    'studio.film.keyframe.remove': ({ episode_object_id, layer_id, offset }) =>
      motionPreview(episode_object_id, { type: 'unkey', layerId: layer_id, offset: Number(offset) }),
    'studio.film.transition.put': ({ episode_object_id, clip_id, kind, duration_frames, tail }) =>
      motionPreview(episode_object_id, { type: 'transition', clipId: clip_id, kind, durationFrames: Number(duration_frames), tail }),
    'studio.film.transition.remove': ({ episode_object_id, clip_id }) =>
      motionPreview(episode_object_id, { type: 'cut', clipId: clip_id }),
  };
}
