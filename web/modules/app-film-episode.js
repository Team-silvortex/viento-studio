import { setupFilmReview } from './app-film-review.js';
import { importFilmResult } from './app-film-delivery.js';
import { filmEditorTarget, prepareFilmEditorAction, resolveFilmEditorAction } from '../../engine/film-editor.mjs';
import { t } from '../i18n/index.js';
import { readFilmDirectory, requestFilmRender, readFilmRender, readFilmDelivery } from './app-film-service.js';
import { setupFilmEpisodeForm } from './app-film-episode-form.js';
import { readFilmEpisode, FILM_DECISIONS } from '../../engine/film-episode.mjs';
import { setupFilmTimeline } from './app-film-timeline.js';
import { createFilmRender } from './app-film-render.js';
import { filmStoryboard, isReviewVideo } from '../../engine/film-handoff.mjs';

const issues = {
  id: '标识不能为空，也不能含空白字符。', duplicate: '标识重复。', version: '请填写版本。', title: '请填写单集标题。',
  size: '画面尺寸应在 1 到 16384 像素之间。', duration: '时长应为正整数毫秒，最多一天。', empty: '请至少添加一个镜头。',
  document: '请选择已保存且类型匹配的文档。', asset: '素材缺失或类型不匹配。', action: '必拍镜头缺少动作。', result: '必拍镜头缺少结果。',
  budget: '镜头预计总时长超出预算。', shot: '声音提示引用了不存在的镜头。', kind: '声音类别无效。',
  mix: '混音与声音提示不匹配，请从分镜重新生成时间线。',
  stale: '分镜或引用已经变化。请从分镜重新生成时间线。', cutShot: '片段引用的分镜已不存在。',
  range: '请检查声音起止点是否在镜头时长内。', sound: '声音提示与本集声音选项冲突。',
};
const stages = { candidate: '审片候选', approved: '导演认可', master: '指定母带', authorized: '获准发布', published: '已发布' };
const ownerMatches = (owner, next) => Boolean(next && next.token === owner.token && owner.path === next.path
  && next.content === owner.content && !next.busy && next.workspace === owner.workspace);

function download(handoff, board) {
  const data = board ? filmStoryboard(handoff) : JSON.stringify(handoff, null, 2) + '\n';
  const type = board ? 'text/markdown' : 'application/json';
  const suffix = handoff.cut ? '-' + handoff.cut.id + '-timeline.json' : board ? '-storyboard.md' : '-handoff.json';
  downloadBlob(new Blob([data], { type: type + ';charset=utf-8' }), handoff.episode.episodeId.replace(/[^a-z0-9_-]/gi, '_') + suffix);
}

function downloadBlob(blob, fileName) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  try { document.body.append(link); link.click(); }
  finally { link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 1000); }
}

