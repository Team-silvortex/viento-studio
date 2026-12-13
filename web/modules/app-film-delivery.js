import { prepareFilmImport, filmImportSelection, resolveFilmImport } from '../../engine/film-editor.mjs';

// Register exactly once. An unknown outcome requires inspecting the asset
// registry before the operator decides what to do next.
export async function importFilmResult({ read, request, signal, ...draft }) {
  signal.throwIfAborted();
  const plan = prepareFilmImport(draft);
  const result = await request({ action:'import', jobId:plan.jobId });
  signal.throwIfAborted();
  const selection = filmImportSelection(plan, result);
  const directory = await read(plan.input.episodeObjectId, { signal, verifyAssetIds:selection.verifyAssetIds });
  signal.throwIfAborted();
  const report = await resolveFilmImport(plan, selection, directory);
  signal.throwIfAborted();
  return { directory, report, assetId:selection.assetId, reused:selection.reused };
}

// One shared interval, no time stretching. Only one monitor can supply audio.
// Calling pause invalidates pending play promises, including a late denial.
export function createFilmComparison({ left, right, changed, failed, schedule = requestAnimationFrame, unschedule = cancelAnimationFrame }) {
  let running = false, frame, epoch = 0;
  const duration = () => {
    const seconds = Math.min(left.duration, right.duration);
    return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  };
  function refresh() { changed({ running, time:left.currentTime, duration:duration() }); }
  function pause() {
    epoch++;
    running = false;
    unschedule(frame);
    left.pause(); right.pause();
    refresh();
  }
  function seek(value) {
    if (!Number.isFinite(value) || !duration()) return;
    left.currentTime = right.currentTime = Math.max(0, Math.min(value, duration()));
    refresh();
  }
  function tick() {
    if (!running) return;
    if (left.ended || right.ended || left.currentTime >= duration()) {
      pause(); seek(duration()); return;
    }
    if (!left.seeking && !right.seeking && Math.abs(left.currentTime - right.currentTime) > .08) {
      right.currentTime = left.currentTime;
    }
    refresh();
    frame = schedule(tick);
  }
  async function toggle() {
    if (running) { pause(); return; }
    if (!duration()) return;
    const token = ++epoch;
    seek(left.currentTime >= duration() - .001 ? 0 : left.currentTime);
    running = true;
    refresh();
    try {
      await Promise.all([left.play(), right.play()]);
      if (epoch === token) tick();
    } catch {
      if (epoch === token) { pause(); failed(); }
    }
  }
  function sound(source) {
    left.muted = right.muted = true;
    if (source === 'left') left.muted = false;
    if (source === 'right') right.muted = false;
  }
  sound('mute');
  return { toggle, pause, seek, sound, refresh };
}
