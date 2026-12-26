import { setupProjectTemplatePicker } from '../../desktop/ui/project-template-picker.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { formatMessage } from '../../web/i18n/messages.js';
import { supportedLanguages, isSupportedLanguage } from '../../web/i18n/languages.js';
import { deferred } from './editor-harness.mjs';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { PROJECT_TEMPLATE_CATALOG } from '../lib/project-layout.mjs';

const stripImports = (source) => source.replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '');
async function libraryHarness(active = true, handlers = {}, capabilities = {}) {
  const h = await dialogHarness('../i18n/settings', { formatMessage, supportedLanguages, isSupportedLanguage });
  const html = await fs.readFile(new URL('../../desktop/ui/index.html', import.meta.url), 'utf8');
  h.document.body.innerHTML = html.match(/<body\b[^>]*>([\s\S]*?)<script/)[1];
  const catalogue = await fs.readFile(new URL('../../web/i18n/index.js', import.meta.url), 'utf8');
  vm.runInContext(stripImports(catalogue).replaceAll('export ', ''), h.runtime);
  const recent = ['current', 'other'].map((name) => ({ name, path: `/projects/${name}`, lastOpened: 0 }));
  let state = { version: 'test', recent, active: active ? recent[0] : null, projectTemplates: PROJECT_TEMPLATE_CATALOG, ...capabilities };
  const calls = [], events = new Map();
  h.runtime.window.__TAURI__ = {
    core: { invoke: async (name, args) => {
      calls.push({ name, args });
      if (name === 'library_state') return state;
      if (name === 'get_language') return 'zh-CN';
      if (handlers[name]) return handlers[name](args);
      throw new Error(`Unexpected native call: ${name}`);
    } },
    event: { listen: async (name, handler) => { events.set(name, handler); return () => events.delete(name); } },
  };
  h.runtime.setupProjectTemplatePicker = setupProjectTemplatePicker;
  const source = await fs.readFile(new URL('../../desktop/ui/app.js', import.meta.url), 'utf8');
  await vm.runInContext(`(async () => { ${stripImports(source)} })()`, h.runtime);
  return { ...h, calls, events,
    rows: () => h.element('workspaces').querySelectorAll('.workspace-actions').map((row) => row.querySelectorAll('button')),
    setActive: async (active) => { state = { ...state, active: active ? recent[0] : null }; await events.get('library-changed')(); },
  };
}

test('opening a source folder is independent of engine availability and the World registry', async () => {
  const hidden = await libraryHarness(false, {}, { godotPreview: true });
  assert.equal(hidden.element('sourceBtn').hidden, true);
  const selecting = deferred();
  const h = await libraryHarness(false, { launch_source_folder: () => selecting.promise }, { sourceFolder: true });
  assert.equal(h.element('sourceBtn').hidden, false);
  assert.equal(h.element('godotBtn').hidden, true);
  h.element('sourceBtn').click();
  assert.equal(h.element('openBtn').disabled, true);
  assert.equal(h.element('sourceBtn').disabled, true);
  selecting.resolve(false);
  await flushDialogs();
  assert.equal(h.calls.filter(call => call.name === 'launch_source_folder').length, 1);
  assert.equal(h.element('sourceBtn').disabled, false);
  const folder = await libraryHarness(false, {}, { sourceFolder: true, active: { source: true, name: 'Paper' } });
  assert.equal(folder.element('sourceBtn').disabled, true);
  assert.equal(folder.element('workspaceHint').hidden, false);
  assert.equal(folder.element('godotHint').hidden, true);
  assert.equal(folder.element('resumeBtn').textContent, '继续编辑');
  assert.match(folder.element('activeName').textContent, /Paper/);
  assert.ok(folder.rows().every(row => row[2].disabled));
  folder.events.get('language-changed')({ payload: 'en' });
  assert.equal(folder.element('sourceBtn').textContent, 'Open source folder');
  folder.events.get('language-changed')({ payload: 'ja' });
  assert.equal(folder.element('sourceBtn').textContent, 'ソースフォルダーを開く');
});

