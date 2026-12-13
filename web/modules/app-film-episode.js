import { renderMedia } from './app-media-render.js';
import { t } from '../i18n/index.js';
import { readFilmDirectory } from './app-doc-service.js';
import { setupFilmEpisodeForm } from './app-film-episode-form.js';
import { readFilmEpisode, inspectFilmEpisode, serializeFilmEpisode, FILM_DECISIONS } from '../../engine/film-episode.mjs';
import { setupFilmTimeline } from './app-film-timeline.js';
import { inspectFilmCut, nextFilmCut } from '../../engine/film-timeline.mjs';
import { prepareFilmHandoff, prepareFilmTimeline, currentFilmReview, filmStoryboard, addFilmReview, isReviewVideo } from '../../engine/film-handoff.mjs';

const issues = {
  id: '标识不能为空，也不能含空白字符。', duplicate: '标识重复。', version: '请填写版本。', title: '请填写单集标题。',
  size: '画面尺寸应在 1 到 16384 像素之间。', duration: '时长应为正整数毫秒，最多一天。', empty: '请至少添加一个镜头。',
  document: '请选择已保存且类型匹配的文档。', asset: '素材缺失或类型不匹配。', action: '必拍镜头缺少动作。', result: '必拍镜头缺少结果。',
  budget: '镜头预计总时长超出预算。', shot: '声音提示引用了不存在的镜头。', kind: '声音类别无效。',
  stale: '分镜或引用已经变化。请从分镜重新生成时间线。', cutShot: '片段引用的分镜已不存在。',
  range: '请检查声音起止点是否在镜头时长内。', sound: '声音提示与本集声音选项冲突。',
};
const stages = { candidate: '审片候选', approved: '导演认可', master: '指定母带', authorized: '获准发布', published: '已发布' };
const ownerMatches = (owner, next) => Boolean(next && next.token === owner.token && owner.path === next.path
  && next.content === owner.content && !next.busy && next.workspace === owner.workspace);

function download(handoff, board) {
  const data = board ? filmStoryboard(handoff) : JSON.stringify(handoff, null, 2) + '\n';
  const link = document.createElement('a'), type = board ? 'text/markdown' : 'application/json';
  link.href = URL.createObjectURL(new Blob([data], { type: type + ';charset=utf-8' }));
  const suffix = handoff.cut ? '-' + handoff.cut.id + '-timeline.json' : board ? '-storyboard.md' : '-handoff.json';
  link.download = handoff.episode.episodeId.replace(/[^a-z0-9_-]/gi, '_') + suffix;
  try { document.body.append(link); link.click(); }
  finally { link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 1000); }
}

