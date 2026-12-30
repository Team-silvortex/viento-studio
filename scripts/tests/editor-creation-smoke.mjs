// Run with Node 24 and VIENTO_CHROME_BIN or pass the Chrome executable as argv[2].
// Only the temporary copy of the bundled example is writable. The report lives
// in a separate fresh system temporary directory after the fixture is removed.
import { browserSourceHashes } from './helpers/browser-module-inputs.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { openDocumentEditor } from './helpers/editor-browser.mjs';
import { fileURLToPath } from 'node:url';
import { API_PATHS } from '../../engine/document-contract.mjs';
import { runCommand } from '../lib/process.mjs';
import { listMediaAssets } from '../lib/media-assets.mjs';
import { exerciseComposing, exerciseLongBlocks, exerciseWritingResize } from './helpers/editor-creation-input.mjs';
import { exerciseComposedHistory, exerciseHistoryOwners, exerciseRowHistory,
  exerciseTerminalHistory } from './helpers/editor-creation-history.mjs';
import { exerciseMedia, exerciseMixedMedia, exerciseRepeatedMedia, exerciseSectionMedia, exerciseStructuredMedia } from './helpers/editor-creation-media.mjs';
import { exerciseTemplate, exerciseUnreadTemplate, exerciseTemplateReadback } from './helpers/editor-creation-templates.mjs';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { serve } from './helpers.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { wait } from './helpers/world-build-browser.mjs';

const app = fileURLToPath(new URL('../../', import.meta.url));
const output = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-editor-creation-'));
const report = { startedAt: new Date().toISOString(), node: process.version, steps: [], writes: [], projectWrites: 0, dialogs: [], templates: [], fields: [], errors: [] };
const cleanup = [], fixture = { after: action => cleanup.push(action) };
const script = '#docList button[data-path*="scripts/checkpoint"]';
const created = '#docList button[data-path*="draft-journey"]';
const typeSelect = '#docCreateTypeSelect', name = 'documents/characters/draft-journey';
const template = '\ufeff# 角色 / Actor 😀\r\n\r\n## 资料\r\n姓名： 旅人  \r\n职业：向导\r\n顺序：1\r\n进度：2\r\n显示：true\r\n\r\n黎明时出发。  \n';
const source = '#docSourceEditor', filename = '#docCreatePathInput';
const state = "(await import('/web/modules/app-state.js')).appState";
const longTypes = { scene: '同一段旅程的章节记录 · 雨中车站', script: '同一段旅程的章节记录 · 归来的信 / NotesForAllTheEveningChapters' };
const mixedPath = 'documents/characters/dawn-mixed.json';
const mixedSource = '\uFEFF{\n  "title": "晨"\r\n}\n';
const repeatedPath = 'documents/characters/dawn-rows.json';
const repeatedSource = '[\r\n  0,\r\n  1,\r\n  "窗",\r\n  1\n]\r\n';
const blocksPath = 'documents/characters/three-blocks.md';
const blocksSource = '姓名：晴\r\n\r\n乙\r\n\r\n丙';
const albumPath = 'documents/characters/evening-album.md';
const rowsPath = 'documents/characters/two-lines.json';
const rows = '{\r\n  "title": "旧稿\\n",\r\n  "place": "海边"\r\n}\r\n';
const messagePath = 'documents/characters/evening-message.md', message = '雨停了。\r\n\r\n桥边。\r\n';
const album = '\uFEFF# 画册\r\n\r\n## 说明\r\n 春天  \r\n\r\n## 封面\r\n清晨\r\n\r\n## 说明\r\n文字\r\n';

async function inputs() {
  const names = ['scripts/tests/editor-creation-smoke.mjs', 'scripts/tests/helpers.mjs', 'scripts/tests/helpers/editor-browser.mjs',
    'scripts/tests/helpers/world-build-browser.mjs', 'scripts/tests/helpers/editor-creation-input.mjs',
    'scripts/tests/helpers/editor-creation-history.mjs',
    'scripts/tests/helpers/editor-creation-media.mjs', 'scripts/tests/helpers/editor-creation-templates.mjs',
    'scripts/tests/helpers/world-behavior-create-fixture.mjs', 'scripts/lib/doc-api-service.mjs',
    'engine/document-contract.mjs', 'engine/source-draft.mjs', 'web/index.html', 'web/modules/app-keyboard.js',
    'web/modules/app-field-editor.js', 'web/modules/app-field-draft.js', 'web/modules/app-services.js', 'web/modules/app-source-reveal.js',
    'web/modules/app-document-create.js', 'web/modules/app-project-settings.js', 'engine/field-changes.mjs', 'engine/source-text.mjs',
    'scripts/lib/project-service.mjs', 'scripts/lib/media-assets.mjs', 'engine/media-format.mjs', 'web/modules/app-media-editor.js',
    'engine/fields.mjs', 'engine/source-path.mjs', 'engine/media-insertion.mjs', 'scripts/lib/media-insertion.mjs', 'web/modules/app-document-view.js',
    'web/editor-layout.css', 'web/styles.css', 'web/i18n/en.js', 'web/i18n/ja.js',
    'web/source-search.css', 'web/source-indentation.css', 'web/source-position.css',
    'examples/scene-behaviors/workspace.json', 'examples/scene-behaviors/templates/script.txt',
    'web/modules/app-runtime.js', 'web/modules/app-state.js', 'web/modules/app-doc-service.js', 'web/modules/app-helpers.js'];
  for (const dir of ['engine', 'web/modules']) {
    for (const file of (await fs.readdir(path.join(app, dir))).sort()) {
      if (/^(?:app-)?editor-.*\.m?js$/.test(file)) names.push(dir + '/' + file);
    }
  }
  return browserSourceHashes('editor', names, hash);
}

