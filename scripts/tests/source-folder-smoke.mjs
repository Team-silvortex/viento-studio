// Opt-in desktop-browser flow. Requires Chrome and the native Lese worker.
// No engine, compiler, external project, or game executable is supplied.
import assert from 'node:assert/strict';
import path from 'node:path';
import { editorSmokeHost } from './helpers/prepared-editor-runtime.mjs';
import { interruptFolderWrite, sourceFixture } from './helpers/source-folder.mjs';
import { checkSourceConflicts } from './helpers/source-conflicts.mjs';
import { checkFindHandoff, checkProposalHandoff } from './helpers/source-navigation.mjs';
import { viewer, wait } from './helpers/source-browser.mjs';

const editor = await editorSmokeHost();
const { sourceCommand } = await editor.service(new URL('../source-folder.mjs', import.meta.url));
const cleanup = [], errors = [];
async function checkInterruptedSave(f, app, { click, ready, text, evaluate, call, open }) {
  await click('#startEdit');
  await evaluate('document.querySelector("#sourceInput").select()');
  await call('Input.insertText', { text: 'Keep this draft' });
  interruptFolderWrite(f.folder);
  await click('#files [title="core/dispatch.rs"]');
  await ready('#recover');
  assert.equal(await f.read('core/dispatch.rs'), 'during');
  await f.write('settings/app.toml', 'outside');
  await click('#recover');
  await ready('#recoveryConflict');
  assert.ok(await evaluate('document.querySelector("#confirmRecovery").disabled'));
  await click('#recoveryDialog [value=cancel]');
  assert.equal(await f.read('settings/app.toml'), 'outside');
  await f.write('settings/app.toml', f.texts['settings/app.toml']);
  await click('#recover');
  await click('#confirmRecovery');
  await ready('#confirmRebase');
  await click('#editReview [value=back]');
  await ready('#compareSource');
  assert.equal(await evaluate('document.querySelector("#sourceInput").value'), 'Keep this draft');
  assert.equal(await text('#sourceNote'), '');
  assert.ok(await evaluate('document.querySelector("#recover").hidden'));
  await click('#compareSource');
  await click('#confirmRebase');
  await ready('#reviewEdit');
  await click('#stopEdit');
  await click('#discardConfirm');
  for (const [file, content] of Object.entries(f.texts)) assert.equal(await f.read(file), content);

  interruptFolderWrite(f.folder);
  const readOnly = await sourceCommand(['--folder', f.folder, '--read-only']);
  cleanup.push(() => readOnly.close());
  await open(readOnly.url, '#error');
  assert.match(await text('#error'), /只读|read-only|読み取り専用/);
  assert.ok(await evaluate('document.querySelector("#recover").hidden'));
  assert.equal(await f.read('core/dispatch.rs'), 'during');
  await open(app.url, '#refresh');
  await click('#refresh');
  await click('#recover');
  await ready('#confirmRecovery');
  await evaluate('(' + (() => {
    const send = window.fetch;
    window.restores = 0;
    window.fetch = async (url, init) => {
      const response = await send(url, init);
      if (url.endsWith('/edit/recover') && ++window.restores === 1) {
        await response.text();
        throw new TypeError('Dropped recovery reply');
      }
      return response;
    };
  }).toString() + ')()');
  await click('#confirmRecovery');
  await ready('#recover');
  assert.match(await text('#error'), /待核对|unconfirmed|未確認/);
  await click('#recover');
  await ready('#startEdit');
  assert.equal(await evaluate('window.restores'), 1);
  assert.ok(await evaluate('document.querySelector("#recover").hidden && document.querySelector("#error").hidden'));
  for (const [file, content] of Object.entries(f.texts)) assert.equal(await f.read(file), content);
}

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

