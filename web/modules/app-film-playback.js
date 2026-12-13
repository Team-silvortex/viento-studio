import { createLayerMonitor } from './film-playback-layers.js';
import { mediaUrl } from '../../engine/media-format.mjs';
import { createFilmPlayback } from '../../engine/film-playback.mjs';
import { createFilmPlaybackAudio } from './film-playback-audio.js';
import { createFilmTransport } from './film-playback-transport.js';

// A private monitor for this visit to the timeline. It never edits a clip.
// Keep the current and the next picture warm. Release decoders on navigation.
function createMonitor({ screen, plan, assets, shots, translate, warning, outgoing }) {
  const cached = new Map();
  const frameDuration = plan.rate.denominator / plan.rate.numerator;
  let active = null, previous = null, playing = false, latest = null;
  function release(item) {
    if (item.video) {
      item.node.pause();
      item.node.removeAttribute('src');
      item.node.load();
    }
  }
  function prepare(clip) {
    const asset = assets.get(clip.assetId);
    const url = asset && asset.revision === clip.assetRevision && mediaUrl('asset:' + asset.id);
    const video = Boolean(url && asset.kind === 'video');
    const node = screen.ownerDocument.createElement(!url ? 'div' : video ? 'video' : 'img');
    const item = { node, video, clip, failed: false, starting: false, manual: false };
    cached.set(clip.index, item);
    if (!url) {
      const shot = shots.get(clip.shotId);
      node.textContent = [clip.shotId, shot?.frame || shot?.action || translate('空镜占位卡')].join(' · ');
      return item;
    }
    if (clip.fit) node.style.objectFit = clip.fit;
    node.setAttribute('aria-label', asset.name || asset.id);
    node.addEventListener('error', () => {
      item.failed = true;
      if (active === item || previous === item) warning('picture');
    });
    if (video) {
      node.muted = true; node.playsInline = true; node.preload = 'auto';
      node.addEventListener('loadedmetadata', () => {
        if (cached.get(clip.index) !== item) return;
        if (item === active || item === previous) synchronize(item, true);
        else {
          try { node.currentTime = Math.min(node.duration, clip.sourceIn * frameDuration); }
          catch { item.failed = true; }
        }
      });
    } else node.alt = asset.name;
    node.src = url;
    return item;
  }
  function synchronize(item, force) {
    if (!item?.video || !item.node.readyState || item.failed) return;
    const video = item.node;
    const { transition, sourceSeconds, timeSeconds } = latest.position;
    const running = playing && (item !== previous || transition.tail === 'continue');
    const origin = item === previous ? transition.sourceFrame * frameDuration : sourceSeconds;
    const sourceTime = origin + (running ? latest.time - timeSeconds : 0);
    // Re-anchor on cuts, seeks or visible drift. A browser that disallows
    // video.play can still seek the muted source to the current clock frame.
    try {
      if (sourceTime >= video.duration) {
        video.pause();
        const end = Math.max(0, video.duration - .001);
        if (Math.abs(video.currentTime - end) > .0001) video.currentTime = end;
        warning('short'); return;
      }
      if (!running && !video.paused) video.pause();
      if (force || !running || item.manual || Math.abs(video.currentTime - sourceTime) > Math.max(.055, frameDuration * 1.5)) {
        if (Math.abs(video.currentTime - sourceTime) > .0001) video.currentTime = sourceTime;
      }
      if (running && video.paused && !item.starting && !item.manual) {
        item.starting = true;
        Promise.resolve(video.play()).catch(() => {
          if ((item === active || item === previous) && playing && video.paused) item.manual = true;
        }).finally(() => { item.starting = false; });
      }
    } catch { item.manual = true; warning('picture'); }
  }
  function update(snapshot) {
    const { position } = snapshot;
    const changed = active?.clip.index !== position.index;
    const last = playing;
    playing = snapshot.status === 'playing'; latest = snapshot;
    const previousIndex = position.transition ? position.index - 1 : null;
    const switching = (previous?.clip.index ?? null) !== previousIndex;
    if (changed || switching) {
      // Reuse the outgoing decoder even when it changes roles in a seek.
      // A direct jump into the blend also works without a preceding tick.
      for (const [key, item] of cached) {
        if (key !== position.index && key !== position.index + 1 && key !== previousIndex) {
          cached.delete(key); release(item);
        } else if (key === position.index + 1 && item.video) item.node.pause();
      }
      if (changed) {
        active = cached.get(position.index) || prepare(plan.clips[position.index]);
        screen.replaceChildren(active.node);
        if (active.failed) warning('picture');
        const next = plan.clips[position.index + 1];
        if (next && !cached.has(next.index)) prepare(next);
      }
      if (switching) {
        previous = previousIndex === null ? null : cached.get(previousIndex) || prepare(plan.clips[previousIndex]);
        if (previous) outgoing.replaceChildren(previous.node);
        else outgoing.replaceChildren();
        if (previous?.failed) warning('picture');
      }
    }
    synchronize(active, changed || last !== playing);
    if (previous) synchronize(previous, switching || last !== playing);
  }
  return { update, dispose() {
    active = previous = null; playing = false;
    for (const item of cached.values()) release(item);
    cached.clear(); screen.replaceChildren(); outgoing?.replaceChildren();
  } };
}

