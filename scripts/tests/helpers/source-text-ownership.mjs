import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

export async function exerciseToolHistory({ call, click, evaluate, ready, value, insert, key }, report) {
  const area = '#sourceInput';
  const undo = () => key('z', 'KeyZ', 90, 2);
  const redo = () => key('Z', 'KeyZ', 90, 10);
  for (const [id, term] of [['query', '结尾'], ['filter', '甲']]) {
    await click('#files [data-index="0"]');
    await click('#startEdit');
    await ready(area);
    assert.equal(await value(area), '开头\n结尾');
    await call('Input.insertText', { text: '云' });
    const open = () => click(id === 'query' ? '#findButton' : '#filter');
    const leave = () => id === 'query' ? key('Escape', 'Escape', 27) : click(area);
    const check = async (focus, body, topic) => {
      assert.equal(await evaluate('document.activeElement.id'), focus);
      assert.equal(await value(area), body);
      assert.equal(await value('#' + id), topic);
    };
    await open();
    await undo();
    await check(id, '云\n结尾', '');
    report.steps.push('Undo in an empty ' + id + ' left the draft and the focus alone.');
    await insert('#' + id, term);
    await leave();
    await undo();
    await check('sourceInput', '开头\n结尾', term);
    await redo();
    await check('sourceInput', '云\n结尾', term);
    report.steps.push('Undo and Redo in the draft kept the ' + id + ' text intact.');
    await open();
    await insert('#' + id, '无');
    if (id === 'filter') await insert('#filter', term);
    await leave();
    await undo();
    await check('sourceInput', '开头\n结尾', id === 'filter' ? term : '无');
    await click('#stopEdit');
    report.steps.push('A second ' + id + ' session left the next draft Undo intact.');
  }
  await click('#filter');
  await key('a', 'KeyA', 65, 2);
  await key('Backspace', 'Backspace', 8);
  assert.equal(await value('#filter'), '');
}

