// Ordinary keyboard and caret checks on a disposable three-paragraph draft.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { wait } from './world-build-browser.mjs';
import { mediaMarkup } from '../../../engine/media-format.mjs';

export async function exerciseComposing({ evaluate, click, ready, value, call, key },
  { root, source, state, report, blocksPath, blocksSource }) {
  const count = report.writes.length;
  await click('#docList button[data-path*="characters/three-blocks"]');
  await click('#docEditBtn'); await ready(source);
  for (const [mode, selector, original] of [
    ['Source', source, '乙'], ['Block', '#docBlockEditor textarea[data-block-index="1"]', '乙'], ['Field', '#docFieldValue-0', '晴'],
  ]) {
    if (mode !== 'Source') await click('#docEdit' + mode + 'ModeBtn');
    await ready(selector);
    const before = await value(selector), start = before.indexOf(original);
    assert.ok(start >= 0, mode + ' candidate selection');
    await evaluate(`((e)=>{e.focus();e.setSelectionRange(${start},${start + 1})})(document.querySelector('${selector}'))`);
    await call('Input.imeSetComposition', { text: '春tian', selectionStart: 5, selectionEnd: 5 });
    const provisional = before.replace(original, '春tian');
    assert.equal(await value(selector), provisional);
    await key('s', 'KeyS', 83, 2);
    // Chrome marks the normal Ctrl+S. Explicitly simulate a host missing
    // BOTH flags while it is still composing, then commit the original text.
    const untouched = await evaluate(`((e)=>['s','Enter'].every(key=>
      e.dispatchEvent(new KeyboardEvent('keydown',{key,ctrlKey:true,bubbles:true,cancelable:true})))
      && document.activeElement===e)(document.querySelector('${selector}'))`);
    assert.ok(untouched, mode + ' should leave both keys to the IME');
    assert.equal(await value(selector), provisional);
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), true);
    await call('Input.insertText', { text: original });
    assert.equal(await value(selector), before);
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
    assert.equal(report.writes.length, count);
  }
  assert.equal(await fs.readFile(path.join(root, blocksPath), 'utf8'), blocksSource);
  await click('#docEditBtn'); await ready('#docCreateBtn');
  report.steps.push('Source, Blocks and Fields ignored save shortcuts during composition, including simulated unmarked keydowns. No provisional text was saved.');
}

