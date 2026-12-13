import { configureRequestTransport } from '../web/modules/app-services.js';
import { t, onLanguageChange } from '../web/i18n/index.js';
import { createMobilePlatform } from './platform.mjs';
import { createDraftStorage } from './drafts.mjs';

const workspaceId = new URL(location.href).searchParams.get('workspace');
const invoke = (...args) => window.__TAURI__.core.invoke(...args);
const back = document.createElement('button');
back.className = 'doc-sidebar-toggle'; back.type = 'button';
back.textContent = t('作品库');
onLanguageChange(() => { back.textContent = t('作品库'); });
document.querySelector('.topbar-identity').prepend(back);
const notice = document.createElement('p'); notice.className = 'mobile-draft-notice'; notice.setAttribute('role', 'status'); notice.hidden = true;
document.body.prepend(notice);
let noticeMessage = '';
const notify = (message) => { noticeMessage = message; notice.textContent = t(message); notice.hidden = false; };
onLanguageChange(() => { if (noticeMessage) notice.textContent = t(noticeMessage); });
// Until startup and recovery finish, null can mean "no editor yet".
// Only a ready editor may clear an existing recovery copy.
let editor, drafts, phase = 'opening';
const retain = (draft) => {
  if (phase !== 'ready') return true;
  try { drafts.save(draft); return true; }
  catch { notify('无法保留恢复草稿，请尽快保存文档。'); return false; }
};
const flush = () => phase !== 'ready' || retain(editor.captureDraft());
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
window.addEventListener('pagehide', event => {
  flush();
  // A cached page can resume. Late work on a discarded page cannot save.
  if (!event.persisted) phase = 'closed';
});
back.addEventListener('click', () => {
  if (editor?.isBusy()) { notify('正在保存或更新内容，请完成后再返回作品库。'); return; }
  if (!flush()) return;
  // Browsers may still ask about leaving a dirty document. The recovery copy
  // is already durable; no fabricated click or automatic confirmation is used.
  location.href = '/';
});

try {
  drafts = createDraftStorage(localStorage, workspaceId);
  const pending = drafts.load();
  configureRequestTransport(createMobilePlatform({ invoke, workspaceId }).request);
  const { initApp } = await import('../web/modules/app-runtime.js');
  editor = await initApp({ onDraftChange: retain, features: { project: false, export: false, media: false } });
  if (phase === 'opening' && pending && !await editor.restoreDraft(pending)) {
    throw new Error(t('无法自动恢复草稿，原草稿仍保留，请返回作品库重试。'));
  }
  if (phase === 'opening') {
    phase = 'ready';
    if (pending && flush()) notify('已恢复上次的编辑内容。');
  }
} catch (error) {
  phase = 'failed';
  editor = null;
  notify(error.message || '无法打开作品库');
  // Avoid editing over an unreadable recovery record. Keep the library return
  // available; the stored draft is left untouched for a later retry.
  document.getElementById('workspaceShell')?.setAttribute('inert', '');
  // Place the only exit outside the disabled editor on recovery failure.
  notice.after(back);
}