async function openBrowser(base, profile) {
  const browser = await openDocumentEditor({ base, profile, fixture, report, writes: report.writes,
    observe(request, pathname) {
      if (request.method === 'POST' && pathname === API_PATHS.PROJECT) report.projectWrites++;
      if (request.method === 'GET' && pathname.startsWith('/templates/')) report.templates.push(pathname);
      if (request.method !== 'POST' || pathname !== API_PATHS.FIELDS) return;
      const { sourcePath, documentType } = JSON.parse(request.postData);
      report.fields.push({ sourcePath, documentType });
    },
  });
  const choose = async id => {
    await browser.ready(typeSelect);
    await browser.setField(typeSelect, id, 'change');
  };
  return { ...browser, fill: browser.insert, choose };
}

async function exercise({ evaluate, click, ready, key, navigate, value, choose, fill }, root) {
  const { steps, writes } = report;
  const activeTypeName = () => evaluate("document.getElementById('docCreateTypeName').textContent");
  const file = name + '.md';
  const authors = async () => Object.fromEntries(Object.entries(await fingerprint(root)).filter(([name]) => !name.startsWith('.viento/')));
  const before = await authors();
  const display = text => text.replaceAll('\r\n', '\n');
  const mode = kind => wait(() => evaluate(state + '.editInputMode===' + JSON.stringify(kind)), kind);
  const idle = () => wait(() => evaluate('((s)=>!s.isSaving&&!s.isRebuilding&&!s.isLoadingSource&&!s.isLoadingTemplate&&!s.isLoadingFields)(' + state + ')'), 'idle editor');
  const select = async id => { await choose(id); await idle(); };
  const field = '#docFieldEditor .doc-field-input[aria-label*="姓名"]';
  const assertOpen = async expected => {
    await ready(source);
    await idle();
    assert.equal(await value(source), display(expected));
    assert.equal(await evaluate(state + '.activeEditSourceVersion'), hash(expected));
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
  };

  await click(script);
  await click('#docCreateBtn');
  await ready(filename);
  await idle();
  assert.equal(await value(typeSelect), 'script');
  assert.equal(await activeTypeName(), longTypes.script);
  assert.equal(await value(source), display(await fs.readFile(path.join(root, 'templates/script.txt'), 'utf8')));
  assert.match(await value(filename), /^documents\/scripts\/[^/]+\.txt$/);
  steps.push('New inherited the script type, directory and file extension from the selected document.');

  const scriptPath = await value(filename);
  await fill(filename, 'documents/scripts/上一份草稿.txt');
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(filename), scriptPath);
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
  await select('character');
  assert.equal(await value(typeSelect), 'character');
  const characterLabel = await evaluate("document.getElementById('docCreateTypeSelect').selectedOptions[0].textContent");
  assert.equal(await activeTypeName(), characterLabel);
  assert.match(await value(filename), /^documents\/characters\/[^/]+\.md$/);
  assert.equal(await value(source), display(template));
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
  assert.deepEqual(report.templates, ['/templates/script.txt', '/templates/character.md']);
  steps.push('A clean type switch loaded the project Markdown template and replaced the suggested path.');

  const characterPath = await value(filename);
  await click(filename);
  await key('Z', 'KeyZ', 90, 10);
  assert.equal(await value(filename), characterPath);
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
  assert.equal(writes.length, 0);
  steps.push('Redo in the filename after switching types did not restore the previous suggestion or mark a fresh template dirty.');

  await fill(filename, 'documents/characters/../draft.md');
  assert.equal(await evaluate('document.querySelector("#docSaveBtn").disabled'), true);
  await key('s', 'KeyS', 83, 2);
  await idle();
  assert.ok(await evaluate('document.querySelector("#docCreatePathInput").classList.contains("is-invalid")'));
  assert.equal(writes.length, 0);
  await fill(filename, name);
  await ready('#docSaveBtn');
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), true);
  steps.push('An invalid path blocked toolbar and keyboard saves. A valid filename restored Save and marked the draft dirty.');

  await click('#docEditFieldModeBtn');
  await ready(field);
  assert.equal(await value(field), '旅人');
  const changed = template.replace('旅人', '小春 / はる 😀');
  const beforeCut = changed.replace('😀  ', '😀。  ');
  await fill(field, '小春 / はる 😀。');
  await select('script');
  assert.deepEqual(report.dialogs, ['confirm']);
  assert.equal(await value(typeSelect), 'character');
  assert.equal(await activeTypeName(), characterLabel);
  assert.equal(await value(filename), name);
  assert.equal(await value(field), '小春 / はる 😀。');
  await mode('fields');
  await click('#docEditSourceModeBtn');
  await mode('source');
  assert.equal(await value(source), display(beforeCut));
  assert.deepEqual(await authors(), before);
  assert.equal(writes.length, 0);
  steps.push('Declining a second type switch preserved the path and field draft. Source showed only the changed value.');

  const caret = display(beforeCut).indexOf('。');
  const position = () => evaluate("document.querySelector('#docSourceEditor').selectionStart");
  await evaluate("document.querySelector('#docSourceEditor').setSelectionRange(" + (caret + 1) + "," + (caret + 1) + ")");
  await key('Backspace', 'Backspace', 8);
  assert.equal(await value(source), display(changed));
  // The final edit before the first save belongs to the filename, not
  // the body. Its old history must retire once that name is permanent.
  await fill(filename, name + '-temporary');
  await fill(filename, name);
  await evaluate("document.getElementById('docSourceEditor').focus()");
  await key('s', 'KeyS', 83, 2);
  await wait(() => evaluate('!' + state + '.isCreating'), 'created document');
  await assertOpen(changed);
  await ready(created + '.active');
  assert.deepEqual(writes, [{ path: file, expectedVersion: undefined, force: false, create: true, documentType: 'character', status: 200 }]);
  const after = await authors();
  const record = Object.keys(after).find(k => !Object.hasOwn(before, k) && /^metadata\/documents\/.+\.json$/.test(k));
  assert.ok(record);
  const registered = JSON.parse(await fs.readFile(path.join(root, record), 'utf8'));
  assert.equal(registered.sourcePath, file);
  assert.equal(registered.documentType, 'character');
  assert.deepEqual(after, { ...before, [file]: hash(changed), [record]: after[record] });
  steps.push('Save appended the template suffix, created one file and one registration and selected its exact revision.');

  const savedPosition = await position();
  const finalName = await value(filename);
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(source), display(beforeCut), 'Undo after the initial create');
  assert.equal(await value(filename), finalName);
  assert.equal(savedPosition, caret);
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), true);
  await key('Z', 'KeyZ', 90, 10);
  await assertOpen(changed);
  assert.equal(writes.length, 1);
  assert.deepEqual(await authors(), after);
  steps.push('Editing the filename last retained the source caret. After creation Undo and Redo changed the draft without changing the hidden name or recreating the file.');

  await navigate(true);
  await click(created);
  await click('#docEditBtn');
  await assertOpen(changed);
  await click('#docEditBlockModeBtn');
  await mode('blocks');
  const heading = '#docBlockEditor textarea[data-block-index="0"]';
  const block = '#docBlockEditor textarea[data-block-index="2"]';
  const checkBlockLabel = async (selector, type, label) => {
    const actual = await evaluate(`((e) => [e.dataset.blockType, e.previousElementSibling.textContent,
      e.getAttribute('aria-label')])(document.querySelector(${JSON.stringify(selector)}))`);
    assert.deepEqual(actual, [type, label, label]);
  };
  assert.equal(await value(heading), '# 角色 / Actor 😀');
  await checkBlockLabel(heading, 'heading', '段落 1 · 标题');
  await fill(heading, '傍晚');
  await checkBlockLabel(heading, 'text', '段落 1 · 正文');
  await fill(block, '# 夕阳');
  await checkBlockLabel(block, 'heading', '段落 3 · 标题');
  await click('#docEditSourceModeBtn');
  await mode('source');
  assert.equal(await value(source), display(changed).replace('# 角色 / Actor 😀', '傍晚').replace('黎明时出发。  ', '# 夕阳'));
  await click('#docEditBlockModeBtn');
  await mode('blocks');
  await checkBlockLabel(heading, 'text', '段落 1 · 正文');
  await checkBlockLabel(block, 'heading', '段落 3 · 标题');
  await key('z', 'KeyZ', 90, 2);
  await checkBlockLabel(block, 'text', '段落 3 · 正文');
  await click(heading);
  await key('z', 'KeyZ', 90, 2);
  await checkBlockLabel(heading, 'heading', '段落 1 · 标题');
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
  assert.equal(writes.length, 1);
  steps.push('The visible and accessible types followed heading and prose edits, a visit to Source and native undo in both blocks.');
  await fill(heading, '# 作者 / Actor 😀');
  assert.equal(await value(block), '黎明时出发。  ');
  await fill(block, '日出时出发。  ');
  await click('#docEditFieldModeBtn');
  await ready(field);
  assert.equal(await value(field), '小春 / はる 😀');
  await fill(field, '晴');
  await click('#docEditSourceModeBtn');
  await mode('source');
  const final = changed.replace('# 角色', '# 作者').replace('黎明', '日出').replace('小春 / はる 😀', '晴');
  assert.equal(await value(source), display(final));
  assert.equal(writes.length, 1);
  const target = { sourcePath: file, documentType: 'character' };
  assert.deepEqual(report.fields, [target, target]);
  steps.push('After reload, replacing the first block retained the BOM. Paragraph and field edits reached the same source without an implicit write.');

  await click('#docSaveBtn');
  await assertOpen(final);
  assert.equal(writes.length, 2);
  assert.equal(writes[1].expectedVersion, hash(changed));
  assert.equal(writes[1].create, false);
  assert.equal(writes[1].force, false);
  assert.equal(writes[1].status, 200);
  assert.ok(writes[1].path.endsWith(file));
  assert.equal(await fs.readFile(path.join(root, file), 'utf8'), final);
  assert.deepEqual(await authors(), { ...after, [file]: hash(final) });
  assert.deepEqual(report.dialogs, ['confirm']);
  steps.push('The guarded update preserved the BOM, CRLF endings, whitespace and all other files.');

  await click('#docEditFieldModeBtn');
  const row = label => '#docFieldEditor .doc-field-input[aria-label*="' + label + '"]';
  const first = row('顺序'), second = row('进度'), changedOnly = '.doc-field-modified-filter input';
  const focused = selector => evaluate('document.activeElement === document.querySelector(' + JSON.stringify(selector) + ')');
  const status = () => evaluate("document.querySelector('#docEditStatus').textContent");
  const matchingReset = '#docFieldEditor .doc-field-row:not([hidden]) .doc-field-reset';
  await fill('.doc-field-search', '晴');
  for (const keyboard of [false, true]) {
    await fill(field, '雪');
    if (keyboard) {
      await key('Tab', 'Tab', 9);
      assert.ok(await focused(matchingReset), 'Tab from a changed match must reach its own Reset');
      await key(' ', 'Space', 32);
    } else await click(matchingReset);
    assert.equal(await value(field), '晴', 'a value search must not hide a row while pressing Reset');
    assert.equal(await value('.doc-field-search'), '晴');
    assert.equal(await focused(field), true);
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
    assert.equal(writes.length, 2);
  }
  await fill('.doc-field-search', '');
  steps.push('A field found by value could be restored by pointer and by Tab then Space after its value stopped matching the query.');
  await fill('.doc-field-search', '姓名');
  await fill(field, '薄雾');
  const range = () => evaluate('((e) => [e.selectionStart,e.selectionEnd,e.selectionDirection])(document.querySelector('
    + JSON.stringify(field) + '))');
  await evaluate('document.querySelector(' + JSON.stringify(field) + ').setSelectionRange(0,1,"backward")');
  const beforeVisit = await range();
  await click('#docEditSourceModeBtn'); await mode('source');
  assert.equal(await value(source), display(final.replace('晴', '薄雾')));
  await click('#docEditFieldModeBtn'); await mode('fields'); await idle();
  assert.equal(await value(field), '薄雾');
  const restored = { filter: await value('.doc-field-search'), focused: await focused(field), range: await range() };
  if (!restored.focused) await click(field);
  await key('z', 'KeyZ', 90, 2);
  assert.deepEqual({ ...restored, undo: await value(field) }, { filter: '姓名', focused: true, range: beforeVisit, undo: '晴' });
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
  await key('Z', 'KeyZ', 90, 10);
  assert.equal(await value(field), '薄雾');
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), true);
  await key('z', 'KeyZ', 90, 2);
  await fill('.doc-field-search', '');
  assert.equal(writes.length, 2);
  steps.push('An unchanged Source visit preserved a field query, backward selection and native undo and redo without writing.');
  const occupation = row('职业');
  await fill(occupation, '教师');
  await click('#docEditBlockModeBtn'); await mode('blocks');
  await click('#docEditFieldModeBtn'); await mode('fields'); await idle();
  assert.ok(await focused(occupation));
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(occupation), '向导');
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
  assert.equal(writes.length, 2);
  steps.push('Returning from Blocks focused the second field. Undo in that field returned to the saved draft.');
  await fill(first, '-');
  await fill(second, '1e');
  await fill('.doc-field-search', '姓名');
  await click('#docSaveBtn');
  await idle();
  assert.equal(writes.length, 2);
  assert.ok(await focused(first));
  assert.match(await status(), /修正/);
  await fill(first, '3');
  assert.ok(await focused(first));
  assert.match(await status(), /修正/);
  await fill(second, '4');
  assert.equal(await status(), '');
  assert.deepEqual(await authors(), { ...after, [file]: hash(final) });
  steps.push('Save revealed two invalid numbers hidden by a filter. Correcting the first kept focus, correcting the second cleared the warning without writing.');
  await click(changedOnly);
  await click(second);
  await key('s', 'KeyS', 83, 2);
  await idle();
  assert.equal(writes.length, 3);
  const saved = final.replace('顺序：1', '顺序：3').replace('进度：2', '进度：4');
  assert.deepEqual(await authors(), { ...after, [file]: hash(saved) });
  assert.equal(await evaluate("document.querySelectorAll('.doc-field-row:not([hidden])').length"), 0);
  assert.ok(await focused(changedOnly), 'keyboard focus returns to the filter hiding the saved row');
  await key(' ', 'Space', 32);
  await ready(first);
  assert.equal(await value(first), '3');
  assert.equal(await value(second), '4');
  steps.push('Ctrl+S removed the saved rows from Modified only. Space on the focused filter brought the saved fields back.');

  const choice = row('显示');
  await click(second);
  await key('Tab', 'Tab', 9);
  assert.ok(await focused(choice));
  await key('ArrowDown', 'ArrowDown', 40);
  assert.equal(await value(choice), 'false');
  await key('s', 'KeyS', 83, 2);
  await idle();
  assert.equal(writes.length, 4);
  assert.deepEqual(await authors(), { ...after, [file]: hash(saved.replace('显示：true', '显示：false')) });
  assert.ok(await focused(choice), 'a temporarily disabled select should regain keyboard focus after saving');
  await key('ArrowUp', 'ArrowUp', 38);
  assert.equal(await value(choice), 'true');
  await click(changedOnly);
  await ready(choice);
  for (let i = 0; i < 8 && !await focused(choice); i++) await key('Tab', 'Tab', 9);
  assert.ok(await focused(choice));
  await key('s', 'KeyS', 83, 2);
  await idle();
  assert.equal(writes.length, 5);
  assert.deepEqual(await authors(), { ...after, [file]: hash(saved) });
  assert.ok(await focused(changedOnly), 'the hidden select should return focus to Modified only');
  steps.push('Keyboard save from a switch preserved focus on the visible choice and returned to the filter when the row disappeared.');
  await key(' ', 'Space', 32);
  await click(second); await key('Tab', 'Tab', 9); await key('ArrowDown', 'ArrowDown', 40);
  assert.equal(await value(choice), 'false');
  await click(changedOnly);
  for (let i = 0; i < 8 && !await focused(choice); i++) await key('Tab', 'Tab', 9);
  assert.ok(await focused(choice));
  await key('ArrowUp', 'ArrowUp', 38);
  assert.equal(await value(choice), 'true');
  assert.ok(await focused(changedOnly), 'reverting the last changed switch should return to Modified only');
  assert.equal(writes.length, 5);
  assert.deepEqual(await authors(), { ...after, [file]: hash(saved) });
  steps.push('Reverting the last filtered switch with the keyboard returned to Modified only without writing.');

  await key(' ', 'Space', 32);
  for (const [selector, draft] of [[field, '黄昏的信 😀'], [first, '12']]) {
    const base = await value(selector);
    await fill(selector, draft);
    const id = await evaluate('document.activeElement.id');
    await click('.doc-field-row:has(#' + id + ') .doc-field-reset');
    assert.ok(await focused(selector));
    assert.equal(await value(selector), base);
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
    await key('z', 'KeyZ', 90, 2);
    assert.equal(await value(selector), draft, 'Undo after resetting ' + id);
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), true);
    await key('z', 'KeyZ', 90, 10);
    assert.equal(await value(selector), base);
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
  }
  assert.equal(writes.length, 5);
  assert.deepEqual(await authors(), { ...after, [file]: hash(saved) });
  steps.push('Reset of a text or numeric field was one undoable edit. Redo returned to the saved values without another write.');
}

