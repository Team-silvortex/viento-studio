import test from 'node:test';
import assert from 'node:assert/strict';
import { createBlockDraft, draftBlockType, insertedLineEndings, serializeBlockDraft, serializeSourceDraft } from '../../web/modules/app-editor-draft.js';
import { insertStructuredMedia } from '../../engine/media-insertion.mjs';
import { editorHarness } from './editor-harness.mjs';
import { dialogHarness } from './dialog-harness.mjs';

const markdown = '# 标题\n\n说明：原文\n\n保留两个空格。  \n换行。\n\n```js\nconst x = 1;\n\nconsole.log(x);\n```\n\n| 项 | 值 |\n| :--- | ---: |\n| A | 1 |\n';

test('source drafting restores browser-normalized newlines and preserves untouched mixed-ending lines', () => {
  for (const original of ['', '\uFEFF标题\r\n\r\n正文  \r\n', '首行\r\n次行\n末行\r', '无末尾换行']) {
    assert.equal(serializeSourceDraft(original, original.replace(/\r\n|\r/g, '\n')), original);
  }
  assert.equal(serializeSourceDraft('首行\r\n次行\n末行\r', '首行\n改动\n末行\n'), '首行\r\n改动\r\n末行\r');
  assert.equal(serializeSourceDraft('首行\r\n末行\r\n', '首行\n新增\n末行\n'), '首行\r\n新增\r\n末行\r\n');
  assert.equal(serializeSourceDraft('删除\r\n', ''), '');
  assert.equal(serializeSourceDraft('', '新增\n'), '新增\n');
});

test('a source edit beside an untouched LF-only blank line keeps the blank line byte-exact', () => {
  const display = text => text.replace(/\r\n?/g, '\n');
  // The blank can be inside the edit range as well as in the common suffix.
  assert.equal(serializeSourceDraft('甲\r乙\n\n丙', '甲\n改\n\n新'), '甲\r改\n\n新');
  assert.equal(serializeSourceDraft('甲\r乙\n\r丙', '甲\n改\n\n新'), '甲\r改\r\r新');
  for (const bom of ['', '\uFEFF']) for (const boundary of ['\n', '\r\n']) {
    for (const after of ['', '丙', '再见。\r\n', '\n丙\n', '丙  \r尾']) {
      const original = bom + '甲\r乙' + boundary + '\n' + after;
      const expected = original.replace('乙', '改');
      assert.equal(serializeSourceDraft(original, display(expected)), expected);
      const blocks = createBlockDraft(original);
      assert.equal(serializeBlockDraft(blocks, blocks.blocks.map(row => row.value.replace('乙', '改'))), expected);
    }
  }
});

test('moving a CR-terminated row beside an existing blank LF keeps that LF separate', () => {
  const original = '甲\r乙\n\n丙';
  assert.equal(serializeSourceDraft(original, '新\n甲\n\n丙'), '新\r甲\n\n丙');
  assert.equal(serializeSourceDraft(original, '新\n甲\n\n尾'), '新\r甲\n\n尾');
  assert.equal(serializeSourceDraft(original, '新\n加\n甲\n\n丙'), '新\r加\r甲\r\n\n丙');
  // The opposite edit adds a blank next to an unchanged CR.
  assert.equal(serializeSourceDraft('引\n甲\r乙\n丙', '新\n甲\n\n丙'), '新\n甲\r\r\n丙');
});

test('a new CR-style row takes the extra byte needed to keep a following blank LF intact', () => {
  const original = '一\r二\n\n最后。\r';
  assert.equal(serializeSourceDraft(original, '一\n二\n新增\n\n最后。\n'), '一\r二\n新增\r\n\n最后。\r');
  assert.equal(serializeSourceDraft(original, '一\n二\n\n最后。\n'), original);
  // The usual policy still uses the first delimiter on edited rows.
  assert.equal(serializeSourceDraft('一\r二\n三', '一\n改\n三'), '一\r改\r三');
});