export async function exerciseWritingResize({ evaluate, click, ready, key, value, call, fill },
  { root, asset, output, report, source, state, blocksPath, blocksSource }) {
  const count = report.writes.length;
  const text = Array.from({ length: 300 }, (_, i) => '第' + i + '句。').join('') + '尾声';
  const settle = () => evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
  const size = async (width, height) => {
    await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await settle();
  };
  const language = locale => evaluate(`(await import('/web/i18n/index.js')).applyLanguage('${locale}')`);
  const measure = async (label, first = false, capture = false) => {
    await settle();
    // Text position alone misses a sticky filter or a footer covering the
    // selection. Check the painted row independently of the caret mirror.
    const row = await evaluate(`((e, first) => {
      const box=e.getBoundingClientRect(), css=getComputedStyle(e), h=parseFloat(css.lineHeight);
      const y=box.top+e.clientTop-e.scrollTop+(first ? parseFloat(css.paddingTop)+h/2 : e.scrollHeight-parseFloat(css.paddingBottom)-h/2);
      const mark=document.querySelector('#docEditDirtyIndicator'), status=mark.getBoundingClientRect();
      return {active:e.id, selection:[e.selectionStart,e.selectionEnd,e.selectionDirection], y,
        visible:[-.28,0,.28].every(frac=>document.elementFromPoint(box.left+20,y+frac*h)===e),
        status:document.elementFromPoint(status.left+6,status.top+status.height/2)===mark};
    })(document.activeElement,${first})`);
    (report.writingViewports ||= []).push({ label, ...row });
    if (capture || !row.visible) {
      const image = await call('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(output, label + '.png'), Buffer.from(image.data, 'base64'));
    }
    assert.ok(row.visible, label + ' ' + JSON.stringify(row));
    return row;
  };
  for (const [mode, control] of [['source', source], ['field', '#docFieldValue-0']]) {
    await size(1360, 920);
    await click('#docList button[data-path*="characters/three-blocks"]');
    await click('#docEditBtn'); await ready(source);
    if (mode === 'field') { await click('#docEditFieldModeBtn'); await ready(control); }
    const before = await value(control);
    await fill(control, text); await settle();
    await key('End', 'End', 35, 2);
    for (let i = 0; i < 2; i++) await key('ArrowLeft', 'ArrowLeft', 37, 8);
    for (const [width, height] of [[390, 420], [775, 551], [720, 300], [976, 520]]) {
      await size(width, height);
      const row = await measure('resize-' + mode + '-' + width, false, width === 390);
      assert.equal('#' + row.active, control);
      assert.deepEqual(row.selection, [text.length - 2, text.length, 'backward']);
    }
    await call('Input.insertText', { text: '小溪' });
    assert.equal(await value(control), text.slice(0, -2) + '小溪');
    await key('z', 'KeyZ', 90, 2);
    assert.equal(await value(control), text);
    await size(1344, 860);
    await key('End', 'End', 35, 2);
    await click('#docMediaInsertBtn');
    await click('#docMediaList .doc-media-choice[data-asset-id="' + asset.id + '"]');
    for (const step of ['insert', 'redo']) {
      if (step === 'redo') await key('Z', 'KeyZ', 90, 10);
      await ready('#docMediaPreview img');
      await evaluate("document.querySelector('#docMediaPreview img').decode()");
      const inserted = await value(control);
      assert.ok(inserted.startsWith(text) && inserted.includes(mediaMarkup(asset)));
      const row = await measure('resize-' + mode + '-' + step, false, step === 'redo');
      assert.equal('#' + row.active, control);
      assert.deepEqual(row.selection.slice(0, 2), [inserted.length, inserted.length]);
      await key('z', 'KeyZ', 90, 2);
      await wait(() => evaluate("document.querySelector('#docMediaPreview').hidden"), 'preview removed');
      assert.equal(await value(control), text);
    }
    report.steps.push(mode + ' showed the caret after the image preview narrowed the text on insertion and redo.');
    if (mode === 'field') {
      for (const locale of ['en', 'ja', 'zh-CN']) {
        await language(locale);
        await size(780, 551);
        await key('End', 'End', 35, 2);
        await key('Home', 'Home', 36, 2);
        const row = await measure('resize-home-' + locale, true, locale === 'ja');
        assert.ok(row.status, locale + ' dirty indicator');
        assert.deepEqual(row.selection.slice(0, 2), [0, 0]);
      }
    }
    await size(1360, 920); await fill(control, before);
    assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
    assert.equal(report.writes.length, count);
    await click('#docEditBtn'); await ready('#docCreateBtn');
    report.steps.push(mode + ' kept a backward selection visible across the drawer breakpoint. Replacement and undo used the same draft.');
  }
  await call('Emulation.clearDeviceMetricsOverride');
  assert.equal(await fs.readFile(path.join(root, blocksPath), 'utf8'), blocksSource);
  report.steps.push('Ctrl+Home showed the first field line below the translated filters with the unsaved marker still visible.');
}

export async function exerciseLongBlocks({ evaluate, click, ready, key, value, call, fill },
  { root, asset, output, report, source, state, blocksPath, blocksSource }) {
  const count = report.writes.length;
  const block = '#docBlockEditor textarea[data-block-index="1"]';
  const size = (width, height) => call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const type = text => call('Input.insertText', { text });
  const measure = async (label, line = -1, capture = false) => {
    await evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
    // For wrapped prose, inspect the last line. For the numbered lines we
    // know the active end of the selection independently of the renderer.
    const m = await evaluate(`((e, line) => {
      const box=e.getBoundingClientRect(), css=getComputedStyle(e), h=parseFloat(css.lineHeight);
      const list=e.closest('.doc-block-editor').getBoundingClientRect(), frame=e.closest('.content-frame').getBoundingClientRect();
      const top=Math.max(0,list.top,frame.top), bottom=Math.min(innerHeight,list.bottom,frame.bottom);
      const y=box.top+e.clientTop-e.scrollTop+(line<0 ? e.clientHeight-parseFloat(css.paddingBottom)-h/2
        : parseFloat(css.paddingTop)+(line+.5)*h);
      return { top, bottom, y, extra:e.scrollHeight-e.clientHeight, active:document.activeElement===e,
        selection:[e.selectionStart,e.selectionEnd,e.selectionDirection], length:e.value.length,
        ownsRow:e.parentElement.nextElementSibling.getBoundingClientRect().top>=box.bottom,
        hit:document.elementFromPoint(box.left+20,y)===e };
    })(document.querySelector('${block}'),${line})`);
    (report.blockViewports ||= []).push({ label, ...m });
    const ok = m.active && m.ownsRow && m.hit && m.y >= m.top && m.y < m.bottom && m.extra <= 1;
    if (!ok || capture) {
      const image = await call('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(output, label + '.png'), Buffer.from(image.data, 'base64'));
    }
    assert.ok(ok, label + ' ' + JSON.stringify(m));
    if (line < 0) assert.deepEqual(m.selection.slice(0, 2), [m.length, m.length]);
    return m.selection;
  };
  await click('#docList button[data-path*="characters/three-blocks"]');
  await click('#docEditBtn'); await ready(source);
  await click('#docEditBlockModeBtn'); await ready(block);
  const prose = '在沿海的小书屋里，傍晚的阳光从书架间斜照下来。'.repeat(27) + '结尾。';
  await fill(block, prose);
  await click('#docMediaInsertBtn');
  await click('#docMediaList .doc-media-choice[data-asset-id="' + asset.id + '"]');
  await ready('#docMediaPreview img');
  await evaluate("document.querySelector('#docMediaPreview img').decode()");
  await measure('long-preview', -1, true);
  assert.ok((await value(block)).includes(mediaMarkup(asset)));
  for (const [width, height] of [[1280, 550], [360, 640], [792, 480]]) {
    await size(width, height);
    await measure('long-' + width, -1, width === 360);
  }
  await key('End', 'End', 35, 2);
  await type('最后一行。');
  await measure('long-tail-792', -1, true);
  assert.ok((await value(block)).endsWith('最后一行。'));
  report.steps.push('A preview rewrapped a long block without clipping it or overlapping the next block. Typing after Ctrl+End stayed in view.');

  const lines = Array.from({ length: 79 }, (_, i) => '第' + i + '行。').join('\n');
  await fill(block, lines);
  await wait(() => evaluate("document.querySelector('#docMediaPreview').hidden"), 'preview removed');
  await size(1344, 860);
  await measure('long-before-reading');
  const point = await evaluate(`((e) => {
    const box=e.getBoundingClientRect();
    return {x:box.left+25, y:box.top+44, top:e.scrollTop};
  })(document.querySelector('#docBlockEditor'))`);
  await call('Input.dispatchMouseEvent', { type: 'mouseWheel', x: point.x, y: point.y, deltaX: 0, deltaY: -1000 });
  const scroll = () => evaluate("document.querySelector('#docBlockEditor').scrollTop");
  await wait(async () => (await scroll()) < point.top - 600, 'scrolled back to read');
  await size(990, 660);
  await evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
  assert.ok(await scroll() < point.top - 500, 'resizing must not pull a reader back to the caret');
  await key('ArrowLeft', 'ArrowLeft', 37);
  await size(792, 480);
  const at = lines.length - 1;
  assert.deepEqual((await measure('long-after-reading', 78)).slice(0, 2), [at, at]);
  assert.equal(await value(block), lines);
  report.steps.push('Scrolling back to read survived resize. Moving the caret resumed following the last paragraph.');
  const start = lines.indexOf('第32'), end = lines.indexOf('第56') + 4;
  await evaluate(`document.activeElement.setSelectionRange(${start},${end},'backward')`);
  await click('#docEditSourceModeBtn'); await ready(source);
  await click('#docEditBlockModeBtn'); await ready(block);
  assert.deepEqual(await measure('long-mid', 32, true), [start, end, 'backward']);
  await size(360, 640);
  assert.deepEqual(await measure('long-mid-narrow', 32), [start, end, 'backward']);
  await type('试');
  await measure('long-type-mid', 32);
  assert.equal(await value(block), lines.slice(0, start) + '试' + lines.slice(end));
  await key('Home', 'Home', 36, 2); await type('晨');
  await measure('long-type-start', 0);
  await fill(block, '乙');
  await call('Emulation.clearDeviceMetricsOverride');
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), false);
  assert.equal(report.writes.length, count);
  assert.equal(await fs.readFile(path.join(root, blocksPath), 'utf8'), blocksSource);
  await click('#docEditBtn'); await ready('#docCreateBtn');
  report.steps.push('The backward selection in a 79-line block returned to its active row. Editing there and at the start kept both rows reachable without a save.');
}
