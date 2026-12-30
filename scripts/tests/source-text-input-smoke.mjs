// Native text history cannot be simulated by assigning values in a DOM
// fixture. Mount the source pane and a two-tab editor with in-memory text.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import { createServer } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { launchEditorBrowser } from './helpers/editor-browser.mjs';
import { exerciseFind, exerciseTabFocus, mountTabs } from './helpers/source-text-reader.mjs';
import { exerciseReaderHandoff, exerciseReaderTyping, exerciseSearchScope, exerciseToolHistory } from './helpers/source-text-ownership.mjs';
import { wait } from './helpers/world-build-browser.mjs';

const cleanup = [], fixture = { after: fn => cleanup.push(fn) };
const output = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-text-input-'));
const report = { startedAt: new Date().toISOString(), steps: [], errors: [], sources: {} };
const read = async name => {
  const bytes = await fs.readFile(new URL('../../' + name, import.meta.url));
  report.sources[name] = createHash('sha256').update(bytes).digest('hex');
  return bytes;
};

async function pane() {
  const panels = (await read('web/source-workspace/panels.html')).toString();
  const frame = '<!doctype html><meta charset="utf-8"><main>' + panels.slice(panels.indexOf('<section class="reader"')) + '</main>';
  const html = frame + '<script type="module">import { setupSourceInput } from "/source-workspace/input.js";'
    + 'document.querySelector("#editPane").hidden = false; window.pane = setupSourceInput(() => {});</script>';
  // Use the shipped page and styles without starting the folder host.
  const tabs = (await read('web/source-workspace/index.html')).toString()
    .replace('<script type="module" src="/source-workspace/folder.js"></script>', '')
    .replace('<!-- source-panels -->', () => panels)
    .replace('<!-- source-dialogs -->', (await read('web/source-workspace/dialogs.html')).toString());
  assert.doesNotMatch(tabs, /<script\b/);
  const files = new Map();
  for (const name of ['modules/app-native-text.js', 'modules/app-keyboard.js', 'modules/app-editor-history.js', 'source-workspace/input.js', 'source-workspace/syntax.js', 'source-workspace/edit.js', 'source-workspace/review.js',
    'source-workspace/view.js', 'source-workspace/search.js', 'engine/source-position.mjs',
    'source-workspace/preview.css', 'source-workspace/edit.css', 'source-workspace/workspace.css', 'i18n/settings.css',
    'i18n/index.js', 'i18n/messages.js', 'i18n/languages.js', 'i18n/en.js', 'i18n/ja.js',
    'engine/source-limits.mjs', 'engine/source-workspace.mjs', 'engine/source-text.mjs', 'engine/source-indentation.mjs', 'engine/source-contract.mjs']) {
    files.set('/' + name, await read(name.startsWith('engine/') ? name : 'web/' + name));
  }
  const server = createServer((req, res) => {
    if (req.url === '/') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
    if (req.url === '/tabs') return res.writeHead(200, { 'Content-Type': 'text/html' }).end(tabs);
    if (!files.has(req.url)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': req.url.endsWith('.css') ? 'text/css' : 'text/javascript' }).end(files.get(req.url));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  cleanup.push(() => server.close());
  return 'http://127.0.0.1:' + server.address().port;
}

try {
  await read('scripts/tests/source-text-input-smoke.mjs');
  await read('scripts/tests/helpers/source-text-reader.mjs');
  await read('scripts/tests/helpers/source-text-ownership.mjs');
  await read('scripts/tests/helpers/editor-browser.mjs');
  const base = await pane(), profile = path.join(output, 'profile');
  cleanup.push(() => fs.rm(profile, { recursive: true, force: true, maxRetries: 5 }));
  const browser = await launchEditorBrowser({ fixture, profile, report });
  const { call, evaluate, key, value, click } = browser;
  await call('Page.navigate', { url: base });
  await wait(() => evaluate('!!window.pane'), 'ordinary source input');
  const load = text => evaluate('window.pane.load(' + JSON.stringify(text) + ',' + JSON.stringify(text) + ',1)');
  const insert = text => call('Input.insertText', { text });
  const undo = () => key('z', 'KeyZ', 90, 2), redo = () => key('Z', 'KeyZ', 90, 10);
  const content = () => evaluate('window.pane.content');
  for (const replacement of ['黄昏', '黄昏\n小路', '黄昏\n小路\n\n']) {
    const original = '\ufeff雨声\r\n\r\n岸边。\r\n';
    await load(original);
    await evaluate("document.getElementById('sourceInput').select()");
    await insert(replacement);
    const edited = '\ufeff' + replacement.replaceAll('\n', '\r\n');
    assert.equal(await content(), edited);
    for (let i = 0; i < 2; i++) {
      await undo(); assert.equal(await content(), original);
      await redo(); assert.equal(await content(), edited);
    }
    await evaluate('window.pane.reset()');
  }
  report.steps.push('Replacing through the final CRLF retained every line and the file signature across two Undo and Redo cycles.');
  for (const original of ['\ufeff雨声\r\n', '\ufeff雨声']) {
    await load(original);
    await evaluate("document.getElementById('sourceInput').select()");
    await key('Backspace', 'Backspace', 8);
    assert.equal(await content(), '\ufeff');
    await insert('落日\n回家');
    const edited = await content();
    assert.equal(edited, original.endsWith('\n') ? '\ufeff落日\r\n回家' : '\ufeff落日\n回家');
    for (let i = 0; i < 2; i++) {
      await undo(); assert.equal(await content(), '\ufeff');
      await undo(); assert.equal(await content(), original);
      await redo(); assert.equal(await content(), '\ufeff');
      await redo(); assert.equal(await content(), edited);
    }
    await undo();
    await evaluate('window.pane.reset()');
    await load('\ufeff');
    await redo();
    assert.equal(await content(), '\ufeff');
    await evaluate('window.pane.reset()');
  }
  report.steps.push('Clearing and typing were separate native steps. Redo restored both lines and stayed out of the next blank document.');
  for (const [description, original, next] of [
    ['matching text', '同一行\r\n', '同一行\r\n'], ['empty files', '', ''],
    ['a BOM-only file', '\ufeff', '\ufeff'], ['an empty file and a paragraph', '', '另一个段落\r\n'],
  ]) {
    for (const insertion of ['暂时的一行', '首行\n\n', '\n\n', '一\n二\n三']) {
      await load(original);
      await insert(insertion);
      const edited = await content();
      assert.ok(edited.replace(/\r\n?/g, '\n').includes(insertion));
      await undo();
      assert.equal(await content(), original);
      await redo();
      assert.equal(await content(), edited);
      await undo();
      await evaluate('void (window.previousControl = document.querySelector("#sourceInput"))');
      await evaluate('window.pane.reset()');
      await load(next);
      assert.ok(await evaluate('!window.previousControl.isConnected && document.activeElement === document.querySelector("#sourceInput")'));
      await redo();
      assert.equal(await value('#sourceInput'), next.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), JSON.stringify({original, insertion, next}));
      assert.equal(await content(), next);
      await insert('新编辑');
      assert.ok((await content()).includes('新编辑'));
      await undo();
      assert.equal(await content(), next);
      await evaluate('window.pane.reset()');
    }
    report.steps.push('Single-line and multiline undo and redo stayed in their own draft for ' + description + '.');
  }
  await load('');
  await insert('上一页\n\n');
  const pending = await content();
  await evaluate('window.pane.reset()');
  await load('另一份\r\n');
  await undo();
  assert.equal(await content(), '另一份\r\n');
  await evaluate('window.pane.reset()');
  await evaluate('window.pane.load("",' + JSON.stringify(pending) + ',1)');
  assert.equal(await content(), pending);
  await key('y', 'KeyY', 89, 2);
  assert.equal(await content(), pending);
  await evaluate('window.pane.reset()');
  report.steps.push('Switching away from a pending multiline draft isolated Undo on the second file and preserved the captured draft on return.');
  const mixed = '\ufeff头\r\n左\r\n乙\n丁\r右\r\n尾';
  await load(mixed);
  await evaluate("document.querySelector('#sourceInput').setSelectionRange(0, 0)");
  await insert('前言\n');
  const shifted = mixed.replace('头', '前言\r\n头');
  assert.equal(await content(), shifted);
  await evaluate("((e) => e.setSelectionRange(e.value.indexOf('乙'), e.value.indexOf('右')))(document.querySelector('#sourceInput'))");
  await key('Delete', 'Delete', 46);
  assert.equal(await content(), shifted.replace('乙\n丁\r', ''));
  await undo();
  assert.equal(await content(), shifted);
  await undo();
  assert.equal(await content(), mixed);
  report.steps.push('Restoring a shifted passage recovered its original CR and LF while retaining the new preface until a second undo.');
  await evaluate("document.querySelector('#sourceInput').select()");
  await insert('前言\n头\n左\n乙\n丁\n右');
  assert.equal(await content(), shifted.replace('\r\n尾', ''));
  await undo();
  assert.equal(await content(), mixed);
  report.steps.push('Replacing both ends in one native text edit kept all the untouched line endings in the middle.');
  const select = (start, end, direction = 'forward') => evaluate('document.querySelector("#sourceInput").setSelectionRange('
    + [start, end, JSON.stringify(direction)].join(',') + ')');
  const range = () => evaluate('((e) => [e.selectionStart, e.selectionEnd, e.selectionDirection])(document.querySelector("#sourceInput"))');
  const tab = (out = false) => key('Tab', 'Tab', 9, out ? 8 : 0);
  const reopen = async (baseText, draft = baseText) => {
    await evaluate('window.pane.reset()');
    await evaluate('window.pane.load(' + JSON.stringify(baseText) + ',' + JSON.stringify(draft) + ',1)');
  };
  const pair = '\ufeff    晴朗\r\n    暮春';
  await reopen(pair);
  await tab();
  assert.equal(await content(), pair.replace('晴朗', '    晴朗'), 'Tab overwrote the selected line');
  assert.deepEqual((await range()).slice(0, 2), [4, 10]);
  await undo();
  assert.equal(await content(), pair);
  await select(4, 6, 'backward');
  await tab();
  assert.equal(await content(), pair.replace('晴朗', '    晴朗'));
  assert.deepEqual(await range(), [8, 10, 'backward']);
  await tab(true);
  assert.equal(await content(), pair);
  assert.deepEqual(await range(), [4, 6, 'backward']);
  report.steps.push('Tab indented the initially selected row and a backward single-line selection without replacing words.');
  for (const offset of [0, 1, 5, 7]) {
    await reopen(pair);
    await select(offset, offset);
    await tab(true);
    const expected = pair.replace(offset === 7 ? '    暮春' : '    晴朗', offset === 7 ? '暮春' : '晴朗');
    const caret = offset === 7 ? 7 : Math.max(0, offset - 4);
    assert.equal(await content(), expected);
    assert.deepEqual((await range()).slice(0, 2), [caret, caret]);
    await undo();
    assert.equal(await content(), pair);
    await redo();
    assert.equal(await content(), expected);
  }
  report.steps.push('Shift+Tab removed one whole indent at a line start, within spaces and within text, leaving a caret, with native undo and redo.');
  await reopen(pair);
  await select(5, 8, 'backward');
  await tab(true);
  assert.equal(await content(), '\ufeff晴朗\r\n暮春');
  assert.deepEqual(await range(), [1, 3, 'backward']);
  await undo();
  assert.equal(await content(), pair);
  await select(5, 7, 'backward');
  await tab();
  assert.equal(await content(), pair.replace('晴朗', '    晴朗'));
  assert.deepEqual(await range(), [9, 11, 'backward']);
  report.steps.push('The final line of a partial selection lost one complete indent. A selection ending at its start excluded it.');
  for (const [bom, ending] of [['', '\r\n'], ['\ufeff', '\r'], ['', '\n']]) {
    const baseText = bom + '开头' + ending + '结尾';
    for (const draft of [bom + '开头', bom]) {
      await reopen(baseText, draft);
      const at = draft.endsWith('头') ? 2 : 0;
      await select(at, at);
      await insert('\n新行');
      assert.equal(await content(), draft + ending + '新行');
      await undo();
      assert.equal(await content(), draft);
    }
  }
  report.steps.push('Continuing a single-line or cleared draft after a tab switch retained CRLF, CR or LF and the file signature.');
  for (const draft of ['开头\r\n结尾\n落日', '\ufeff开头\n结尾\n落日', '\ufeff开头\r结尾\r落日']) {
    await reopen('开头\n结尾\n落日', draft);
    await select(1, 1);
    await insert('春');
    const edited = await content();
    assert.equal(edited, draft.replace('开', '开春'));
    await undo();
    assert.equal(await content(), draft);
    await redo();
    assert.equal(await content(), edited);
  }
  report.steps.push('Native undo returned to the exact loaded draft when its only difference from the file was encoding or line endings.');
  await call('Page.navigate', { url: base + '/tabs' });
  await wait(() => evaluate('!!document.querySelector("#discardDraft")'), 'ordinary tabs');
  await evaluate('(' + mountTabs.toString() + ')()');
  const drafts = () => evaluate('window.sample.editor.snapshot().drafts');
  const notice = () => evaluate('document.querySelector("#editNotice").hidden ? "" : document.querySelector("#editMessage").textContent');
  await click('#undoSave');
  const previous = { index: 0, content: '\ufeff开头\r\n结尾' };
  assert.deepEqual(await drafts(), [previous]);
  assert.ok(await notice());
  await select(0, 0);
  await insert('早');
  await undo();
  assert.deepEqual(await drafts(), [previous]);
  await click('#stopEdit');
  await click('#discardDraft button[value=keep]');
  assert.deepEqual(await drafts(), [previous]);
  assert.ok(await evaluate("document.activeElement.id === 'sourceInput'"));
  report.steps.push('The restored format-only change still required a discard decision after an edit and undo. Keep editing retained focus and the draft.');
  // Do not let the disk's matching visible text retire the restored
  // signature/line endings after another trip through a background tab.
  for (const indent of [true, false]) {
    await select(0, 2);
    if (indent) await tab();
    else { await select(0, 0); await insert('早'); }
    await click('#files [data-index="1"]');
    await click('#draftTabs [data-path="甲.txt"]');
    if (indent) await tab(true);
    else { await select(0, 1); await key('Delete', 'Delete', 46); }
    assert.deepEqual(await drafts(), [previous], 'switching tabs discarded format-only changes');
    assert.ok(await evaluate('!document.querySelector("#reviewEdit").disabled'));
  }
  report.steps.push('Indenting or adding a word, switching files and reversing the text edit retained the pending signature and CRLF.');
  await click('#reviewEdit');
  await browser.ready('#editReview[open]');
  assert.equal(await evaluate('document.querySelector("#sourceBefore").textContent'), '开头\n结尾');
  assert.equal(await evaluate('document.querySelector("#sourceAfter").textContent'), previous.content);
  assert.match(await evaluate('document.querySelector("#editSummary").textContent'), /UTF-8 · LF → UTF-8 BOM · CRLF/);
  assert.deepEqual(await evaluate('window.sample.reviews'), [{ reviewId: 'review', snapshotId: 'same-folder', ...previous }]);
  await click('#editReview button[value=back]');
  assert.deepEqual(await drafts(), [previous]);
  report.steps.push('Review compared the current LF file with the proposed BOM and CRLF draft. Returning to editing did not publish anything.');
  await select(2, 5);
  await key('Delete', 'Delete', 46);
  assert.deepEqual(await drafts(), [{ index: 0, content: '\ufeff开头' }]);
  await click('#files [data-index="1"]');
  await click('#startEdit');
  assert.equal(await evaluate('document.querySelector("#editState").textContent'), '其他标签未保存 (1)');
  assert.ok(await evaluate('document.querySelector("#reviewEdit").disabled && !document.querySelector("#reviewAll").hidden'));
  assert.equal(await evaluate('window.sample.language("en")'), 'Unsaved in other tabs (1)');
  assert.equal(await evaluate('window.sample.language("ja")'), '他のタブが未保存 (1)');
  assert.equal(await evaluate('window.sample.language("zh-CN")'), '其他标签未保存 (1)');
  report.steps.push('A clean foreground tab identified unsaved changes elsewhere and offered Review all in all three languages.');
  report.viewports = [];
  for (const language of ['zh-CN', 'en', 'ja']) {
    await evaluate('window.sample.language(' + JSON.stringify(language) + ')');
    for (const [width, height] of [[960, 540], [681, 480], [680, 480], [480, 460], [360, 560], [320, 480]]) {
      await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await evaluate('document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))))');
      const geometry = await evaluate('(() => {' +
        'const box = id => { const el = document.querySelector(id); const r = el.getBoundingClientRect();' +
        'return { w:r.width, h:r.height, visible:r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight' +
        ' && el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)), overflow:el.scrollWidth-el.clientWidth }; };' +
        'return { badge:box("#editState"), review:box("#reviewAll"), text:box("#sourceInput"), tab:box(".current [data-path]"),' +
        'close:box(".current button:last-child"), page:document.body.scrollWidth-innerWidth }; })()');
      report.viewports.push({ width, height, language, ...geometry });
      if (width === 320) {
        const { data } = await call('Page.captureScreenshot', { format: 'png' });
        await fs.writeFile(path.join(output, 'tabs-' + language + '.png'), Buffer.from(data, 'base64'));
      }
    }
  }
  await call('Emulation.clearDeviceMetricsOverride');
  await evaluate('window.sample.language("zh-CN")');
  for (const row of report.viewports) {
    assert.ok(row.badge.visible && !row.badge.overflow && row.review.visible && row.tab.visible && row.close.visible
      && row.text.visible && row.text.h >= 46 && row.page === 0, JSON.stringify(row));
  }
  report.steps.push('Background status, the review action and the editor were visible with the shipped styles in three languages and six window sizes.');
  await click('#draftTabs [data-path="甲.txt"]');
  await select(2, 2);
  await insert('\n新行');
  assert.deepEqual(await drafts(), [{ index: 0, content: '\ufeff开头\r\n新行' }]);
  report.steps.push('Returning via a real tab kept the restored CRLF preference even when the single remaining line and the disk file supplied no CRLF.');
  await click('#stopEdit');
  await click('#discardConfirm');
  await click('#undoSave');
  assert.ok(await notice());
  await click('#draftTabs [data-path="乙.txt"]');
  await evaluate('document.querySelector("#sourceInput").select()');
  await insert('乙改动');
  const closeA = '#draftTabs [data-path="甲.txt"] + button';
  await click(closeA);
  await click('#discardDraft button[value=keep]');
  const second = { index: 1, content: '乙改动' };
  assert.deepEqual(await drafts(), [second, previous]); // A was closed and then restored after B.
  await click(closeA);
  await click('#discardConfirm');
  assert.deepEqual(await drafts(), [second]);
  assert.equal(await value('#sourceInput'), second.content);
  assert.equal(await notice(), '', 'discarded draft notice is still visible');
  assert.deepEqual(await evaluate('window.sample.reads'), ['source', 'edit/previous', 'source', 'edit/previous']);
  await evaluate('window.sample.editor.failure({ code: "workspace_source_changed" })');
  await insert('。');
  assert.equal(await notice(), 'workspace_source_changed');
  assert.ok(await evaluate('!document.querySelector("#compareSource").hidden'));
  await click('#stopEdit');
  await click('#discardConfirm');
  assert.deepEqual(await evaluate('window.sample.reads'), ['source', 'edit/previous', 'source', 'edit/previous']);
  report.steps.push('Discarding a background draft retired its old notice. A synthetic conflict notice survived further edits. No writes were requested.');
  await exerciseToolHistory(browser, report);
  await exerciseFind(browser, report, output);
  await exerciseTabFocus(browser, report);
  await call('Emulation.setDeviceMetricsOverride', { width: 980, height: 660, deviceScaleFactor: 1, mobile: false });
  await exerciseReaderHandoff(browser, report, output);
  await exerciseReaderTyping(browser, report, output);
  await exerciseSearchScope(browser, report, output);
  assert.deepEqual(await evaluate('window.sample.reads'), ['source', 'edit/previous', 'source', 'edit/previous']);
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.failure = error.stack || String(error);
  process.exitCode = 1;
} finally {
  for (const fn of cleanup.reverse()) await fn();
  report.finishedAt = new Date().toISOString();
  report.ok = !report.failure && !report.errors.length;
  await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ ok: report.ok, output, steps: report.steps.length, failure: report.failure }));
}
