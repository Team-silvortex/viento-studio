// A real browser and local Lese worker on an isolated author project.
// Every field change goes through the visible World inspector.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { previewEnvironment, serve } from './helpers.mjs';
import { launchEditorBrowser } from './helpers/editor-browser.mjs';
import { browserSourceHashes } from './helpers/browser-module-inputs.mjs';
import { wait } from './helpers/world-build-browser.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { propertyFixture } from './helpers/leselang-property-fixture.mjs';
import { getLeselangTool, leselangCacheRoot, leselangInstallRoot, LESELANG_SOURCE_REVISION, LESELANG_WORKER_NAME } from '../lib/leselang-tool.mjs';
import { runCommand } from '../lib/process.mjs';

const digest = data => createHash('sha256').update(data).digest('hex');
const hashes = () => browserSourceHashes('control', [
  'scripts/tests/world-property-author-smoke.mjs', 'scripts/tests/helpers/editor-browser.mjs',
  'scripts/tests/helpers/leselang-property-fixture.mjs', 'scripts/tests/fixtures/predecessor/v3.json',
  'scripts/tests/helpers/world-build-browser.mjs', 'scripts/tests/helpers/world-behavior-create-fixture.mjs',
  'web/modules/leselang-suggestion-feedback.js', 'engine/leselang-assistant-input.mjs',
  'web/app.js', 'web/modules/app-world-browser.js', 'web/modules/world-property-editor.js',
  'web/modules/world-property-comparison.js', 'web/modules/world-property-suggestion.js', 'web/modules/app-studio-assembly.js',
  'engine/leselang-property-harness.mjs', 'engine/leselang-property-port.mjs', 'engine/leselang-harness.mjs',
  'engine/leselang-model-port.mjs', 'scripts/lib/leselang-draft-vm.mjs', 'scripts/lib/leselang-runtime.mjs', 'scripts/lib/leselang-tool.mjs',
  'web/world-browser.css', 'web/i18n/en.js', 'web/i18n/ja.js', 'engine/world-property-session.mjs',
  'engine/world-property-review.mjs', 'engine/world-command-contract.mjs', 'engine/world-commands.mjs', 'scripts/adapters/node-world-commands.mjs',
], digest);
const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const tool = await getLeselangTool();
assert.ok(tool.available, 'Prepare the local Lese worker first.');
const pinned = tool.sourceRevision === LESELANG_SOURCE_REVISION;
const output = path.resolve(process.env.VIENTO_FIELD_REVIEW_OUTPUT || '/tmp/viento-field-review-' + Date.now());
assert.ok(output.startsWith('/tmp/') && (await fs.realpath(path.dirname(output))) === path.dirname(output));
await fs.mkdir(output, { mode: 0o700 });
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-field-browser-'));
const after = [], fixture = { after: fn => after.push(fn) };
fixture.after(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 8 }));
const report = { status: 'running', pinned, steps: [], posts: [], errors: [], labels: {}, screens: {},
  startedAt: new Date().toISOString(), worker: digest(await fs.readFile(tool.executable)) };
let browser;
async function shot(name) {
  const { data } = await browser.call('Page.captureScreenshot', { format: 'png' });
  const bytes = Buffer.from(data, 'base64');
  report.screens[name] = digest(bytes);
  await fs.writeFile(path.join(output, name + '.png'), bytes);
}