test('clearing a line between CR and LF survives a source save and reopen', async () => {
  let saved = { content: '\uFEFF# 路线\n一\r二\n三  \n', version: '1' };
  const h = await editorHarness({
    readDocSource: async () => saved,
    writeDoc: async ({ content }) => (saved = { content, version: '2' }),
  });
  h.runtime.rebuildIndexForDoc = async () => {};
  await h.runtime.enterEditMode();
  const edited = h.source.value.replace('二', '');
  h.source.value = edited;
  h.runtime.handleSourceInput();
  await h.runtime.saveCurrentDoc();
  assert.equal(saved.version, '2');
  assert.equal(h.state.editHasUnsavedChanges, false);
  h.runtime.exitEditMode();
  await h.runtime.enterEditMode();
  assert.equal(h.source.value, edited);
  assert.equal(h.runtime.getCurrentEditContent(), saved.content);
});

test('source undo after saving recovers the previous line endings and keeps the new write revision', async () => {
  for (const [original, edit] of [
    ['\uFEFF甲\n乙\r\n丙\r', '\uFEFF甲\n晴\n丙\n'],
    ['一\r\n二\r\n', '只有一行'],
    ['甲\r一\n二\r\n乙\n', '甲\n乙\n'],
  ]) {
    let disk = original;
    const revisions = [];
    const h = await editorHarness({
      readDocSource: async () => ({ content: disk, version: '1' }),
      writeDoc: async ({ content, expectedVersion }) => {
        disk = content; revisions.push(expectedVersion);
        return { version: String(revisions.length + 1) };
      },
    });
    h.runtime.rebuildIndexForDoc = async () => {};
    await h.runtime.enterEditMode();
    const before = h.source.value;
    h.source.value = edit; h.runtime.handleSourceInput();
    await h.runtime.saveCurrentDoc();
    const saved = disk;
    assert.notEqual(saved, original);
    h.source.value = before; h.runtime.handleSourceInput();
    assert.equal(h.runtime.getCurrentEditContent(), original);
    assert.equal(h.state.editHasUnsavedChanges, true);
    assert.equal(disk, saved);
    h.source.value = edit; h.runtime.handleSourceInput();
    assert.equal(h.runtime.getCurrentEditContent(), saved);
    assert.equal(h.state.editHasUnsavedChanges, false);
    h.source.value = before; h.runtime.handleSourceInput();
    await h.runtime.saveCurrentDoc();
    assert.deepEqual(revisions, ['1', '2']);
    assert.equal(disk, original);
  }
});

test('mixed delimiters cannot swallow blank lines at either end of a source or block edit', () => {
  const display = text => text.replace(/\r\n?/g, '\n');
  const endings = ['\n', '\r', '\r\n'];
  for (const first of endings) for (const left of endings) for (const right of endings) {
    const source = 'A' + first + 'B' + left + 'C' + right + 'D';
    for (const value of ['A\nB\n\nD', 'A\nB\n\n\nD', 'A\nB\n\nC\nD']) {
      assert.equal(display(serializeSourceDraft(source, value)), value);
      assert.equal(display(serializeBlockDraft(createBlockDraft(source), [value])), value);
    }
  }
  assert.equal(display(serializeBlockDraft(createBlockDraft('A\r\rB\n'), ['A', ''])), 'A\n\n\n');
});

test('separate line edits retain the unchanged middle in source and block mode', () => {
  const original = 'A\r\nB  \nC\rD\r\n', expected = original.replace('A', '甲').replace('D', '丁');
  assert.equal(serializeSourceDraft(original, '甲\nB  \nC\n丁\n'), expected);
  assert.equal(serializeBlockDraft(createBlockDraft(original), ['甲\nB  \nC\n丁']), expected);
});