async function exerciseEmptyHistory({ evaluate, click, ready, key, value, fill }, root) {
  const before = await fingerprint(root), count = report.writes.length;
  const counts = () => evaluate("['docEditMetrics','sourcePositionText'].map(id => document.getElementById(id).textContent)");
  const empty = ['0 字 · 1 行', '第 1 行，第 1 列 · 共 1 行'];
  for (const page of ['empty-one', 'empty-two']) {
    await click('#docList button[data-path*="characters/' + page + '"]');
    await click('#docEditBtn'); await ready(source);
    assert.equal(await value(source), '');
    if (page === 'empty-one') {
      assert.deepEqual(await counts(), empty);
      await fill(source, '只属于第一页\n\n');
      assert.deepEqual(await counts(), ['6 字 · 3 行', '第 3 行，第 1 列 · 共 3 行']);
      await key('z', 'KeyZ', 90, 2);
    } else {
      await evaluate("document.querySelector('#docSourceEditor').focus()");
      await key('Z', 'KeyZ', 90, 10);
    }
    assert.equal(await value(source), '', page + ' must have its own history');
    assert.deepEqual(await counts(), empty);
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
    await click('#docEditBtn'); await ready('#docCreateBtn');
  }
  assert.equal(report.writes.length, count);
  assert.deepEqual(await fingerprint(root), before);
  report.steps.push('Metrics agreed with the current line and total for an empty file, two terminal breaks and Undo. Both original files remained empty.');
  report.steps.push('An abandoned edit on an empty document could not be redone on another empty document.');
}