try {
  report.sources = await hashes();
  const { root, query } = await propertyFixture(fixture);
  const env = { ...previewEnvironment({ appRoot, root, temporary }), XDG_DATA_HOME: path.join(temporary, 'data'),
    VIENTO_LESELANG_WORKER: pinned ? undefined : tool.executable };
  if (pinned) {
    const dest = leselangInstallRoot({ cacheRoot: leselangCacheRoot({ env }) });
    await fs.mkdir(dest, { recursive: true });
    await fs.copyFile(tool.executable, path.join(dest, LESELANG_WORKER_NAME));
    assert.equal(digest(await fs.readFile(path.join(dest, LESELANG_WORKER_NAME))), report.worker);
  }
  const sourcePath = 'documents/places/market.json', file = path.join(root, sourcePath);
  const id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
  const paragraph = '石桥旁，行人停下来，看看水面上的灯影。'.repeat(32);
  const narration = paragraph + '<旁白>月亮🌙升起';
  const initial = '\uFEFF{\r\n  "场景名称": "午后集市",\r\n  "导览说明": "",\r\n  "显示路牌": true,\r\n  "旁白": '
    + JSON.stringify(narration) + '\r\n}\r\n';
  const workspace = path.join(root, 'workspace.json');
  const spec = JSON.parse(await fs.readFile(workspace));
  spec.documentTypes.push({ id: 'place', label: '地点', directory: 'places', parserProfile: 'structured', template: 'place.json' });
  await fs.writeFile(workspace, JSON.stringify(spec, null, 2) + '\n');
  await fs.writeFile(path.join(root, 'templates/place.json'), '{}\n');
  await fs.mkdir(path.dirname(file));
  await fs.writeFile(file, initial, { flag: 'wx' });
  await fs.writeFile(path.join(root, 'metadata/documents', id + '.json'), JSON.stringify({
    format: 'viento-document', version: 1, id, sourcePath, documentType: 'place', parserProfile: 'structured',
    relations: [], assetBindings: [],
  }), { flag: 'wx' });
  const read = () => fs.readFile(file, 'utf8');
  const authors = async () => Object.fromEntries(Object.entries(await fingerprint(root)).filter(([k]) => !k.startsWith('.viento/cache/')));
  const before = await authors();
  await runCommand(process.execPath, [path.join(appRoot, 'scripts/ops/rebuild.mjs')], { cwd: appRoot, env });
  const base = await serve(fixture, appRoot, env);
  browser = await launchEditorBrowser({ fixture, profile: path.join(temporary, 'chrome'), report, request({ request }) {
    const url = new URL(request.url);
    if (url.origin !== base || request.method !== 'POST') return;
    const body = JSON.parse(request.postData || '{}');
    report.posts.push([url.pathname, body.scope || body.command || null, body.step || body.mode || null]);
  } });
  const { navigate, ready, click, insert, call, value, evaluate } = browser;
  const element = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const text = selector => evaluate(element(selector) + '.textContent');
  const visible = selector => evaluate('!!' + element(selector) + '?.checkVisibility()');
  const modes = () => report.posts.filter(([url]) => url === '/api/world/commands').map(row => row[2]);
  const checks = () => report.posts.filter(([, scope, step]) => scope === 'property-draft' && step === 'check').length;
  const size = (width, height = width === 390 ? 850 : 1050) =>
    call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  async function open() {
    await click('#worldBrowserBtn');
    await insert('#worldSearch', 'market.json');
    await click('#worldObjects .world-object');
    await ready('#worldInspector button[aria-label="修改属性：场景名称"]');
  }
  async function suggest(label, goal) {
    await click('#worldInspector button[aria-label="修改属性：' + label + '"]');
    await click('#worldSuggestion > summary');
    await insert('#worldSuggestionGoal', goal);
    await click('#worldSuggestionObserve');
    if (label === '场景名称') {
      await click('#worldSuggestionRepair');
      await click('#worldSuggestion > summary');
      await wait(async () => !(await evaluate(element('#worldSuggestionObserve') + '.checked')), 'closed grant expired');
      assert.equal(await evaluate(element('#worldSuggestionRepair') + '.checked'), false);
      await click('#worldSuggestion > summary');
      await click('#worldSuggestionObserve');
    }
    await click('#worldSuggestionStart');
    await ready('#worldSuggestionSource');
  }
  const replace = val => 'fn main() = studio.draft.replace(value: ' + JSON.stringify(val) + ')';
  const wrongType = 'fn main() = bind(note: "集市🏮", body: studio.draft.replace(value: 12))';
  async function correct(rejected, fixed, expected) {
    const count = checks();
    await insert('#worldSuggestionSource', rejected);
    await click('#worldSuggestionCheck');
    await ready('#worldSuggestionStart');
    assert.equal(await value('#worldSuggestionSource'), rejected);
    assert.match(await text('#worldSuggestionStatus'), expected);
    assert.equal(await evaluate("document.activeElement.id"), 'worldSuggestionSource');
    assert.equal(await evaluate(element('#worldSuggestionObserve') + '.checked'), false);
    assert.equal(await visible('#worldSuggestionTake'), false);
    if (pinned && rejected === wrongType) {
      assert.match(await text('#worldSuggestionStatus'), /双引号/);
      const selected = await evaluate('((e) => e.value.slice(e.selectionStart, e.selectionEnd))(' + element('#worldSuggestionSource') + ')');
      assert.equal(selected, '12', 'compiler span after a multibyte prefix');
      await shot('correction');
    }
    await insert('#worldSuggestionSource', fixed);
    await click('#worldSuggestionStart');
    await ready('#worldSuggestionCheck');
    assert.equal(await value('#worldSuggestionSource'), fixed);
    assert.doesNotMatch(await value('#worldSuggestionCard'), /draft\.observe/);
    assert.equal(checks(), count + 1);
  }
  const apply = async () => {
    await click('#worldPropertyApply');
    await ready('#worldPropertyUndo');
    assert.match(await text('#worldCommandStatus'), /属性已保存/);
  };
  await navigate(base);
  await open();
  const toggle = '#worldInspector .world-field-toggle';
  const fieldHeight = () => evaluate(element(toggle) + '.nextElementSibling.clientHeight');
  await ready(toggle);
  const collapsed = await fieldHeight();
  await click(toggle);
  assert.equal(await text(toggle + ' + span'), narration);
  assert.ok(await evaluate(element(toggle) + '.parentElement.clientHeight') > collapsed + 150);
  await click(toggle);
  assert.equal(await fieldHeight(), collapsed);
  assert.ok(collapsed > 0 && collapsed <= 75);
  assert.match(await text('#worldInspector .world-property-empty'), /空字符串/);
  await suggest('场景名称', '将集市的场景名称改为傍晚。');
  await correct(wrongType, replace('暮色集市'), pinned ? /编译失败/ : /未能验证/);
  await click('#worldSuggestionCheck');
  await ready('#worldSuggestionTake');
  assert.equal(await text('#worldSuggestionBefore mark'), '午后');
  assert.equal(await text('#worldSuggestionAfter mark'), '暮色');
  assert.equal(await value('#worldPropertyValue'), '午后集市');
  assert.equal(await read(), initial);
  await shot('suggestion');
  await click('#worldSuggestionTake'); await ready('#worldPropertyPreview');
  assert.equal(await value('#worldPropertyValue'), '暮色集市');
  await click('#worldPropertyReset');
  assert.equal(await value('#worldPropertyValue'), '午后集市');
  assert.equal(await visible('#worldSuggestionTake'), false);
  await click('#worldPropertyReset');
  assert.equal(await value('#worldPropertyValue'), '暮色集市');
  assert.equal(await evaluate(element('#worldPropertyApply') + '.disabled'), true);
  assert.deepEqual(modes(), []);
  assert.deepEqual(await authors(), before);
  report.steps.push('Corrected manual text stayed local until checked again. Draft reset and redo had no World requests.');
  await evaluate(element('#worldPropertyPreview') + '.focus()');
  const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 };
  const press = { ...enter, type: 'keyDown', text: '\r', unmodifiedText: '\r' };
  await call('Input.dispatchKeyEvent', press);
  await ready('#worldPropertyApply');
  assert.equal(await read(), initial);
  assert.match(await text('#worldPropertyDiff'), /market\.json/);
  assert.equal(await evaluate('document.activeElement.id'), 'worldPropertyApply');
  // Preview moves keyboard focus to Apply. A held Enter must not act as
  // the separate author confirmation after that focus change.
  await call('Input.dispatchKeyEvent', { ...press, autoRepeat: true });
  await call('Input.dispatchKeyEvent', { ...enter, type: 'keyUp' });
  assert.equal(await evaluate('document.activeElement.id'), 'worldPropertyApply');
  assert.deepEqual(modes(), ['preview']);
  assert.equal(await read(), initial);
  await call('Input.dispatchKeyEvent', press);
  await ready('#worldPropertyUndo');
  assert.equal(await evaluate('document.activeElement.id'), 'worldPropertyUndo');
  await call('Input.dispatchKeyEvent', { ...press, autoRepeat: true });
  await call('Input.dispatchKeyEvent', { ...enter, type: 'keyUp' });
  assert.equal(await evaluate('document.activeElement.id'), 'worldPropertyUndo');
  assert.deepEqual(modes(), ['preview', 'apply']);
  assert.equal(await read(), initial.replace('午后', '暮色'));
  report.steps.push('Held Enter stopped at preview. A fresh press saved once. Auto-repeat could not start undo.');
  await click('#worldPropertyUndo'); await ready('#worldPropertyApply');
  assert.equal(await evaluate('document.activeElement.id'), 'worldPropertyMessage');
  assert.equal(await text('#worldPropertyApply'), '确认撤销');
  assert.equal(await visible('#worldPropertyStage'), false);
  assert.equal(await read(), initial.replace('午后', '暮色'));
  await shot('undo');
  await click('#worldPropertyCancel');
  await click('#worldPropertyUndo'); await ready('#worldPropertyApply');
  assert.equal(await read(), initial.replace('午后', '暮色'));
  await click('#worldPropertyApply');
  await wait(async () => (await text('#worldCommandStatus')).includes('已撤销'), 'confirmed undo');
  assert.equal(await visible('#worldPropertyUndo'), false);
  assert.equal(await read(), initial);
  assert.deepEqual(await authors(), before);
  report.steps.push('Only explicit undo confirmation restored every original byte including BOM and CRLF.');
  await suggest('导览说明', '补一句河边的景色。');
  await insert('#worldSuggestionSource', replace('河面映着灯火。'));
  await click('#worldSuggestionCheck'); await ready('#worldSuggestionTake');
  assert.match(await text('#worldSuggestionBefore'), /空字符串/);
  await click('#worldSuggestionTake'); await ready('#worldPropertyPreview');
  const edited = '河面映着灯火，一艘小船靠岸。';
  await insert('#worldPropertyValue', edited);
  await click('#worldPropertyPreview'); await ready('#worldPropertyApply');
  assert.equal(await read(), initial);
  // Hold only this response after the host has published the confirmed edit.
  const written = initial.replace('""', JSON.stringify(edited));
  await call('Fetch.enable', { patterns: [{ urlPattern: base + '/api/world/commands', requestStage: 'Response' }] });
  await click('#worldPropertyApply');
  await wait(() => browser.paused.length === 1, 'held description response');
  const [response] = browser.paused;
  assert.equal(response.responseStatusCode, 200);
  assert.equal(await read(), written);
  await call('Fetch.failRequest', { requestId: response.requestId, errorReason: 'Failed' });
  await call('Fetch.disable');
  await ready('#worldPropertyRecheck');
  const later = edited + '远处传来钟声。';
  await insert('#worldPropertyValue', later);
  assert.equal(await visible('#worldPropertyReset'), false);
  assert.equal(await evaluate(element('#worldPropertyApply') + '.disabled'), true);
  await click('#worldPropertyRecheck');
  await ready('#worldPropertyPreview');
  assert.equal(await value('#worldPropertyValue'), later);
  assert.equal(await visible('#worldPropertyUndo'), false);
  assert.equal(modes().filter(mode => mode === 'apply').length, 3);
  await click('#worldPropertyPreview'); await ready('#worldPropertyApply');
  assert.deepEqual(await evaluate('Array.from(document.querySelectorAll("#worldPropertyDiff pre"), e => e.textContent)'),
    [JSON.stringify(edited), JSON.stringify(later)]);
  await click('#worldPropertyReset');
  assert.equal(await value('#worldPropertyValue'), edited);
  await click('#worldPropertyCancel');
  assert.equal(await read(), written);
  report.steps.push('After an edited suggestion was saved, a lost response kept later typing. Recheck allowed a new preview without replay or undo.');
  await suggest('显示路牌', '隐藏路牌。');
  assert.match(await value('#worldSuggestionCard'), /only the strings "true" and "false"/);
  await correct(replace('是'), replace('false'), /true.*false/);
  await click('#worldSuggestionCheck'); await click('#worldSuggestionTake'); await ready('#worldPropertyPreview');
  assert.equal(await value('#worldPropertyValue'), 'false');
  assert.equal(await evaluate(element('#worldPropertyValue') + '.tagName'), 'SELECT');
  await click('#worldPropertyPreview'); await ready('#worldPropertyApply');
  await size(390);
  for (const language of ['en', 'ja', 'zh-CN']) {
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(language) + ')');
    await ready('#worldPropertyApply');
    report.labels[language] = await text('#worldPropertyReset');
    for (const selector of ['#worldBrowserDialog', '#worldPropertyValue', '#worldPropertyDiff', '.world-property-editor .world-actions']) {
      const layout = await evaluate('((e) => [e.clientWidth, e.scrollWidth, e.getBoundingClientRect().right])(' + element(selector) + ')');
      assert.ok(layout[0] > 0 && layout[1] <= layout[0] + 1 && layout[2] <= 390, selector + ' ' + language + JSON.stringify(layout));
    }
    await evaluate(element('#worldPropertyDiff') + '.scrollIntoView({block:"center"})');
    await shot('switch-' + language);
  }
  assert.equal(new Set(Object.values(report.labels)).size, 3);
  assert.equal(await read(), written);
  await apply();
  const confirmed = written.replace('true', 'false');
  assert.equal(await read(), confirmed);
  report.steps.push('Boolean type feedback, selection and review worked at 390 px in three languages.');
  await size(1440);
  // The parsed values remain identical. Only the bytes and source revision change.
  await fs.appendFile(file, '\r\n');
  const result = confirmed + '\r\n';
  assert.equal(await read(), result);
  await click('#worldPropertyUndo');
  await ready('#worldPropertyCancel');
  assert.match(await text('#worldPropertyMessage'), /版本已变化/);
  assert.equal(await evaluate(element('#worldPropertyApply') + '.disabled'), true);
  await click('#worldPropertyCancel');
  assert.equal(await visible('#worldPropertyUndo'), false);
  assert.equal(await read(), result);
  report.steps.push('An external blank line invalidated undo even though all field values were identical.');
  await click('#worldClose');
  await navigate(base, true);
  await open();
  assert.equal(await visible('#worldPropertyUndo'), false);
  const inspected = await query({ command: 'world.inspect' });
  const object = inspected.objects.find(o => o.id === id);
  assert.equal(object.documentRefs[0].sourceRevision, 'sha256:' + digest(result));
  assert.deepEqual(Object.values(object.properties).map(field => field.value), ['午后集市', edited, 'false', narration]);
  assert.ok((await text('#worldInspector')).includes(edited));
  await click('#worldInspector button[aria-label="修改属性：显示路牌"]');
  assert.equal(await value('#worldPropertyValue'), 'false');
  await click('#worldPropertyCancel');
  // Enter through the same edit button and stay on the keyboard up to Apply.
  const narrationButton = '#worldInspector button[aria-label="修改属性：旁白"]';
  const focused = selector => wait(() => evaluate('document.activeElement === ' + element(selector)), 'focus on ' + selector);
  async function tab(selector, backwards = false) {
    await browser.key('Tab', 'Tab', 9, backwards ? 8 : 0);
    await visibleFocus(selector);
  }
  async function visibleFocus(selector) {
    await focused(selector);
    await wait(() => evaluate('((e) => {const r = e.getBoundingClientRect();'
      + 'return e.matches(":focus-visible") && e.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));'
      + '})(document.activeElement)'), 'visible keyboard focus on ' + selector);
  }
  async function activate(selector) {
    await call('Input.dispatchKeyEvent', press);
    await call('Input.dispatchKeyEvent', { ...enter, type: 'keyUp' });
    await focused(selector);
  }
  await evaluate(element(narrationButton) + '.focus()');
  await activate('#worldPropertyValue');
  await tab('#worldPropertyCancel');
  await tab('#worldSuggestion > summary');
  await activate('#worldSuggestion > summary');
  await tab('#worldSuggestionGoal');
  assert.ok(await visible('#worldSuggestionGoalHint'));
  await call('Input.insertText', { text: '把月亮改成星光，保留其他文字。' });
  await tab('#worldSuggestionObserve');
  await tab('#worldSuggestionRepair');
  await tab('#worldSuggestionStart');
  await activate('#worldSuggestionSource');
  assert.ok(await visible('#worldSuggestionSourceHint'));
  await call('Input.insertText', { text: replace(narration.replace('月亮🌙', '星光🌟')) });
  await tab('#worldSuggestionCheck');
  await activate('#worldSuggestionTake');
  async function visibleChange(selector) {
    await wait(() => evaluate('Array.from(document.querySelectorAll(' + JSON.stringify(selector + ' mark') + ')).every(mark => {'
      + 'const pane = mark.parentElement, box = pane.getBoundingClientRect(), change = mark.getBoundingClientRect();'
      + 'return pane.scrollTop > 0 && change.top >= box.top && change.bottom <= box.bottom; })'), 'visible changes in ' + selector);
    const words = await evaluate('Array.from(document.querySelectorAll(' + JSON.stringify(selector + ' mark') + '), e => e.textContent)');
    assert.deepEqual(words, ['月亮🌙', '星光🌟']);
  }
  await visibleChange('#worldSuggestionResult');
  assert.equal(await text('#worldSuggestionBefore'), narration);
  // A 1280 × 960 window at 400% offers 320 × 240 CSS pixels.
  // Simulate that viewport, not the browser's zoom preference.
  await size(320, 240);
  await visibleChange('#worldSuggestionResult');
  await visibleFocus('#worldSuggestionTake');
  await tab('#worldSuggestionAfter', true);
  await tab('#worldSuggestionBefore', true);
  await tab('#worldSuggestionAfter');
  await tab('#worldSuggestionTake');
  await activate('#worldPropertyValue');
  assert.match(await text('#worldPropertyState'), /未保存/);
  await tab('#worldPropertyPreview');
  await activate('#worldPropertyApply');
  await tab('#worldPropertyPreview', true);
  await tab('#worldPropertyDiff .world-suggestion-values > div:last-child pre', true);
  const savedPane = '#worldPropertyDiff .world-suggestion-values > div:first-child pre';
  await tab(savedPane, true);
  await visibleChange('#worldPropertyDiff');
  for (const selector of ['.world-property-editor', '#worldPropertyDiff', '#worldPropertyDiff pre']) {
    assert.ok(await evaluate('((e) => e.clientWidth > 0 && e.scrollWidth <= e.clientWidth + 1)(' + element(selector) + ')'), selector);
  }
  assert.equal(await read(), result);
  await shot('keyboard-narrow');
  await size(1440);
  await visibleChange('#worldPropertyDiff');
  await visibleFocus(savedPane);
  await shot('narration');
  await insert('#worldPropertyValue', 'a'.repeat(262143) + '🏮末尾');
  assert.equal(await evaluate(element('#worldPropertyValue') + '.value.length'), 262147);
  assert.equal(await evaluate(element('#worldPropertyValue') + '.value.endsWith("🏮末尾")'), true);
  assert.match(await text('#worldPropertyMessage'), /3 .*262144/);
  for (const control of ['Preview', 'Apply', 'Stage'])
    assert.equal(await evaluate(element('#worldProperty' + control) + '.disabled'), true);
  await click('#worldPropertyReset');
  assert.equal(await value('#worldPropertyValue'), narration);
  await click('#worldPropertyCancel');
  await focused(narrationButton);
  assert.equal(await read(), result);
  report.steps.push('Keyboard review covered both comparison pairs at 320 × 240 CSS pixels and returned to the same edit button.');
  report.steps.push('Both long comparisons revealed the changed emoji. An oversized follow-up kept the tail and blocked publication. Reset and cancel wrote nothing.');
  const saved = await authors();
  assert.deepEqual(Object.keys(before).sort(), Object.keys(saved).sort());
  assert.deepEqual(Object.keys(before).filter(name => before[name] !== saved[name]), [sourcePath]);
  report.authorFiles = Object.keys(saved).length;
  report.source = { path: sourcePath, initial: digest(initial), confirmed: digest(confirmed), afterExternalEdit: digest(result) };
  assert.deepEqual(modes(), ['preview', 'apply', 'preview', 'preview', 'apply', 'preview', 'apply', 'preview', 'preview', 'apply', 'preview', 'preview']);
  assert.equal(report.posts.filter(([url]) => url === '/api/leselang/apply').length, 0);
  assert.equal(checks(), 6);
  report.steps.push('Reopened the saved description and boolean. Only the selected source changed. No Lese publication.');
  assert.deepEqual(await hashes(), report.sources);
  assert.deepEqual(report.errors, []);
  report.status = 'passed';
  console.log('Author field review verified', output);
} catch (error) {
  report.failure = error.message;
  if (browser) {
    await shot('failure').catch(() => {});
    console.error(await browser.evaluate("document.querySelector('#worldBrowserDialog')?.innerText?.slice(-720)").catch(() => ''));
  }
  throw error;
} finally {
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
  for (const cleanup of after.reverse()) await cleanup();
}
