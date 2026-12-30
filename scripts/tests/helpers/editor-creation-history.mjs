// Exercise browser-owned edit history on disposable documents.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { wait } from './world-build-browser.mjs';
import { transactionHash as hash } from '../../lib/world-transaction-state.mjs';
import { API_PATHS } from '../../../engine/document-contract.mjs';

export async function exerciseHistoryOwners({ evaluate, click, ready, key, value, fill, call, paused },
  { root, source, state, report, base, output, blocksPath, blocksSource }) {
  const count = report.writes.length;
  const controls = { Source: source, Block: '#docBlockEditor [data-block-index="0"]', Field: '#docFieldValue-0' };
  const dirty = () => evaluate(state + '.editHasUnsavedChanges');
  const undo = () => key('z', 'KeyZ', 90, 2), redo = () => key('Z', 'KeyZ', 90, 10);
  const choose = async mode => {
    await click('#docEdit' + mode + 'ModeBtn'); await click(controls[mode]);
  };
  const open = async mode => {
    await click('#docList button[data-path*="characters/three-blocks"]');
    await click('#docEditBtn'); await ready(source);
    if (mode !== 'Source') await choose(mode);
  };
  const leave = async () => {
    assert.equal(await dirty(), false);
    await click('#docEditBtn'); await ready('#docCreateBtn');
    assert.equal(report.writes.length, count);
  };
  // The visible text can look correct even after native history was
  // consumed elsewhere. Check both the event destination and the next Undo.
  await evaluate(`(() => {
    window.hiddenHistory = [];
    window.historyObserver = e => {
      if (e.inputType?.startsWith('history') && !e.target.checkVisibility())
        window.hiddenHistory.push([e.inputType, e.target.id || e.target.className]);
    };
    document.addEventListener('input', window.historyObserver, true);
  })()`);
  for (const [mode, owner] of Object.entries(controls)) {
    for (const [visit, sibling] of Object.entries(controls)) {
      if (mode === visit) continue;
      await open(mode);
      const before = await value(owner), draft = before.replace('晴', '雪');
      assert.notEqual(before, draft);
      await fill(owner, draft); await choose(visit);
      const visible = await value(sibling);
      assert.match(visible, /雪/);
      for (const command of [undo, redo]) {
        await command();
        assert.equal(await value(sibling), visible);
        assert.equal(await dirty(), true);
      }
      await choose(mode);
      assert.equal(await value(owner), draft);
      await undo(); assert.equal(await value(owner), before);
      await leave();
    }
    report.steps.push('Undo and Redo in both other views left the ' + mode + ' edit intact. Undo back in the original view returned to the file.');
  }
  for (const [tool, input, term] of [
    ['#sourceSearchOpen', '#sourceSearchQuery', '姓名'],
    ['#sourcePositionOpen', '#sourcePositionLine', '2'],
    [null, '.doc-field-search', '姓名'],
  ]) {
    const mode = tool ? 'Source' : 'Field', owner = controls[mode];
    await open(mode);
    const before = await value(owner), draft = before.replace('晴', '雪');
    await fill(owner, draft);
    if (tool) await click(tool);
    await click(input);
    const start = await value(input);
    await undo();
    assert.equal(await value(owner), draft);
    assert.ok(await evaluate("document.activeElement===document.querySelector('" + input + "')"));
    await fill(input, term);
    await undo(); assert.equal(await value(input), start);
    await redo(); assert.equal(await value(input), term);
    if (tool) {
      if (input === '#sourceSearchQuery') await fill('#sourceSearchReplacement', '来信');
      await key('Escape', 'Escape', 27);
      await click(owner); await undo();
      assert.equal(await value(owner), before);
      if (input === '#sourceSearchQuery') {
        await click(tool); await ready(input);
        assert.equal(await value(input), term);
        assert.equal(await value('#sourceSearchReplacement'), '来信');
        await key('Escape', 'Escape', 27);
      }
    } else {
      await choose('Source'); await undo(); await redo(); await choose('Field');
      assert.equal(await value(input), term);
      assert.equal(await value(owner), draft);
      await click(input); await undo(); await click(owner); await undo();
      assert.equal(await value(owner), before);
    }
    await leave();
  }
  const query = '#sourceSearchQuery', replacement = '#sourceSearchReplacement', catalog = '#searchInput';
  const focus = selector => evaluate('document.activeElement===document.querySelector(' + JSON.stringify(selector) + ')');
  const type = text => call('Input.insertText', { text });
  const screenshot = async file => fs.writeFile(path.join(output, file), Buffer.from(
    (await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  await open('Source');
  const text = await value(source);
  await click('#sourceSearchOpen'); await fill(query, '姓名'); await key('Enter', 'Enter', 13);
  const selected = () => evaluate('((e)=>e.value.slice(e.selectionStart,e.selectionEnd))(document.querySelector("#docSourceEditor"))');
  assert.equal(await selected(), '姓名');
  await key('Escape', 'Escape', 27); assert.equal(await selected(), '姓名');
  await key('f', 'KeyF', 70, 2); await fill(query, '不存在');
  await key('Escape', 'Escape', 27);
  assert.ok(await focus(source));
  assert.equal(await selected(), '');
  await type('！');
  assert.equal(await value(source), text.replace('姓名', '姓名！'));
  await screenshot('find-after-miss.png');
  await undo(); await leave();
  report.steps.push('Escape after a missing query released only the old Find hit. Typing preserved the word and a single Undo restored the document.');

  await open('Source');
  await click('#sourceSearchOpen'); await fill(query, '旧词');
  await undo(); assert.equal(await value(query), '');
  await key('Escape', 'Escape', 27);
  await evaluate('((t)=>{const at=t.value.indexOf("姓名");t.focus();t.setSelectionRange(at,at+2)})(document.querySelector("#docSourceEditor"))');
  await key('f', 'KeyF', 70, 2);
  assert.ok(await focus(query));
  for (const step of [redo, undo, redo]) {
    await step(); assert.equal(await value(query), '姓名'); assert.equal(await value(source), text);
  }
  await key('Escape', 'Escape', 27); await leave();
  report.steps.push('Reopening Find from a selection started with the selected text. Undo and Redo could not append a discarded term.');

  for (const [mode, input] of Object.entries(controls)) {
    await open(mode);
    const first = await value(input), next = first.replace('晴', '小路');
    await fill(input, first.replace('晴', '蓝天'));
    await undo(); assert.equal(await value(input), first);
    await fill(input, next);
    for (const [step, expected] of [[redo, next], [undo, first], [redo, next], [redo, next], [undo, first]]) {
      await step(); assert.equal(await value(input), expected, mode + ' retained only the latest edit');
    }
    await leave();
  }
  report.steps.push('After new typing in Source, Blocks and Fields, extra Redos kept the new wording. The next Undo still worked.');

  await open('Source');
  const draft = text.replace('晴', '雪');
  await fill(source, draft);
  await click('#sourceSearchOpen'); await fill(query, '姓名');
  await click(replacement); await undo();
  assert.equal(await value(query), '姓名'); assert.ok(await focus(replacement));
  await fill(replacement, '来信');
  await click('#sourceSearchNext'); assert.ok(await focus(source));
  await type('署名');
  for (const [command, expected] of [[undo, draft], [undo, text], [redo, draft], [redo, draft.replace('姓名', '署名')]]) {
    await command();
    assert.equal(await value(source), expected); assert.ok(await focus(source));
    assert.equal(await value(query), '姓名'); assert.equal(await value(replacement), '来信');
  }
  await screenshot('find-after-redo.png');
  await undo(); await undo(); await key('Escape', 'Escape', 27); await leave();
  report.steps.push('A query and a replacement between two edits stayed intact. Each Undo or Redo in Source moved exactly one document edit.');

  for (const [mode, owner] of Object.entries(controls)) {
    await open(mode);
    const before = await value(owner), after = before.replace('晴', '雪');
    await fill(owner, after);
    if (mode === 'Field') await fill('.doc-field-search', '姓名');
    await fill(catalog, '晚雨');
    await click(owner);
    for (const [command, expected] of [[undo, before], [redo, after], [undo, before]]) {
      await command(); assert.ok(await focus(owner)); assert.equal(await value(owner), expected);
      assert.equal(await value(catalog), '晚雨');
      if (mode === 'Field') assert.equal(await value('.doc-field-search'), '姓名');
    }
    await click('#searchClear'); assert.equal(await value(catalog), ''); assert.ok(await focus(catalog));
    await leave();
  }
  report.steps.push('After filtering the directory, Source, Blocks and Fields each kept focus and undid the draft. Search and field filters were still editable.');

  await open('Field');
  await evaluate('document.querySelector("#docFieldValue-0").select()');
  await click('#docEditSourceModeBtn'); await ready(source);
  await call('Fetch.enable', { patterns: [{ urlPattern: base + API_PATHS.FIELDS, requestStage: 'Response' }] });
  try {
    await click('#docEditFieldModeBtn'); await wait(() => paused.length > 0, 'field response');
    await click(catalog); await type('晚');
    await call('Fetch.continueRequest', { requestId: paused.shift().requestId });
    await ready(controls.Field);
    assert.ok(await focus(catalog));
    await type('雨'); assert.equal(await value(catalog), '晚雨'); assert.equal(await value(controls.Field), '晴');
    await screenshot('directory-during-fields.png');
    await click('#searchClear'); await leave();
  } finally { await call('Fetch.disable'); }
  report.steps.push('Typing across a delayed Fields response kept both characters in the directory filter and did not replace the old field selection.');

  await open('Source');
  const same = '开头：晚风\n\n结尾：晚风\n\n备注：丁', ending = '#docFieldValue-1';
  await fill(source, same);
  await click('#docEditFieldModeBtn'); await click(ending);
  await evaluate('document.querySelector("#docFieldValue-1").setSelectionRange(0, 2, "backward")');
  await click('#docEditBlockModeBtn');
  await fill('#docBlockEditor [data-block-index="2"]', '备注：戊');
  await click('#docEditFieldModeBtn'); await ready(ending);
  assert.ok(await focus(ending));
  assert.equal(await evaluate('document.activeElement.selectionDirection'), 'backward');
  await type('雨');
  assert.equal(await value(controls.Field), '晚风'); assert.equal(await value(ending), '雨');
  await screenshot('field-after-return.png');
  await choose('Source');
  const after = same.replace('结尾：晚风', '结尾：雨').replace('丁', '戊');
  assert.equal(await value(source), after);
  await fill(source, after + '\n\n结尾：后记');
  await click('#docEditFieldModeBtn'); await ready(ending);
  assert.ok(await focus('.doc-field-search'));
  await choose('Source'); await fill(source, text); await leave();
  report.steps.push('Identical words in different fields kept their own meaning after a block edit. Returning to a duplicate field name focused the filter instead of either value.');
  const hidden = await evaluate(`(() => {
    document.removeEventListener('input', window.historyObserver, true);
    const result = window.hiddenHistory;
    delete window.historyObserver; delete window.hiddenHistory;
    return result;
  })()`);
  assert.deepEqual(hidden, []);
  assert.equal(await fs.readFile(path.join(root, blocksPath), 'utf8'), blocksSource);
  report.steps.push('Undo stayed out of hidden controls. Find, Go to line and the field filter kept their own text edits without taking an Undo from the body.');
}

export async function exerciseTerminalHistory({ evaluate, click, ready, key, value, fill, call },
  { root, source, state, report, albumPath, album }) {
  const count = report.writes.length, original = album.replaceAll('\r\n', '\n');
  const start = async () => {
    await click('#docList button[data-path*="characters/evening-album"]');
    await click('#docEditBtn'); await ready(source);
    assert.equal(await value(source), original);
    await evaluate("((e)=>{ e.focus(); e.select(); })(document.querySelector('#docSourceEditor'))");
  };
  const finish = async () => {
    await click('#docEditBtn'); await ready('#docCreateBtn');
    assert.equal(report.writes.length, count);
    assert.equal(await fs.readFile(path.join(root, albumPath), 'utf8'), album);
  };
  const expect = async text => {
    assert.equal(await value(source), text);
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), text !== original);
    assert.ok(await evaluate("((e)=>e===document.activeElement && e.selectionEnd<=e.value.length)(document.querySelector('#docSourceEditor'))"));
  };
  const undo = async target => { await key('z', 'KeyZ', 90, 2); await expect(target); };
  const redo = async target => { await key('Z', 'KeyZ', 90, 10); await expect(target); };
  const type = text => call('Input.insertText', { text });
  for (const text of ['黄昏', '黄昏\n小路', '黄昏\n小路\n\n', '玉']) {
    await start();
    if (text === '玉') {
      await call('Input.imeSetComposition', { text: 'yu', selectionStart: 2, selectionEnd: 2 });
      assert.equal(await value(source), 'yu');
    }
    await type(text);
    await expect(text);
    for (let i = 0; i < 2; i++) { await undo(original); await redo(text); }
    await undo(original); await finish();
  }
  report.steps.push('Typing through the final newline kept the first line, repeated breaks and a composition commit on two native Undo and Redo cycles.');
  await start();
  await key('Backspace', 'Backspace', 8); await expect('');
  await type('黄昏'); await expect('黄昏');
  await undo(''); await undo(original);
  await redo(''); await redo('黄昏');
  await fill(source, '晚霞'); await fill(source, '黄昏');
  await evaluate("((e)=>{e.blur();e.focus();e.setSelectionRange(e.value.length,e.value.length)})(document.querySelector('#docSourceEditor'))");
  await type('！'); await expect('黄昏！');
  for (const text of ['黄昏', '晚霞', '黄昏', '', original]) await undo(text);
  for (const text of ['', '黄昏', '晚霞', '黄昏', '黄昏！']) await redo(text);
  await undo('黄昏'); await undo('晚霞');
  await fill(source, '星夜'); await redo('星夜');
  for (const text of ['晚霞', '黄昏', '', original]) await undo(text);
  await finish();
  report.steps.push('After clearing and typing, repeated words kept their intermediate edit. A new decision retired the abandoned Redo without writing the file.');
}

export async function exerciseComposedHistory({ evaluate, click, ready, key, value, call, navigate },
  { root, output, source, state, report, messagePath, message }) {
  const file = path.join(root, messagePath), count = report.writes.length;
  const original = message.replaceAll('\r\n', '\n'), final = '黄昏\n归途。', saved = '黄昏\r\n归途。';
  const open = async () => {
    await click('#docList button[data-path*="characters/evening-message"]');
    await click('#docEditBtn'); await ready(source);
  };
  const expect = async (text, dirty = true) => {
    assert.equal(await value(source), text);
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), dirty);
  };
  const undo = async (target, dirty) => { await key('z', 'KeyZ', 90, 2); await expect(target, dirty); };
  const redo = async (target, dirty) => { await key('y', 'KeyY', 89, 2); await expect(target, dirty); };
  await open();
  await expect(original, false);
  await evaluate("((e)=>{e.focus();e.setSelectionRange(0,0)})(document.querySelector('#docSourceEditor'))");
  await call('Input.insertText', { text: '序' });
  await evaluate("document.querySelector('#docSourceEditor').select()");
  await call('Input.imeSetComposition', { text: 'huang', selectionStart: 5, selectionEnd: 5 });
  await call('Input.imeSetComposition', { text: '黄昏', selectionStart: 2, selectionEnd: 2 });
  await call('Input.insertText', { text: '黄昏' });
  await expect('黄昏');
  await call('Input.insertText', { text: '\n归途。' });
  await expect(final);
  for (let round = 0; round < 2; round++) {
    await undo('黄昏'); await undo('序' + original); await undo(original, false);
    await redo('序' + original); await redo('黄昏'); await redo(final);
  }
  assert.equal(report.writes.length, count);
  assert.equal(await fs.readFile(file, 'utf8'), message);
  await fs.writeFile(path.join(output, 'after-composition-redo.png'), Buffer.from(
    (await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  report.steps.push('Two keyboard cycles retained the earlier preface, the committed composition and the following line as separate steps. No preview or Redo saved it.');
  await key('s', 'KeyS', 83, 2);
  await wait(() => evaluate('((s)=>!s.isSaving&&!s.isRebuilding&&!s.editHasUnsavedChanges)(' + state + ')'), 'save composed text');
  assert.equal(report.writes.length, count + 1);
  assert.equal(report.writes.at(-1).expectedVersion, hash(message));
  assert.equal(await fs.readFile(file, 'utf8'), saved);
  await undo('黄昏'); await redo(final, false);
  await navigate(true); await open(); await expect(final, false);
  assert.equal(await evaluate(state + '.activeEditSourceVersion'), hash(saved));
  await undo(final, false); await redo(final, false);
  assert.equal(report.writes.length, count + 1);
  await click('#docEditBtn'); await ready('#docCreateBtn');
  report.steps.push('One save followed by Undo, Redo and a full page reload reopened both lines with CRLF and the exact saved revision.');
}

export async function exerciseRowHistory({ evaluate, click, ready, key, call, navigate },
  { root, output, source, state, report, rowsPath, rows }) {
  const file = path.join(root, rowsPath), count = report.writes.length;
  const open = async () => {
    await click('#docList button[data-path*="characters/two-lines"]');
    await click('#docEditBtn'); await ready(source);
    await click('#docEditFieldModeBtn'); await ready('#docFieldValue-1');
  };
  const focus = async (index, all = false) => evaluate(
    "((e)=>{e.focus();e.setSelectionRange(" + (all ? '0' : 'e.value.length') + ",e.value.length)})(document.querySelector('#docFieldValue-" + index + "'))");
  const type = text => call('Input.insertText', { text });
  const expect = async (title, place, dirty = true) => {
    assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('#docFieldEditor .doc-field-input'),e=>e.value)"), [title, place]);
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), dirty);
  };
  const undo = async (...expected) => { await key('z', 'KeyZ', 90, 2); await expect(...expected); };
  const redo = async (...expected) => { await key('Z', 'KeyZ', 90, 10); await expect(...expected); };
  const filter = '.doc-field-modified-filter input';
  await open();
  await expect('旧稿\n', '海边', false);
  await focus(0, true);
  await call('Input.imeSetComposition', { text: 'yu', selectionStart: 2, selectionEnd: 2 });
  await type('玉'); await expect('玉', '海边');
  await focus(1); await type('故事');
  await focus(0); await type('。');
  await expect('玉。', '海边故事');
  for (let round = 0; round < 2; round++) {
    await undo('玉', '海边故事');
    await undo('玉', '海边');
    await undo('旧稿\n', '海边', false);
    await redo('玉', '海边');
    if (round === 0) {
      await click(filter); await focus(0);
      assert.ok(await evaluate("!document.querySelector('#docFieldValue-1').checkVisibility()"));
      await redo('玉', '海边');
      await click(filter); await focus(0);
    }
    await redo('玉', '海边故事');
    await redo('玉。', '海边故事');
  }
  await fs.writeFile(path.join(output, 'row-redo.png'), Buffer.from(
    (await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  assert.equal(report.writes.length, count);
  assert.equal(await fs.readFile(file, 'utf8'), rows);
  report.steps.push('Alternating text edits kept their order across two rows. Filtering hid the next Redo without writing into it or skipping ahead.');
  await key('s', 'KeyS', 83, 2);
  await wait(() => evaluate('((s)=>!s.isSaving&&!s.isRebuilding&&!s.editHasUnsavedChanges)(' + state + ')'), 'save both fields');
  const saved = rows.replace('旧稿\\n', '玉。').replace('海边', '海边故事');
  assert.equal(await fs.readFile(file, 'utf8'), saved);
  assert.equal(report.writes.length, count + 1);
  assert.equal(report.writes.at(-1).expectedVersion, hash(rows));
  await navigate(true); await open(); await expect('玉。', '海边故事', false);
  assert.equal(await evaluate(state + '.activeEditSourceVersion'), hash(saved));
  await click('#docEditBtn'); await ready('#docCreateBtn');
  report.steps.push('Both edited rows survived one explicit save and reload with the original JSON spacing and CRLF.');
}
