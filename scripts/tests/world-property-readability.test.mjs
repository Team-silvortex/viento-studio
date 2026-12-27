import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { native, propertyFixture } from './helpers/leselang-property-fixture.mjs';
import { LESELANG_PROFILE } from '../../engine/leselang-control.mjs';
import { createPropertyDraftPort } from '../../engine/leselang-property-port.mjs';
import { canSetObjectProperty, canRelateObject } from '../../engine/world-command-contract.mjs';
import { queryWorldProjection } from '../../engine/world-query.mjs';

const title = '纸船邮局';
// Preparing the form reads the runtime description. Only submitting a
// program needs a worker, exercised separately by the native tests.
function inspectionOnly(available) {
  return {
    describe: async () => ({ id: 'form-test', profile: LESELANG_PROFILE, available }),
    createHost() { assert.fail('An empty reply must never start a VM'); },
  };
}

async function open(t, value = title, ports = {}) {
  const content = '# 纸船邮局\n\n场景名称：' + value + '\n灯塔：白色\n';
  const calls = [], context = { editable: true, available: true, sourceToken: 'local' };
  // Register this read-back before the fixture's cleanup hook.
  let file;
  t.after(async () => {
    if (!file) return;
    assert.equal(await file.read(), content);
    assert.ok(calls.every(step => ['inspect', 'check', 'preview'].includes(step)));
  });
  file = await propertyFixture(t, { ports });
  await fs.writeFile(file.file, content);
  const view = await file.query({ command: 'world.inspect' });
  const port = createPropertyDraftPort({ enabled: () => true, getContext: () => context,
    request({ action, ...command }, options) {
      assert.equal(action, 'run');
      calls.push(command.step);
      return file.service.run(command, options);
    } });
  // Only plain data crosses the synthetic dialog's separate JS realm.
  const propertyDraft = { ...port, create(options) {
    return port.create({ ...options, target: structuredClone(options.target),
      manual: async (...args) => structuredClone(await options.manual(...args)) });
  } };
  const h = await dialogHarness('app-world-browser', {
    canSetObjectProperty, canRelateObject, queryWorldProjection,
    fetchJsonApiRequest: async () => ({ payload: view }),
    requestWorldCommand(command) {
      calls.push(command.mode);
      assert.equal(command.mode, 'preview');
      return file.execute(structuredClone(command));
    },
  });
  const get = h.element;
  const browser = h.runtime.setupWorldBrowser({ propertyDraft, getContext: () => context });
  browser.setAvailable(true, ['property.set']);
  get('worldBrowserBtn').click(); await flushDialogs();
  const edit = () => get('worldInspector').querySelector('[aria-label="修改属性：场景名称"]');
  edit().click();
  const s = name => get('worldSuggestion' + name);
  const field = name => get('worldProperty' + name);
  const type = (element, text) => { element.focus(); element.value = text; element.dispatch('input'); };
  const wait = async check => {
    for (let i = 0; i < 400; ++i) {
      if (check()) return;
      await delay(10);
    }
    assert.fail('Timed out. ' + [s('Status')?.textContent, field('Message')?.textContent].filter(Boolean).join(' '));
  };
  function expand() { s('').open = true; s('').dispatch('toggle'); }
  async function offer(next) {
    expand();
    type(s('Goal'), '换一个夜景标题');
    s('Start').click();
    await wait(() => !s('Reply').hidden);
    type(s('Source'), 'fn main() = studio.draft.replace(value: ' + JSON.stringify(next) + ')');
    s('Check').click();
    await wait(() => !s('Result').hidden || !s('Start').disabled);
    assert.equal(s('Result').hidden, false, s('Status').textContent);
  }
  return { field, s, calls, edit, type, wait, expand, offer, runtime: h.runtime, active: () => h.document.activeElement };
}