test('native Godot previews share the one-editor guard and never become a recent World', async () => {
  const hidden = await libraryHarness(false);
  assert.equal(hidden.element('godotBtn').hidden, true);
  const selecting = deferred();
  const h = await libraryHarness(false, { launch_godot: () => selecting.promise }, { godotPreview: true });
  assert.equal(h.element('godotBtn').hidden, false);
  h.element('godotBtn').click();
  assert.equal(h.element('openBtn').disabled, true);
  assert.equal(h.element('godotBtn').disabled, true);
  selecting.resolve(false);
  await flushDialogs();
  assert.equal(h.calls.filter(call => call.name === 'launch_godot').length, 1);
  assert.equal(h.element('godotBtn').disabled, false);
  const preview = await libraryHarness(false, {}, { godotPreview: true, active: { godot: true, name: 'Station' } });
  assert.equal(preview.element('godotHint').hidden, false);
  assert.equal(preview.element('workspaceHint').hidden, true);
  assert.equal(preview.element('resumeBtn').textContent, '返回预览');
  assert.equal(preview.element('closeEditorBtn').textContent, '关闭预览');
  preview.events.get('language-changed')({ payload: 'en' });
  assert.equal(preview.element('resumeBtn').textContent, 'Back to preview');
  assert.match(preview.element('activeName').textContent, /Station/);
  assert.ok(preview.rows().every(row => row[2].disabled));
  assert.equal(preview.element('godotBtn').disabled, true);
  assert.equal(preview.element('closeEditorBtn').disabled, false);
  await preview.setActive(false);
  assert.equal(preview.element('godotBtn').disabled, false);
});

test('an active editor blocks new/open/import and other projects across backup completion and language changes', async () => {
  const backup = deferred();
  const h = await libraryHarness(true, { backup_workspace: () => backup.promise, resume_editor: () => {} });
  const assertGuard = () => {
    for (const id of ['createBtn', 'openBtn', 'importBtn']) assert.equal(h.element(id).disabled, true, id);
    assert.equal(h.rows()[1][2].disabled, true, 'other project stays blocked');
    assert.equal(h.rows()[0][2].disabled, false, 'current editor can resume');
    assert.equal(h.rows()[0][1].disabled, false, 'saved files can be backed up');
    assert.equal(h.element('closeEditorBtn').disabled, false);
  };
  assertGuard();
  for (const id of ['createBtn', 'openBtn', 'importBtn']) h.element(id).click();
  h.rows()[1][2].click();
  assert.equal(h.element('createDialog').open, false);
  assert.ok(h.calls.every(({ name }) => ['library_state', 'get_language'].includes(name)));
  h.rows()[0][1].click();
  assert.equal(h.element('resumeBtn').disabled, true);
  h.events.get('language-changed')({ payload: 'en' });
  await h.events.get('library-changed')();
  assert.ok(h.rows().flat().every((button) => button.disabled), 'refreshes during backup retain the busy guard');
  backup.resolve('/backups/project.zip'); await flushDialogs();
  assert.match(h.element('status').textContent, /Backup saved to/);
  assertGuard();
  h.rows()[0][2].click(); await flushDialogs();
  assert.equal(h.calls.filter(({ name }) => name === 'resume_editor').length, 1);
  assertGuard();
  await h.setActive(false);
  for (const id of ['createBtn', 'openBtn', 'importBtn']) assert.equal(h.element(id).disabled, false, id);
  assert.ok(h.rows().flat().every((button) => !button.disabled));
  h.element('createBtn').click();
  assert.equal(h.element('createDialog').open, true);
});

test('a cancelled picker or failed backup permits retry while preserving the current session guard', async () => {
  const choose = deferred();
  let attempts = 0;
  const h = await libraryHarness(false, {
    choose_workspace: () => choose.promise,
    backup_workspace: () => { if (!attempts++) throw new Error('disk unavailable'); return null; },
  });
  h.element('openBtn').click();
  await h.events.get('library-changed')();
  assert.ok(h.rows().flat().every((button) => button.disabled));
  choose.resolve(null); await flushDialogs();
  assert.equal(h.element('status').textContent, '已取消');
  assert.equal(h.element('openBtn').disabled, false);
  assert.equal(h.calls.some(({ name }) => name === 'launch_workspace'), false);
  await h.setActive(true);
  h.rows()[0][1].click(); await flushDialogs();
  assert.equal(h.element('status').textContent, 'disk unavailable');
  assert.equal(h.element('status').classList.contains('error'), true);
  assert.equal(h.element('createBtn').disabled, true);
  assert.equal(h.rows()[0][1].disabled, false);
  h.rows()[0][1].click(); await flushDialogs();
  assert.equal(attempts, 2);
  assert.equal(h.element('status').textContent, '已取消导出');
  assert.equal(h.element('status').classList.contains('error'), false);
  assert.equal(h.element('importBtn').disabled, true);
});

test('library refreshes cannot unlock settings while a language write is pending', async () => {
  const save = deferred();
  const h = await libraryHarness(true, { set_language: () => save.promise });
  h.element('settingsBtn').click();
  const select = h.element('languageSelect'); select.value = 'en'; select.dispatch('change');
  const done = h.element('settingsDialog').querySelector('button');
  assert.equal(done.disabled, true);
  await h.events.get('library-changed')();
  h.events.get('language-changed')({ payload: 'en' });
  assert.equal(done.disabled, true);
  assert.equal(select.disabled, true);
  assert.equal(h.element('settingsDialog').dispatch('cancel').defaultPrevented, true);
  save.resolve(); await flushDialogs();
  assert.equal(done.disabled, false);
  assert.equal(select.disabled, false);
  assert.equal(h.document.documentElement.lang, 'en');
  assert.equal(h.element('openBtn').disabled, true);
});

