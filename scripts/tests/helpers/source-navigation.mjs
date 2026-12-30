import assert from 'node:assert/strict';
import { displaySource } from '../../../engine/source-text.mjs';
import { WORKSPACE_LIMITS } from '../../../engine/source-contract.mjs';
import { wait } from './source-browser.mjs';

export async function checkFindHandoff(f, { reload, click, ready, text, evaluate, call }) {
  const raw = '\ufeff🌿 Cue CUE cue\r\n  second cue # 🎬\n  end';
  const insert = text => call('Input.insertText', { text });
  const key = async (key, code, modifiers = 0) => {
    for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key, code, modifiers });
  };
  const selected = () => evaluate('((a) => [a.selectionStart, a.value.slice(a.selectionStart, a.selectionEnd)])(document.querySelector("#sourceInput"))');
  await reload('#startEdit');
  await f.write('cues.txt', raw);
  const script = '\ufeff' + Array.from({ length: 4100 }, (_, i) => 'Scene ' + (i + 1) + ' notes').join('\r\n');
  await f.write('long.txt', script);
  await click('#refresh');
  await click('#files [title="cues.txt"]');
  await ready('#startEdit');
  await click('#code [data-line="3"]');
  await key('f', 'KeyF', 2);
  await insert('missing');
  assert.equal(await text('#matches'), '0/0');
  await key('Escape', 'Escape');
  await click('#toggleLese');
  await click('#proposeLine');
  assert.equal(await text('#lineLocation'), 'cues.txt:3');
  assert.equal(await evaluate('document.querySelector("#lineContent").value'), '  end');
  await click('#lineProposal [value=back]');
  await click('#toggleLese');

  await click('#findButton');
  for (const char of 'cue') await insert(char);
  assert.equal(await text('#matches'), '1/4');
  await key('Enter', 'Enter');
  assert.equal(await text('#matches'), '2/4');
  assert.equal(await evaluate('document.activeElement.id'), 'query');
  assert.equal(await evaluate('document.getElementById("query").value'), 'cue');
  await key('Escape', 'Escape');
  assert.equal(await evaluate('window.getSelection().toString()'), 'CUE');
  await click('#startEdit');
  assert.deepEqual(await selected(), [7, 'CUE']);
  await click('#findButton');
  await click('#next');
  assert.equal(await text('#matches'), '2/4');
  assert.deepEqual(await selected(), [7, 'CUE']);
  await click('#hideFind');
  await click('#stopEdit');

  await click('#showSearch');
  await insert('cue');
  await click('#searchSubmit');
  await ready('#nextHit');
  assert.equal(await evaluate('document.querySelectorAll("#searchHits .hit-row").length'), 4);
  await key('F4', 'F4');
  await ready('#sourceInput');
  await key('F4', 'F4');
  assert.deepEqual(await selected(), [7, 'CUE']);
  await click('#allHits');
  await click('#searchHits .hit-row + .hit-row input');
  await evaluate('document.querySelector("#replacement").focus()');
  await insert('Story');
  await click('#leseSelection');
  await ready('#undoReplace');
  assert.equal(await evaluate('document.querySelector("#sourceInput").value'), displaySource(raw).replace('CUE', 'Story'));
  await click('#reviewEdit');
  await ready('#confirmSave');
  assert.equal(await text('#sourceAfter'), '🌿 Cue Story cue');
  assert.match(await text('#editSummary'), /BOM.*CRLF.*LF/);
  await click('#editReview [value=back]');
  await click('#undoReplace');
  assert.deepEqual(await selected(), [7, 'CUE']);
  assert.equal(await evaluate('document.querySelector("#sourceInput").value'), displaySource(raw));
  assert.equal(await f.read('cues.txt'), raw);

  // Large files have no per-line elements. Hit the text itself on both
  // sides of the focused line, using the browser's actual layout.
  await click('#showFiles');
  await click('#files [title="long.txt"]');
  await ready('#findButton');
  async function clickScene(line) {
    const { x, y } = await evaluate('(' + (line => {
      const nodes = document.createTreeWalker(document.querySelector('#code'), NodeFilter.SHOW_TEXT);
      for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
        const start = node.data.indexOf('Scene ' + line + ' notes');
        if (start < 0) continue;
        const range = document.createRange();
        range.setStart(node, start + 1);
        range.setEnd(node, start + 2);
        const { left, top, width, height } = range.getBoundingClientRect();
        return { x: left + width / 2, y: top + height / 2 };
      }
    }).toString() + ')(' + line + ')');
    for (const type of ['mousePressed', 'mouseReleased']) {
      await call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    }
    assert.equal(await text('#code .focus'), 'Scene ' + line + ' notes');
  }
  await clickScene(4);
  await click('#toggleLese');
  await click('#proposeLine');
  assert.equal(await text('#lineLocation'), 'long.txt:4');
  await click('#lineProposal [value=back]');
  await click('#toggleLese');
  await clickScene(6);
  await click('#findButton');
  await insert('Scene 4100');
  assert.equal(await text('#code .focus'), 'Scene 4100 notes');
  assert.equal(await text('#code'), displaySource(script));
  await click('#hideFind');
  await clickScene(4098);
  await click('#startEdit');
  assert.equal((await selected())[1], 'Scene 4098 notes');
  assert.equal(await f.read('long.txt'), script);
}

