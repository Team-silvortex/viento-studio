import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { wait } from './world-build-browser.mjs';

// Substitute only the embedding application's startup call for one reload.
// All editor, VM, command and source reads use the same runtime as normal.
export async function exerciseDriver({ browser, base, open, show, text, status, shot, report }) {
  const { navigate, click, ready, call, insert, evaluate, value, paused } = browser;
  const script = await fs.readFile(new URL('../fixtures/leselang-driver.js', import.meta.url), 'base64');
  await click('#worldClose');
  paused.length = 0;
  await call('Fetch.enable', { patterns: [{ urlPattern: base + '/web/app.js', requestStage: 'Request' }] });
  await Promise.all([navigate(base, true), (async () => {
    await wait(() => paused.length === 1, 'fixture startup');
    await call('Fetch.fulfillRequest', { requestId: paused[0].requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: 'text/javascript' }, { name: 'Cache-Control', value: 'no-store' }],
      body: script });
    await call('Fetch.disable');
  })()]);
  await open();
  await show();
  assert.equal(await value('#worldPropertyValue'), '134');
  assert.match(await text('#worldSuggestionStart'), /请求字段建议/);
  assert.equal(await text('#worldSuggestionModel'), '发送至 Studio · Offline fixture');
  const usage = () => text('#worldSuggestionUsage');
  assert.ok(await evaluate(`document.querySelector('#worldSuggestionModel').getBoundingClientRect().bottom
    < document.querySelector('label[for="worldSuggestionGoal"]').getBoundingClientRect().top`));
  const bridge = "(await import('/web/app.js'))";
  const trace = () => evaluate(bridge + '.trace');
  const count = step => report.posts.filter(row => row[1] === 'property-draft' && row[2] === step).length;
  const checks = count('check'), probes = count('inspect');
  const checked = name => evaluate('document.querySelector("#worldSuggestion' + name + '").checked');
  const grants = async () => {
    for (const name of ['Observe', 'Repair']) {
      assert.equal(await checked(name), false);
      await click('#worldSuggestion' + name);
    }
    assert.match(await text('#worldSuggestionBudget'), /3/);
  };
  const start = async goal => {
    await insert('#worldSuggestionGoal', goal);
    await click('#worldSuggestionStart');
  };
  for (const action of ['cancel', 'edit']) {
    await grants();
    await start('Wait');
    await wait(async () => (await status()).includes('接收回复'), 'held driver request');
    if (action === 'cancel') await click('#worldSuggestionStop');
    else await insert('#worldPropertyValue', '137');
    assert.equal((await trace()).at(-1).aborted, true);
    if (action === 'cancel') assert.match(await usage(), /1 轮，尚无用量回执/);
    await evaluate(bridge + '.releaseReply()');
    assert.equal(await value('#worldPropertyValue'), action === 'cancel' ? '134' : '137');
    if (action === 'edit') await insert('#worldPropertyValue', '134');
    await ready('#worldSuggestionStart');
    assert.equal(await evaluate("document.querySelector('#worldSuggestionTake').checkVisibility()"), false);
    assert.equal(count('check'), checks);
  }
  report.steps.push('The injected adapter ignored abort. Cancel and author input both invalidated its reply before VM verification.');

  await grants();
  await start('Incomplete');
  await ready('#worldSuggestionStart');
  assert.match(await status(), /未收到模型回复|未能验证/);
  assert.equal(count('check'), checks);
  assert.equal((await trace()).length, 3);
  await grants();
  const resize = (width, height) => call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  if (!report.pinned) await resize(390, 850);
  await start('Truncated');
  await ready('#worldSuggestionStart');
  assert.match(await status(), /回复不完整/);
  assert.match(await usage(), /1 轮，1 轮.*输入 92、输出 16/);
  assert.equal(count('check'), checks);
  assert.equal(await value('#worldPropertyValue'), '134');
  for (const name of ['Status', 'Usage']) {
    assert.ok(await evaluate(`((e) => {
      const r = e.getBoundingClientRect();
      return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === e;
    })(document.querySelector('#worldSuggestion${name}'))`), name + ' in view');
  }
  assert.ok(await evaluate(`['Model', 'Budget', 'Receipt'].every(name => {
    const e = document.querySelector('#worldSuggestion' + name);
    return e.scrollWidth <= e.clientWidth + 1;
  })`));
  await shot('driver-incomplete');
  if (!report.pinned) await resize(1440, 1050);
  report.steps.push('A truncated response displayed its usage and left the saved value and draft untouched.');
  await grants();
  await start('Add 25');
  if (!report.pinned) {
    await ready('#worldSuggestionStart');
    assert.match(await status(), /未能验证/);
    assert.equal(count('check'), checks + 2);
    assert.equal((await trace()).length, 6);
    assert.equal(await value('#worldPropertyValue'), '134');
    assert.equal(await checked('Observe'), false);
    assert.equal(await checked('Repair'), false);
    await start('Set 159');
  }
  await ready('#worldSuggestionTake');
  assert.equal(count('check'), checks + 3);
  assert.equal(count('inspect'), probes + 7);
  const log = await trace();
  assert.equal(log.length, 7);
  assert.match(await usage(), report.pinned ? /3 轮，3 轮.*输入 51、输出 36/ : /1 轮，1 轮.*输入 17、输出 12/);
  const cards = log.slice(-3).map(row => row.card);
  for (const { card } of log) {
    assert.deepEqual(Object.keys(card).sort(), ['maxOutputBytes', 'messages', 'output']);
    assert.doesNotMatch(JSON.stringify(card), /traveler|sha256:|生命|旅人|field-1|world:|sourcePath|Offline fixture/);
  }
  assert.doesNotMatch(JSON.stringify(cards[0]), /134/);
  assert.deepEqual(JSON.parse(cards[1].messages.at(-1).content), { savedField: { kind: 'number', value: '134' } });
  assert.doesNotMatch(JSON.stringify(cards[2]), /134|savedField|studio\.draft\.observe/);
  if (report.pinned) {
    assert.equal(JSON.parse(cards[2].messages.at(-1).content).compileError.code, 'argument_type_mismatch');
    assert.match(await value('#worldSuggestionCard'), /argument_type_mismatch/);
  } else assert.deepEqual(JSON.parse(cards[2].messages.at(-1).content), { goal: 'Set 159' });
  assert.equal(await text('#worldSuggestionBefore'), '134');
  assert.equal(await text('#worldSuggestionAfter'), '159');
  assert.equal(await value('#worldPropertyValue'), '134');
  await shot('driver-review');
  await click('#worldSuggestionTake');
  await ready('#worldPropertyPreview');
  assert.equal(count('inspect'), probes + 8);
  assert.equal(await value('#worldPropertyValue'), '159');
  assert.equal(await evaluate("document.querySelector('#worldPropertyApply').disabled"), true);
  assert.equal(report.posts.filter(row => row[1] === 'property.set' && row[2] === 'apply').length, 1);
  report.driver = { mode: 'offline-stream-fixture', requests: log.length, cancelled: log.filter(r => r.aborted).length,
    observations: 1, corrections: Number(report.pinned), verifies: count('check') - checks, saved: false };
  report.steps.push(report.pinned
    ? 'An incomplete stream stopped immediately. A new goal read 134 once, corrected one compiler error and handed off 159 to the draft only.'
    : 'An unversioned worker did not authorize automatic repair. Only a separate author request handed off 159 to the draft.');
}
