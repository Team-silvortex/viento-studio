// Real Studio editor + local Rust VM. Manual and injected offline replies.
// Only the synthetic predecessor workspace is ever edited.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { getLeselangTool, leselangCacheRoot, leselangInstallRoot, LESELANG_SOURCE_REVISION, LESELANG_WORKER_NAME } from '../lib/leselang-tool.mjs';
import { runCommand } from '../lib/process.mjs';
import { buildStandardOutputPath } from '../lib/standard-cache.mjs';
import { previewEnvironment, serve } from './helpers.mjs';
import { launchEditorBrowser } from './helpers/editor-browser.mjs';
import { wait } from './helpers/world-build-browser.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { propertyFixture, observe, replace } from './helpers/leselang-property-fixture.mjs';
import { exerciseDriver } from './helpers/leselang-driver-browser.mjs';
import { browserSourceHashes } from './helpers/browser-module-inputs.mjs';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const tool = await getLeselangTool();
assert.ok(tool.available, 'Prepare the local Lese worker before running this check.');
const pinned = process.platform === 'linux' && tool.sourceRevision === LESELANG_SOURCE_REVISION;
const driver = process.env.VIENTO_HARNESS_DRIVER;
if (driver) assert.equal(driver, pinned ? 'pinned' : 'unversioned', 'Choose the explicit test variant for this worker.');
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-draft-browser-'));
const output = path.resolve(process.env.VIENTO_LESE_HARNESS_BROWSER_OUTPUT || '/tmp/viento-lese-review-' + Date.now());
assert.ok(output.startsWith('/tmp/') && (await fs.realpath(path.dirname(output))) === path.dirname(output));
await fs.mkdir(output, { mode: 0o700 });
const digest = data => createHash('sha256').update(data).digest('hex');
const hashes = () => browserSourceHashes('control', ['scripts/tests/leselang-harness-smoke.mjs',
  'web/modules/leselang-suggestion-feedback.js', 'engine/leselang-assistant-input.mjs',
  'web/app.js', 'engine/editor-module-ports.mjs', 'engine/studio-composition.mjs',
  'scripts/tests/fixtures/leselang-driver.js', 'scripts/tests/helpers/leselang-driver-browser.mjs',
  'scripts/tests/helpers/editor-browser.mjs', 'scripts/tests/helpers/leselang-property-fixture.mjs',
  'scripts/tests/fixtures/predecessor/v3.json', 'web/modules/world-property-editor.js',
  'web/modules/world-property-suggestion.js', 'web/modules/world-property-comparison.js',
  'web/modules/app-world-browser.js', 'web/modules/app-studio-assembly.js',
  'engine/leselang-values.mjs', 'engine/leselang-model-port.mjs', 'engine/leselang-harness.mjs', 'engine/leselang-property-harness.mjs',
  'engine/leselang-property-port.mjs', 'engine/leselang-property-draft.mjs', 'scripts/lib/leselang-draft-vm.mjs',
  'engine/world-property-review.mjs', 'engine/world-property-session.mjs', 'engine/world-command-contract.mjs', 'engine/world-commands.mjs',
  'scripts/lib/leselang-tool.mjs', 'scripts/lib/leselang-runtime.mjs', 'scripts/adapters/node-world-commands.mjs', 'web/world-browser.css', 'web/i18n/en.js', 'web/i18n/ja.js'], digest);
const after = [], fixture = { after: fn => after.push(fn) };
fixture.after(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 8 }));
const lostReply = process.env.VIENTO_HARNESS_LOST_REPLY === '1';
const report = { status: 'running', mode: 'manual', lostReply, pinned, steps: [], posts: [], errors: [], layouts: {},
  startedAt: new Date().toISOString(), protocolVersion: tool.protocolVersion, worker: digest(await fs.readFile(tool.executable)) };
let browser;
async function shot(name) {
  const { data } = await browser.call('Page.captureScreenshot', { format: 'png' });
  await fs.writeFile(path.join(output, name + '.png'), Buffer.from(data, 'base64'));
}