export function setupFilmEpisodeEditor({ host, getContext, applyDraft, read = readFilmDirectory, setRenderBusy = () => {} }) {
  const captions = [];
  const node = (parent, tag, id, key) => {
    const value = document.createElement(tag);
    if (id) value.id = 'filmEpisode' + id;
    if (key) captions.push([value, key]);
    parent.append(value);
    return value;
  };
  function button(parent, id, key, primary = false) {
    const el = node(parent, 'button', id, key);
    el.className = 'doc-btn ' + (primary ? 'doc-btn-success' : 'doc-btn-ghost');
    el.type = 'button';
    return el;
  }
  const open = button(host, 'Btn', '单集制作卡');
  const dialog = node(document.body, 'dialog', 'Dialog');
  dialog.className = 'film-episode-dialog';
  dialog.setAttribute('aria-labelledby', 'filmEpisodeHeading');
  dialog.dataset.vientoCloseGuard = 'true';
  const header = node(dialog, 'header');
  const heading = node(header, 'h2', 'Heading', '单集制作卡');
  const tools = node(header, 'div');
  const timelineToggle = button(tools, 'TimelineToggle', '剪辑时间线');
  const reviewToggle = button(tools, 'ReviewToggle', '审片与交付');
  const cancel = button(tools, 'Cancel', '返回编辑器');
  const body = node(dialog, 'div', 'Body'), controls = node(body, 'div', 'Form');
  const track = node(body, 'section', 'Timeline');
  track.hidden = true;
  const panel = node(body, 'section', 'Review');
  const reviewTools = node(panel, 'div', 'ReviewTools');
  const reviewNext = button(reviewTools, 'ReviewNext');
  const delivery = button(reviewTools, 'Delivery', '下载交付包', true);
  const guidance = node(panel, 'p', 'Guidance');
  const selection = node(panel, 'div', 'ReviewSelection');
  const field = (id, tag, key, parent = fields) => {
    const label = node(parent, 'label'); node(label, 'span', '', key);
    return node(label, tag, id);
  };
  const video = field('Video', 'select', '审片视频（已登记 MP4）', selection);
  const decision = field('Decision', 'select', '记录的阶段', selection);
  const comparison = setupFilmReview({ panel, node, button, option, stages, read });
  const fields = node(panel, 'div', 'Fields');
  const silent = field('Silent', 'textarea', '手机静音审片结论');
  const sound = field('Sound', 'textarea', '有声审片及实测结果');
  const url = field('Url', 'input', '发布链接（仅已发布）');
  const record = button(fields, 'Record', '添加本版回执');
  const clear = button(panel, 'Clear', '清除未记录的审片输入');
  const history = node(panel, 'ol', 'History');
  const footer = node(dialog, 'footer');
  const line = node(footer, 'section', 'Summary');
  const status = node(line, 'p', 'Status'), list = node(footer, 'ul', 'Issues');
  const jobLabel = node(line, 'small', 'RenderLabel');
  node(jobLabel, 'span', '', '渲染任务 ID');
  const jobId = node(jobLabel, 'code', 'RenderId');
  status.setAttribute('role', 'status');
  const progress = node(footer, 'progress', 'RenderProgress');
  progress.setAttribute('aria-labelledby', status.id);
  const actions = node(footer, 'div');
  const check = button(actions, 'Check', '检查单集');
  const board = button(actions, 'Board', '导出分镜表');
  const manifest = button(actions, 'Manifest', '导出剪辑清单');
  const cutExport = button(actions, 'CutExport', '导出当前时间线');
  const render = button(actions, 'Render', '渲染 MP4');
  const stop = button(actions, 'RenderCancel', '取消渲染');
  const saveMovie = button(actions, 'RenderDownload', '下载 MP4', true);
  const bringBack = button(actions, 'RenderImport', '回导至审片', true);
  const clearMovie = button(actions, 'RenderClear', '清除临时视频');
  const apply = button(actions, 'Apply', '应用到原文草稿', true);
  let transferring = '';
  function clearNotes() {
    comparison.reset();
    video.value = silent.value = sound.value = url.value = '';
    notesDirty = false;
    decisions();
  }
  let session = null, form = null, pending = false, report = null, dirty = false, message = '', notesDirty = false;
  let timeline = null, timelinePending = false, historySelected = false, cutDraft = null;
  const reviewing = () => report?.review;
  const current = s => Boolean(s && s === session && dialog.open && ownerMatches(s.owner, getContext()));
  const saved = () => Boolean(report?.handoff && report.saved && session.owner.content === report.content);
  function renderInput() {
    if (track.hidden || !current(session) || !getContext().filmRenderAvailable || pending || timelinePending
      || historySelected || dirty || cutDraft || !saved() || !report.timeline) return null;
    return { ...report.target, cutId: report.timeline.cut.id, fingerprint: report.timeline.fingerprint };
  }
  let renderBusy = false;
  const movie = createFilmRender({
    save: downloadBlob, request: requestFilmRender, read: readFilmRender,
    changed() {
      if (renderBusy !== movie.busy()) {
        renderBusy = movie.busy();
        dialog.setAttribute('aria-busy', String(renderBusy));
        setRenderBusy(renderBusy);
      }
      refresh();
    },
  });
  function option(target, label, value) {
    const entry = node(target, 'option'); entry.textContent = label; entry.value = value;
  }
  function decisions() {
    const previous = decision.value;
    decision.replaceChildren();
    option(decision, t(stages.candidate), 'candidate');
    const last = currentReceipt(), next = nextDecision();
    if (next && video.value === last.assetId) option(decision, t(stages[next]), next);
    if (Array.from(decision.options).some(row => row.value === previous)) decision.value = previous;
    url.disabled = decision.value !== 'published';
  }
  function currentReceipt() {
    return saved() && report.history.at(-1)?.current ? session.episode.reviews.at(-1) : null;
  }
  function nextDecision() {
    const last = currentReceipt();
    return last && FILM_DECISIONS[FILM_DECISIONS.indexOf(last.decision) + 1];
  }
  function selectVideo(id, stage = 'candidate') {
    video.value = id;
    decisions();
    decision.value = stage;
    url.disabled = stage !== 'published';
    notesDirty = Boolean(video.value || silent.value || sound.value || url.value);
    receipts();
    refresh();
  }
  function loadOptions(s, directory) {
    s.directory = directory;
    video.replaceChildren();
    option(video, t('未选择'), '');
    for (const asset of directory.assets.filter(isReviewVideo)) option(video, asset.name + ' · ' + asset.path, asset.id);
    form?.dispose();
    form = setupFilmEpisodeForm({ container: controls, episode: s.episode, directory, translate: t, onChange: changed });
  }
  function receipts() {
    history.replaceChildren();
    const items = session.episode.reviews, current = currentReceipt();
    for (let i = items.length - 1; i >= 0; i--) {
      const row = items[i], info = session.history?.[i];
      const entry = node(history, 'li');
      entry.dataset.index = String(i);
      entry.dataset.cutId = info?.cutId || '';
      const old = row !== current;
      const name = session.directory.assets.find(item => item.id === row.assetId && item.revision === row.assetRevision)?.name;
      entry.textContent = ['#' + (i + 1), row.version, info?.cutId, t(stages[row.decision]), name || t('素材不可用'), row.fingerprint.slice(7, 17),
        old && report ? t('历史记录') : '', row.silent, row.sound, row.url].filter(Boolean).join(' · ');
    }
    history.hidden = !history.children.length;
    guidance.textContent = t(dirty ? '单集已修改。请返回制作卡检查，保存后重新打开。' : !saved() || !reviewing() ? '请先保存单集，重开后检查通过再关联审片视频。'
      : video.options.length < 2 ? '请先通过素材管理登记审片 MP4，再重新打开制作卡。'
        : report.delivery ? '母带已确认。交付包包含视频、剪辑清单、审片回执和校验文件。不会自动发布。'
          : '请先看实际导出。导演认可需填写两次审片结论。记录阶段不会自动发布。');
    decisions();
    if (!panel.hidden && !dirty && report?.saved) {
      comparison.sync(session, session.directory.assets.find(asset => asset.id === video.value), session.history);
    } else comparison.reset();
  }
  function transfer(value) {
    transferring = value;
    pending = Boolean(value);
    dialog.setAttribute('aria-busy', String(pending));
    setRenderBusy(pending);
    refresh();
  }
  async function returnMovie() {
    const s = session, input = renderInput(), job = movie.job;
    if (!input || movie.phase !== 'completed' || s.importedJob === job.jobId) return;
    s.importedJob = job.jobId;
    message = '正在将成片登记为审片素材…';
    transfer('import');
    try {
      const result = await importFilmResult({ input, job, read, request:requestFilmRender, signal:s.abort.signal,
        references:report.timeline.references, content:s.owner.content, sourcePath:s.owner.path });
      if (!current(s) || job !== movie.job) return;
      endTimeline();
      s.importedJob = '';
      loadOptions(s, result.directory);
      report = result.report;
      s.history = report.history;
      panel.hidden = false;
      message = result.reused ? '已选中相同的已登记视频。请审片并添加回执。' : '已登记并选中成片。请审片并添加回执。';
      selectVideo(result.assetId);
      body.scrollTop = 0;
    } catch (error) {
      if (s !== session) return;
      const code = error.code || error.errorCode;
      message = code === 'film_render_conflict' ? '成片或来源已变化。请核对素材并重新打开制作卡。'
        : code === 'film_render_missing' ? '临时视频已过期。请重新渲染。'
          : '未能确认回导结果。请先在素材管理中核对，避免重复操作。';
    } finally { if (s === session) transfer(''); }
  }
  async function deliver() {
    const s = session, plan = report?.delivery;
    if (!plan || !current(s) || pending || notesDirty || !saved() || panel.hidden || !getContext().filmDeliveryAvailable) return;
    const { episodeId, cutId, fingerprint, assetId, assetRevision } = plan;
    message = '正在核对母带和审片回执…';
    transfer('delivery');
    try {
      const blob = await readFilmDelivery({ ...report.target, fingerprint, assetId, assetRevision }, s.abort.signal);
      if (!current(s) || plan !== report?.delivery || notesDirty) return;
      downloadBlob(blob, episodeId.replace(/[^a-z0-9_-]/gi, '_') + '-' + (cutId || 'storyboard') + '-delivery.zip');
      message = '交付包校验通过，已开始下载。';
    } catch (error) {
      if (s !== session) return;
      const code = error.code || error.errorCode;
      if (['film_delivery_conflict','film_delivery_ineligible'].includes(code)) {
        report = null; receipts();
        message = '母带或来源已变化。请重新打开制作卡，核对审片记录。';
      } else {
        message = code === 'film_delivery_limit' ? '交付包超出大小限制。' : '未能下载或校验交付包，请重试。';
      }
    } finally { if (s === session) transfer(''); }
  }
  function refresh() {
    const context = getContext();
    open.hidden = !context; open.disabled = !context || context.busy || dialog.open;
    for (const [el, key] of captions) el.textContent = t(key);
    if (!dialog.open) return;
    const valid = current(session), ready = valid && !pending && !renderBusy && Boolean(form);
    const canRender = Boolean(renderInput()), phase = movie.phase;
    const completed = canRender && (phase === 'completed' || phase === 'downloading');
    jobLabel.hidden = !canRender || !movie.job;
    if (jobId.textContent !== movie.job?.jobId) jobId.textContent = movie.job?.jobId || '';
    render.hidden = track.hidden || !context?.filmRenderAvailable || completed || renderBusy;
    render.disabled = render.hidden || !canRender;
    stop.hidden = !renderBusy || completed;
    stop.disabled = phase !== 'running';
    saveMovie.hidden = clearMovie.hidden = !completed;
    bringBack.hidden = !completed;
    bringBack.disabled = !completed || renderBusy || session?.importedJob === movie.job?.jobId;
    const next = nextDecision();
    reviewNext.hidden = !next;
    reviewNext.disabled = !ready || notesDirty || !next;
    if (next) reviewNext.textContent = t('继续审片 · {0}', t(stages[next]));
    delivery.hidden = !context?.filmDeliveryAvailable;
    delivery.disabled = !ready || !report?.delivery || notesDirty || !saved();
    cancel.disabled = Boolean(transferring);
    saveMovie.disabled = clearMovie.disabled = !completed || renderBusy;
    progress.hidden = phase !== 'running' && phase !== 'cancelling';
    if (!progress.hidden) {
      progress.max = movie.job.totalFrames;
      progress.value = movie.job.completedFrames;
    }
    controls.inert = track.inert = !ready;
    if (!ready) { timeline?.pause(); comparison.pause(); }
    panel.inert = !ready;
    selection.inert = fields.inert = !ready || !saved() || !reviewing();
    check.disabled = !ready || timelinePending || historySelected;
    board.hidden = manifest.hidden = !track.hidden;
    board.disabled = manifest.disabled = !ready || !saved();
    cutExport.hidden = track.hidden;
    cutExport.disabled = !ready || !saved() || !report?.timeline || timelinePending || historySelected;
    apply.disabled = !ready || !report || notesDirty || timelinePending || historySelected || Boolean(cutDraft && !report.timeline);
    // Never carry notes typed for one movie over to a different review.
    video.disabled = Boolean(video.value && (silent.value || sound.value || url.value));
    record.disabled = !ready || !saved() || !reviewing() || !video.value;
    clear.hidden = !notesDirty;
    clear.disabled = !ready;
    heading.textContent = t(!track.hidden ? '剪辑时间线' : !panel.hidden ? '审片与交付' : '单集制作卡');
    timelineToggle.disabled = !ready || timelinePending || notesDirty;
    timelineToggle.hidden = !panel.hidden;
    timelineToggle.textContent = t(track.hidden ? '剪辑时间线' : '返回制作卡');
    timelineToggle.setAttribute('aria-expanded', String(!track.hidden));
    reviewToggle.hidden = !track.hidden;
    reviewToggle.disabled = !ready;
    reviewToggle.textContent = t(panel.hidden ? '审片与交付' : '返回制作卡');
    controls.hidden = !panel.hidden || !track.hidden;
    reviewToggle.setAttribute('aria-expanded', String(!panel.hidden));
    status.textContent = (canRender && !session.importedJob && movie.message()) || t(!valid ? '编辑来源已变化，请返回原文重新打开。' : timelinePending === 'mix' ? '请应用或取消混音修改后继续。'
      : timelinePending === 'motion' ? '请应用或取消动效修改后继续。'
      : timelinePending === 'layer' ? '请应用或取消图层修改后继续。'
      : timelinePending === 'audio' ? '请应用或取消音频片段修改后继续。'
      : timelinePending ? '请应用裁剪或还原入出点后继续。'
      : historySelected ? '浏览已保存的版本。选择当前版本可继续编辑。' : notesDirty && !saved() ? '请先记录或清除本次审片输入。' : message);
    list.replaceChildren();
    for (const { code, path } of report?.issues || []) {
      const entry = node(list, 'li');
      entry.textContent = path + ' · ' + t(issues[code]);
    }
    list.hidden = !list.children.length;
  }
  function changed() {
    if (pending || !session) return;
    dirty = true; report = null;
    message = '制作卡已修改，请检查后应用到原文草稿。';
    if (!panel.hidden) receipts();
    refresh();
  }
  function endTimeline() {
    movie.reset();
    timeline?.dispose();
    track.replaceChildren(); track.hidden = true;
    timeline = null; cutDraft = null; timelinePending = false; historySelected = false;
  }
  async function toggleTimeline() {
    if (!session || pending || renderBusy || timelinePending || notesDirty) return;
    const s = session;
    if (!track.hidden) {
      if (cutDraft && !window.confirm(t('放弃尚未应用的时间线修改？'))) return;
      endTimeline();
      report = s.savedReport; dirty = false; message = s.savedMessage;
    } else {
      if (s.owner.creating || s.owner.content !== s.owner.baseline || dirty) {
        message = '请应用并保存单集，再重开制作卡剪辑。'; refresh(); return;
      }
      if (!saved()) await perform('check');
      if (s !== session || !current(s) || !saved() || !track.hidden) return;
      s.savedReport = report; s.savedMessage = message;
      track.hidden = false;
      timeline = setupFilmTimeline({ container: track, episode: s.episode, directory: s.directory,
        handoff: report.handoff, translate: t,
        onPending(value, kind) { timelinePending = value && kind; refresh(); },
        onHistory(value) { historySelected = value; refresh(); },
        onChange(value) {
          if (session !== s || pending || track.hidden) return;
          cutDraft = value;
          dirty = Boolean(value);
          report = value ? null : s.savedReport;
          message = value ? '时间线已修改，请检查后应用到原文草稿。' : s.savedMessage;
          refresh();
        } });
      if (report?.timeline) message = '当前剪辑已保存。每次应用新的修改都会保留上一版。';
      else if (!report?.issues.length) message = '选择帧率，从已保存的分镜生成时间线。';
    }
    body.scrollTop = 0; refresh();
  }
  function close(force = false) {
    if (!force && transferring) return;
    if (!force && renderBusy && !window.confirm(t('离开时间线将中止当前操作并清除临时视频。继续吗？'))) return;
    if (!force && (dirty || notesDirty || timelinePending) && !window.confirm(t('放弃尚未应用的单集修改？'))) return;
    if (transferring) { transferring = ''; setRenderBusy(false); }
    comparison.reset(); endTimeline(); session?.abort.abort(); session = null; form?.dispose(); form = null;
    pending = false; dirty = false; notesDirty = false; report = null;
    dialog.close(); refresh(); open.focus();
  }
  async function begin() {
    const owner = getContext();
    if (!owner || owner.busy || dialog.open) return;
    const s = { owner, abort: new AbortController() }; session = s;
    pending = true; panel.hidden = true; video.replaceChildren(); decision.replaceChildren();
    silent.value = sound.value = url.value = ''; message = '正在读取已保存的场次和素材…';
    dialog.showModal(); body.scrollTop = 0; refresh();
    try {
      s.episode = readFilmEpisode(owner.content);
      const directory = await read(null, { signal: s.abort.signal });
      if (!current(s)) return;
      s.id = filmEditorTarget(owner, directory).episodeObjectId;
      loadOptions(s, directory);
      message = '检查后可应用草稿。导出和审片使用已保存的版本。';
    } catch (error) {
      if (session !== s) return;
      message = error.errorCode === 'film_episode_invalid' ? '单集格式无效，请在原文中检查字段、类型和重复键。' : '未能读取当前单集或工程已变化，请重开。';
    } finally { if (s === session) { pending = false; refresh(); } }
  }
  async function perform(action) {
    const s = session;
    if (!current(s) || pending || renderBusy || timelinePending || historySelected || !form || (action !== 'check' && !report)) return;
    const inputs = () => ({ assetId: video.value, silent: silent.value, sound: sound.value,
      decision: decision.value, url: decision.value === 'published' ? url.value : '' });
    const values = inputs();
    pending = true; message = '正在核对单集和引用版本…'; refresh();
    try {
      const plan = prepareFilmEditorAction(action, { source:s.owner, episode:s.episode, directory:s.directory,
        cutDraft, reviewAsset:s.reviewAsset, report, values });
      const fresh = await read(plan.target.episodeObjectId, { signal:s.abort.signal, verifyAssetIds:plan.verifyAssetIds });
      if (!current(s)) return;
      const result = await resolveFilmEditorAction(plan, fresh);
      if (!current(s)) return;
      if (action === 'check') {
        report = result.report;
        s.history = report.history;
        message = report.issues.length ? '请处理以下问题。可保存未完成的草稿，交接暂不可用。'
          : saved() ? '检查通过，可导出分镜表和剪辑清单。' : '检查通过。应用到原文后请保存，再重开导出。';
        if (cutDraft && report.timeline) message = '时间线检查通过。应用后请保存单集，再重开导出。';
        if (!track.hidden && saved() && report.timeline) message = '当前剪辑已保存。每次应用新的修改都会保留上一版。';
        receipts();
      } else if (action === 'apply' && !notesDirty) {
        if (result.content !== s.owner.content) applyDraft(result.content);
        close(true);
      } else if (saved() && action === 'record') {
        const { receipt } = result;
        if (JSON.stringify(inputs()) !== JSON.stringify(values)) return;
        s.reviewAsset = receipt.assetId;
        s.episode.reviews.push(receipt); dirty = true; notesDirty = false; report = null;
        clearNotes(); receipts();
        message = '回执已加入草稿，请重新检查、应用并保存。';
      } else if (saved() && action === 'cut' && !historySelected) {
        download(result.handoff, false);
        message = '已导出当前保存版本的时间线。';
      } else if (saved() && ['board', 'manifest'].includes(action)) {
        download(result.handoff, action === 'board');
        message = '已导出当前保存版本的交接文件。';
      }
    } catch (error) {
      if (!current(s)) return;
      if (action === 'record' && ['sequence', 'notes', 'url', 'video'].includes(error.reason)) {
        message = '请核对审片阶段、视频、两次结论及发布链接。';
      } else {
        report = null;
        message = error.errorCode === 'film_episode_conflict' ? '素材内容或引用已变化。请核对素材并重新检查。'
          : error.reason === 'limit' && cutDraft ? '时间线已达数量或时长上限。'
          : error.errorCode === 'film_episode_invalid' ? '请检查单集字段、整数时长、文本长度和数量限制。' : '未能核对保存版本，请保留草稿并检查工程变化。';
      }
    } finally { if (s === session) { pending = false; refresh(); } }
  }
  open.addEventListener('click', begin);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close', () => { if (!dialog.open && session) close(true); });
  render.addEventListener('click', () => movie.start(renderInput()));
  stop.addEventListener('click', movie.cancel);
  saveMovie.addEventListener('click', () => movie.download(renderInput()));
  clearMovie.addEventListener('click', () => { if (session) session.importedJob = ''; movie.reset(); });
  bringBack.addEventListener('click', returnMovie);
  delivery.addEventListener('click', deliver);
  reviewNext.addEventListener('click', () => {
    const last = currentReceipt(), next = nextDecision();
    if (last && next && !notesDirty) selectVideo(last.assetId, next);
  });
  cancel.addEventListener('click', () => close());
  timelineToggle.addEventListener('click', toggleTimeline);
  reviewToggle.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    if (panel.hidden) comparison.reset();
    body.scrollTop = 0; receipts(); refresh();
  });
  clear.addEventListener('click', () => { clearNotes(); receipts(); refresh(); });
  for (const [el, action] of [[check,'check'], [cutExport,'cut'], [apply,'apply'], [board,'board'], [manifest,'manifest'], [record,'record']]) {
    el.addEventListener('click', () => perform(action));
  }
  video.addEventListener('change', () => selectVideo(video.value));
  decision.addEventListener('change', () => { url.disabled = decision.value !== 'published'; });
  for (const input of [silent, sound, url, decision]) input.addEventListener(input.tagName === 'SELECT' ? 'change' : 'input', () => {
    notesDirty = Boolean(video.value || silent.value || sound.value || url.value);
    refresh();
  });
  refresh();
  return { refresh, translate() { timeline?.refresh(); form?.refresh(); if (form) receipts(); refresh(); } };
}
