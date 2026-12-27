// Opt-in desktop-browser flow. Requires Chrome and the native Lese worker.
// No engine, compiler, external project, or game executable is supplied.
import assert from 'node:assert/strict';
import path from 'node:path';
import { editorSmokeHost } from './helpers/prepared-editor-runtime.mjs';
import { sourceFixture } from './helpers/source-folder.mjs';
import { viewer, wait } from './helpers/source-browser.mjs';

const editor = await editorSmokeHost();
const { sourceCommand } = await editor.service(new URL('../source-folder.mjs', import.meta.url));
const cleanup = [], errors = [];
async function checkReadOnly(f, { open, ready, click, evaluate, text, call }) {
  // Begin with an empty index, then add a source and finally a managed
  // project marker. Each refresh must retire the previous selection.
  await f.write('notes/.keep', '');
  const folder = path.join(f.folder, 'notes');
  const app = await sourceCommand(['--folder', folder, '--read-only']);
  cleanup.push(() => app.close());
  await open(app.url, '#refresh');
  assert.ok(await text('#sourceNote'));
  assert.equal(await evaluate("document.querySelector('#error').hidden"), true);
  await f.write('notes/sample.md', 'SignalLoop');
  await click('#refresh');
  await ready('#findButton');
  assert.equal(await text('#path'), 'sample.md');
  assert.equal(await evaluate("document.querySelector('#startEdit').hidden"), true);
  await click('#showSearch');
  await call('Input.insertText', { text: 'SignalLoop' });
  await click('#searchSubmit');
  await ready('#nextHit');
  assert.equal(await evaluate("document.querySelector('#searchActions').hidden"), true);
  await click('#toggleLese');
  await click('#sourceInfo');
  await ready('#sourceInfo');
  assert.equal(JSON.parse(await text('#taskResult')).canPropose, false);
  assert.equal(await evaluate("document.querySelector('#proposeLine').disabled"), true);
  await f.write('notes/project.godot', 'config_version=5');
  await click('#refresh');
  await ready('#error');
  assert.equal(await text('#revision'), '');
  assert.equal(await text('#path'), '');
  assert.equal(await evaluate("document.querySelector('#sourceInfo').disabled"), true);
  assert.equal(await f.read('notes/sample.md'), 'SignalLoop');
}

async function smoke() {
  assert.equal(process.platform, 'linux');
  const f = await sourceFixture({ after: action => cleanup.push(action) });
  const app = await sourceCommand(['--folder', f.folder]);
  cleanup.push(() => app.close());
  const page = await viewer(path.join(f.root, 'browser'), app.url, cleanup, errors, '#startEdit');
  const { click, ready, text, evaluate, call, reload } = page;
  const insert = text => call('Input.insertText', { text });
  const key = async (key, code, modifiers = 0) => {
    for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key, code, modifiers });
  };
  const count = selector => evaluate('document.querySelectorAll(' + JSON.stringify(selector) + ').length');
  const before = await text('#revision');
  assert.equal(await text('#title'), 'North wind');
  assert.equal(await text('#path'), 'README.md');
  assert.equal(await count('#run,#stop,#confirmRun,#taskLogs,#openConfig,#mainScene'), 0);
  assert.equal(await count('#files .file'), 3);
  await click('[data-kind="config"]');
  assert.equal(await count('#files .file'), 1);
  await click('[data-kind="all"]');
  await click('#toggleLese');
  await click('#sourceInfo');
  await ready('#sourceInfo');
  assert.equal(JSON.parse(await text('#taskResult')).path, 'README.md');
  await click('#toggleLese');
  for (const [locale, label] of [['en', 'Code'], ['ja', 'コード'], ['zh-CN', '代码']]) {
    await click('#settingsBtn');
    await evaluate("document.querySelector('#languageSelect').value = " + JSON.stringify(locale)
      + "; document.querySelector('#languageSelect').dispatchEvent(new Event('change'))");
    await wait(async () => await text('[data-kind="code"]') === label, locale);
    await click('#settingsDialog button');
  }
  await key('F', 'KeyF', 10);
  await ready('#searchText');
  await insert('SignalLoop');
  await click('#wholeWord');
  await click('#searchSubmit');
  await ready('#leseSelection');
  assert.equal(await count('#searchHits .hit-row'), 3);
  await click('#searchHits .hit-row input');
  await key('F4', 'F4');
  await ready('#sourceInput');
  // Delay the next file read. An author can switch to Replace while the
  // F4 navigation is in flight. The late response must not take focus.
  const latency = latency => call('Network.emulateNetworkConditions',
    { offline: false, latency, downloadThroughput: -1, uploadThroughput: -1 });
  await call('Network.enable');
  await latency(350);
  await key('F4', 'F4');
  await wait(async () => await text('#path') === 'core/dispatch.rs', 'next result');
  await key('H', 'KeyH', 10);
  await ready('#findButton');
  await latency(0);
  assert.equal(await evaluate('document.activeElement.id'), 'replacement');
  await insert('StoryLoop');
  assert.equal(await evaluate("document.querySelector('#replacement').value"), 'StoryLoop');
  await click('#leseSelection');
  await ready('#undoReplace');
  assert.equal(await count('#draftTabs .dirty'), 2);
  await key('S', 'KeyS', 10);
  await ready('#confirmSave');
  assert.equal(await count('#reviewFiles button'), 2);
  assert.equal(await count('#confirmRerun,#reviewTrust'), 0);
  await click('#reviewFiles button:nth-child(2)');
  assert.match(await text('#sourceBefore'), /SignalLoop/);
  assert.match(await text('#sourceAfter'), /StoryLoop/);
  assert.match(await text('#editSummary'), /CRLF/);
  for (const [file, content] of Object.entries(f.texts)) assert.equal(await f.read(file), content);
  await click('#confirmSave');
  await ready('#undoSave');
  assert.notEqual(await text('#revision'), before);
  for (const [file, content] of Object.entries(f.texts)) {
    assert.equal(await f.read(file), file === 'README.md' ? content : content.replace('SignalLoop', 'StoryLoop'));
  }
  await click('#undoSave');
  await ready('#reviewAll');
  await click('#reviewAll');
  await click('#confirmSave');
  await wait(async () => await text('#revision') === before, 'undo restores both originals');
  for (const [file, content] of Object.entries(f.texts)) assert.equal(await f.read(file), content);
  await reload('#startEdit');
  assert.equal(await text('#path'), 'README.md');
  assert.equal(await text('#revision'), before);
  await checkReadOnly(f, page);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ...await editor.verified(), browser: (await call('Browser.getVersion')).product, files: 3, selected: 2,
    engineCommands: false, sourceInfo: true, proposal: true, previewBeforeWrite: true, replacementFocus: true, retainedComment: true,
    retainedBomAndCrlf: true, undo: true, reopened: true, readOnly: true, emptyFolder: true, managedRoot: true,
    languages: ['en', 'ja', 'zh-CN'] }));
}

try { await smoke(); }
finally {
  const failed = [];
  for (const clean of cleanup.reverse()) {
    try { await clean(); } catch (error) { failed.push(error); }
  }
  if (failed.length) throw new AggregateError(failed, 'Test cleanup failed');
}