async function exerciseBlockHistory({ evaluate, click, ready, key, value, fill, call, navigate }, root) {
  const count = report.writes.length, file = path.join(root, blocksPath);
  const block = '#docBlockEditor textarea[data-block-index="1"]';
  const open = async () => {
    await click('#docList button[data-path*="characters/three-blocks"]');
    await click('#docEditBtn'); await ready(source);
  };
  const dirty = () => evaluate(state + '.editHasUnsavedChanges');
  await open();
  await click('#docEditBlockModeBtn'); await ready(block);
  assert.equal(await value(block), '乙');
  await fill(block, '\n乙\n');
  await evaluate("document.activeElement.setSelectionRange(1, 2, 'backward')");
  await click('#docEditSourceModeBtn'); await ready(source);
  const expected = blocksSource.replace('乙', '\r\n乙\r\n');
  assert.equal(await value(source), expected.replaceAll('\r\n', '\n'));
  await click('#docEditBlockModeBtn'); await ready(block);
  assert.equal(await value(block), '\n乙\n');
  assert.deepEqual(await evaluate('((e)=>[e.dataset.blockIndex,e.selectionStart,e.selectionEnd,e.selectionDirection])(document.activeElement)'),
    ['1', 1, 2, 'backward']);
  const image = await call('Page.captureScreenshot', { format: 'png' });
  await fs.writeFile(path.join(output, 'block-edges.png'), Buffer.from(image.data, 'base64'));
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(block), '乙');
  assert.equal(await dirty(), false);
  await key('Z', 'KeyZ', 90, 10);
  assert.equal(await value(block), '\n乙\n');
  assert.equal(await dirty(), true);
  assert.equal(report.writes.length, count);
  assert.equal(await fs.readFile(file, 'utf8'), blocksSource);
  report.steps.push('A read-only Source visit kept the middle block’s leading and trailing blank lines, selection and keyboard history.');
  await evaluate("document.activeElement.setSelectionRange(1, 2, 'backward')");
  await click('#docEditFieldModeBtn');
  const name = '#docFieldEditor .doc-field-input[aria-label*="姓名"]';
  await ready(name); assert.equal(await value(name), '晴');
  await click('#docEditBlockModeBtn'); await ready(block);
  await fs.writeFile(path.join(output, 'block-fields-return.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  assert.equal(await value(block), '\n乙\n');
  assert.deepEqual(await evaluate('((e)=>[e.dataset.blockIndex,e.selectionStart,e.selectionEnd,e.selectionDirection])(document.activeElement)'),
    ['1', 1, 2, 'backward']);
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(block), '乙');
  assert.equal(await dirty(), false);
  await key('Z', 'KeyZ', 90, 10);
  assert.equal(await value(block), '\n乙\n');
  assert.equal(await dirty(), true);
  assert.equal(report.writes.length, count);
  report.steps.push('Visiting Fields from Blocks returned to the same selected character and surrounding blank lines. Undo and redo did not write.');
  await key('s', 'KeyS', 83, 2);
  await wait(() => evaluate('((s)=>!s.isSaving&&!s.isRebuilding&&!s.editHasUnsavedChanges)(' + state + ')'), 'save blocks');
  assert.equal(await fs.readFile(file, 'utf8'), expected);
  await click('#docEditSourceModeBtn'); await ready(source);
  await click('#docEditBlockModeBtn'); await ready(block);
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(block), '乙');
  assert.equal(await dirty(), true);
  await key('Z', 'KeyZ', 90, 10);
  assert.equal(await dirty(), false);
  await navigate(true);
  await open();
  assert.equal(await value(source), expected.replaceAll('\r\n', '\n'));
  assert.equal(await evaluate(state + '.activeEditSourceVersion'), hash(expected));
  assert.equal(report.writes.length, count + 1);
  await click('#docEditBtn'); await ready('#docCreateBtn');
  report.steps.push('Saving the seven-line document once retained native block undo and redo. Reopening confirmed every CRLF and the revision.');
}