test('inserting or deleting lines around an unchanged passage keeps its own mixed endings', () => {
  const source = '\uFEFFA\r\nB  \n雨\rC\r\n雨\nD\r\n';
  for (const expected of [
    source.replace('B', '追加\r\nB').replace('D', '終'),
    source.replace('B  \n', '').replace('D', '終'),
    source.replace('B', '追加\r\nB').replace('C\r\n', ''),
    source.replace('A', '一').replace('雨\r', '夜\r\n雨\r').replace('D', '終'),
  ]) {
    const value = expected.replace(/\r\n?/g, '\n');
    assert.equal(serializeSourceDraft(source, value), expected);
    // The block input excludes the file signature and the last line ending.
    assert.equal(serializeBlockDraft(createBlockDraft(source), [value.slice(1, -1)]), expected);
  }
});

test('adding, removing or moving a duplicate outside an unchanged passage preserves its original breaks', () => {
  const display = text => text.replace(/\r\n?/g, '\n');
  for (const passage of ['重复\n', '重复\n重复\r']) {
    const source = '头\r\n一\r' + passage + '二\r尾\r\n';
    const edited = source.replace('一', '重复\r\n一').replace('尾', '尾改');
    const trailing = source.replace('尾', '重复\r尾');
    const leading = source.replace('一', '重复\r一').replace('尾', '尾改');
    for (const [before, after] of [[source, edited], [edited, source], [trailing, leading]]) {
      const value = display(after);
      assert.equal(serializeSourceDraft(before, value), after);
      assert.equal(serializeBlockDraft(createBlockDraft(before), [value.slice(0, -1)]), after);
    }
  }
});

test('matching surrounding lines cannot restore changed text or choose between adjacent duplicates', () => {
  const source = '头\r\n一\r重复\n二\r尾\r\n';
  for (const body of ['新文\r\n', '重复\r\n重复\r\n']) {
    const expected = '头改\r\n一\r' + body + '二\r尾改\r\n';
    const value = expected.replace(/\r\n?/g, '\n');
    assert.equal(serializeSourceDraft(source, value), expected);
    assert.equal(serializeBlockDraft(createBlockDraft(source), [value.slice(0, -1)]), expected);
  }
});

function mediaLineHints(previous, content, projected, hints) {
  const before = previous.replace(/\r\n?/g, '\n'), after = content.replace(/\r\n?/g, '\n');
  let start = 0;
  while (start < before.length && before[start] === after[start]) start++;
  return insertedLineEndings(projected, content, hints, { before, after, start });
}

test('line hints distinguish an inserted comma from older identical rows through two insertions and undo', () => {
  const media = [{ type: 'image', src: 'asset:vista', caption: '夜空' }];
  const display = text => text.replace(/\r\n?/g, '\n');
  for (const source of [
    '[\r\n  0,\r\n  1,\r\n  "窗",\r\n  1\n]\r\n',
    '[\r\n  0,\r\n  1,\n  "窗",\r\n  1\r\n]\r\n',
    '{\r\n  "head": 0,\r\n  "a": {\r\n    "x": 1\r\n  },\r\n  "b": {\r\n    "y": 2\r\n  }\n}\r\n',
  ]) {
    const encode = (text, hints) => serializeSourceDraft(source, display(text), undefined, hints);
    const first = insertStructuredMedia(source, '.json', media);
    const one = mediaLineHints(source, first, encode(first));
    assert.equal(encode(source, one), source);
    assert.equal(encode(first, one), first);
    const second = insertStructuredMedia(first, '.json', media);
    const two = mediaLineHints(first, second, encode(second, one), one);
    // Native history can return to either earlier text after saving the second.
    for (const text of [second, first, source]) {
      for (const replacement of ['0,', '2,', '2,\r\n']) {
        const changed = text.replace('0,', replacement);
        assert.equal(encode(changed, two), changed);
      }
    }
  }
});