try {
  report.sources = await hashes();
  const f = await propertyFixture(fixture), root = f.root;
  const env = { ...previewEnvironment({ appRoot, root, temporary }), XDG_DATA_HOME: path.join(temporary, 'data'),
    VIENTO_LESELANG_WORKER: pinned ? undefined : tool.executable };
  if (pinned) {
    // Preserve the discovered revision. Turning it into an explicit executable
    // would opt out of compiler diagnostics on worker protocol 4.
    const dest = leselangInstallRoot({ cacheRoot: leselangCacheRoot({ env }) });
    await fs.mkdir(dest, { recursive: true });
    await fs.copyFile(tool.executable, path.join(dest, LESELANG_WORKER_NAME));
    assert.equal(digest(await fs.readFile(path.join(dest, LESELANG_WORKER_NAME))), report.worker);
  }
  await runCommand(process.execPath, [path.join(appRoot, 'scripts/ops/rebuild.mjs')], { cwd: appRoot, env });
  const base = await serve(fixture, appRoot, env);
  const before = await fingerprint(root);
  browser = await launchEditorBrowser({ fixture, profile: path.join(temporary, 'chrome'), report,
    request({ request }) {
      const url = new URL(request.url);
      if (url.origin !== base || request.method !== 'POST') return;
      const body = JSON.parse(request.postData || '{}');
      report.posts.push([url.pathname, body.scope || body.command || null, body.step || body.mode || null]);
    },
  });
  const { navigate, ready, click, insert, call, value, evaluate, paused } = browser;
  const element = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const text = selector => evaluate(element(selector) + '.textContent');
  const status = () => text('#worldSuggestionStatus');
  const size = (width, height) => call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const open = async () => {
    await click('#worldBrowserBtn');
    await insert('#worldSearch', 'traveler.md');
    await click('#worldObjects .world-object');
    await ready('#worldInspector button[aria-label*="生命"]');
    await click('#worldInspector button[aria-label*="生命"]');
    await ready('#worldPropertyValue');
  };
  const show = async () => { await click('#worldSuggestion > summary'); await ready('#worldSuggestionGoal'); };
  const start = async (read = false) => {
    await insert('#worldSuggestionGoal', 'Increase the selected number by 25.');
    if (await evaluate(element('#worldSuggestionObserve') + '.checked') !== read) await click('#worldSuggestionObserve');
    await click('#worldSuggestionStart');
    await ready('#worldSuggestionSource');
  };
  const reply = async source => {
    await insert('#worldSuggestionSource', source);
    await click('#worldSuggestionCheck');
  };
  const review = async source => { await reply(source); await ready('#worldSuggestionTake'); };
  await navigate(base);
  await open();
  assert.equal(await value('#worldPropertyValue'), '100');
  const checkInput = async (name, control, input, valid, limit) => {
    const id = '#worldSuggestion' + name, hint = id + 'Hint';
    const count = report.posts.length;
    await insert(id, input);
    assert.equal(await value(id), input, 'retain the entire ' + name);
    assert.equal(await evaluate(element(id) + '.getAttribute("aria-invalid")'), String(!valid));
    assert.equal(await evaluate(element(id) + '.getAttribute("aria-describedby")'), hint.slice(1));
    assert.equal(await evaluate(element(hint) + '.checkVisibility()'), !valid);
    assert.equal(await evaluate(element('#worldSuggestion' + control) + '.disabled'), !valid);
    if (!valid) {
      assert.ok((await text(hint)).includes(String(limit)));
      assert.equal(await evaluate('document.activeElement === ' + element(id)), true);
      assert.equal(await evaluate('((e) => { const r = e.getBoundingClientRect(); return document.elementFromPoint('
        + 'r.x + r.width / 2, r.y + r.height / 2) === e; })(' + element(hint) + ')'), true, 'input feedback is in view');
      assert.equal(await evaluate(element(hint) + '.scrollWidth <= ' + element(hint) + '.clientWidth + 1'), true);
      assert.equal(await evaluate(element(id) + '.readOnly'), false);
    }
    assert.equal(report.posts.length, count);
  };
  const goalAtLimit = '旅'.repeat(682) + 'OK';
  assert.equal(Buffer.byteLength(goalAtLimit), 2048);
  const hints = new Set();
  await size(390, 850);
  for (const language of ['en', 'ja', 'zh-CN']) {
    await evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(language) + ')');
    await show();
    await checkInput('Goal', 'Start', 'x'.repeat(2048) + ' do not send', false, 2048);
    await checkInput('Goal', 'Start', goalAtLimit + '!', false, 2048);
    hints.add(await text('#worldSuggestionGoalHint'));
    await checkInput('Goal', 'Start', goalAtLimit, true, 2048);
    await insert('#worldSuggestionGoal', ' ');
    await evaluate(element('#worldSuggestion') + '.scrollIntoView({block:"center"})');
    const layout = await evaluate('[' + ['#worldBrowserDialog', '#worldPropertyValue', '#worldSuggestion'].map(selector =>
      '((e) => [e.clientWidth,e.scrollWidth,e.getBoundingClientRect().left,e.getBoundingClientRect().right])(' + element(selector) + ')').join(',') + ']');
    report.layouts[language] = { layout, title: await text('#worldSuggestion > summary') };
    for (const [client, scroll, left, right] of layout) assert.ok(client > 0 && scroll <= client + 1 && left >= 0 && right <= 390, language + JSON.stringify(layout));
    await shot('field-' + language);
  }
  assert.equal(new Set(Object.values(report.layouts).map(row => row.title)).size, 3);
  report.steps.push('Selected field and opt-in controls stay within 390px in English, Japanese and Chinese.');
  assert.equal(hints.size, 3);
  await checkInput('Goal', 'Start', goalAtLimit, true, 2048);
  await click('#worldSuggestionStart');
  await ready('#worldSuggestionSource');
  assert.ok((await value('#worldSuggestionCard')).includes(goalAtLimit));
  const accepted = replace.padEnd(8192, ' ');
  await checkInput('Source', 'Check', accepted + ' a second instruction', false, 8192);
  await checkInput('Source', 'Check', '星'.repeat(2740), false, 8192);
  await shot('reply-limit');
  await checkInput('Source', 'Check', accepted, true, 8192);
  await click('#worldSuggestionCheck');
  await ready('#worldSuggestionTake');
  assert.equal(await value('#worldSuggestionSource'), accepted);
  assert.equal(await value('#worldPropertyValue'), '100');
  await click('#worldSuggestionStop');
  await ready('#worldSuggestionStart');
  assert.deepEqual(await fingerprint(root), before);
  report.steps.push('Long pastes stay intact with localized byte limits. Exact 2048-byte goals and 8192-byte replies still reach review.');
  await size(1440, 1050);

  await start();
  const card = await value('#worldSuggestionCard');
  assert.doesNotMatch(card, /100|旅人|生命|sha256:|field-1|studio\.draft\.observe/);
  await reply('fn main() = "forged"');
  await ready('#worldSuggestionStart');
  assert.match(await status(), /未能验证/);
  await start();
  await reply('fn main() = studio.draft.ask(note: "Which number?")');
  await ready('#worldSuggestionStart');
  assert.match(await status(), /Which number/);
  assert.equal(await value('#worldPropertyValue'), '100');
  report.steps.push('Unconfirmed receipt refused. Asking for clarification leaves the field untouched.');

  await start();
  await call('Fetch.enable', { patterns: [{ urlPattern: base + '/api/leselang/run', requestStage: 'Response' }] });
  await reply(replace);
  await wait(() => paused.length === 1, 'held draft response');
  await insert('#worldPropertyValue', '137');
  assert.equal(await evaluate(element('#worldSuggestion') + '.hidden'), true);
  await call('Fetch.disable');
  await ready('#worldPropertyPreview');
  assert.equal(await value('#worldPropertyValue'), '137');
  await insert('#worldPropertyValue', '100');
  await ready('#worldSuggestionStart');
  assert.equal(await evaluate(element('#worldSuggestionTake') + '.checkVisibility()'), false);
  report.steps.push('An edit during a held response takes over. Reverting the text cannot restore the old review.');

  await start();
  await review(replace);
  assert.equal(await value('#worldPropertyValue'), '100');
  assert.equal(await evaluate(element('#worldPropertyApply') + '.disabled'), true);
  assert.deepEqual(await fingerprint(root), before);
  await f.edit('109');
  await click('#worldSuggestionTake');
  await ready('#worldSuggestionStart');
  assert.match(await status(), /发生变化/);
  assert.equal(await value('#worldPropertyValue'), '100');
  assert.equal(await f.read(), f.original.replace('生命：100', '生命：109'));
  report.steps.push('A second editor changed the file. A fresh visit refused the earlier handoff.');

  await click('#worldRefresh');
  await ready('#worldInspector button[aria-label*="生命"]');
  await click('#worldInspector button[aria-label*="生命"]');
  assert.equal(await value('#worldPropertyValue'), '109');
  await show();
  await start(true);
  await reply(observe);
  await wait(async () => (await status()).includes('第 2 轮') && !(await evaluate(element('#worldSuggestionSource') + '.readOnly')), 'observed card');
  const second = await value('#worldSuggestionCard');
  assert.match(second, /"value":"109"/);
  assert.doesNotMatch(second, /生命|旅人|field-1|sha256:|studio\.draft\.observe/);
  await review(replace.replace('125', '134'));
  assert.equal(await text('#worldSuggestionBefore'), '109');
  assert.equal(await text('#worldSuggestionAfter'), '134');
  await shot('review');
  assert.equal(await value('#worldPropertyValue'), '109');
  await click('#worldSuggestionTake');
  await ready('#worldPropertyPreview');
  assert.equal(await value('#worldPropertyValue'), '134');
  assert.equal(await evaluate(element('#worldPropertyApply') + '.disabled'), true);
  await click('#worldPropertyPreview');
  await ready('#worldPropertyApply');
  assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('#worldPropertyDiff pre'), el => el.textContent)"), ['109', '134']);
  assert.equal(await f.read(), f.original.replace('生命：100', '生命：109'));
  report.steps.push('One approved read returned only 109. Taking 134 filled the draft. Ordinary preview remained a separate step.');
  if (lostReply) {
    paused.length = 0;
    await call('Fetch.enable', { patterns: [{ urlPattern: base + '/api/world/commands', requestStage: 'Response' }] });
  }
  await click('#worldPropertyApply');
  if (lostReply) {
    await wait(() => paused.length === 1, 'held apply response');
    assert.equal(paused[0].responseStatusCode, 200);
    assert.equal(await f.read(), f.original.replace('生命：100', '生命：134'));
    await call('Fetch.failRequest', { requestId: paused[0].requestId, errorReason: 'Failed' });
    await call('Fetch.disable');
    await ready('#worldPropertyRecheck');
    assert.match(await text('#worldPropertyMessage'), /待核对/);
    for (const control of ['Preview', 'Apply', 'Stage']) assert.equal(await evaluate(element('#worldProperty' + control) + '.disabled'), true);
    assert.equal(await value('#worldPropertyValue'), '134');
    await shot('unconfirmed');
    await click('#worldPropertyRecheck');
    await wait(async () => (await text('#worldCommandStatus')).includes('原文已与上次预览一致'), 'checked source');
    report.steps.push('Dropped a successful response. Explicit read confirmed the saved field without a second publish.');
  } else {
    await wait(async () => (await text('#worldCommandStatus')).includes('属性已保存'), 'explicit save');
  }
  assert.equal(await f.read(), f.original.replace('生命：100', '生命：134'));
  const updated = await f.query({ command: 'world.inspect' });
  const object = updated.objects.find(item => item.id === f.target.objectId);
  assert.equal(object.properties[f.target.propertyPath.split('/').pop()].value, '134');
  assert.notEqual(object.revision, f.target.objectRevision);
  assert.notEqual(object.documentRefs[0].sourceRevision, f.target.sourceRevision);
  await click('#worldClose');
  await navigate(base, true);
  await open();
  assert.equal(await value('#worldPropertyValue'), '134');
  assert.equal(await evaluate(element('#worldSuggestion') + '.open'), false);
  await shot('reopened');
  if (driver) {
    await exerciseDriver({ browser, base, open, show, text, status, shot, report });
    assert.equal(await f.read(), f.original.replace('生命：100', '生命：134'));
  }
  const afterFiles = await fingerprint(root);
  const changed = Object.keys({ ...before, ...afterFiles }).filter(name => before[name] !== afterFiles[name]);
  const file = 'documents/characters/traveler.md';
  const rebuild = new Set(['.viento/cache/docs-standard/' + buildStandardOutputPath(file),
    ...['documents', 'assets', 'references'].map(key => '.viento/cache/indexes/' + key + '.json')]);
  report.changed = changed.filter(name => !rebuild.has(name));
  report.rebuilt = changed.filter(name => rebuild.has(name));
  assert.deepEqual(report.changed, [file]);
  assert.ok(report.rebuilt.includes('.viento/cache/docs-standard/' + buildStandardOutputPath(file)));
  for (const name of report.rebuilt) assert.ok(JSON.parse(await fs.readFile(path.join(root, name), 'utf8')));
  assert.deepEqual(report.posts.filter(([url]) => url === '/api/world/commands').map(row => row[2]), ['preview', 'apply']);
  assert.equal(report.posts.filter(([url]) => url === '/api/leselang/apply').length, 0);
  report.steps.push('One author apply. Reopened the same object at its new revision. Only the selected field changed.');
  assert.deepEqual(await hashes(), report.sources);
  assert.deepEqual(report.errors, []);
  report.status = 'passed';
  console.log('Property draft UI verified', report.steps.length, 'steps', output);
} catch (error) {
  report.failure = error.message;
  if (browser) {
    await shot('failure').catch(() => {});
    console.error(await browser.evaluate("document.querySelector('#worldBrowserDialog')?.innerText?.slice(-600)").catch(() => ''));
  }
  throw error;
} finally {
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
  for (const cleanup of after.reverse()) await cleanup();
}