test('library translates suggested names and actions but preserves names already entered', async () => {
  const h = await libraryHarness(false);
  h.element('createBtn').click();
  assert.equal(h.element('workspaceName').value, '我的作品库');
  h.events.get('language-changed')({ payload: 'ja' });
  assert.equal(h.element('workspaceName').value, 'マイライブラリ');
  assert.equal(h.element('createBtn').textContent, 'ライブラリを作成');
  assert.equal(h.rows()[0][1].textContent, 'バックアップを書き出す');
  assert.equal(h.document.title, 'Viento Studio test · ライブラリ');
  assert.equal(h.element('createDialog').open, true);
  h.element('workspaceName').value = '設定 / My world / 原文';
  h.element('workspaceName').dispatch('input');
  h.events.get('language-changed')({ payload: 'en' });
  h.events.get('language-changed')({ payload: 'zh-CN' });
  assert.equal(h.element('workspaceName').value, '設定 / My world / 原文');
  assert.equal(h.calls.some(({ name }) => name === 'new_workspace'), false);
});

test('the chosen project template survives translations and picker cancellation and is passed to the native host', async () => {
  const picker = deferred();
  const h = await libraryHarness(false, { new_workspace: () => picker.promise });
  h.element('createBtn').click();
  const select = h.element('projectTemplate');
  assert.equal(select.value, 'org.viento.blank');
  assert.deepEqual(select.children.map(option => option.textContent), ['空白工程', '游戏', '文学', '戏剧', '影视', '软件设计']);
  select.value = 'org.viento.software-design'; select.dispatch('change');
  assert.match(h.element('templateDescription').textContent, /组件、接口/);
  h.events.get('language-changed')({ payload: 'en' });
  assert.equal(select.value, 'org.viento.software-design');
  assert.equal(select.children.at(-1).textContent, 'Software design');
  assert.match(h.element('templateDescription').textContent, /Component, interface/);
  h.element('cancelCreateBtn').click();
  assert.equal(h.calls.some(({ name }) => name === 'new_workspace'), false);
  h.element('createBtn').click();
  h.element('workspaceName').value = 'Independent project';
  h.element('createForm').dispatch('submit');
  assert.equal(select.disabled, true);
  assert.equal(h.element('workspaceName').disabled, true);
  assert.deepEqual(JSON.parse(JSON.stringify(h.calls.at(-1))), { name: 'new_workspace', args: {
    name: 'Independent project', templateId: 'org.viento.software-design',
  } });
  picker.resolve(null); await flushDialogs();
  h.element('createBtn').click();
  assert.equal(select.value, 'org.viento.software-design');
  assert.equal(select.disabled, false);
  assert.equal(h.calls.some(({ name }) => name === 'launch_workspace'), false);
});

test('a Film preset survives language changes and a cancelled folder picker but does not leak into another starter', async () => {
  const picker = deferred();
  const h = await libraryHarness(false, { new_workspace: () => picker.promise });
  const base = h.element('projectTemplate'), preset = h.element('projectPreset'), panel = h.element('projectPresetField');
  h.element('createBtn').click();
  assert.equal(panel.hidden, true);
  base.value = 'org.viento.oc-film'; base.dispatch('change');
  assert.equal(panel.hidden, false);
  assert.equal(preset.value, '');
  assert.deepEqual(preset.children.map(option => option.textContent), ['通用', '竖屏剧情 Shorts']);
  preset.value = 'org.viento.oc-film.shorts'; preset.dispatch('change');
  h.events.get('language-changed')({ payload: 'en' });
  assert.equal(preset.value, 'org.viento.oc-film.shorts');
  assert.equal(preset.children.at(-1).textContent, 'Vertical narrative Shorts');
  assert.match(h.element('templateDescription').textContent, /1080 × 1920/);
  h.element('createForm').dispatch('submit');
  assert.equal(preset.disabled, true);
  assert.equal(h.calls.at(-1).args.templateId, 'org.viento.oc-film.shorts');
  picker.resolve(null); await flushDialogs();
  assert.equal(preset.value, 'org.viento.oc-film.shorts');
  h.element('createBtn').click();
  base.value = 'org.viento.oc-game'; base.dispatch('change');
  assert.equal(panel.hidden, true); assert.equal(preset.disabled, true); assert.equal(preset.value, '');
  preset.value = 'org.viento.oc-film.shorts'; h.element('createForm').dispatch('submit');
  assert.equal(h.calls.filter(c => c.name === 'new_workspace').length, 1);
  base.value = 'org.viento.oc-film'; base.dispatch('change');
  assert.equal(preset.value, '');
});