test('line hints skip exact projections with no conflicting comma endings', () => {
  for (const source of [
    '[\r\n  1,\r\n  1\r\n]\r\n',
    '[\r\n  11,\n  1\r\n]\r\n',
    '[\r\n  1,\r\n  1\r\n]\n',
  ]) {
    const expected = insertStructuredMedia(source, '.json', [{ type: 'image', src: 'asset:vista' }]);
    assert.equal(mediaLineHints(source, expected, expected), undefined);
  }
});

test('line hints cannot transfer a comma ending to a different number of identical rows', () => {
  const source = '[\r\n  0,\r\n  1,\r\n  "窗",\r\n  1\n]\r\n';
  const expected = insertStructuredMedia(source, '.json', [{ type: 'image', src: 'asset:vista' }]);
  const encode = (text, hints) => serializeSourceDraft(source, text.replace(/\r\n?/g, '\n'), undefined, hints);
  const hints = mediaLineHints(source, expected, encode(expected));
  for (const changed of [expected.replace('  1,\r\n', ''), expected.replace('  1,\r\n', '  1,\r\n  1,\r\n')]) {
    assert.equal(encode(changed, hints), encode(changed));
  }
});

test('saving separated source edits keeps the intervening text byte-for-byte after reopening', async () => {
  const first = '\uFEFF序幕\r\n夜色。  \n灯亮。\r第一幕\r\n';
  let file = { content: first, version: '1' };
  const h = await editorHarness({
    readDocSource: async () => file,
    writeDoc: async ({ content }) => (file = { content, version: '2' }),
  });
  h.runtime.rebuildIndexForDoc = async () => {};
  await h.runtime.enterEditMode();
  h.source.value = h.source.value.replace('夜色', '开场。\n夜色');
  h.runtime.handleSourceInput();
  h.source.value = h.source.value.replace('第一幕', '第二幕');
  h.runtime.handleSourceInput();
  const expected = first.replace('夜色', '开场。\r\n夜色').replace('第一幕', '第二幕');
  await h.runtime.saveCurrentDoc();
  assert.equal(file.content, expected);
  h.runtime.exitEditMode();
  await h.runtime.enterEditMode();
  assert.equal(h.runtime.getCurrentEditContent(), expected);
  assert.equal(h.runtime.captureEditorDraft(), null);
});

test('a read-only Source visit preserves editable block edges, empty rows and a cleared middle block', async () => {
  for (const [original, index, value, expected] of [
    ['', 0, '\n', '\n'],
    ['\r\n\r\n', 0, '\n', '\r\n\r\n\r\n'],
    ['甲\n\n乙', 0, '\n甲', '\n甲\n\n乙'],
    ['甲\n\n乙', 1, '乙\n', '甲\n\n乙\n'],
    ['同\n\n同\n\n同', 1, '', '同\n\n\n\n同'],
  ]) {
    const h = await editorHarness();
    h.begin(original);
    const rows = () => h.element('docBlockEditor').querySelectorAll('textarea');
    h.runtime.setEditInputMode('blocks');
    const input = rows()[index], before = input.value;
    input.value = value;
    h.runtime.refreshEditSessionDirtyState();
    h.runtime.setEditInputMode('source');
    assert.equal(h.source.value, expected.replace(/\r\n/g, '\n'));
    h.runtime.setEditInputMode('blocks');
    assert.equal(rows()[index].value, value);
    assert.ok(rows()[index] === input);
    assert.equal(h.runtime.captureEditorDraft().content, expected);
    input.value = before;
    h.runtime.refreshEditSessionDirtyState();
    assert.equal(h.runtime.getCurrentEditContent(), original);
    assert.equal(h.runtime.captureEditorDraft(), null);
  }
});

