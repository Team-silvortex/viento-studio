import { filmPlaybackFrame, playbackFrameAtTime } from '../../engine/film-playback.mjs';

// Scrubbing, pausing and changing a cut invalidate outstanding audio starts.
// The clock is the single source of elapsed time, independent of display FPS.
export function createFilmTransport({ plan, audio, onPosition, initialFrame = 0,
  request = callback => requestAnimationFrame(callback), cancel = handle => cancelAnimationFrame(handle),
  current = () => true, onError = () => {} }) {
  let status = 'idle', generation = 0, handle = null, resumeSeek = false, closed = false;
  let frame = initialFrame, time = filmPlaybackFrame(plan, frame).timeSeconds, muted = false;
  const running = () => status === 'playing' || status === 'loading';
  function publish() {
    onPosition({ status, time, muted, position: filmPlaybackFrame(plan, frame) });
  }
  function halt() {
    generation++;
    if (handle !== null) cancel(handle);
    handle = null;
    audio.pause();
  }
  function sample() {
    time = Math.min(plan.durationSeconds, Math.max(time, audio.now()));
    frame = playbackFrameAtTime(plan, time);
    if (time >= plan.durationSeconds) {
      halt();
      status = 'ended';
    }
  }
  function tick(token) {
    if (closed || token !== generation || status !== 'playing') return;
    handle = null;
    if (!current()) { pause(); return; }
    sample();
    publish();
    if (token === generation && !closed) handle = request(() => tick(token));
  }
  async function play() {
    if (closed || running() || !current()) return;
    if (status === 'ended') { frame = 0; time = 0; }
    const token = ++generation;
    resumeSeek = false;
    status = 'loading';
    publish();
    try {
      await audio.start(time);
    } catch {
      if (token === generation && !closed) { pause(); onError(); }
      return;
    }
    if (closed || token !== generation) return;
    if (!current()) { pause(); return; }
    status = 'playing';
    tick(token);
  }
  function pause() {
    if (closed) return;
    resumeSeek = false;
    if (status === 'playing') sample();
    if (!running() && status !== 'seeking') { publish(); return; }
    halt(); status = 'paused'; publish();
  }
  function seek(target, final = true) {
    if (closed) return;
    const at = filmPlaybackFrame(plan, target);
    if (status !== 'seeking') { resumeSeek = running(); halt(); }
    time = at.timeSeconds; frame = target;
    status = final ? 'paused' : 'seeking';
    if (final && resumeSeek) return play();
    publish();
  }
  function followSource(target) {
    if (!closed && status === 'idle') {
      time = filmPlaybackFrame(plan, target).timeSeconds;
      frame = target; publish();
    }
  }
  function toggleMute() {
    if (!closed) { muted = !muted; audio.mute(muted); publish(); }
  }
  function dispose() {
    if (closed) return;
    closed = true;
    halt(); audio.dispose();
  }
  publish();
  return { play, pause, seek, followSource, toggleMute, dispose, running };
}
