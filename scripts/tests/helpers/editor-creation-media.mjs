// Media references in disposable text, Markdown and structured drafts.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { wait } from './world-build-browser.mjs';
import { fingerprint } from './world-behavior-create-fixture.mjs';
import { mediaMarkup } from '../../../engine/media-format.mjs';
import { transactionHash as hash } from '../../lib/world-transaction-state.mjs';

async function checkMediaLayout({ evaluate, call, ready, key, report, output }, mode, target) {
  const source = mode === 'Source';
  await ready('#docMediaPreview img');
  await evaluate("document.querySelector('#docMediaPreview img').decode()");
  assert.ok(await evaluate("document.querySelector('#docMediaPreview img').naturalWidth > 1"));
  if (source) {
    await key('f', 'KeyF', 70, 2);
    await ready('#sourceSearchQuery');
  }
  for (const [width, height] of [[1280, 720], [1280, 420], [1101, 551], [1101, 480], [1100, 480],
    [768, 500], [667, 350], [360, 640], [320, 480]]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
    const measure = await evaluate(`((selector, source) => {
      const area = document.querySelector(selector), css = getComputedStyle(area);
      const lines = Math.floor((area.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom))/parseFloat(css.lineHeight));
      const reachable = selector => {
        const e = document.querySelector(selector);
        e.scrollIntoView({block:'nearest', inline:'nearest'});
        const r = e.getBoundingClientRect();
        return e.contains(document.elementFromPoint(r.x+r.width/2, r.y+Math.min(r.height/2, 30)));
      };
      const surface = document.querySelector('.doc-editor-surface');
      return { lines, fieldOverflow: area.closest('#docFieldEditor') ? area.scrollHeight - area.clientHeight : 0,
        query:!source || reachable('#sourceSearchQuery'), asset:reachable('#docMediaPreview img'),
        save:reachable('#docSaveBtn'), dirty:reachable('#docEditDirtyIndicator'), text:reachable(selector),
        surfaceOverflow:surface.scrollWidth-surface.clientWidth,
        clipped:surface.scrollWidth>surface.clientWidth || document.documentElement.scrollWidth>innerWidth };
    })(${JSON.stringify(target)}, ${source})`);
    const ok = (!source || measure.lines >= 2) && measure.fieldOverflow <= 1
      && measure.text && measure.query && measure.save && measure.dirty && measure.asset && !measure.clipped;
    report.mediaViewports.push({ mode, width, height, ...measure, ok });
    if (!ok || width === 320 || (mode === 'Field' && width === 1101 && height === 480)
      || (source && ((width === 1280 && height === 720) || [768, 360].includes(width)))) {
      const image = await call('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(output, 'media-' + mode.toLowerCase() + '-' + width + '.png'), Buffer.from(image.data, 'base64'));
    }
  }
  await call('Emulation.clearDeviceMetricsOverride');
  if (source) await key('Escape', 'Escape', 27);
}

export async function exerciseSectionMedia({ evaluate, click, ready, key, value, call, fill, navigate },
  { root, asset, output, report, source, state, album, albumPath }) {
  const file = path.join(root, albumPath), count = report.writes.length;
  const open = async () => {
    await click('#docList button[data-path*="characters/evening-album"]');
    await click('#docEditBtn'); await ready(source);
  };
  const dirty = () => evaluate(state + '.editHasUnsavedChanges');
  await open();
  await click('#docEditFieldModeBtn'); await ready('#docFieldValue-2');
  await fill('#docFieldValue-0', '夏日清晨');
  await fill('#docFieldValue-2', '夏日清晨');
  await evaluate("((e)=>{e.focus();e.setSelectionRange(e.value.length,e.value.length)})(document.getElementById('docFieldValue-1'))");
  await click('#docMediaInsertBtn');
  await click('#docMediaList .doc-media-choice[data-asset-id="' + asset.id + '"]');
  await wait(() => evaluate("!document.querySelector('#docMediaDialog').open"), 'cover chosen');
  const expected = album.replace('清晨', '清晨' + mediaMarkup(asset));
  const current = expected.replace('春天', '夏日清晨').replace('文字', '夏日清晨');
  await click('#docEditSourceModeBtn'); await ready(source);
  assert.equal(await value(source), current.replaceAll('\r\n', '\n'));
  await click('#docEditFieldModeBtn'); await ready('#docFieldValue-1');
  await click('.doc-field-modified-filter input');
  const visible = () => evaluate(`Array.from(document.querySelectorAll('#docFieldEditor .doc-field-row:not([hidden])'),
    row => [row.querySelector('.doc-field-input').value, row.querySelector('.doc-field-reset').disabled])`);
  // A color transition can leave Source looking selected in an early
  // screenshot. Check both the live mode and the settled toolbar.
  assert.deepEqual(await evaluate(`(async () => {
    const bar = document.getElementById('docEditModeBar');
    await Promise.allSettled(bar.getAnimations({ subtree: true }).map(a => a.finished));
    return [...bar.querySelectorAll('button')].map(b => [b.dataset.mode, b.getAttribute('aria-pressed'), b.classList.contains('doc-btn-active')]);
  })()`), [['source', 'false', false], ['blocks', 'false', false], ['fields', 'true', true]]);
  await fs.writeFile(path.join(output, 'section-resets.png'), Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  assert.deepEqual(await visible(), [['夏日清晨', false], ['夏日清晨', false]]);
  const labels = () => evaluate(`Array.from(document.querySelectorAll('#docFieldEditor .doc-field-row:not([hidden])'),
    row => [row.querySelector('label').firstChild.textContent, row.querySelector('.doc-field-input').getAttribute('aria-label'),
      row.querySelector('.doc-field-reset').getAttribute('aria-label')])`);
  const expectedLabels = ['说明 (1/2)', '说明 (2/2)'].map(label => [label, label, '恢复字段：' + label]);
  assert.deepEqual(await labels(), expectedLabels);
  await click('.doc-field-row:has(#docFieldValue-1) .doc-field-reset');
  assert.deepEqual(await visible(), [['夏日清晨', false]]);
  assert.deepEqual(await labels(), expectedLabels.slice(0, 1));
  await click('.doc-field-row:has(#docFieldValue-0) .doc-field-reset');
  assert.deepEqual(await visible(), []);
  await click('.doc-field-modified-filter input');
  assert.deepEqual(await visible(), [['春天', true], ['文字', true]]);
  assert.equal(await dirty(), true);
  assert.equal(report.writes.length, count);
  assert.equal(await fs.readFile(file, 'utf8'), album);
  report.steps.push('After the cover acquired an image, two identically named sections still showed their changes and reset separately.');
  await click('#docEditSourceModeBtn'); await ready(source);
  assert.equal(await value(source), expected.replaceAll('\r\n', '\n'));
  await key('s', 'KeyS', 83, 2);
  await wait(() => evaluate('((s)=>!s.isSaving&&!s.isRebuilding&&!s.editHasUnsavedChanges)(' + state + ')'), 'album saved');
  assert.equal(await fs.readFile(file, 'utf8'), expected);
  assert.equal(report.writes.length, count + 1);
  assert.equal(report.writes.at(-1).expectedVersion, hash(album));
  await navigate(true); await open();
  assert.equal(await value(source), expected.replaceAll('\r\n', '\n'));
  assert.equal(await evaluate(state + '.activeEditSourceVersion'), hash(expected));
  await click('#docEditBtn'); await ready('#docCreateBtn');
  report.steps.push('One explicit save and reopen kept both original paragraphs, their spaces, BOM, CRLF and the new cover reference.');
}

export async function exerciseMedia({ evaluate, click, ready, key, value, call }, { root, asset, output, report, source, state }) {
  const before = await fingerprint(root), writes = report.writes.length;
  report.mediaViewports = [];
  for (const [mode, target, replace] of [
    ['Source', source, '日出'],
    ['Block', '#docBlockEditor textarea[data-block-index="2"]', '日出'],
    ['Field', '#docFieldEditor .doc-field-input[aria-label*="姓名"]', '晴'],
  ]) {
    await click('#docEdit' + mode + 'ModeBtn');
    await ready(target);
    const original = await value(target), index = original.indexOf(replace);
    assert.ok(index >= 0);
    const node = 'document.querySelector(' + JSON.stringify(target) + ')';
    if (mode === 'Field') {
      await click(target);
      await click('#docFieldEditor .doc-field-input[aria-label*="顺序"]');
      await click('#docMediaInsertBtn');
      await wait(() => evaluate("document.querySelector('#docMediaList .doc-media-choice')?.disabled"), 'browse with no text field');
      assert.ok(await evaluate("document.querySelector('#docMediaImportBtn').disabled"));
      assert.match(await evaluate("document.querySelector('#docMediaMessage').textContent"), /文本字段/);
      assert.equal(await evaluate("document.querySelector('#docMediaList .doc-asset-export').disabled"), false);
      const image = await call('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(output, 'media-browse.png'), Buffer.from(image.data, 'base64'));
      await key('Escape', 'Escape', 27);
      assert.equal(await value(target), original);
      report.steps.push('A number field kept the asset catalogue visible with export available and insertion disabled. No other field was selected.');
    }
    await evaluate('((e)=>{e.focus();e.setSelectionRange(' + index + ',' + (index + replace.length) + ')})(' + node + ')');
    await click('#docMediaInsertBtn');
    await click('#docMediaList .doc-media-choice[data-asset-id="' + asset.id + '"]');
    await wait(() => evaluate("!document.querySelector('#docMediaDialog').open"), 'reference selected');
    const markup = mediaMarkup(asset), inserted = original.replace(replace, mode === 'Field' ? markup : '\n\n' + markup + '\n\n');
    assert.equal(await value(target), inserted);
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), true);
    assert.match(await evaluate("document.querySelector('#docEditStatus').textContent"), /已插入/);
    const focused = await evaluate('document.activeElement===' + node);
    await checkMediaLayout({ evaluate, call, ready, key, report, output }, mode, target);
    await key('z', 'KeyZ', 90, 2);
    const undone = await value(target) === original;
    const dirty = await evaluate(state + '.editHasUnsavedChanges');
    const stale = await evaluate("document.querySelector('#docEditStatus').textContent.includes('已插入')");
    assert.deepEqual({ focused, undone, dirty, stale }, { focused: true, undone: true, dirty: false, stale: false }, mode + ' media undo');
    await key('Z', 'KeyZ', 90, 10);
    assert.equal(await value(target), inserted);
    await key('z', 'KeyZ', 90, 2);
    assert.equal(await value(target), original);
    assert.equal(report.writes.length, writes);
    report.steps.push(mode + ' returned focus to the edited selection. Undo and redo restored the selected words and the media reference without saving.');
  }
  assert.deepEqual(await fingerprint(root), before);
  assert.deepEqual(report.mediaViewports.filter(v => !v.ok), []);
  report.steps.push('The current input, Save and the draft marker remained accessible in each writing mode, including with Find and media preview in Source.');
}

export async function exerciseMixedMedia({ evaluate, click, ready, key, value, fill, call }, { root, asset, output, report, source, state, mixedPath, mixedSource }) {
  await click('#docList button[data-path*="characters/dawn-mixed"]');
  await click('#docEditBtn'); await ready(source);
  const file = path.join(root, mixedPath), count = report.writes.length;
  assert.equal(await value(source), mixedSource.replace('\r\n', '\n'));
  await click('#docMediaInsertBtn');
  await click('#docMediaList .doc-media-choice[data-asset-id="' + asset.id + '"]');
  await wait(() => evaluate("!document.querySelector('#docMediaDialog').open"), 'mixed source media');
  const inserted = await value(source);
  assert.equal(JSON.parse(inserted.slice(1)).媒体[0].src, 'asset:' + asset.id);
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value(source), mixedSource.replace('\r\n', '\n'));
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
  assert.equal(await fs.readFile(file, 'utf8'), mixedSource);
  await key('Z', 'KeyZ', 90, 10);
  assert.equal(await value(source), inserted);
  await key('s', 'KeyS', 83, 2);
  await wait(() => evaluate('((s)=>!s.isSaving&&!s.isRebuilding&&!s.editHasUnsavedChanges)(' + state + ')'), 'mixed media save');
  assert.equal(report.writes.length, count + 1);
  assert.equal(report.writes[count].expectedVersion, hash(mixedSource));
  const expected = inserted.replace('"晨",\n', '"晨",\r\n');
  assert.equal(await fs.readFile(file, 'utf8'), expected);
  await click('#docEditBtn'); await ready('#docCreateBtn');
  await click('#docEditBtn'); await ready(source);
  assert.equal(await value(source), inserted);
  assert.equal(await evaluate(state + '.activeEditSourceVersion'), hash(expected));
  report.steps.push('A mixed JSON file retained its BOM and the CRLF after the new comma through native undo, redo, one explicit save and reopen.');

  const title = '#docFieldValue-0', type = '.doc-field-input[aria-label$=" / type"]';
  const src = '.doc-field-input[aria-label$=" / src"]';
  const checkKind = async expectedKind => {
    await click(src);
    await click('#docMediaInsertBtn');
    await wait(() => evaluate("document.querySelector('#docMediaDialog').open"), 'media reference picker');
    assert.equal(await value('#docMediaKind'), expectedKind);
    assert.equal(await evaluate("document.querySelector('#docMediaKind').disabled"), true);
    await key('Escape', 'Escape', 27);
    await wait(() => evaluate("!document.querySelector('#docMediaDialog').open"), 'close media picker');
  };
  await click('#docEditFieldModeBtn'); await ready(type);
  await fill(title, '早晨');
  await fill(type, 'audio');
  await checkKind('audio');
  await click('#docEditSourceModeBtn'); await ready(source);
  await click('#docEditFieldModeBtn'); await ready(type);
  assert.equal(await value(title), '早晨');
  assert.equal(await value(type), 'audio');
  assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('#docEditModeBar .doc-btn-active[aria-pressed=true]'), e => e.dataset.mode)"), ['fields']);
  await evaluate("Promise.allSettled(document.querySelector('#docEditModeBar').getAnimations({ subtree: true }).map(a => a.finished)).then(() => true)");
  const image = await call('Page.captureScreenshot', { format: 'png' });
  await fs.writeFile(path.join(output, 'media-kind-reset.png'), Buffer.from(image.data, 'base64'));
  await click('.doc-field-row:has(' + title + ') .doc-field-reset');
  await click('.doc-field-row:has(' + type + ') .doc-field-reset');
  assert.equal(await value(title), '晨');
  assert.equal(await value(type), 'image');
  await checkKind('image');
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
  assert.equal(report.writes.length, count + 1);
  assert.equal(await fs.readFile(file, 'utf8'), expected);
  await click('#docEditBtn'); await ready('#docCreateBtn');
  report.steps.push('The picker followed an edited reference type. Title and type could both be reset after visiting Source without another write.');
}

