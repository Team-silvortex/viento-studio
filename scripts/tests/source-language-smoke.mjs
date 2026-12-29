// Exercise the same two authenticated source sessions as the Library. This
// opt-in flow needs a trusted TypeScript library and a native Lese worker.
import assert from 'node:assert/strict';
import path from 'node:path';
import { editorSmokeHost } from './helpers/prepared-editor-runtime.mjs';
import { sourceFixture } from './helpers/source-folder.mjs';
import { wait, viewer } from './helpers/source-browser.mjs';

const editor = await editorSmokeHost();
const { sourceCommand } = await editor.service(new URL('../source-folder.mjs', import.meta.url));
const { previewCommand } = await editor.service(new URL('../godot-preview.mjs', import.meta.url));
const cleanup = [], errors = [];
async function smoke() {
  assert.ok(process.env.VIENTO_TYPESCRIPT_LIB);
  const f = await sourceFixture({ after: action => cleanup.push(action) });
  const folder = path.join(f.folder, 'project');
  const original = '\ufeffimport {score} from "./logic"\r\nexport const value:string=score(3)\r\n';
  const library = 'export function score(x:number){ return 2*x }\n';
  const json = '\ufeff{"score":9007199254740993,"name":"🚉"}\r\n';
  await f.write('project/index.ts', original);
  await f.write('project/logic.ts', library);
  await f.write('project/levels.json', json);
  await f.write('project/unreadable.txt', Buffer.from([0xff]));
  const app = await sourceCommand(['--folder', folder]);
  cleanup.push(() => app.close());
  const { click, ready, text, evaluate, call, reload, open } = await viewer(path.join(f.root, 'browser'), app.url, cleanup, errors, '#startEdit');
  const key = async (key, code, modifiers = 0) => {
    for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key, code, modifiers });
  };
  const input = 'document.querySelector("#sourceInput")';
  const value = () => evaluate(input + '.value');
  const selected = () => evaluate('((a) => a.value.slice(a.selectionStart, a.selectionEnd))(' + input + ')');
  const position = (name, length = 0) => evaluate('((a) => { const i = a.value.lastIndexOf(' + JSON.stringify(name)
    + '); a.focus(); a.setSelectionRange(i, i + ' + length + ') })(' + input + ')');
  const action = name => click('[data-language-action="' + name + '"]');
  const file = async name => {
    await click('#showFiles');
    await evaluate('Array.from(document.querySelectorAll("#files .file")).find(b => b.textContent.includes(' + JSON.stringify(name) + ')).click()');
    await wait(async () => await text('#path') === name, name);
    await ready('#findButton');
  };
  const captured = async name => {
    if (process.env.TEST_OUT) {
      const { writeFile } = await import('node:fs/promises');
      const { data } = await call('Page.captureScreenshot', { format: 'png' });
      await writeFile(path.join(process.env.TEST_OUT, 'language-' + name + '.png'), Buffer.from(data, 'base64'));
    }
  };
  try {
    assert.equal(await text('#path'), 'index.ts');
    await click('#startEdit');
    await position('score');
    // Move before a real request can finish, including an ABA round trip.
    await evaluate('((a) => { const i = a.selectionStart; a.dispatchEvent(new KeyboardEvent("keydown",'
      + '{key:"F12", bubbles:true})); a.setSelectionRange(0,0); '
      + 'a.dispatchEvent(new Event("selectionchange")); a.setSelectionRange(i,i); })(' + input + ')');
    await wait(() => evaluate('document.querySelector("#cancelLanguage").hidden'), 'moved caret cancels jump');
    assert.equal(await text('#path'), 'index.ts');
    await action('diagnostics');
    await click('#cancelLanguage');
    await ready('[data-language-action="diagnostics"]');
    await position('score');
    await key('F12', 'F12');
    await wait(async () => await text('#path') === 'logic.ts' && await selected() === 'score', 'definition across files');
    await key('o', 'KeyO', 10);
    await ready('#languageRows button');
    assert.match(await text('#languageRows'), /score/);
    await click('#languageRows button');
    await wait(async () => await selected() === 'score', 'outline selection');
    await position('2*x', 3);
    await call('Input.insertText', { text: 'String(x)' });
    await click('#back');
    if (await text('#path') !== 'index.ts') await click('#back');
    await wait(async () => await text('#path') === 'index.ts', 'back to caller');
    await ready('#sourceInput');
    await key('m', 'KeyM', 10);
    await ready('[data-language-action="diagnostics"]');
    assert.equal(await text('#languageRows'), '');
    assert.match(await text('#languageStatus'), /未报告|No problems|報告/);
    await position('string', 6);
    await call('Input.insertText', { text: 'number' });
    await action('diagnostics');
    await ready('#languageRows [data-severity="error"]');
    assert.match(await text('#languageRows'), /TS2322/);
    await captured('diagnostic');
    for (const [locale, title] of [['en', 'Language services'], ['ja', '言語サービス'], ['zh-CN', '语言服务']]) {
      await click('#settingsBtn');
      await evaluate('document.querySelector("#languageSelect").value = ' + JSON.stringify(locale)
        + '; document.querySelector("#languageSelect").dispatchEvent(new Event("change"))');
      await wait(async () => await text('.language-head strong') === title, locale);
      await click('#settingsDialog button');
      assert.match(await text('#languageRows'), /TS2322/);
    }
    await click('#languageRows button');
    await wait(async () => await selected() === 'value', 'diagnostic range');
    assert.match(await text('#languageRows'), /TS2322/, 'same-file jump retains diagnostics');
    await action('format');
    await ready('#stageFormat');
    assert.ok(await evaluate('document.querySelector("#leseFormat").hidden'));
    const dirty = await value();
    await click('#stageFormat');
    await ready('#undoReplace');
    assert.match(await value(), /value: number =/);
    await click('#undoReplace');
    await wait(async () => await value() === dirty, 'undo into dirty draft');
    assert.equal(await f.read('project/index.ts'), original);
    assert.equal(await f.read('project/logic.ts'), library);
    // An edit invalidates a request even when its bytes are put back.
    await action('diagnostics');
    await position('number', 6);
    await call('Input.insertText', { text: 'string' });
    await position('string', 6);
    await call('Input.insertText', { text: 'number' });
    await wait(() => evaluate('document.querySelector("#cancelLanguage").hidden'), 'retired analysis');
    await file('levels.json');
    await click('#showLanguage');
    await action('format');
    await ready('#stageFormat');
    assert.doesNotMatch(await text('#languageRows'), /TS2322/);
    await captured('format');
    // Explicitly discard the two disposable drafts before requesting a
    // saved-only observation. The navigation guard must remain in place.
    await click('#refresh');
    await click('#discardConfirm');
    await ready('#refresh');
    await ready('#startEdit');
    assert.equal(await text('#path'), 'levels.json');
    await action('format');
    await click('#leseFormat');
    await ready('#undoReplace');
    assert.equal(await f.read('project/levels.json'), json);
    await click('#reviewEdit');
    await ready('#confirmSave');
    assert.equal(await f.read('project/levels.json'), json);
    await click('#confirmSave');
    await ready('#undoSave');
    const saved = '\ufeff{\r\n  "score": 9007199254740993,\r\n  "name": "🚉"\r\n}\r\n';
    assert.equal(await f.read('project/levels.json'), saved);
    await reload('#startEdit');
    await file('levels.json');
    await click('#showLanguage');
    await action('format');
    await ready('[data-language-action="format"]');
    assert.ok(await evaluate('document.querySelector("#languageProposal").hidden'));
    // A formatter can turn an unsaved edit back into the exact saved text.
    // Opening another clean tab must not hide undo or make it close that tab.
    await click('#startEdit');
    await position('  "score"', 2);
    await call('Input.insertText', { text: '    ' });
    const handwritten = await value();
    await action('format');
    await click('#stageFormat');
    await ready('#undoReplace');
    assert.equal(await value(), saved.slice(1).replaceAll('\r\n', '\n'));
    assert.equal(await evaluate('document.querySelectorAll("#draftTabs .dirty").length'), 0);
    await file('index.ts');
    await click('#startEdit');
    await file('logic.ts');
    await click('#startEdit');
    await click('#stopEdit');
    assert.ok(await evaluate('document.querySelector("#undoReplace").checkVisibility()'), 'undo survives closing an unrelated clean tab');
    await file('levels.json');
    assert.ok(await evaluate('document.querySelector("#undoReplace").checkVisibility()'), 'undo survives navigation');
    await click('#undoReplace');
    assert.equal(await value(), handwritten);
    assert.ok(await evaluate(`!!document.querySelector('#draftTabs [data-path="index.ts"]')`), 'keep unrelated clean tab');
    assert.ok(await evaluate(`!document.querySelector('#draftTabs [data-path="logic.ts"]')`), 'keep unrelated tab closed');
    assert.equal(await f.read('project/levels.json'), saved);
    // Closing the actual target must retire its undo, even if clean.
    await click('#showLanguage');
    await action('format');
    await click('#stageFormat');
    await ready('#undoReplace');
    await click('#stopEdit');
    assert.ok(await evaluate('document.querySelector("#undoReplace").hidden'));
    assert.ok(await evaluate('!document.querySelector("#discardDraft").open'));
    await click('#undoSave');
    await ready('#reviewEdit');
    await click('#reviewEdit');
    await click('#confirmSave');
    await wait(async () => await f.read('project/levels.json') === json, 'restore original bytes');
    await ready('#undoSave');
    await file('levels.json');
    await click('#showLanguage');
    await action('format');
    await ready('#leseFormat');
    const worker = process.env.VIENTO_LESELANG_WORKER;
    try {
      process.env.VIENTO_LESELANG_WORKER = path.join(f.root, 'missing-worker');
      await click('#leseFormat');
      await wait(async () => (await text('#languageStatus')).includes('Lese'), 'missing worker notice');
      await click('#stageFormat');
      await ready('#undoReplace');
      assert.equal(await value(), saved.slice(1).replaceAll('\r\n', '\n'));
      await click('#undoReplace');
      assert.equal(await f.read('project/levels.json'), json);
    } finally {
      if (worker === undefined) delete process.env.VIENTO_LESELANG_WORKER;
      else process.env.VIENTO_LESELANG_WORKER = worker;
    }
    // Simulate an external editor replacing the saved source between the
    // explicit review and confirmation of a verified Lese formatting draft.
    await action('format');
    await ready('#leseFormat');
    await click('#leseFormat');
    await ready('#undoReplace');
    await position('🚉', 2);
    await call('Input.insertText', { text: '北風' });
    const draft = await value();
    assert.equal(draft, saved.slice(1).replaceAll('\r\n', '\n').replace('🚉', '北風'));
    await click('#reviewEdit');
    await ready('#confirmSave');
    const external = '\ufeff{"score":2,"name":"station"}\r\n';
    await f.write('project/levels.json', external);
    await click('#confirmSave');
    await ready('#compareSource');
    assert.equal(await value(), draft);
    assert.equal(await f.read('project/levels.json'), external);
    assert.ok(await evaluate('document.querySelector("#editState").classList.contains("is-unsaved")'));
    await captured('conflict');
    await click('#refresh');
    await click('#discardConfirm');
    await ready('#startEdit');
    assert.equal(await f.read('project/levels.json'), external);
    await action('format');
    await ready('#stageFormat');
    await click('#showFiles');
    await click('#files [title="unreadable.txt"]');
    await wait(async () => (await text('#sourceNote')).includes('UTF-8'), 'unreadable selection');
    await click('#showLanguage');
    assert.equal(await text('#languageRows'), '', 'failed file read must retire the previous preview');
    assert.ok(await evaluate('document.querySelector("#languageProposal").hidden'));
    await file('levels.json');
    await click('#showLanguage');
    assert.equal(await text('#languageRows'), '');
    // Lose both the reply to a successful save and the first receipt lookup.
    // The author must still be able to reconcile the exact draft without a second write.
    await action('format');
    await click('#stageFormat');
    await ready('#undoReplace');
    const staged = await value();
    await click('#reviewEdit');
    await ready('#confirmSave');
    await evaluate(`(() => {
      const send = window.fetch, receipts = [];
      window.endReceiptCheck = () => {
        window.fetch = send;
        delete window.endReceiptCheck;
        return receipts;
      };
      window.fetch = async (url, init) => {
        const response = await send(url, init);
        if (url.endsWith('/edit/apply') || url.endsWith('/edit/result')) {
          receipts.push([url.split('/').pop(), JSON.parse(init.body).editId]);
          if (receipts.length <= 2) {
            await response.text();
            throw new TypeError('Dropped test reply');
          }
        }
        return response;
      };
    })()`);
    await click('#confirmSave');
    await ready('#querySave');
    const committed = '\ufeff' + staged.replaceAll('\n', '\r\n');
    assert.equal(await f.read('project/levels.json'), committed);
    await evaluate('document.querySelector("#undoReplace").click()');
    assert.equal(await value(), staged);
    assert.ok(await evaluate('document.querySelector("#undoReplace").disabled'));
    assert.ok(await evaluate(input + '.readOnly'));
    // A comparison can observe the same bytes without settling the receipt.
    // Returning to the editor must leave its identity and locks intact.
    await click('#compareSource');
    await ready('#confirmRebase');
    assert.match(await text('#editSummary'), /与磁盘一致|Matches disk|ディスクと一致/);
    await click('#editReview [value=back]');
    assert.ok(await evaluate(input + '.readOnly && document.querySelector("#undoReplace").disabled'));
    assert.equal(await value(), staged);
    await click('#querySave');
    await ready('#undoSave');
    const receipts = await evaluate('window.endReceiptCheck()');
    assert.deepEqual(receipts.map(row => row[0]), ['apply', 'result', 'result']);
    assert.ok(receipts[0][1] && receipts.every(row => row[1] === receipts[0][1]));
    assert.equal(await f.read('project/levels.json'), committed);
    await click('#undoSave');
    await ready('#reviewEdit');
    assert.equal(await value(), external.slice(1).replaceAll('\r\n', '\n'));
    assert.equal(await f.read('project/levels.json'), committed);
    await click('#refresh');
    await click('#discardConfirm');
    await ready('#startEdit');
    await f.write('demo/project.godot', 'config_version=5\n[application]\nconfig/name="Station"\nrun/main_scene="res://main.tscn"\n');
    await f.write('demo/main.tscn', '[gd_scene format=3]\n[node name="Station" type="Node"]');
    await f.write('demo/main.gd', 'extends Node\nfunc _ready():\n    proceed()\n');
    await f.write('demo/routes.gd', 'class_name Routes\nstatic func proceed():\n    pass\n');
    const game = await previewCommand(['--project', path.join(f.folder, 'demo/project.godot'), '--read-only']);
    cleanup.push(() => game.close());
    await open(game.url, '#refresh');
    await file('main.gd');
    await click('#showLanguage');
    await action('symbols');
    await ready('#languageRows button');
    assert.match(await text('#languageRows'), /_ready/);
    await evaluate('new Promise(done => { document.addEventListener("selectionchange", () => done(true), { once: true });'
      + 'window.getSelection().collapse(document.querySelector("#code [data-line=\\"3\\"]").firstChild, 5) })');
    await key('F12', 'F12');
    await wait(async () => await text('#path') === 'routes.gd', 'read-only declaration jump');
    assert.equal(await evaluate('window.getSelection().toString()'), 'proceed');
    assert.ok(await evaluate('document.querySelector("#startEdit").hidden'));
    await captured('declarations');
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ ...await editor.verified(), browser: (await call('Browser.getVersion')).product,
      definition: true, caretMoved: true, cancel: true, dirtyDependency: true, diagnosticRange: true, undoDraft: true, stale: true,
      reconciledFormat: true, singleSave: true, compareKeptReceipt: true, undoAcrossTabs: true, undoTabClose: true, failedReadRetired: true,
      locales: ['en', 'ja', 'zh-CN'], verifiedProposal: true, absentWorker: true, reviewedSave: true, restoredBytes: true, staleSaveRefused: true, draftRetained: true, readOnlyGodot: true }));
  } catch (error) {
    console.error(await evaluate('["path","languageStatus","languageRows","editMessage","error"].map(id=>document.getElementById(id)?.textContent?.slice(0,100))').catch(() => []), errors);
    await captured('error').catch(() => {});
    throw error;
  }
}

try { await smoke(); }
finally { for (const clean of cleanup.reverse()) await clean(); }
