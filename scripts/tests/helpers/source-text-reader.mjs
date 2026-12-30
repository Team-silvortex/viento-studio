import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

// Runs in the browser. The real tabs and discard dialog can read two
// revisions here, but there is no file writer or external service.
export async function mountTabs() {
  const { setupSourceEditor } = await import('/source-workspace/edit.js');
  const { setupReader } = await import('/source-workspace/view.js');
  const { applyLanguage, translatePage } = await import('/i18n/index.js');
  const snapshotId = 'same-folder';
  const passage = '\t' + '水面上 '.repeat(80) + '🌅 灯塔 12 灯塔。';
  const scene = '🌅灯塔在左\r\n\r\n帆船在右\r前 boat 中 12 boat 后\n';
  const files = [{ path: '甲.txt', content: '开头\n结尾' }, { path: '乙.txt', content: '第二篇' },
    { path: '远景.txt', content: '\ufeff' + '小路\r\n'.repeat(4040) + passage + '\r\n' + '晨雾\n'.repeat(40) },
    { path: '近景.txt', content: '\ufeff' + passage + '\n\n\n' },
    { path: '日出.txt', content: '\ufeff' + scene },
    { path: '远航.txt', content: '\ufeff' + '小路\r\n'.repeat(4030) + scene },
  ]
    .map((file, index) => ({ ...file, index, snapshotId, readable: true, kind: 'text' }));
  const host = { canEdit: true, snapshotId, reviewId: 'review', undo: { editId: 'previous', path: files[0].path, index: 0 } };
  const reads = [], reviews = [];
  document.querySelector('#title').textContent = '日记';
  const profile = { kinds: { text: { icon: 'txt' } }, counts: () => String(files.length), tokens: /\d+/g };
  const reader = setupReader(async ({ index }) => files[index], code => code, {
    profile, beforeNavigate: () => editor.leave(), onSelection: () => editor.render(),
    onEdit: () => editor.begin(), editor: () => editor,
  });
  const editor = setupSourceEditor({ reader, state: () => host, update: () => editor.render(),
    haltReads() {}, profile, reviewAction: () => null, errorText: code => code, post: async (operation, args) => {
      if (operation === 'edit/review') {
        reviews.push(args);
        return { snapshotId, reviewId: host.reviewId, index: args.index, path: files[args.index].path };
      }
      reads.push(operation);
      if (operation === 'source') return files[0];
      if (operation === 'edit/previous') return { ...files[0], content: '\ufeff开头\r\n结尾', editId: 'previous' };
      throw Error(operation);
    } });
  function language(id) {
    applyLanguage(id); translatePage(); reader.translate(); editor.translate(); editor.render();
    return document.querySelector('#editState').textContent;
  }
  window.sample = { editor, reader, reads, reviews, language };
  reader.load({ snapshotId, files });
  language('zh-CN');
}

export async function exerciseTabFocus({ click, evaluate, insert, key }, report) {
  const focus = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').focus()');
  const focused = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ') === document.activeElement');
  const press = async selector => {
    await focus(selector);
    assert.ok(await focused(selector), selector);
    await key(' ', 'Space', 32);
  };
  const closeA = '#draftTabs [data-path="甲.txt"] + button';
  await click('#files [data-index="0"]');
  await click('#startEdit');
  await press('#stopEdit');
  assert.ok(await focused('#startEdit'), 'closed clean document');
  await press('#startEdit');
  await insert('#sourceInput', '甲改动');
  await press('#stopEdit');
  assert.ok(await focused('#discardDraft button[value=keep]'));
  await key('Escape', 'Escape', 27);
  assert.ok(await focused('#stopEdit'), 'native Escape returns to the initiating control');
  await press('#stopEdit');
  await press('#discardDraft button[value=keep]');
  assert.ok(await focused('#sourceInput'), 'keep editing returns to the text');
  await click('#files [data-index="1"]');
  await click('#startEdit');
  await insert('#sourceInput', '乙改动');
  await evaluate('document.querySelector("#sourceInput").setSelectionRange(1, 3, "backward")');
  await press(closeA);
  await key('Escape', 'Escape', 27);
  assert.ok(await focused(closeA));
  await press(closeA);
  await press('#discardConfirm');
  assert.ok(await focused('#sourceInput'), 'closed a dirty background tab');
  assert.deepEqual(await evaluate('((e) => [e.value,e.selectionStart,e.selectionEnd,e.selectionDirection])(document.activeElement)'),
    ['乙改动', 1, 3, 'backward']);
  await press('#draftTabs .current button:last-child');
  await press('#discardConfirm');
  assert.ok(await focused('#startEdit'), 'closed active draft');
  report.steps.push('Space closed clean and edited tabs. Escape restored the trigger, Keep editing returned to text and discarding another draft kept the selection.');
  await click('#files [data-index="0"]');
  await click('#startEdit');
  await click('#files [data-index="1"]');
  await click('#startEdit');
  await press(closeA);
  assert.ok(await focused('#sourceInput'), 'closed a clean background tab');
  await press('#draftTabs .current button:last-child');
  assert.ok(await focused('#startEdit'), 'closed last tab');
  assert.deepEqual(await evaluate('window.sample.editor.snapshot().drafts'), []);
  report.steps.push('Closing a clean background tab left focus in the active draft. Closing the last tab returned to Edit.');
}