export async function exerciseReaderHandoff({ call, click, evaluate, ready, value, insert, key }, report, output) {
  // The reader and textarea use different representations. A precise
  // author selection takes precedence over an earlier match on Edit.
  async function dragChoice(from, to, twice = false, steps = 6) {
    const point = (type, [x, y], buttons, count = 1) => call('Input.dispatchMouseEvent', {
      type, x, y, button: buttons || type === 'mouseReleased' ? 'left' : 'none',
      buttons, clickCount: type === 'mouseMoved' ? 0 : count,
    });
    await point('mouseMoved', from, 0);
    await point('mousePressed', from, 1);
    if (!twice) {
      for (let step = 1; step <= steps; step++) {
        await point('mouseMoved', from.map((a, i) => a + (to[i] - a) * step / steps), 1);
      }
    }
    await point('mouseReleased', to, 0);
    if (twice) {
      await point('mousePressed', to, 1, 2);
      await point('mouseReleased', to, 0, 2);
    }
    await evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))');
  }
  function pointFor(text, character, end = false) {
    const root = document.getElementById('code');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let part = walker.nextNode(); part; part = walker.nextNode()) {
      const start = part.data.indexOf(text);
      if (start < 0) continue;
      const range = document.createRange();
      range.setStart(part, start + character);
      range.setEnd(part, start + character + 1);
      const box = range.getBoundingClientRect();
      return [end ? box.right - 1 : box.left + 1, box.top + box.height / 2];
    }
    throw Error('no visible text for ' + text);
  }
  const xy = (...args) => evaluate('(' + pointFor.toString() + ')(...' + JSON.stringify(args) + ')');
  const state = () => evaluate('((e) => [e.selectionStart,e.selectionEnd,e.selectionDirection,e.value.slice(e.selectionStart,e.selectionEnd)])(document.getElementById("sourceInput"))');
  const photo = async tag => {
    const image = await call('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(path.join(output, tag + '.png'), Buffer.from(image.data, 'base64'));
  };
  for (const [id, pathName] of [[4, '日出.txt'], [5, '远航.txt']]) {
    const open = () => click('#files [data-index="' + id + '"]');
    await open();
    const actual = await evaluate('window.sample.reader.selection().content');
    const plain = actual.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
    const boat = plain.indexOf('帆船');
    for (const [action, selected, replacement, direction] of [
      ['drag', '帆船', '白帆', 'forward'], ['back', '塔在左\n\n帆', '桥', 'backward'],
      ['word', 'boat', 'ship', 'forward'], ['syntax', '中 12', '中间', 'forward'],
      ['caret', '帆船', '新', 'forward'],
      ['top', plain.slice(0, boat), '序', 'backward'], ['bottom', plain.slice(boat), '尾', 'forward'],
    ]) {
      const tag = action + '-' + id;
      await open();
      const start = plain.indexOf(selected), end = start + selected.length;
      const term = action === 'word' ? 'boat' : '灯塔';
      await click('#findButton');
      await insert('#query', term);
      if (action === 'word') await key('Enter', 'Enter', 13);
      await key('Escape', 'Escape', 27);
      await click('#startEdit'); await ready('#sourceInput');
      assert.equal((await state())[0], plain.lastIndexOf(term));
      await click('#draftTabs .current button:last-child');
      await ready('#startEdit');
      if (action === 'top' || action === 'bottom') {
        // Cross the boundary in a single pointer event. Intermediate
        // selectionchange events could hide a stale match.
        const y = action === 'top' ? 'r.top-30' : 'r.bottom+40';
        const outside = await evaluate("((r)=>[r.left+120," + y + "])(document.getElementById('sourcePane').getBoundingClientRect())");
        await dragChoice(await xy('帆船', 0), outside, false, 1);
      }
      if (action === 'drag' || action === 'caret') await dragChoice(await xy('帆船', 0), await xy('帆船', 1, true));
      if (action === 'syntax') await dragChoice(await xy('中 ', 0), await xy('12', 1, true));
      if (action === 'back') await dragChoice(await xy('帆船', 0, true), await xy('灯塔', 1));
      if (action === 'word') {
        const point = await xy('boat', 1);
        await dragChoice(point, point, true);
      } else {
        if (action === 'caret') {
          await evaluate('window.getSelection().collapseToEnd()');
          await evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))');
        }
        const seen = await evaluate('[window.getSelection()?.toString().slice(0, 64), window.sample.reader.selection().line]');
        (report.authorSelections ||= []).push({ tag, seen });
        if (id === 4 && ['drag', 'back'].includes(action)) await photo('read-' + tag);
        await click('#startEdit');
      }
      await ready('#sourceInput');
      const chosen = await state();
      if (id === 4 && ['drag', 'back'].includes(action)) await photo('edit-' + tag);
      if (action === 'caret') assert.deepEqual(chosen.slice(0, 2), [end, end], tag + ' after collapsing');
      else assert.deepEqual(chosen, [start, end, direction, selected], tag + ' after opening');
      if (action === 'back') {
        await click('#files [data-index="1"]'); await click('#startEdit');
        await click('#draftTabs [data-path="' + pathName + '"]');
        await ready('#sourceInput');
        assert.deepEqual(await state(), chosen, tag + ' after switching tabs');
        await click('#draftTabs [data-path="乙.txt"] + button');
        assert.deepEqual(await state(), chosen, tag + ' after closing the other tab');
      }
      await call('Input.insertText', { text: replacement });
      const expected = plain.slice(0, action === 'caret' ? end : start) + replacement + plain.slice(end);
      assert.equal(await value('#sourceInput'), expected);
      await key('z', 'KeyZ', 90, 2);
      assert.equal(await value('#sourceInput'), plain);
      assert.deepEqual(await evaluate('window.sample.editor.snapshot().drafts'), []);
      await click('#stopEdit');
      report.steps.push(tag + ' used the author’s current selection after Find, and Undo restored the original.');
    }
    await open();
    await click('#findButton');
    await insert('#query', '灯塔');
    if (id === 4) await insert('#query', '灯塔x');
    else {
      await evaluate('document.getElementById("query").select()');
      await key('Backspace', 'Backspace', 8);
    }
    assert.equal(await evaluate('document.getElementById("matches").textContent'), '0/0');
    await key('Escape', 'Escape', 27);
    await click('#startEdit');
    await ready('#sourceInput');
    const after = plain.indexOf('灯塔') + 2;
    assert.deepEqual((await state()).slice(0, 2), [after, after]);
    await call('Input.insertText', { text: '！' });
    assert.equal(await value('#sourceInput'), plain.slice(0, after) + '！' + plain.slice(after));
    await key('z', 'KeyZ', 90, 2);
    assert.equal(await value('#sourceInput'), plain);
    await click('#stopEdit');
    report.steps.push('An unsuccessful or cleared reader query left an insertion point after the previous match in ' + pathName);
  }
  // One end is near the right edge of a very long line. The other is on
  // a short or blank row. Check the viewport before another key can fix it.
  await call('Emulation.setDeviceMetricsOverride', { width: 430, height: 580, deviceScaleFactor: 1, mobile: false });
  for (const id of [2, 3]) {
    for (const direction of ['forward', 'backward']) {
      await click('#files [data-index="' + id + '"]');
      await click('#findButton');
      await insert('#query', '灯塔');
      await key('Escape', 'Escape', 27);
      const [x, y] = await xy(' 灯塔', 0);
      const row = await evaluate('parseFloat(getComputedStyle(document.getElementById("code")).lineHeight)');
      const long = [x, y], next = [x, y + row];
      if (direction === 'forward') await dragChoice(long, next);
      else await dragChoice(next, long);
      await click('#startEdit');
      await ready('#sourceInput');
      const [, , actual, text] = await state();
      assert.equal(actual, direction);
      assert.equal(text, ' 灯塔 12 灯塔。\n' + (id === 2 ? '晨雾' : ''));
      const [left, width, extent] = await evaluate('((e) => [e.scrollLeft, e.clientWidth, e.scrollWidth])(document.getElementById("sourceInput"))');
      assert.ok(extent > width * 2);
      assert.ok(direction === 'forward' ? left < 16 : left + width >= extent - 180, 'active end must be visible');
      if (id === 2) await photo('edit-end-' + direction);
      await click('#stopEdit');
      report.steps.push(direction + ' selection in file ' + id + ' followed the active end across lines.');
    }
  }
  await call('Emulation.setDeviceMetricsOverride', { width: 980, height: 660, deviceScaleFactor: 1, mobile: false });
}