async function checkBlankDraftLayout({ evaluate, call }, language) {
  const sizes = [[320, 480], [340, 220], [667, 350], [768, 500], [1101, 480], [1280, 720]];
  try {
    for (const [width, height] of sizes) {
      await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
      const measure = await evaluate(`(() => {
        const keys = ['docCreateTypeSelect', 'docCreatePathInput', 'docSaveBtn', 'docCancelBtn', 'docSourceEditor',
          'docEditDirtyIndicator', 'docEditStatus'];
        const covered = keys.filter(id => {
          const el = document.getElementById(id);
          el.scrollIntoView({ block: 'center', inline: 'nearest' });
          const r = el.getBoundingClientRect();
          return !el.contains(document.elementFromPoint(r.left + r.width/2, r.top + r.height/2));
        });
        const area = document.getElementById('docSourceEditor'), css = getComputedStyle(area);
        const lines = Math.floor((area.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom))/parseFloat(css.lineHeight));
        const message = document.getElementById('docEditStatus');
        const heading = document.querySelector('.doc-create-title');
        const type = document.getElementById('docCreateTypeSelect');
        const label = type.selectedOptions[0].textContent;
        const measure = document.createElement('span');
        measure.style.cssText = 'position:absolute;visibility:hidden;white-space:pre';
        measure.style.font = getComputedStyle(type).font;
        measure.textContent = label;
        document.body.append(measure);
        const labelWidth = measure.offsetWidth;
        measure.remove();
        heading.scrollIntoView({ block: 'center', inline: 'nearest' });
        const rect = heading.getBoundingClientRect();
        const visibleType = heading.innerText.includes(label) && heading.scrollWidth <= heading.clientWidth + 1
          && heading.scrollHeight <= heading.clientHeight + 1 && rect.top >= 0 && rect.bottom <= innerHeight
          && heading.contains(document.elementFromPoint(rect.left + rect.width/2, rect.bottom - 2));
        return { covered, lines, overflow: document.documentElement.scrollWidth - innerWidth,
          label, labelWidth, selectWidth: type.clientWidth, visibleType,
          messageOverflow: message.scrollHeight - message.clientHeight,
          dirty: document.getElementById('docEditDirtyIndicator').classList.contains('is-unsaved') };
      })()`);
      const ok = measure.visibleType && measure.label === longTypes.script
        && !measure.covered.length && measure.lines >= 2 && measure.overflow === 0
        && measure.messageOverflow <= 1 && measure.dirty;
      report.blankDraftLayouts.push({ language, width, height, ...measure, ok });
      if (width === 320 && language === 'zh-CN') {
        const image = await call('Page.captureScreenshot', { format: 'png' });
        await fs.writeFile(path.join(output, 'new-file-heading.png'), Buffer.from(image.data, 'base64'));
      }
      await evaluate("document.getElementById('docEditStatus').scrollIntoView({ block: 'center' })");
      if (width === 320 || !ok && language === 'zh-CN') {
        const image = await call('Page.captureScreenshot', { format: 'png' });
        await fs.writeFile(path.join(output, 'blank-' + language + '-' + width + '.png'), Buffer.from(image.data, 'base64'));
      }
    }
  } finally { await call('Emulation.clearDeviceMetricsOverride'); }
}

