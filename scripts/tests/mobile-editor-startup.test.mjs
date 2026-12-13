import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { createDraftStorage } from '../../mobile/drafts.mjs';
import { deferred } from './editor-harness.mjs';

// Run the mobile entry point with the real draft storage. Only the editor and
// platform imports, DOM and navigation are supplied by this isolated WebView.
const entry = (await readFile(new URL('../../mobile/editor.js', import.meta.url), 'utf8'))
  .replace(/^import [^\n]+\n/gm, '')
  .replace("import('../web/modules/app-runtime.js')", 'loadRuntime()');
const key = 'viento-mobile-draft-v1:one';
const original = { format: 'viento-editor-draft', version: 1, creating: false, path: 'documents/scene.md',
  documentType: 'scene', content: '\ufeff# 空\r\n草稿\r\n', baselineContent: '', baselinePath: '', expectedVersion: '1' };
const turn = () => new Promise(resolve => setImmediate(resolve));

function boot(raw = JSON.stringify(original)) {
  const data = new Map([[key, raw]]), writes = [];
  const localStorage = {
    getItem: name => data.get(name) ?? null,
    setItem(name, value) { writes.push(name); data.set(name, value); },
    removeItem(name) { writes.push(name); data.delete(name); },
  };
  const location = { href: 'https://tauri.localhost/editor.html?workspace=one' };
  const document = new EventTarget(), window = new EventTarget(), shell = {}, ui = {};
  document.createElement = () => Object.assign(new EventTarget(), {
    setAttribute(name, value) { this[name] = value; }, after(button) { ui.exit = button; },
  });
  document.querySelector = () => ({ prepend(button) { ui.back = button; } });
  document.body = { prepend(notice) { ui.notice = notice; } };
  document.getElementById = () => ({ setAttribute(name, value) { shell[name] = value; } });
  const startup = deferred(), recovery = deferred();
  const editor = {
    captures: 0, draft: null, busy: false, isBusy() { return this.busy; },
    captureDraft() { this.captures++; return this.draft; },
    restoreDraft(draft) { this.received = draft; return recovery.promise; },
  };
  const done = vm.runInNewContext(`(async () => { ${entry} })()`, {
    document, window, URL, location, localStorage, createDraftStorage,
    createMobilePlatform: () => ({}), configureRequestTransport() {}, onLanguageChange() {}, t: value => value,
    loadRuntime: async () => ({ initApp(options) { editor.changed = options.onDraftChange; return startup.promise; } }),
  });
  return { done, startup, recovery, editor, location, shell, ui, data, writes, localStorage,
    back: () => ui.back.dispatchEvent(new Event('click')),
    hide() { document.hidden = true; document.dispatchEvent(new Event('visibilitychange')); },
    pagehide(persisted = false) { window.dispatchEvent(Object.assign(new Event('pagehide'), { persisted })); } };
}

for (const phase of ['initializing', 'restoring']) {
  test('mobile return while ' + phase + ' preserves the prior draft even after late completion', async () => {
    const h = boot();
    await turn();
    if (phase === 'restoring') {
      h.startup.resolve(h.editor); await turn();
      assert.deepEqual(h.editor.received, original);
    }
    h.hide(); h.back();
    assert.equal(h.location.href, '/');
    assert.equal(h.data.get(key), JSON.stringify(original));
    assert.equal(h.editor.captures, 0);
    h.pagehide();
    h.startup.resolve(h.editor);
    h.recovery.resolve(true);
    await h.done;
    h.editor.changed(null);
    assert.deepEqual(h.writes, []);
    assert.equal(h.data.get(key), JSON.stringify(original));
  });
}

test('startup and recovery errors leave storage intact and the library exit outside the inert editor', async () => {
  for (const mode of ['malformed', 'startup', 'restore']) {
    const raw = mode === 'malformed' ? '{invalid' : JSON.stringify(original);
    const h = boot(raw);
    if (mode === 'startup') h.startup.reject(new Error('not ready'));
    else if (mode === 'restore') {
      h.startup.resolve(h.editor); h.recovery.resolve(false);
    }
    await h.done;
    assert.equal(h.shell.inert, '');
    assert.equal(h.ui.exit, h.ui.back);
    h.hide(); h.back(); h.pagehide();
    assert.equal(h.location.href, '/');
    assert.deepEqual(h.writes, []); assert.equal(h.data.get(key), raw);
  }
});

test('only a successfully restored editor may persist, flush, clear and return to the library', async () => {
  const h = boot();
  await turn(); h.editor.changed(null);
  h.startup.resolve(h.editor); await turn();
  h.editor.changed(null); h.hide();
  assert.deepEqual(h.writes, []);
  h.editor.draft = original; h.recovery.resolve(true);
  await h.done;
  assert.deepEqual(h.writes, []);
  h.editor.draft = { ...original, content: 'hidden' }; h.hide();
  assert.equal(JSON.parse(h.data.get(key)).content, 'hidden');
  h.editor.draft = { ...original, content: 'cached' }; h.pagehide(true);
  assert.equal(JSON.parse(h.data.get(key)).content, 'cached');
  h.editor.busy = true; h.back(); assert.notEqual(h.location.href, '/');
  h.editor.busy = false; h.editor.draft = null; h.editor.changed(null);
  assert.equal(h.data.has(key), false);
  h.editor.draft = { ...original, content: 'final' }; h.back();
  assert.equal(h.location.href, '/');
  assert.equal(JSON.parse(h.data.get(key)).content, 'final');
});

test('mobile return waits for a successful retry when draft storage is full', async () => {
  const h = boot(null);
  h.startup.resolve(h.editor); await h.done;
  h.editor.draft = original;
  const save = h.localStorage.setItem;
  h.localStorage.setItem = () => { throw new Error('quota'); };
  h.back(); assert.notEqual(h.location.href, '/');
  assert.match(h.ui.notice.textContent, /无法保留恢复草稿/);
  h.localStorage.setItem = save;
  h.pagehide();
  assert.equal(h.data.get(key), JSON.stringify(original));
});