export async function checkProposalHandoff(f, { reload, click, ready, text, evaluate, call }) {
  const limit = WORKSPACE_LIMITS.files;
  const name = i => 'scenes/' + i + '.txt';
  const file = i => '#files [title="' + name(i) + '"]';
  const tab = i => '#draftTabs [data-path="' + name(i) + '"]';
  const value = () => evaluate('document.querySelector("#sourceInput").value');
  const propose = async text => {
    await click('#proposeLine');
    await call('Input.insertText', { text });
    await click('#confirmLine');
  };
  await reload('#startEdit');
  for (let i = 0; i <= limit; i++) await f.write(name(i), 'Scene ' + i);
  await click('#refresh');
  for (let i = 0; i < limit; i++) {
    await click(file(i));
    await click('#startEdit');
    if (!i) await call('Input.insertText', { text: 'Author draft' });
  }
  await click('#showSearch');
  await call('Input.insertText', { text: String(limit) });
  await evaluate('document.querySelector("#searchPath").focus()');
  await call('Input.insertText', { text: 'scenes/' });
  await click('#searchSubmit');
  await click('#nextHit');
  await ready('#startEdit');
  assert.equal(await text('#path'), name(limit));
  assert.equal(await evaluate('window.getSelection().toString()'), String(limit));
  assert.match(await text('#editMessage'), /32/);
  await click('#showFiles');
  await click('#toggleLese');
  await click('#sourceInfo');
  await ready('#sourceInfo');
  assert.equal(JSON.parse(await text('#taskResult')).path, name(limit));

  // Hold the first real, fully received VM response past navigation.
  // Replaying its bytes still requires a current proposal and selection.
  await evaluate('(' + (() => {
    const send = window.fetch;
    const probe = window.proposalProbe = { calls: 0 };
    window.fetch = async (url, init) => {
      if (!url.endsWith('/leselang/run') || ++probe.calls !== 1) return send(url, init);
      const reply = await send(url, init);
      const body = await reply.text();
      probe.status = JSON.parse(body).status;
      await new Promise(resolve => { probe.release = resolve; });
      probe.aborted = init.signal.aborted;
      return new Response(body, { status: reply.status });
    };
  }).toString() + ')()');
  await click('#proposeLine');
  assert.match(await text('#taskResult'), /32/);
  assert.equal(await evaluate('document.querySelector("#lineProposal").open'), false);
  assert.equal(await evaluate('window.proposalProbe.calls'), 0);
  await click(tab(1) + ' + button');
  assert.equal(await text('#taskResult'), '');
  assert.equal(await text('#editMessage'), '');
  await click('#startEdit');
  assert.equal(await evaluate('window.getSelection().toString()'), String(limit));
  await click('#stopEdit');

  await propose('Late proposal');
  await wait(() => evaluate('!!window.proposalProbe.release'), 'held line proposal');
  assert.equal(await evaluate('window.proposalProbe.status'), 'verified');
  await click(tab(0));
  await evaluate('window.proposalProbe.release(); new Promise(resolve => requestAnimationFrame(() => resolve(true)))');
  assert.ok(await evaluate('window.proposalProbe.aborted'));
  assert.equal(await value(), 'Author draft');
  assert.equal(await text('#taskResult'), '');
  assert.equal(await evaluate('document.querySelectorAll("#draftTabs .dirty").length'), 1);

  await click(file(limit));
  await propose('New proposal');
  await ready('#sourceInput');
  assert.equal(await value(), 'New proposal');
  assert.match(await text('#taskResult'), /草稿|Draft|下書き/);
  assert.equal(await evaluate('window.proposalProbe.calls'), 2);
  assert.equal(await evaluate('document.querySelectorAll("#draftTabs .dirty").length'), 2);
  await click(tab(0));
  assert.equal(await text('#taskResult'), '');
  assert.equal(await value(), 'Author draft');
  assert.equal(await f.read(name(0)), 'Scene 0');
  assert.equal(await f.read(name(limit)), 'Scene ' + limit);
  await click('#refresh');
  await click('#discardConfirm');
  await ready('#startEdit');
}