async function exerciseMissingTemplate({ evaluate, click, ready, value, fill, call, navigate, key }, root) {
  const manifest = JSON.parse(await fs.readFile(path.join(root, 'workspace.json'), 'utf8'));
  const entry = manifest.documentTypes.find(type => type.id === 'script');
  const file = path.join(root, manifest.paths.templates, entry.template), moved = file + '.unavailable';
  const before = await fingerprint(root), count = report.writes.length;
  const status = () => evaluate("document.querySelector('#docEditStatus').textContent");
  await fs.rename(file, moved);
  try {
    await navigate(true);
    await click(script);
    await click('#docCreateBtn'); await ready(filename);
    assert.equal(await value(typeSelect), 'script');
    await wait(async () => (await status()).includes('模板加载失败'), 'blank template fallback');
    assert.equal(await value(source), '');
    const suggested = await value(filename);
    await fill(filename, 'documents/scripts/');
    assert.match(await status(), /新建路径无效/);
    await fill(filename, 'documents/scripts/归途 ');
    await call('Input.insertText', { text: '正文.txt' });
    assert.equal(await value(filename), 'documents/scripts/归途 正文.txt');
    await click(source);
    assert.match(await status(), /模板加载失败/);
    report.blankDraftLayouts = [];
    report.blankNotices = {};
    for (const [code, pattern] of [['en', /blank template/], ['ja', /空のテンプレート/], ['zh-CN', /模板加载失败/]]) {
      await evaluate("(await import('/web/i18n/index.js')).applyLanguage('" + code + "')");
      assert.match(await status(), pattern);
      report.blankNotices[code] = await status();
      assert.equal((report.blankNotices[code].match(/404/g) || []).length, 1);
      assert.doesNotMatch(report.blankNotices[code], /Not found|not_found|请求尝试/);
      await checkBlankDraftLayout({ evaluate, call }, code);
      assert.equal(await value(filename), 'documents/scripts/归途 正文.txt');
      assert.equal(await value(source), '');
      assert.match(await status(), pattern);
      const expected = {
        en: ['Characters: 0 · Lines: 1', 'Line 1 of 1, column 1'],
        ja: ['0 文字 · 1 行', '1 行、1 列 · 全 1 行'],
        'zh-CN': ['0 字 · 1 行', '第 1 行，第 1 列 · 共 1 行'],
      };
      assert.deepEqual(await evaluate("['docEditMetrics','sourcePositionText'].map(id => document.getElementById(id).textContent)"), expected[code]);
    }
    assert.equal(report.blankDraftLayouts.filter(item => !item.ok).length, 0, 'check the full type name, footer and draft in blankDraftLayouts');
    report.steps.push('The full selected type remained visible in the New document heading, including its distinguishing suffix, at all six sizes in three languages.');
    report.steps.push('A two-part filename retained its interior space. The blank draft, warning and actions stayed reachable at six sizes in all three languages.');
    const image = await call('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(path.join(output, 'blank-template-fallback.png'), Buffer.from(image.data, 'base64'));
    const occupied = 'documents/scripts/checkpoint.txt';
    await fill(filename, occupied);
    await fill(source, '标题：傍晚\n');
    await click('#docSaveBtn');
    await wait(async () => (await status()).includes('路径已存在'), 'existing file warning');
    assert.equal(report.writes.length, count + 1);
    assert.equal(report.writes.at(-1).status, 409);
    await click('#docEditFieldModeBtn');
    await wait(() => evaluate(state + ".editInputMode==='fields' && !" + state + ".isLoadingFields"), 'new file fields');
    const warning = await status();
    await fs.writeFile(path.join(output, 'collision-fields.png'), Buffer.from(
      (await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await click('#docEditSourceModeBtn'); await ready(source);
    const back = await status();
    assert.equal(await value(source), '标题：傍晚\n');
    await fill(filename, suggested);
    assert.deepEqual([warning, back, await status()], [
      '路径已存在，请更换新建路径', '路径已存在，请更换新建路径', report.blankNotices['zh-CN'],
    ]);
    report.steps.push('An existing filename kept its collision warning in Fields and Source. Renaming revealed the missing template again. One rejected request and no retries.');
    const dialogs = report.dialogs.length;
    await click('#docCancelBtn');
    await wait(() => report.dialogs.length > dialogs, 'discard prompt');
    assert.deepEqual(report.dialogs.slice(dialogs), ['confirm']);
    assert.equal(await value(source), '标题：傍晚\n');
    assert.equal(await value(filename), suggested);
    // Chrome unwinds the last edit across the two inputs. The filename
    // changed most recently, even if the author clicks back into Source.
    await click(source); await key('z', 'KeyZ', 90, 2);
    assert.equal(await value(filename), occupied);
    assert.equal(await value(source), '标题：傍晚\n');
    assert.equal(await status(), warning);
    await key('z', 'KeyZ', 90, 2);
    assert.equal(await value(source), '');
    assert.equal(await value(filename), occupied);
    assert.equal(await status(), warning);
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), true);
    await fill(filename, suggested);
    assert.equal(await status(), report.blankNotices['zh-CN']);
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
    await click('#docCancelBtn'); await ready('#docCreateBtn');
    assert.equal(report.writes.length, count + 1);
    assert.equal(report.dialogs.length, dialogs + 1);
    report.steps.push('Declining discard preserved text and name. Undo restored the occupied name first, then cleared the body. Restoring the suggested name allowed a clean exit.');
  } finally { await fs.rename(moved, file); }
  assert.deepEqual(await fingerprint(root), before);
  report.steps.push('With the example template temporarily absent, fixing the filename restored the blank-draft warning in all three languages without writing.');
}

try {
  report.sources = await inputs();
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-creation-copy-'));
  fixture.after(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const root = path.join(temporary, 'author');
  await fs.cp(path.join(app, 'examples/scene-behaviors'), root, { recursive: true });
  const manifest = path.join(root, 'workspace.json'), work = JSON.parse(await fs.readFile(manifest, 'utf8'));
  for (const [id, label] of Object.entries(longTypes)) work.documentTypes.find(type => type.id === id).label = label;
  await fs.writeFile(manifest, JSON.stringify(work, null, 2) + '\n');
  await fs.writeFile(path.join(root, 'templates/character.md'), template);
  await fs.writeFile(path.join(root, 'templates/script.txt'), template.replaceAll('\r\n', '\n'));
  for (const [id, sourcePath, body] of [
    ['12121212-1212-4212-8212-121212121212', mixedPath, mixedSource],
    ['12121212-1212-4212-8212-121212121213', 'documents/characters/empty-one.md', ''],
    ['12121212-1212-4212-8212-121212121214', 'documents/characters/empty-two.md', ''],
    ['12121212-1212-4212-8212-121212121215', repeatedPath, repeatedSource],
    ['12121212-1212-4212-8212-121212121216', blocksPath, blocksSource],
    ['12121212-1212-4212-8212-121212121217', albumPath, album],
    ['12121212-1212-4212-8212-121212121218', messagePath, message],
    ['12121212-1212-4212-8212-121212121219', rowsPath, rows],
  ]) {
    await fs.writeFile(path.join(root, sourcePath), body);
    await fs.writeFile(path.join(root, 'metadata/documents', id + '.json'), JSON.stringify({
      format: 'viento-document', version: 1, id, sourcePath, documentType: 'character',
      parserProfile: 'structured', relations: [], assetBindings: [],
    }));
  }
  const asset = (await listMediaAssets(root)).assets.find(item => item.kind === 'image' && item.status === 'available');
  assert.ok(asset, 'the disposable example needs a registered thumbnail');
  const env = { ...process.env, VIENTO_APP_ROOT: app, VIENTO_WORKSPACE_ROOT: root,
    XDG_CACHE_HOME: path.join(temporary, 'cache'), XDG_CONFIG_HOME: path.join(temporary, 'config'),
    XDG_DATA_HOME: path.join(temporary, 'data') };
  delete env.VIENTO_SESSION_TOKEN;
  delete env.VIENTO_PREFERENCES_PATH;
  const build = await runCommand(process.execPath, [path.join(app, 'scripts/ops/rebuild.mjs')], { cwd: app, env });
  assert.equal(build.code, 0, build.stderr);
  const base = await serve(fixture, app, env);
  const browser = await openBrowser(base, path.join(temporary, 'chrome'));
  const media = { root, output, report, asset, state, source, filename, name, mixedPath, mixedSource, repeatedPath, repeatedSource };
  const templates = { root, output, report, script, template, longTypes };
  await exercise(browser, root);
  await exerciseMedia(browser, media);
  await exerciseTemplate(browser, templates);
  await exerciseUnreadTemplate(browser, templates);
  await exerciseMixedMedia(browser, media);
  await exerciseRepeatedMedia(browser, media);
  await exerciseComposing(browser, { ...media, blocksPath, blocksSource });
  await exerciseHistoryOwners(browser, { ...media, base, blocksPath, blocksSource });
  await exerciseTerminalHistory(browser, { ...media, album, albumPath });
  await exerciseComposedHistory(browser, { ...media, messagePath, message });
  await exerciseRowHistory(browser, { ...media, rows, rowsPath });
  await exerciseWritingResize(browser, { ...media, blocksPath, blocksSource });
  await exerciseLongBlocks(browser, { ...media, blocksPath, blocksSource });
  await exerciseBlockHistory(browser, root);
  await exerciseSectionMedia(browser, { ...media, album, albumPath });
  await exerciseMissingTemplate(browser, root);
  await exerciseEmptyHistory(browser, root);
  // Both windows end with a draft. Keep their histories separate.
  await exerciseStructuredMedia(browser, media);
  const readback = await openBrowser(base, path.join(temporary, 'readback-profile'));
  try {
    await exerciseTemplateReadback(readback, templates);
  } catch (error) {
    await fs.writeFile(path.join(output, 'failed-readback.png'), Buffer.from((await readback.call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    throw error;
  }
  assert.deepEqual(report.errors, []);
  assert.deepEqual(await inputs(), report.sources);
  report.sourceSnapshotUnchanged = true;
} catch (error) {
  report.failure = error.stack || String(error);
  process.exitCode = 1;
} finally {
  for (const action of cleanup.reverse()) {
    try { await action(); }
    catch (error) { report.errors.push(String(error)); process.exitCode = 1; }
  }
  report.finishedAt = new Date().toISOString();
  report.ok = !report.failure && !report.errors.length;
  await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ ok: report.ok, output, steps: report.steps.length, failure: report.failure }));
}