test('saved, edited and reset states name the current draft without replacing an empty input', async t => {
  const { field, type, calls } = await open(t);
  assert.match(field('State').textContent, /已保存/);
  type(field('Value'), '');
  assert.match(field('State').textContent, /未保存/);
  assert.match(field('Message').textContent, /预览/);
  assert.match(field('Blank').textContent, /空字符串/);
  assert.equal(field('Value').value, '');
  type(field('Value'), '  \t\n　');
  assert.equal(field('Value').value, '  \t\n　');
  assert.match(field('Blank').textContent, /空格.*2.*制表.*1.*换行.*1/);
  type(field('Value'), '夜航');
  assert.equal(field('Blank').hidden, true);
  field('Reset').click();
  assert.match(field('State').textContent, /已保存/);
  assert.equal(field('Value').value, title);
  assert.deepEqual(calls, []);
});

test('empty goal and reply explain why the next button is disabled without requesting help', async t => {
  const { s, expand, type, calls, wait } = await open(t, title, { runtime: inspectionOnly(true) });
  expand();
  assert.equal(s('GoalHint').hidden, false);
  assert.equal(s('Start').disabled, true);
  type(s('Goal'), '\n \t');
  assert.match(s('GoalHint').textContent, /目标/);
  assert.equal(s('Goal').getAttribute('aria-invalid'), 'false');
  const scrolls = [];
  s('GoalHint').scrollIntoView = options => scrolls.push(options.block);
  const excess = '云'.repeat(1000);
  type(s('Goal'), excess);
  assert.equal(s('Goal').getAttribute('aria-invalid'), 'true');
  assert.match(s('GoalHint').textContent, /UTF-8/);
  assert.equal(s('Goal').value, excess);
  assert.deepEqual(scrolls, ['nearest']);
  assert.deepEqual(calls, []);
  type(s('Goal'), '把场景改成夜景');
  assert.equal(s('GoalHint').hidden, true);
  s('Start').click();
  await wait(() => !s('Reply').hidden);
  type(s('Source'), '　');
  assert.equal(s('Check').disabled, true);
  assert.match(s('SourceHint').textContent, /回复/);
  assert.deepEqual(calls, ['inspect']);
  s('Stop').click();
});

test('missing local runtime explains the next step and leaves manual editing available', async t => {
  const { s, field, expand, type, calls, wait } = await open(t, title, { runtime: inspectionOnly(false) });
  expand();
  type(s('Goal'), '把场景改成夜景');
  s('Start').click();
  await wait(() => !s('Start').disabled);
  assert.match(s('Status').textContent, /需要本地 Lese 运行环境/);
  assert.equal(s('Reply').hidden, true);
  assert.equal(s('Request').hidden, true);
  assert.equal(s('Goal').value, '把场景改成夜景');
  assert.equal(field('Value').value, title);
  type(field('Value'), '手动改写');
  assert.match(field('State').textContent, /未保存/);
  assert.equal(field('Preview').disabled, false);
  assert.deepEqual(calls, ['inspect']);
});

test('cancelling returns focus to the exact button on the freshly rendered table', async t => {
  const { field, edit, active } = await open(t);
  const previous = edit();
  field('Cancel').click();
  assert.notEqual(previous, edit());
  assert.ok(active() === edit());
});

test('a no-change reply leaves keyboard focus on an available next action', native, async t => {
  const { s, calls, active, offer } = await open(t);
  await offer(title);
  assert.equal(s('Take').disabled, true);
  assert.ok(active() === s('Stop'));
  assert.match(s('Status').textContent, /相同.*取消/);
  assert.deepEqual(calls, ['inspect', 'check']);
  s('Stop').click();
  assert.ok(active() === s('Goal'));
});