async function checkMixedLines(f, { click, ready, text, call, evaluate }) {
  const original = '\ufeff北\rDeleteMe\n南\r\n';
  const cleared = '\ufeff北\r\r\n南\r\n';
  const value = () => evaluate('document.querySelector("#sourceInput").value');
  const erase = async () => {
    for (const type of ['rawKeyDown', 'keyUp']) {
      await call('Input.dispatchKeyEvent', { type, key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 });
    }
  };
  await f.write('stops.txt', original);
  await click('#refresh');
  await click('#files [title="stops.txt"]');
  await click('#startEdit');
  await evaluate('document.querySelector("#sourceInput").setSelectionRange(2, 10)');
  await erase();
  assert.equal(await value(), '北\n\n南\n');
  await click('#reviewEdit');
  await ready('#confirmSave');
  assert.equal(await text('#sourceBefore'), 'DeleteMe');
  assert.equal(await text('#sourceAfter'), '');
  assert.equal(await f.read('stops.txt'), original);
  await click('#confirmSave');
  await ready('#undoSave');
  assert.equal(await f.read('stops.txt'), cleared);
  await click('#undoSave');
  await ready('#reviewEdit');
  assert.equal(await value(), '北\nDeleteMe\n南\n');
  await click('#reviewEdit');
  await click('#confirmSave');
  await ready('#undoSave');
  assert.equal(await f.read('stops.txt'), original);

  await click('#showSearch');
  await call('Input.insertText', { text: 'DeleteMe' });
  await click('#searchSubmit');
  await click('#leseSelection');
  await ready('#undoReplace');
  assert.equal(await value(), '北\n\n南\n');
  await click('#undoReplace');
  await ready('#startEdit');
  await click('#code [data-line="2"]');
  await click('#toggleLese');
  await click('#proposeLine');
  await ready('#lineContent');
  assert.equal(await evaluate('document.querySelector("#lineContent").value'), 'DeleteMe');
  await erase();
  await click('#confirmLine');
  await ready('#reviewEdit');
  assert.equal(await value(), '北\n\n南\n');
  assert.equal(await f.read('stops.txt'), original);
  // Leave a temporarily empty row, switch files and fill it again. Only
  // the word should change when the two original breaks are apart again.
  await click('#showFiles');
  await click('#files [title="README.md"]');
  await ready('#startEdit');
  await click('#draftTabs [data-path="stops.txt"]');
  await ready('#sourceInput');
  await evaluate('document.querySelector("#sourceInput").setSelectionRange(2, 2)');
  await call('Input.insertText', { text: 'Return' });
  assert.equal(await value(), '北\nReturn\n南\n');
  await click('#reviewEdit');
  await click('#confirmSave');
  await ready('#undoSave');
  assert.equal(await f.read('stops.txt'), original.replace('DeleteMe', 'Return'));
}

async function smoke() {
  assert.equal(process.platform, 'linux');
  const f = await sourceFixture({ after: action => cleanup.push(action) });
  const state = process.env.XDG_STATE_HOME;
  process.env.XDG_STATE_HOME = path.join(f.root, 'state');
  cleanup.push(() => {
    if (state === undefined) delete process.env.XDG_STATE_HOME;
    else process.env.XDG_STATE_HOME = state;
  });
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
  await checkInterruptedSave(f, app, page);
  await checkMixedLines(f, page);
  await checkSourceConflicts(f, page);
  await checkFindHandoff(f, page);
  await checkProposalHandoff(f, page);
  await checkReadOnly(f, page);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ...await editor.verified(), browser: (await call('Browser.getVersion')).product, files: 3, selected: 2,
    engineCommands: false, sourceInfo: true, proposal: true, previewBeforeWrite: true, replacementFocus: true, retainedComment: true,
    retainedBomAndCrlf: true, mixedBlankLine: true, exactRefill: true, undo: true, reopened: true, readOnly: true, emptyFolder: true, managedRoot: true,
    staleComparisonRefused: true, compareRetry: true, cleanTabsReindexed: true, matchedDraftSkipped: true, leseReadAfterCompare: true,
    mixedEndingConflict: true, externalVersionRestored: true, interruptedSave: true, readOnlyRecovery: true, singleRestore: true,
    findLineRetained: true, occurrenceHandoff: true, selectedReplacementUndo: true, plainTextSelection: true,
    tabLimitBeforeDispatch: true, matchAfterFreeingTab: true, cancelledProposalDropped: true, proposalRetry: true,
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