export function setupFilmEpisodeEditor({ host, getContext, applyDraft, read = readFilmDirectory }) {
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
  const preview = node(panel, 'div', 'Preview');
  const history = node(panel, 'ol', 'History');
  const guidance = node(panel, 'p', 'Guidance');
  const fields = node(panel, 'div', 'Fields');
  const field = (id, tag, key) => {
    const label = node(fields, 'label'); node(label, 'span', '', key);
    return node(label, tag, id);
  };
  const video = field('Video', 'select', '审片视频（已登记 MP4）');
  const decision = field('Decision', 'select', '记录的阶段');
  const silent = field('Silent', 'textarea', '手机静音审片结论');
  const sound = field('Sound', 'textarea', '有声审片及实测结果');
  const url = field('Url', 'input', '发布链接（仅已发布）');
  const record = button(fields, 'Record', '添加本版回执');
  const footer = node(dialog, 'footer');
  const status = node(footer, 'p', 'Status'), list = node(footer, 'ul', 'Issues');
  status.setAttribute('role', 'status');
  const actions = node(footer, 'div');
  const check = button(actions, 'Check', '检查单集');
  const board = button(actions, 'Board', '导出分镜表');
  const manifest = button(actions, 'Manifest', '导出剪辑清单');
  const cutExport = button(actions, 'CutExport', '导出当前时间线');
  const apply = button(actions, 'Apply', '应用到原文草稿', true);
  const clear = button(panel, 'Clear', '清除未记录的审片输入');
  function resetVideo() {
    const player = preview.querySelector('video');
    if (player) { player.pause(); player.removeAttribute('src'); player.load(); }
    preview.replaceChildren();
  }
  function clearNotes() {
    resetVideo();
    video.value = silent.value = sound.value = url.value = '';
    notesDirty = false;
    decisions();
  }
  let session = null, form = null, pending = false, report = null, dirty = false, message = '', notesDirty = false;
  let timeline = null, trimPending = false, historySelected = false, cutDraft = null;
  const reviewing = () => report?.review;
  const current = s => Boolean(s && s === session && dialog.open && ownerMatches(s.owner, getContext()));
  const saved = () => Boolean(report?.handoff && session?.saved && session.owner.content === report.content);
  const option = (target, label, value) => {
    const entry = node(target, 'option'); entry.textContent = label; entry.value = value;
  };
  function decisions() {
    const previous = decision.value;
    decision.replaceChildren();
    option(decision, t(stages.candidate), 'candidate');
    if (saved() && reviewing()) {
      const last = currentFilmReview(session.episode, reviewing(), session.directory);
      const next = last && FILM_DECISIONS[FILM_DECISIONS.indexOf(last.decision) + 1];
      if (next && video.value === last.assetId) option(decision, t(stages[next]), next);
    }
    if (Array.from(decision.options).some(row => row.value === previous)) decision.value = previous;
    url.disabled = decision.value !== 'published';
  }
  function receipts() {
    history.replaceChildren();
    for (const row of [...session.episode.reviews].reverse()) {
      const entry = node(history, 'li');
      const old = !reviewing() || row !== currentFilmReview(session.episode, reviewing(), session.directory);
      const name = session.directory.assets.find(item => item.id === row.assetId && item.revision === row.assetRevision)?.name;
      entry.textContent = [row.version, t(stages[row.decision]), name || row.assetId, row.fingerprint.slice(7, 17),
        old && report ? t('历史记录') : '', row.silent, row.sound, row.url].filter(Boolean).join(' · ');
    }
    history.hidden = !history.children.length;
    guidance.textContent = t(dirty ? '单集已修改。请返回制作卡检查，保存后重新打开。' : !saved() || !reviewing() ? '请先保存单集，重开后检查通过再关联审片视频。'
      : video.options.length < 2 ? '请先通过素材管理登记审片 MP4，再重新打开制作卡。'
        : '请先看实际导出。导演认可需填写两次审片结论。记录阶段不会自动发布。');
    decisions();
  }
  function refresh() {
    const context = getContext();
    open.hidden = !context; open.disabled = !context || context.busy || dialog.open;
    for (const [el, key] of captions) el.textContent = t(key);
    if (!dialog.open) return;
    const valid = current(session), ready = valid && !pending && Boolean(form);
    controls.inert = track.inert = !ready;
    if (!ready) timeline?.pause();
    fields.inert = !ready || !saved() || !reviewing();
    check.disabled = !ready || trimPending || historySelected;
    board.hidden = manifest.hidden = !track.hidden;
    board.disabled = manifest.disabled = !ready || !saved();
    cutExport.hidden = track.hidden;
    cutExport.disabled = !ready || !saved() || !report?.timeline || trimPending || historySelected;
    apply.disabled = !ready || !report || notesDirty || trimPending || historySelected || Boolean(cutDraft && !report.timeline);
    record.disabled = !ready || !saved() || !reviewing() || !video.value;
    clear.hidden = !notesDirty;
    clear.disabled = !ready;
    heading.textContent = t(!track.hidden ? '剪辑时间线' : !panel.hidden ? '审片与交付' : '单集制作卡');
    timelineToggle.disabled = !ready || trimPending || notesDirty;
    timelineToggle.hidden = !panel.hidden;
    timelineToggle.textContent = t(track.hidden ? '剪辑时间线' : '返回制作卡');
    timelineToggle.setAttribute('aria-expanded', String(!track.hidden));
    reviewToggle.hidden = !track.hidden;
    reviewToggle.disabled = !ready;
    reviewToggle.textContent = t(panel.hidden ? '审片与交付' : '返回制作卡');
    controls.hidden = !panel.hidden || !track.hidden;
    reviewToggle.setAttribute('aria-expanded', String(!panel.hidden));
    status.textContent = t(!valid ? '编辑来源已变化，请返回原文重新打开。' : trimPending ? '请应用裁剪或还原入出点后继续。'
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
    timeline?.dispose();
    track.replaceChildren(); track.hidden = true;
    timeline = null; cutDraft = null; trimPending = false; historySelected = false;
  }
  async function toggleTimeline() {
    if (!session || pending || trimPending || notesDirty) return;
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
        onPending(value) { trimPending = value; refresh(); },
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
    if (!force && (dirty || notesDirty || trimPending) && !window.confirm(t('放弃尚未应用的单集修改？'))) return;
    resetVideo(); endTimeline(); session?.abort.abort(); session = null; form?.dispose(); form = null;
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
      const doc = directory.documents.find(row => row.type === 'episode' && row.sourcePath === owner.path);
      if (!owner.creating && (!doc || owner.version?.startsWith('sha256:') && owner.version !== doc.revision)) throw Error('stale');
      s.directory = directory; s.id = owner.creating ? null : doc.id;
      option(video, t('未选择'), '');
      for (const asset of directory.assets.filter(isReviewVideo)) option(video, asset.name + ' · ' + asset.path, asset.id);
      form = setupFilmEpisodeForm({ container: controls, episode: s.episode, directory, translate: t, onChange: changed });
      message = '检查后可应用草稿。导出和审片使用已保存的版本。';
    } catch (error) {
      if (session !== s) return;
      message = error.errorCode === 'film_episode_invalid' ? '单集格式无效，请在原文中检查字段、类型和重复键。' : '未能读取当前单集或工程已变化，请重开。';
    } finally { if (s === session) { pending = false; refresh(); } }
  }
  async function perform(action) {
    const s = session;
    if (!current(s) || pending || !form || (action !== 'check' && !report)) return;
    const approval = report;
    const inputs = () => ({ assetId: video.value, silent: silent.value, sound: sound.value,
      decision: decision.value, url: decision.value === 'published' ? url.value : '' });
    const values = inputs();
    pending = true; message = '正在核对单集和引用版本…'; refresh();
    try {
      const prior = s.episode.cuts || [];
      const working = cutDraft ? { ...s.episode, cuts: [...prior, nextFilmCut(cutDraft, prior.at(-1))] } : s.episode;
      const content = serializeFilmEpisode(s.owner.content, working);
      if (action !== 'check' && content !== approval.content) throw Error('stale');
      const verifyAssetIds = [];
      const target = action === 'board' || action === 'manifest' ? approval?.handoff : approval?.review;
      if (saved() && ['board','manifest','record','cut'].includes(action)
        || action === 'apply' && (cutDraft || s.reviewAsset)) {
        if (!target) throw Error('stale');
        verifyAssetIds.push(...target.references.filter(item => item.kind).map(item => item.id));
        if (action === 'record') verifyAssetIds.push(values.assetId);
        if (action === 'apply' && s.reviewAsset) verifyAssetIds.push(s.reviewAsset);
      }
      const fresh = await read(s.id, { signal: s.abort.signal, verifyAssetIds });
      if (!current(s)) return;
      if (fresh.revision !== s.directory.revision || fresh.worldId !== s.directory.worldId
        || (!s.owner.creating && fresh.content !== s.owner.baseline)
        || JSON.stringify(fresh.assets) !== JSON.stringify(s.directory.assets)) throw Error('stale');
      s.saved = !s.owner.creating && fresh.content === s.owner.content;
      if (action === 'check') {
        const { issues } = inspectFilmEpisode(s.episode, fresh);
        const handoff = issues.length ? null : await prepareFilmHandoff(content, fresh);
        const cut = working.cuts?.at(-1);
        if (handoff && cut) for (const issue of inspectFilmCut(cut, handoff, fresh)) {
          issues.push({ code: issue.code === 'shot' ? 'cutShot' : issue.code, path: '/cuts/' + (working.cuts.length - 1) + issue.path });
        }
        const timeline = cut && handoff && !issues.length ? await prepareFilmTimeline(handoff, cut, fresh) : null;
        if (!current(s)) return;
        report = { content, issues, handoff, timeline, review: cut ? timeline : handoff };
        message = issues.length ? '请处理以下问题。可保存未完成的草稿，交接暂不可用。'
          : saved() ? '检查通过，可导出分镜表和剪辑清单。' : '检查通过。应用到原文后请保存，再重开导出。';
        if (cutDraft && timeline) message = '时间线检查通过。应用后请保存单集，再重开导出。';
        if (!track.hidden && saved() && timeline) message = '当前剪辑已保存。每次应用新的修改都会保留上一版。';
        receipts();
      } else if (action === 'apply' && !notesDirty) {
        if (content !== s.owner.content) applyDraft(content);
        close(true);
      } else if (saved() && action === 'record') {
        const receipt = await addFilmReview(content, fresh, { ...values, fingerprint: approval.review.fingerprint });
        if (!current(s) || JSON.stringify(inputs()) !== JSON.stringify(values)) return;
        s.reviewAsset = receipt.assetId;
        s.episode.reviews.push(receipt); dirty = true; notesDirty = false; report = null;
        clearNotes(); receipts();
        message = '回执已加入草稿，请重新检查、应用并保存。';
      } else if (saved() && action === 'cut' && approval.timeline && !historySelected) {
        download(approval.timeline, false);
        message = '已导出当前保存版本的时间线。';
      } else if (saved() && ['board', 'manifest'].includes(action)) {
        download(approval.handoff, action === 'board');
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
  cancel.addEventListener('click', () => close());
  timelineToggle.addEventListener('click', toggleTimeline);
  reviewToggle.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    if (panel.hidden) preview.querySelector('video')?.pause();
    body.scrollTop = 0; receipts(); refresh();
  });
  clear.addEventListener('click', () => { clearNotes(); refresh(); });
  for (const [el, action] of [[check,'check'], [cutExport,'cut'], [apply,'apply'], [board,'board'], [manifest,'manifest'], [record,'record']]) {
    el.addEventListener('click', () => perform(action));
  }
  video.addEventListener('change', () => {
    resetVideo();
    const selected = session.directory.assets.find(item => item.id === video.value && isReviewVideo(item));
    if (selected) preview.append(renderMedia({ type: 'video', src: 'asset:' + selected.id, caption: selected.name }));
    decisions();
  });
  decision.addEventListener('change', () => { url.disabled = decision.value !== 'published'; });
  for (const input of [video, silent, sound, url, decision]) input.addEventListener(input.tagName === 'SELECT' ? 'change' : 'input', () => {
    notesDirty = Boolean(video.value || silent.value || sound.value || url.value);
    refresh();
  });
  refresh();
  return { refresh, translate() { timeline?.refresh(); form?.refresh(); if (form) receipts(); refresh(); } };
}