test('a saved block retains its control and selection through Source, including repeated paragraphs', async () => {
  const ui = await dialogHarness('app-editor-input');
  const original = '同\n\n同\n\n同', edited = '同\n\n\n同\n\n\n同', writes = [];
  const h = await editorHarness({ document: ui.document, window: ui.runtime.window,
    readDocSource: async () => ({ content: original, version: '1' }),
    writeDoc: async ({ content }) => { writes.push(content); return { version: '2' }; },
  });
  h.runtime.rebuildIndexForDoc = async () => {};
  await h.runtime.enterEditMode();
  h.runtime.setEditInputMode('blocks');
  const rows = () => ui.element('docBlockEditor').querySelectorAll('textarea');
  const input = rows()[1];
  input.value = '\n同\n';
  input.focus(); input.dispatch('focusin', { bubbles: true });
  input.setSelectionRange(1, 2, 'backward');
  h.runtime.refreshEditSessionDirtyState();
  await h.runtime.saveCurrentDoc();
  h.runtime.setEditInputMode('source');
  assert.equal(ui.element('docSourceEditor').value, edited);
  h.runtime.setEditInputMode('blocks');
  assert.ok(rows()[1] === input && ui.document.activeElement === input);
  assert.deepEqual([input.selectionStart, input.selectionEnd, input.selectionDirection], [1, 2, 'backward']);
  assert.equal(h.runtime.captureEditorDraft(), null);
  input.value = '同'; h.runtime.refreshEditSessionDirtyState();
  assert.equal(h.runtime.captureEditorDraft().content, original);
  input.value = '\n同\n'; h.runtime.refreshEditSessionDirtyState();
  assert.equal(h.runtime.captureEditorDraft(), null);
  assert.deepEqual(writes, [edited]);
});

test('a Source visit never restores stale blocks over changed text or a replacement document', async () => {
  const original = '甲\n\n乙';
  const h = await editorHarness();
  h.begin(original);
  const first = () => h.element('docBlockEditor').querySelector('textarea');
  for (const change of ['source', 'hidden block', 'same bytes reloaded', 'other document']) {
    h.runtime.setEditInputMode('blocks');
    const old = first();
    h.runtime.setEditInputMode('source');
    if (change === 'source') { h.source.value = '新\n\n乙'; h.runtime.handleSourceInput(); }
    if (change === 'hidden block') old.value = '过期';
    if (change === 'same bytes reloaded') h.runtime.setSourceEditorContent(h.source.value);
    if (change === 'other document') h.doc.sourcePath = 'design-data/other.md';
    const expected = h.source.value;
    h.runtime.setEditInputMode('blocks');
    assert.ok(first() !== old, change);
    assert.equal(h.runtime.getCurrentEditContent(), expected, change);
  }
});

test('live block labels agree with reopened blocks when the author keeps outer blank rows', () => {
  for (const [body, kind] of [
    ['# 傍晚', 'heading'], ['姓名：春天', 'kv'], ['- 出发', 'list'], ['| 春天 |', 'table'],
    ['~~~\n原文\n~~~', 'code'], ['![花园](garden.png)', 'media'], ['正文', 'text'],
  ]) {
    const input = ' \t\n\n' + body + '\n\t\n';
    const draft = createBlockDraft(input);
    assert.equal(draft.blocks[0].type, kind);
    assert.equal(draftBlockType(input), kind);
    assert.equal(serializeBlockDraft(draft), input);
  }
  assert.equal(draftBlockType('两行\n姓名：春天\n'), 'text');
});

test('block mode round trips source exactly, including whitespace, fences and table alignment', () => {
  for (const source of [markdown, markdown.replaceAll('\n', '\r\n'), '', '\n\n', ' \r\n\t\r\n', '无末尾换行', '{\n  "value": 0\n}\n']) {
    assert.equal(serializeBlockDraft(createBlockDraft(source)), source);
  }
  const draft = createBlockDraft(markdown);
  assert.equal(draft.blocks.filter((block) => block.type === 'code').length, 1);
  assert.match(draft.blocks.find((block) => block.type === 'code').value, /\n\nconsole/);
});