const warnings = {
  shortAudio: '音频片段超出录音长度，超出的部分将静音。',
  audio: '部分声音无法解码或播放，继续预览画面。',
  limit: '部分声音超出预览容量，已跳过。',
  asset: '部分音频无法载入或已变化，已跳过。',
  picture: '此素材暂时无法预览。',
  short: '预览已超出视频长度。请调整入出点。',
};
const elapsed = seconds => {
  const ms = Math.floor(seconds * 1000 + 1e-7);
  return Math.floor(ms / 60000) + ':' + String(Math.floor(ms / 1000) % 60).padStart(2, '0')
    + '.' + String(ms % 1000).padStart(3, '0');
};

export function setupFilmPlayback({ container, cut, episode, cues, directory, shots, translate, track, index, onEdit,
  muted, onMute, layerState = {} }) {
  const document = container.ownerDocument;
  const plan = createFilmPlayback(cut, cues);
  const root = document.createElement('div');
  root.className = 'film-playback';
  container.append(root);
  function node(parent, tag, id) {
    const el = document.createElement(tag);
    el.id = 'filmPlay' + id;
    if (tag === 'button') { el.type = 'button'; el.className = 'doc-btn doc-btn-ghost'; }
    parent.append(el);
    return el;
  }
  const bar = node(root, 'div', 'Bar');
  const toggle = node(bar, 'button', 'Toggle'), sound = node(bar, 'button', 'Mute');
  const seek = node(bar, 'input', 'Seek'), time = node(bar, 'output', 'Time');
  seek.type = 'range'; seek.step = '1'; seek.min = '0'; seek.max = String(plan.totalFrames - 1);
  const preview = node(root, 'section', 'Preview');
  const screen = node(preview, 'div', 'Monitor');
  const info = node(preview, 'div', 'Info');
  const shot = node(info, 'strong', 'Shot'), source = node(info, 'span', 'Source');
  const effect = plan.transitions && node(info, 'span', 'Transition');
  const soundList = node(info, 'p', 'Cues'), note = node(info, 'p', 'Warning');
  const guides = plan.layers && node(info, 'button', 'Guides');
  const edit = node(info, 'button', 'Edit');
  const messages = new Set();
  let snapshot, lastTile = null, locked = false, disposed = false, lastText = '';
  const current = () => !disposed && !container.inert && !container.hidden && document.body.contains(container) && !document.hidden;
  function warning(code) {
    if (disposed || !warnings[code]) return;
    messages.add(code);
    note.textContent = [...messages].map(key => translate(warnings[key])).join(' ');
    note.hidden = false;
  }
  note.hidden = true;
  const assets = new Map(directory.assets.map(item => [item.id, item]));
  const createPicture = (screen, plan, outgoing) => createMonitor({ screen, plan, assets, shots, translate, warning, outgoing });
  const monitor = plan.layers || plan.transitions ? createLayerMonitor({ screen, plan, episode, createPicture }) : createPicture(screen, plan);
  const audio = createFilmPlaybackAudio({ plan, directory, onWarning: warning });
  function renderGuides() {
    if (!guides) return;
    const enabled = Boolean(layerState.guides);
    guides.textContent = translate('显示图层边界');
    guides.setAttribute('aria-pressed', String(enabled));
    monitor.showGuides(enabled);
  }
  guides?.addEventListener('click', () => {
    if (!current()) return;
    layerState.guides = !layerState.guides;
    renderGuides();
  });
  function renderText() {
    renderGuides();
    const { status, muted, position: at } = snapshot;
    const playing = status === 'playing' || status === 'loading';
    toggle.textContent = translate(status === 'loading' ? '取消载入' : playing ? '暂停预览' : status === 'ended' ? '重新播放' : '播放预览');
    toggle.setAttribute('aria-pressed', String(playing));
    sound.textContent = translate(muted ? '开启声音' : '静音预览');
    sound.setAttribute('aria-pressed', String(muted));
    seek.setAttribute('aria-label', translate('时间线播放头'));
    edit.textContent = translate('返回当前片段');
    const ids = at.audio.map(item => item.audioClipId ?? item.cueId).join(' · ');
    soundList.textContent = at.audio.some(item => item.audioClipId)
      ? translate('当前音频 · {0}', ids) : ids ? translate('声音提示 · {0}', ids) : translate('当前没有声音提示');
    if (messages.size) note.textContent = [...messages].map(code => translate(warnings[code])).join(' ');
  }
  function render(value) {
    const { status, position: at } = value;
    const showing = status !== 'idle';
    const changed = !snapshot || snapshot.position.frame !== at.frame || snapshot.status !== status;
    snapshot = value;
    if (showing) monitor.update(value);
    const text = status + '/' + value.muted + '/' + at.audio.map(item => item.audioClipId || 'cue:' + item.cueId).join(',');
    if (text !== lastText) { lastText = text; renderText(); }
    if (!changed) return;
    preview.hidden = !showing;
    container.classList.toggle('cut-monitor-open', showing);
    Object.assign(bar.dataset, { state: status, frame: String(at.frame), sourceFrame: String(at.sourceFrame),
      transition: at.transition?.kind ?? '', progress: String(at.transition?.progress ?? ''),
      clipId: at.clipId, audioCount: String(at.audio.length), layerCount: String(at.layers?.length ?? 0) });
    container.style.setProperty('--film-frame-progress', String(at.frame / plan.totalFrames));
    seek.value = String(at.frame);
    const label = translate('第 {0} 帧，共 {1} 帧', at.frame, plan.totalFrames);
    seek.setAttribute('aria-valuetext', label);
    time.textContent = elapsed(status === 'ended' ? plan.durationSeconds : at.timeSeconds) + ' / ' + elapsed(plan.durationSeconds);
    time.title = label;
    shot.textContent = at.shotId + ' · ' + at.clipId;
    source.textContent = translate('源帧 {0} · 时间线第 {1} 帧', at.sourceFrame, at.frame);
    if (effect) {
      const blend = at.transition;
      effect.hidden = !blend;
      effect.textContent = blend ? translate(blend.kind === 'wipe' ? '划像' : '叠化') + ' · '
        + blend.fromClipId + ' → ' + at.clipId + ' · ' + Math.round(blend.progress * 100) + '%' : '';
    }
    const tile = track.children[at.index];
    if (tile !== lastTile) {
      if (lastTile) { lastTile.removeAttribute('aria-current'); lastTile.style.removeProperty?.('--play-position'); }
      lastTile = tile; tile.setAttribute('aria-current', 'true');
      if (showing) {
        const left = tile.offsetLeft - track.offsetLeft;
        if (left < track.scrollLeft || left + tile.offsetWidth > track.scrollLeft + track.clientWidth) {
          track.scrollLeft = Math.max(0, left - 12);
        }
      }
    }
    const clip = plan.clips[at.index];
    tile.style.setProperty('--play-position', (status === 'ended' ? 100 : 100 * (at.frame - clip.startFrame) / clip.durationFrames) + '%');
  }
  const transport = createFilmTransport({ plan, audio, initialFrame: plan.clips[index].startFrame,
    onPosition: render, current, onError: () => warning('audio') });
  if (muted) transport.toggleMute();
  toggle.addEventListener('click', () => {
    if (!current() || locked) return;
    if (transport.running()) transport.pause();
    else transport.play();
  });
  sound.addEventListener('click', () => {
    if (!current()) return;
    transport.toggleMute();
    onMute(snapshot.muted);
  });
  for (const event of ['input','change']) seek.addEventListener(event, () => {
    if (!current() || locked) return;
    transport.seek(Number(seek.value), event === 'change');
  });
  edit.addEventListener('click', () => {
    if (!current() || locked) return;
    transport.pause();
    onEdit(snapshot.position);
  });
  function hide() { if (document.hidden) transport.pause(); }
  document.addEventListener?.('visibilitychange', hide);
  return {
    getFrame() { return snapshot.position.frame; },
    followSource(frame) { transport.followSource(frame); },
    locate(frame, reveal = true) {
      if (!current() || locked) return;
      transport.pause();
      transport.seek(frame);
      if (!reveal) return;
      toggle.focus();
      toggle.scrollIntoView({ block: 'nearest' });
    },
    setLocked(value) {
      locked = value;
      if (locked) transport.pause();
      toggle.disabled = seek.disabled = edit.disabled = value;
    },
    pause() { transport.pause(); },
    refresh() {
      const previous = snapshot;
      snapshot = null;
      lastText = '';
      render(previous);
    },
    dispose() {
      disposed = true;
      document.removeEventListener?.('visibilitychange', hide);
      transport.dispose();
      monitor.dispose();
      container.style.removeProperty?.('--film-frame-progress');
      container.classList.remove('cut-monitor-open');
    },
  };
}
