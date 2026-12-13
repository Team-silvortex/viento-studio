import { t } from '../i18n/index.js';

const failures = {
  film_render_limit: '超出本地渲染限制。请缩短时间线或减小画面和素材尺寸。',
  film_render_unavailable: '本地渲染不可用。请检查 FFmpeg 和 FFprobe。',
  film_render_local_only: '请在本机编辑器中渲染视频。',
  film_render_busy: '已有渲染任务正在运行。请稍后再试。',
  film_render_invalid: '请核对时间线和画面尺寸后再渲染。',
  film_render_conflict: '单集或素材已变化。请重新打开单集并检查。',
  film_render_media: '素材无法解码或长度不足。请检查录音和画面范围。',
  film_render_missing: '临时视频已过期。请重新渲染。',
  film_render_failed: '渲染失败。请检查本地渲染服务后重试。',
};
const identity = ['episodeObjectId', 'sourceRevision', 'cutId', 'fingerprint'];

// Each timeline owns at most one temporary movie. Never retry a start: even
// when the response is lost the service may already have accepted the job.
export function createFilmRender({ changed, save, request, read }) {
  let active = null;
  const busy = () => ['starting', 'running', 'cancelling', 'downloading'].includes(active?.phase);
  async function discard(job) {
    if (!job) return;
    try {
      if (job.status === 'running') await request({ action: 'cancel', jobId: job.jobId });
      await request({ action: 'release', jobId: job.jobId });
    } catch { /* The host also expires detached jobs. */ }
  }
  function reset() {
    const prior = active;
    active = null;
    if (!prior) return;
    clearTimeout(prior.timer);
    // Pending commands clean up their own late replies. Wait for the GET to
    // settle before releasing a file that might still be streaming.
    if (prior.phase === 'downloading') prior.abort.abort();
    else if (prior.phase !== 'cancelling') void discard(prior.job);
    changed();
  }
  async function send(run, action) {
    // A cancelled poll may still return after a failed cancel request.
    // Only the newest command can update this job or schedule another poll.
    const token = ++run.command;
    try {
      const job = await request(action === 'start' ? { action, ...run.input } : { action, jobId: run.job.jobId });
      if (!job?.jobId || run.job && run.job.jobId !== job.jobId || identity.some(key => run.input[key] !== job[key])
        || !['running','completed','cancelled','failed'].includes(job.status)) throw Error('Invalid render response.');
      if (active !== run) {
        if (action !== 'status') void discard(job);
        return;
      }
      if (token !== run.command) return;
      run.job = job;
      run.phase = job.status;
      run.error = job.status === 'failed' ? (failures[job.errorCode] || failures.film_render_failed) : '';
    } catch (error) {
      if (active !== run || token !== run.command) return;
      const code = error.code || error.errorCode;
      if (run.job && code !== 'film_render_missing') {
        run.phase = 'running';
        run.error = '暂时无法确认渲染状态，正在重新查询。';
      } else {
        run.phase = 'failed';
        run.job = null;
        run.error = failures[code] || '未能确认任务是否启动。请先检查本地服务。';
      }
    }
    if (run.phase === 'running') run.timer = setTimeout(() => send(run, 'status'), 1000);
    changed();
  }
  function start(input) {
    if (!input || busy() || active?.phase === 'completed') return;
    void discard(active?.job);
    const run = active = { input, phase: 'starting', command: 0 };
    changed();
    if (active === run) void send(run, 'start');
  }
  function cancel() {
    if (active?.phase !== 'running') return;
    const run = active;
    clearTimeout(run.timer);
    run.phase = 'cancelling';
    run.error = '';
    changed();
    if (active === run) void send(run, 'cancel');
  }
  async function download(input) {
    const run = active;
    if (!input || run?.phase !== 'completed' || identity.some(key => input[key] !== run.input[key])) return;
    run.phase = 'downloading';
    run.error = '';
    run.abort = new AbortController();
    changed();
    try {
      const blob = await read(run.job, run.abort.signal);
      if (active === run) save(blob, run.job.fileName);
    } catch (error) {
      run.error = failures[error.code] || '下载或校验失败。请重新下载 MP4。';
      if (error.code === 'film_render_missing') run.phase = 'failed';
    } finally {
      if (active !== run) void discard(run.job);
      else {
        if (run.phase === 'downloading') run.phase = 'completed';
        changed();
      }
    }
  }
  function message() {
    if (!active) return '';
    if (active.error) return t(active.error);
    const { job, phase, input } = active;
    switch (phase) {
      case 'starting': return t('正在核对 {0} 的渲染素材…', input.cutId);
      case 'running': return t('正在渲染 {0} · {1} / {2} 帧', job.cutId, job.completedFrames, job.totalFrames);
      case 'cancelling': return t('正在取消渲染…');
      case 'cancelled': return t('已取消渲染。');
      case 'downloading': return t('正在下载并校验 MP4…');
      case 'completed': return t('{0} 的 MP4 已就绪（{1} KB）。请在离开时间线前下载。', job.cutId, Math.ceil(job.bytes / 1000));
    }
  }
  return { start, cancel, download, reset, busy, message,
    get phase() { return active?.phase || 'idle'; }, get job() { return active?.job; } };
}