test('a leading signature does not create a phantom block or hide an embedded mark', () => {
  for (const source of ['\uFEFF', '\uFEFF\n\n', '\uFEFF \r\n\t\n']) {
    const draft = createBlockDraft(source);
    assert.deepEqual(draft.blocks.map(row => row.value), ['']);
    assert.equal(serializeBlockDraft(draft), source);
    assert.equal(serializeBlockDraft(draft, ['首段']), source + '首段');
  }
  const source = '\uFEFF\n\n# 一\uFEFF二\r\n\r\n\uFEFF正文\n';
  const draft = createBlockDraft(source);
  assert.deepEqual(draft.blocks.map(row => row.value), ['# 一\uFEFF二', '\uFEFF正文']);
  assert.equal(serializeBlockDraft(draft, ['# 新标题']), source.replace('一\uFEFF二', '新标题'));
  assert.equal(createBlockDraft('\uFEFF\uFEFF双标记').blocks[0].value, '\uFEFF双标记');
});

test('a signed opening fence keeps interior blank lines apart from the next paragraph', () => {
  const source = '\uFEFF~~~text\r\n甲\n\n乙\r~~~\r\n\n丙';
  const draft = createBlockDraft(source);
  assert.deepEqual(draft.blocks.map(row => row.value), ['~~~text\n甲\n\n乙\n~~~', '丙']);
  assert.equal(serializeBlockDraft(draft), source);
  assert.equal(serializeBlockDraft(draft, [draft.blocks[0].value, '末段']), source.replace('丙', '末段'));
});

test('replacing the first block retains a single signature in Source and after saving and reopening', async () => {
  const original = '\uFEFF# 初稿\r\n\r\n第二段\n\n尾\uFEFF声。';
  const expected = original.replace('初稿', '定稿');
  let file = { content: original, version: '1' };
  const h = await editorHarness({
    readDocSource: async () => file,
    writeDoc: async ({ content }) => (file = { content, version: '2' }),
  });
  h.runtime.rebuildIndexForDoc = async () => {};
  const rows = () => h.element('docBlockEditor').querySelectorAll('textarea');
  await h.runtime.enterEditMode();
  h.runtime.setEditInputMode('blocks');
  rows()[0].value = '# 定稿';
  h.runtime.refreshEditSessionDirtyState();
  assert.equal(h.runtime.captureEditorDraft().content, expected);
  h.runtime.setEditInputMode('source');
  assert.equal(h.source.value, expected.replace(/\r\n/g, '\n'));
  h.runtime.setEditInputMode('blocks');
  await h.runtime.saveCurrentDoc();
  assert.equal(file.content, expected);
  h.runtime.exitEditMode();
  await h.runtime.enterEditMode();
  assert.equal(h.runtime.getCurrentEditContent(), expected);
  h.runtime.setEditInputMode('blocks');
  assert.deepEqual(rows().map(row => row.value), ['# 定稿', '第二段', '尾\uFEFF声。']);
  assert.equal(h.runtime.captureEditorDraft(), null);
});

test('editing a block changes only that source span and preserves original line endings', () => {
  const source = markdown.replaceAll('\n', '\r\n');
  const draft = createBlockDraft(source);
  const values = draft.blocks.map((block) => block.value);
  const index = values.indexOf('说明：原文');
  assert.ok(index >= 0);
  values[index] = '说明：改动\n追加一行';
  assert.equal(serializeBlockDraft(draft, values), source.replace('说明：原文', '说明：改动\r\n追加一行'));
});

test('tilde and nested backtick fences keep blank lines inside one editable block', () => {
  for (const source of ['~~~text\n\nabc\n\n~~~\n', '````md\n```js\n\ncode\n```\n````\n']) {
    const draft = createBlockDraft(source);
    assert.equal(draft.blocks.length, 1);
    assert.equal(serializeBlockDraft(draft), source);
  }
});