export async function exerciseRepeatedMedia({ evaluate, click, ready, key, value, call }, { root, asset, report, source, state, repeatedPath, repeatedSource }) {
  const file = path.join(root, repeatedPath), count = report.writes.length;
  const display = text => text.replaceAll('\r\n', '\n');
  const item = JSON.stringify({ type: asset.kind, src: 'asset:' + asset.id, caption: asset.name });
  const first = repeatedSource.replace('  1\n]', '  1,\n\r\n  ' + item + '\r\n]');
  const second = first.replace(item + '\r\n]', item + ',\r\n\r\n  ' + item + '\r\n]');
  await click('#docList button[data-path*="characters/dawn-rows"]');
  await click('#docEditBtn'); await ready(source);
  assert.equal(await value(source), display(repeatedSource));
  for (const text of [first, second]) {
    await click('#docMediaInsertBtn');
    await click('#docMediaList .doc-media-choice[data-asset-id="' + asset.id + '"]');
    await wait(() => evaluate("!document.querySelector('#docMediaDialog').open"), 'repeat reference');
    assert.equal(await value(source), display(text));
  }
  await evaluate("((e) => { e.focus(); const i = e.value.indexOf('0,'); e.setSelectionRange(i, i + 1); })(document.querySelector('#docSourceEditor'))");
  await call('Input.insertText', { text: '2' });
  const saved = second.replace('0,', '2,');
  assert.equal(await value(source), display(saved));
  for (const text of [second, first, repeatedSource]) {
    await key('z', 'KeyZ', 90, 2);
    assert.equal(await value(source), display(text));
  }
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
  assert.equal(await fs.readFile(file, 'utf8'), repeatedSource);
  for (const text of [first, second, saved]) {
    await key('Z', 'KeyZ', 90, 10);
    assert.equal(await value(source), display(text));
  }
  await key('s', 'KeyS', 83, 2);
  await wait(() => evaluate('((s)=>!s.isSaving&&!s.isRebuilding&&!s.editHasUnsavedChanges)(' + state + ')'), 'save repeated items');
  assert.equal(report.writes.length, count + 1);
  assert.equal(report.writes[count].expectedVersion, hash(repeatedSource));
  assert.equal(await fs.readFile(file, 'utf8'), saved);
  await click('#docEditBtn'); await ready('#docCreateBtn');
  await click('#docEditBtn'); await ready(source);
  assert.equal(await value(source), display(saved));
  assert.equal(await evaluate(state + '.activeEditSourceVersion'), hash(saved));
  await click('#docEditBtn'); await ready('#docCreateBtn');
  report.steps.push('Two identical media insertions and a separate edit survived three undos, three redos and one save. Reopening confirmed the different endings on identical rows.');
}