async function pressEnter(call) {
  for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', {
    type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : '',
  });
}

export async function exerciseReaderTyping({ call, evaluate, value, key, click, ready }, report, output) {
  const inputKey = async char => {
    if (char === 'Backspace') return key('Backspace', 'Backspace', 8);
    for (const type of ['keyDown', 'keyUp']) {
      await call('Input.dispatchKeyEvent', {
        type, key: char, code: 'Key' + char.toUpperCase(), windowsVirtualKeyCode: char.toUpperCase().charCodeAt(0),
        text: type === 'keyDown' ? char : '',
      });
    }
  };
  for (const id of [4, 5]) {
    await click('#files [data-index="' + id + '"]');
    if (id === 4) await click('#findButton');
    else await key('f', 'KeyF', 70, 2);
    let text = '';
    for (const char of ['b', 'o', 'a', 't', 'x', 'Backspace']) {
      await inputKey(char);
      text = char === 'Backspace' ? text.slice(0, -1) : text + char;
      assert.equal(await value('#query'), text);
      assert.equal(await evaluate('document.activeElement.id'), 'query');
      assert.equal(await evaluate('document.getElementById("matches").textContent'), char === 'x' ? '0/0' : '1/2');
    }
    await key('Enter', 'Enter', 13);
    assert.equal(await evaluate('document.getElementById("matches").textContent'), '2/2');
    if (await evaluate('Boolean(globalThis.CSS?.highlights && globalThis.Highlight)')) {
      assert.equal(await evaluate("[...CSS.highlights.get('viento-source-match')][0].toString()"), 'boat');
    }
    if (id === 4) {
      const image = await call('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(output, 'find-kept-caret.png'), Buffer.from(image.data, 'base64'));
    }
    if (id === 4) await key('Escape', 'Escape', 27);
    else await click('#findButton');
    // Stop the copy event before any host clipboard write.
    await evaluate("document.addEventListener('copy',e=>{e.preventDefault();sample.copied=getSelection().toString();},{once:true})");
    await key('c', 'KeyC', 67, 2);
    assert.equal(await evaluate('window.sample.copied'), 'boat');
    await evaluate('window.sample.copied = null');
    await click('#startEdit');
    await ready('#sourceInput');
    const start = (await value('#sourceInput')).lastIndexOf('boat');
    assert.deepEqual(await evaluate('[document.activeElement.selectionStart, document.activeElement.selectionEnd]'), [start, start + 4]);
    await click('#stopEdit');
    report.steps.push('Find accepted individual keystrokes and Backspace in file ' + id + '. Copy and Edit reached the second match.');
  }
  await click('#files [data-index="4"]');
  for (const editing of [false, true]) {
    if (editing) await click('#startEdit');
    for (const [tabs, button] of [[1, 'previous'], [2, 'next'], [3, 'hideFind']]) {
      await key('f', 'KeyF', 70, 2);
      assert.equal(await value('#query'), 'boat');
      for (let i = 0; i < tabs; i++) await key('Tab', 'Tab', 9);
      assert.equal(await evaluate('document.activeElement.id'), button);
      if (button !== 'hideFind') {
        await pressEnter(call);
        assert.equal(await evaluate('document.getElementById("matches").textContent'), '2/2');
      }
      await key('Escape', 'Escape', 27);
      assert.equal(await evaluate('document.getElementById("finder").hidden'), true);
      assert.equal(await evaluate('document.activeElement.id'), editing ? 'sourceInput' : 'findButton');
      if (!editing) assert.equal(await evaluate('window.getSelection().toString()'), 'boat');
      else {
        const body = await value('#sourceInput');
        const start = button === 'hideFind' ? body.indexOf('boat') : body.lastIndexOf('boat');
        assert.equal(await evaluate('document.activeElement.selectionStart'), start);
      }
      report.steps.push('Escape on ' + button + ' closed Find and returned to ' + (editing ? 'the draft.' : 'the reader.'));
    }
    if (editing) await click('#stopEdit');
  }
}

// Only a read result is available. No file writer, runtime or language host.
async function mountSearch() {
  const { setupProjectSearch } = await import('/source-workspace/search.js');
  const { editor, reader } = window.sample;
  const calls = window.sample.searches = [];
  const search = setupProjectSearch({
    reader, editor, state: () => ({ canEdit: true }), haltReads() {}, errorText: code => code,
    post: async (name, { query, snapshotId, reviewId }) => {
      calls.push([name, query.text, query.path]);
      if (name !== 'search') throw Error(name);
      const hits = ['远景.txt', '近景.txt'].map((path, id) => ({
        id, index: id + 2, line: id ? 1 : 4041, column: 325, prefix: '🌅 ', text: query.text, suffix: ' 12', path,
      }));
      return { hits, snapshotId, reviewId, matched: 2 };
    },
    showPane(name, replace) {
      const open = name === 'projectSearch';
      document.getElementById('explorer').hidden = open;
      document.getElementById('projectSearch').hidden = !open;
      search.show(open, replace);
    },
  });
}

export async function exerciseSearchScope({ call, click, evaluate, ready, value, insert, key }, report, output) {
  await evaluate('(' + mountSearch.toString() + ')()');
  const show = () => key('F', 'KeyF', 70, 10);
  const close = () => key('Escape', 'Escape', 27);
  const checked = () => evaluate('[...document.querySelectorAll("#searchHits .hit-row input")].map(e => e.checked)');
  await click('#files [data-index="0"]');
  await click('#startEdit');
  await ready('#sourceInput');
  await call('Input.insertText', { text: '雾散' });
  await show();
  await insert('#searchText', '灯塔');
  await insert('#searchPath', '景');
  await pressEnter(call);
  await ready('#searchHits .hit-row input');
  await click('#searchHits .hit-row input');
  assert.deepEqual(await checked(), [false, true]);
  await insert('#replacement', '晴天');
  const photo = async tag => {
    const image = await call('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(path.join(output, tag + '.png'), Buffer.from(image.data, 'base64'));
  };
  await photo('authors-scope');
  await pressEnter(call);
  await evaluate('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))');
  await photo('after-enter');
  report.hitsAfterEnter = await checked();
  report.searches = await evaluate('window.sample.searches');
  assert.deepEqual(report.hitsAfterEnter, [false, true]);
  assert.equal(await evaluate('document.activeElement.id'), 'replacement');
  assert.deepEqual(report.searches, [['search', '灯塔', '景']]);
  report.steps.push('Enter in the replacement box preserved the unchecked file and issued no new search.');
  // A clickable row can still hide part of the word behind a long
  // line number. The renderer should give the match its own line if needed.
  for (const width of [320, 540, 980]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height: 480, deviceScaleFactor: 1, mobile: false });
    await evaluate('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))');
    const pieces = await evaluate(`Array.from(document.querySelectorAll('.hit-row mark'), mark => {
      const word = mark.getBoundingClientRect(), box = mark.parentElement.getBoundingClientRect();
      return [word.left - box.left, box.right - word.right, word.width];
    })`);
    assert.equal(pieces.length, 2);
    assert.ok(pieces.every(([left, right, size]) => size > 0 && left >= -.5 && right >= -.5), JSON.stringify({ width, pieces }));
    assert.deepEqual(await checked(), [false, true]);
    if (width === 320) await photo('narrow-matches');
  }
  report.steps.push('Both hit excerpts fit beside or below their line numbers at 320, 540 and 980 pixels.');
  await close();
  await key('z', 'KeyZ', 90, 2);
  assert.equal(await value('#sourceInput'), '开头\n结尾');
  assert.deepEqual(await evaluate('window.sample.editor.snapshot().drafts'), []);
  for (const [id, expected] of [['searchText', '灯塔'], ['searchPath', '景'], ['replacement', '晴天']]) {
    assert.equal(await value('#' + id), expected);
  }
  await key('Z', 'KeyZ', 90, 10);
  assert.equal(await value('#sourceInput'), '雾散\n结尾');
  await key('z', 'KeyZ', 90, 2);
  await show();
  await pressEnter(call);
  await ready('#searchHits .hit-row input');
  await insert('#replacement', '继续');
  await evaluate('(()=>{const e=document.getElementById("replacement");e.select()})()');
  await key('Backspace', 'Backspace', 8);
  assert.equal(await value('#replacement'), '');
  assert.ok((await evaluate('document.getElementById("selectionCount").textContent')).includes('删除'));
  await insert('#searchPath', '近景');
  assert.deepEqual(await checked(), []);
  await close();
  await click('#stopEdit');
  assert.equal((await evaluate('window.sample.searches')).length, 2);
  report.steps.push('After Undo in the draft, all three search fields retained their text. A new path still cleared stale results.');
}