export async function exerciseFind({ call, evaluate, key, value, click, insert, ready }, report, output) {
  await call('Emulation.setDeviceMetricsOverride', { width: 860, height: 520, deviceScaleFactor: 1, mobile: false });
  const selected = () => evaluate('((e) => [e.selectionStart,e.selectionEnd,e.selectionDirection])(document.getElementById("sourceInput"))');
  const count = () => evaluate('document.getElementById("matches").textContent');
  const choose = async (id, query) => {
    await click('#files [data-index="' + id + '"]');
    await click('#findButton');
    await insert('#query', query);
  };
  const next = () => key('Enter', 'Enter', 13);
  const close = () => key('Escape', 'Escape', 27);
  const compose = type => evaluate('document.getElementById("query").dispatchEvent(new CompositionEvent(' + JSON.stringify(type) + ',{bubbles:true}))');
  const dispatch = (name, flags) => evaluate('document.getElementById("query").dispatchEvent(new KeyboardEvent("keydown",' +
    JSON.stringify({ key: name, bubbles: true, cancelable: true, ...flags }) + '))');
  for (const [id, line] of [[2, 4041], [3, 1]]) {
    await choose(id, '灯塔');
    assert.equal(await count(), '1/2');
    if (id === 2) {
      for (const flags of [{ isComposing: true }, { keyCode: 229 }, {}]) {
        if (!Object.keys(flags).length) await compose('compositionstart');
        for (const name of ['Enter', 'Escape']) assert.equal(await dispatch(name, flags), true, name + ' ' + JSON.stringify(flags));
        assert.equal(await count(), '1/2');
        assert.ok(await evaluate('!document.getElementById("finder").hidden'));
        if (!Object.keys(flags).length) await compose('compositionend');
      }
      report.steps.push('Composing Enter and Escape stayed in the Find box for explicit composition, isComposing and key code 229.');
    }
    await next();
    assert.equal(await count(), '2/2');
    assert.equal(await evaluate('window.sample.reader.selection().line'), line);
    const target = await evaluate('window.sample.reader.selection().content');
    const display = target.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
    const at = display.lastIndexOf('灯塔');
    await close();
    await click('#startEdit');
    await ready('#sourceInput');
    assert.deepEqual((await selected()).slice(0, 2), [at, at + 2]);
    if (id === 2) {
      const { data } = await call('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(output, 'long-line.png'), Buffer.from(data, 'base64'));
    }
    await call('Input.insertText', { text: '新词' });
    assert.equal(await value('#sourceInput'), display.slice(0, at) + '新词' + display.slice(at + 2));
    await key('z', 'KeyZ', 90, 2);
    assert.equal(await value('#sourceInput'), display);
    assert.deepEqual(await evaluate('window.sample.editor.snapshot().drafts'), []);
    await click('#findButton');
    await next();
    assert.equal(await count(), '2/2');
    if (id === 2) await insert('#query', '不存在');
    else {
      await evaluate('document.getElementById("query").select()');
      await key('Delete', 'Delete', 46);
    }
    assert.equal(await count(), '0/0');
    await close();
    assert.deepEqual((await selected()).slice(0, 2), [at + 2, at + 2], 'a failed search still selected the prior match');
    await call('Input.insertText', { text: '之后' });
    assert.equal(await value('#sourceInput'), display.slice(0, at + 2) + '之后' + display.slice(at + 2));
    await key('z', 'KeyZ', 90, 2);
    await evaluate('document.getElementById("sourceInput").setSelectionRange(' + at + ',' + (at + 2) + ',"backward")');
    await click('#findButton');
    assert.equal(await count(), '0/0');
    await close();
    assert.deepEqual(await selected(), [at, at + 2, 'backward'], 'an author selection was lost');
    await click('#stopEdit');
    assert.deepEqual(await evaluate('window.sample.editor.snapshot().drafts'), []);
    report.steps.push('Line ' + line + ' passed the second match to Edit. A miss retired the Find selection, preserved manual selection and kept Undo exact.');
  }
  await call('Emulation.clearDeviceMetricsOverride');
}