export async function exerciseStructuredMedia({ evaluate, click, ready, key, value, fill }, { root, asset, report, source, state, filename, name }) {
  const before = await fingerprint(root), writes = report.writes.length;
  await click('#docCreateBtn');
  await ready(filename);
  await wait(() => evaluate('!' + state + '.isLoadingTemplate'), 'draft template');
  await click('#docEditSourceModeBtn');
  await ready(source);
  report.structuredMedia = [];
  const dialogue = '清晨\r\n白昼\r夜晚\n星';
  for (const [suffix, initial] of [
    ['json', '{\n  "title": "清早 😀",\n  "body": ' + JSON.stringify(dialogue) + ',\n  "count": 2,\n  "note": ""\n}\n'],
    ['yaml', '# 仍是我的草稿\ntitle: 清早 😀\nbody: |-  # 作者批注\n  海风\ncount: 2\n'],
  ]) {
    await fill(filename, name + '-notes.' + suffix);
    const invalid = suffix === 'json' ? '{"title": "等我写完"' : 'title: [未完成';
    await fill(source, invalid);
    await click('#docMediaInsertBtn');
    await click('#docMediaList .doc-media-choice[data-asset-id="' + asset.id + '"]');
    await wait(() => evaluate("document.querySelector('#docMediaMessage').classList.contains('is-error')"), suffix + ' parser error');
    const diagnostic = await evaluate("document.querySelector('#docMediaMessage').textContent");
    assert.ok(diagnostic.includes(suffix.toUpperCase()), diagnostic);
    assert.equal(await value(source), invalid);
    await key('Escape', 'Escape', 27);
    await wait(() => evaluate("!document.querySelector('#docMediaDialog').open"), 'leave syntax warning');
    assert.equal(await value(source), invalid);
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), true);
    report.steps.push(suffix + ' syntax errors kept the incomplete text intact through dismissal and correction.');
    await fill(source, initial);
    await click('#docEditFieldModeBtn');
    await ready('#docFieldValue-1');
    const json = suffix === 'json';
    if (json) {
      const note = '#docFieldValue-3', draft = '月亮\n\n海面 😀';
      assert.equal(await value(note), '');
      await fill(note, draft);
      await key('Tab', 'Tab', 9);
      assert.ok(await evaluate("document.activeElement.matches('.doc-field-reset')"));
      await key(' ', 'Space', 32);
      assert.equal(await value(note), '', await evaluate("document.activeElement.outerHTML.slice(0, 130) + document.querySelector('#docFieldError-3').textContent"));
      for (const [modifiers, expected] of [[2, draft], [2, ''], [10, draft], [10, '']]) {
        await key('z', 'KeyZ', 90, modifiers);
        assert.equal(await value(note), expected);
      }
      report.steps.push('Keyboard Reset to an empty field preserved a multiline draft with a blank line through two undos and redos.');
    }
    assert.equal(await value('#docFieldValue-1'), json ? '清晨\n白昼\n夜晚\n星' : '海风');
    await fill('#docFieldValue-1', json ? '清晨\n白昼\n夜晚\n星空' : '海边');
    await click('#docEditSourceModeBtn');
    await ready(source);
    const text = json ? initial.replace('星', '星空') : initial.replace('|-  # 作者批注\n  海风', '"海边"  # 作者批注');
    assert.equal(await value(source), text);
    report.steps.push(json ? 'Editing the JSON string kept its decoded CRLF, CR and LF.' : 'Editing the YAML block retained its header comment and following key.');
    await click('#docEditFieldModeBtn');
    await ready('#docFieldValue-1');
    await click('.doc-field-modified-filter input');
    const reset = '.doc-field-row:not([hidden]) .doc-field-reset';
    assert.equal(await evaluate("document.querySelectorAll('.doc-field-row:not([hidden])').length"), 1);
    await click(reset);
    await click('#docEditSourceModeBtn');
    assert.equal(await value(source), initial);
    await click('#docEditFieldModeBtn');
    await ready('.doc-field-modified-filter input');
    assert.deepEqual(await evaluate("((e) => [e.checked,document.activeElement===e,document.querySelectorAll('.doc-field-row:not([hidden])').length])(document.querySelector('.doc-field-modified-filter input'))"),
      [true, true, 0], 'the empty Modified only view should still offer its filter');
    await key(' ', 'Space', 32);
    await fill('#docFieldValue-1', json ? '清晨\n白昼\n夜晚\n星空' : '海边');
    await click('#docEditSourceModeBtn');
    assert.equal(await value(source), text);
    report.steps.push(suffix + ' Modified only retained the edited field across modes and Reset restored its original spelling.');
    await click('#docMediaInsertBtn');
    await click('#docMediaList .doc-media-choice[data-asset-id="' + asset.id + '"]');
    await wait(() => evaluate("!document.querySelector('#docMediaDialog').open"), suffix + ' reference selected');
    const inserted = await value(source);
    assert.ok(inserted.includes('asset:' + asset.id) && inserted.includes('清早 😀'));
    const focused = await evaluate("document.activeElement.id==='docSourceEditor'");
    await key('z', 'KeyZ', 90, 2);
    const undone = await value(source) === text;
    const dirty = await evaluate(state + '.editHasUnsavedChanges');
    const stale = await evaluate("document.querySelector('#docEditStatus').textContent.includes('已插入')");
    report.structuredMedia.push({ suffix, focused, undone, dirty, stale });
    assert.deepEqual({ focused, undone, dirty, stale }, { focused: true, undone: true, dirty: true, stale: false }, suffix + ' draft undo');
    await key('Z', 'KeyZ', 90, 10);
    assert.equal(await value(source), inserted);
    await key('z', 'KeyZ', 90, 2);
    assert.equal(await value(source), text);
    report.steps.push(suffix + ' source undo kept the unsaved draft. Redo restored the full reference in one edit.');
  }
  assert.equal(report.writes.length, writes);
  assert.deepEqual(await fingerprint(root), before);
}