test('long comparison panes can be reached and keep full text outside the button description', native, async t => {
  const long = '晚风吹过纸船。'.repeat(60);
  const h = await open(t, long + '晴');
  await h.offer(long + '雨');
  const { field, s, active, wait, type } = h;
  const a = s('Before'), b = s('After');
  assert.equal(a.textContent, long + '晴');
  assert.equal(b.textContent, long + '雨');
  assert.equal(field('Value').value, a.textContent);
  assert.equal(a.tabIndex, 0);
  assert.equal(b.tabIndex, 0);
  assert.match(a.getAttribute('aria-label'), /保存/);
  assert.match(b.getAttribute('aria-label'), /建议/);
  assert.equal(s('Take').getAttribute('aria-details'), s('Values').id);
  assert.equal(s('Take').getAttribute('aria-describedby'), s('Status').id);
  assert.ok(active() === s('Take'));
  s('Take').click();
  await wait(() => field('Value').value === long + '雨');
  assert.ok(active() === field('Value'));
  assert.match(field('State').textContent, /未保存/);
  field('Preview').click();
  await wait(() => !field('Apply').disabled);
  assert.equal(field('Apply').getAttribute('aria-details'), 'worldPropertyDiff');
  assert.doesNotMatch(field('Apply').getAttribute('aria-describedby'), /worldPropertyDiff/);
  assert.ok(active() === field('Apply'));
  const panes = field('Diff').querySelectorAll('pre');
  assert.equal(panes.length, 2);
  assert.match(panes[0].getAttribute('aria-label'), /已保存/);
  assert.match(panes[1].getAttribute('aria-label'), /未保存/);
  for (const pane of panes) {
    assert.equal(pane.tabIndex, 0);
    assert.ok(pane.getAttribute('aria-label'));
  }
  type(field('Value'), '作者手改');
  assert.equal(field('Diff').hidden, true);
  assert.equal(field('Apply').getAttribute('aria-details'), null);
  assert.equal(field('Apply').disabled, true);
  assert.match(field('Message').textContent, /预览/);
  assert.deepEqual(h.calls, ['inspect', 'check', 'inspect', 'preview']);
});

test('whitespace notes describe each side separately and never enter the copied text', async t => {
  const { s, runtime, calls } = await open(t);
  const before = s('Before'), after = s('After');
  runtime.showPropertyChange(before, after, ' \t\r\n', '\u3000 ');
  assert.equal(before.textContent, ' \t\r\n');
  assert.equal(after.textContent, '\u3000 ');
  assert.match(s('BeforeHint').textContent, /空格 1.*制表符 1.*换行 1/);
  assert.match(s('AfterHint').textContent, /空格 1.*其他空白 1/);
  runtime.showPropertyChange(before, after, '', '纸船🌊');
  assert.equal(s('BeforeHint').hidden, true);
  assert.equal(s('AfterHint').textContent, '');
  assert.match(before.textContent, /空字符串/);
  assert.equal(after.textContent, '纸船🌊');
  assert.deepEqual(calls, []);
});

test('focus and viewport changes recalculate the mark offset only inside the live pane', async t => {
  const { s, runtime, field, calls } = await open(t);
  const before = s('Before'), after = s('After');
  runtime.showPropertyChange(before, after, '邮局🌙', '邮局🌊');
  const mark = after.querySelector('mark');
  assert.equal(mark.textContent, '🌊');
  // Synthetic box geometry models a wrapped prefix. No layout engine in this harness.
  let y = 420, covered = false;
  const scrolls = [];
  Object.assign(after, { clientHeight: 120, scrollHeight: 1000, scrollTop: 0,
    getBoundingClientRect: () => ({ left: 12, top: 60, width: 180, height: 120 }) });
  runtime.document.elementFromPoint = (x, y) => {
    assert.deepEqual([x, y], [102, 120]);
    return covered ? runtime.document.body : mark;
  };
  mark.getBoundingClientRect = () => ({ top: 60 + y - after.scrollTop, height: 20 });
  after.scrollIntoView = options => scrolls.push([options.block, options.inline]);
  after.focus();
  after.dispatch('focus');
  assert.equal(after.scrollTop, 380);
  after.scrollTop = 350;
  after.dispatch('focus');
  assert.equal(after.scrollTop, 350, 'Respect the author’s scroll when the mark is visible');
  y = 780;
  runtime.window.dispatch('resize');
  assert.equal(after.scrollTop, 740);
  assert.deepEqual(scrolls, [], 'Visible keyboard focus leaves outer scrolling alone');
  covered = true;
  runtime.window.dispatch('resize');
  assert.deepEqual(scrolls, [['nearest', 'nearest']], 'A clipped keyboard target follows the new scroll container');
  assert.equal(after.scrollTop, 740);
  field('Cancel').click();
  y = 120;
  runtime.window.dispatch('resize');
  assert.equal(after.scrollTop, 740, 'A closed editor stops following the viewport');
  assert.deepEqual(calls, []);
});
