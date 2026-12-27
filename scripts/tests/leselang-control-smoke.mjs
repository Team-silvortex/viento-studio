import { browserSourceHashes } from './helpers/browser-module-inputs.mjs';
import { LESELANG_OPERATIONS, LESELANG_MENU_OPERATIONS, LESELANG_FILM_OPERATIONS,
  LESELANG_FILM_MOTION_OPERATIONS } from '../../engine/leselang-control.mjs';
// Actual Chrome -> Studio transport -> native Rust Lese worker -> saved World.
// This smoke uses a disposable synthetic registered workspace, never a user's
// project or installed application. Evidence output must be a new /tmp folder.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { getLeselangTool, leselangCacheRoot, leselangInstallRoot, LESELANG_SOURCE_REVISION, LESELANG_VERSION, LESELANG_WORKER_NAME } from '../lib/leselang-tool.mjs';
import { serve } from './helpers.mjs';
import { runCommand } from '../lib/process.mjs';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const output = path.resolve(process.env.VIENTO_LESELANG_BROWSER_OUTPUT || `/tmp/viento-leselang-browser-${Date.now()}`);
if (!output.startsWith('/tmp/')) throw Error('Use an evidence folder beneath /tmp.');
await fs.mkdir(output, { recursive: true }); if ((await fs.readdir(output)).length) throw Error('Use a new empty evidence directory.');
const tool = await getLeselangTool();
if (!tool.available) throw Error('Prepare the pinned native Lese worker or configure VIENTO_LESELANG_WORKER before this smoke.');
const worker = tool.executable, pinned = process.platform === 'linux' && tool.sourceRevision === LESELANG_SOURCE_REVISION;
const hash = bytes => createHash('sha256').update(bytes).digest('hex'), json = value => JSON.stringify(value, null, 2) + '\n';
const cleanups = [], fixture = { after: cleanup => cleanups.push(cleanup) };
const report = { startedAt: new Date().toISOString(), status: 'running', steps: [], screenshots: [], errors: [], requests: [], layouts: {}, limitations: [
  'Real Chrome, local HTTP Studio and locally selected native Rust worker only. Installed Tauri, Android and engine behavior execution are not claimed.',
  'The smoke seeds a registered synthetic two-document workspace. It does not automate project-library creation or native file pickers.',
  'Control source and named arguments are submitted through real UI input events. Read/run/proposal phases must preserve every initial authored file; one explicit Apply may change only the reviewed field.',
  'Browser rendering and translated layout are checked at 390 px. Audio output, GPU rendering and game runtime are outside this control-layer test.'
] };
const wait = async (check, label, budget = 45000) => { for (const end = Date.now() + budget; Date.now() < end;) { if (await check()) return; await delay(80); } throw Error('Timed out: ' + label); };
let socket, captureFailure;
try {
  const sourceNames = ['scripts/lib/leselang-runtime.mjs', 'scripts/lib/leselang-tool.mjs', 'scripts/vendor/leselang/provenance.json', 'web/modules/app-leselang-control.js', 'web/leselang-control.css', 'web/i18n/en.js', 'web/i18n/ja.js', 'scripts/tests/leselang-control-smoke.mjs'];
  const sourceHashes = () => browserSourceHashes('control', sourceNames, hash);
  report.sourcesBefore = await sourceHashes();
  report.node = process.version; report.worker = { sourceRevision: tool.sourceRevision ?? null, protocolVersion: tool.protocolVersion, sha256: hash(await fs.readFile(worker)), bytes: (await fs.stat(worker)).size };
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-leselang-browser-author-'));
  cleanups.push(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 15, retryDelay: 100 }));
  const root = path.join(temporary, 'workspace'); await fs.mkdir(root);
  const seed = JSON.parse(await fs.readFile(new URL('./fixtures/predecessor/v3.json', import.meta.url), 'utf8'));
  for (const [name, content] of Object.entries(seed.files)) { const file = path.join(root, name); await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, content); }
  const fingerprints = async () => Object.fromEntries(await Promise.all(Object.keys(seed.files).sort().map(async name => [name, hash(await fs.readFile(path.join(root, name)))])));
  const authorFiles = async () => { const names = []; for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) { if (!entry.isFile()) continue; const relative = path.relative(root, path.join(entry.parentPath || entry.path, entry.name)); if (relative.split(path.sep).some(part => part.startsWith('.'))) continue; names.push(relative); } return names.sort(); };
  const before = await fingerprints(), initialNames = await authorFiles(); report.before = before;
  const query = createWorldQueryService(root), view = await query({ command: 'world.inspect' });
  const object = view.objects.find(item => Object.values(item.properties).some(field => field.label === '生命')); assert.ok(object);
  const [property] = Object.entries(object.properties).find(([, field]) => field.label === '生命');
  const sourcePath = object.documentRefs[0].sourcePath, sourceBefore = await fs.readFile(path.join(root, sourcePath), 'utf8');
  const env = { ...process.env, VIENTO_APP_ROOT: appRoot, VIENTO_WORKSPACE_ROOT: root, VIENTO_LESELANG_WORKER: worker,
    XDG_CACHE_HOME: path.join(temporary, 'cache'), XDG_CONFIG_HOME: path.join(temporary, 'config'), XDG_DATA_HOME: path.join(temporary, 'data') };
  if (pinned) {
    // Exercise the same revision-based discovery as a normal installation,
    // keeping both the synthetic application and its cache disposable.
    delete env.VIENTO_LESELANG_WORKER;
    const dest = leselangInstallRoot({ cacheRoot: leselangCacheRoot({ env }) });
    await fs.mkdir(dest, { recursive: true });
    await fs.copyFile(worker, path.join(dest, LESELANG_WORKER_NAME));
  }
  delete env.VIENTO_SESSION_TOKEN; delete env.VIENTO_PREFERENCES_PATH;
  await runCommand(process.execPath, [path.join(appRoot, 'scripts/ops/rebuild.mjs')], { cwd: appRoot, env });
  const base = await serve(fixture, appRoot, env);
  const profile = path.join(temporary, 'chrome'); await fs.mkdir(profile);
  const chrome = spawn(process.argv[2] || '/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--window-size=1440,1080', 'about:blank'], { stdio: 'ignore' });
  cleanups.push(async () => { if (chrome.exitCode === null && chrome.signalCode === null) { const exited = once(chrome, 'exit'); chrome.kill(); await exited; } });
  let port; await wait(async () => { try { port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; return Boolean(port); } catch { return false; } }, 'Chrome debugging');
  const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json());
  socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl); await once(socket, 'open');
  const pending = new Map(), initialReplies = new Map(); let sequence = 0;
  const call = (method, params = {}) => new Promise((resolve, reject) => { const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  socket.addEventListener('message', event => { const value = JSON.parse(event.data);
    if (value.id) { const target = pending.get(value.id); pending.delete(value.id); value.error ? target?.reject(new Error(value.error.message)) : target?.resolve(value.result); }
    else if (value.method === 'Fetch.requestPaused') initialReplies.set(new URL(value.params.request.url).pathname, value.params.requestId);
    else if (value.method === 'Runtime.exceptionThrown') report.errors.push(value.params.exceptionDetails);
    else if (value.method === 'Network.requestWillBeSent' && value.params.request.url.includes('/api/leselang')) { const request = value.params.request; report.requests.push({ url: new URL(request.url).pathname, method: request.method, ...(request.postData ? { body: JSON.parse(request.postData) } : {}) }); }
    else if (value.method === 'Page.javascriptDialogOpening') void call('Page.handleJavaScriptDialog', { accept: true });
  });
  const evaluate = async expression => { const value = await call('Runtime.evaluate', { expression: `(async () => (${expression}))()`, awaitPromise: true, returnByValue: true }); if (value.exceptionDetails) throw Error(JSON.stringify(value.exceptionDetails)); return value.result.value; };
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const input = (selector, value, event = 'input') => evaluate(`(() => { const node = document.querySelector(${JSON.stringify(selector)}); node.value = ${JSON.stringify(value)}; node.dispatchEvent(new Event(${JSON.stringify(event)}, { bubbles: true })); })()`);
  const enabled = selector => wait(() => evaluate(`document.querySelector(${JSON.stringify(selector)})?.disabled === false`), `${selector} enabled`);
  const state = expression => evaluate(`(() => import('/web/modules/app-state.js').then(({ appState }) => (${expression})))()`);
  const screenshot = async name => { const image = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }); await fs.writeFile(path.join(output, name), Buffer.from(image.data, 'base64')); report.screenshots.push(name); };
  captureFailure = async () => { await screenshot('failure.png'); report.pageFailure = await evaluate("({text:document.body.innerText,dialog:document.querySelector('#leselangControlDialog')?.innerText,source:document.querySelector('#leselangControlSource')?.value,diagnostic:document.querySelector('#leselangControlDiagnostic')?.textContent})"); };
  await call('Runtime.enable'); await call('Page.enable'); await call('Network.enable'); report.browser = (await call('Browser.getVersion')).product;
  // Let the real passive preview finish while the first catalog is pending.
  // Only response order is controlled. Both bodies come from the live server.
  await call('Fetch.enable', { patterns: ['/api/doc?path=*', '/api/leselang*'].map(route =>
    ({ urlPattern: base + route, requestStage: 'Response' })) });
  await call('Page.navigate', { url: `${base}/web/?mode=edit&leselang-smoke=real-native` });
  await wait(() => state(`appState.editBackendAvailable && appState.docs.some(doc => doc.id === ${JSON.stringify(object.id)})`), 'actual Studio and registered object');
  await wait(() => evaluate("document.querySelector('#leselangControlBtn')?.hidden === false && document.querySelector('#leselangControlBtn').checkVisibility()"), 'capability-gated Lese button');
  await wait(() => initialReplies.has('/api/doc'), 'pending document preview');
  await click('#leselangControlBtn');
  await wait(() => initialReplies.has('/api/leselang'), 'pending first catalog');
  await call('Fetch.continueRequest', { requestId: initialReplies.get('/api/doc') });
  await wait(() => state(`appState.docs.some(doc => doc.id === ${JSON.stringify(object.id)} && typeof doc._sourceCachedText === 'string')`), 'passive preview completed');
  await call('Fetch.continueRequest', { requestId: initialReplies.get('/api/leselang') });
  await call('Fetch.disable');
  await enabled('#leselangControlRun');
  assert.equal(report.requests.length, 1);
  report.steps.push('The initial document preview completed during a real pending catalog read. The same catalog enabled Run without a retry.');
  assert.match(await evaluate("document.querySelector('#leselangControlOperations').textContent"), /studio.property.propose_set/);
  report.initialCatalog = await evaluate("JSON.parse(document.querySelector('#leselangControlOperations').textContent)"); assert.deepEqual(report.initialCatalog.operations, LESELANG_OPERATIONS);
  assert.equal(report.initialCatalog.runtime.sdkVersion, LESELANG_VERSION);
  assert.equal(await evaluate("document.querySelector('#leselangControlSdk').textContent"), 'LeseLang SDK ' + LESELANG_VERSION + ' · ');
  await click('#leselangControlRun'); await enabled('#leselangControlRun');
  report.summary = await evaluate("JSON.parse(document.querySelector('#leselangControlResult').textContent)"); assert.equal(report.summary.profile, 'lese.operations'); assert.equal(report.summary.result.type, 'string');
  assert.equal(JSON.parse(report.summary.result.value).id, view.worldId); assert.ok(report.summary.fuel_remaining >= 0);
  assert.deepEqual(await fingerprints(), before); report.steps.push(`Actual module assembly exposes ${LESELANG_OPERATIONS.length} declared operations and a saved World; the native Rust VM reads a typed summary with zero authored-file changes.`);

  await input('#leselangControlScope', 'menu-edit', 'change'); await enabled('#leselangControlRun');
  const menu = await evaluate("JSON.parse(document.querySelector('#leselangControlOperations').textContent)");
  assert.equal(menu.control.scope, 'menu-edit'); assert.deepEqual(menu.operations, LESELANG_MENU_OPERATIONS);
  assert.equal(await evaluate("document.querySelector('#leselangControlApply').hidden"), true);
  await input('#leselangControlExample', 'recover', 'change'); await click('#leselangControlLoadExample');
  await wait(() => evaluate("document.querySelector('#leselangControlSource').value.includes('menu.recover(')"), 'recovery example');
  assert.equal(await evaluate("JSON.parse(document.querySelector('#leselangControlArguments').value).mode"), 'both');
  await screenshot('menu-edit-1440.png');
  await input('#leselangControlScope', 'film', 'change'); await enabled('#leselangControlRun');
  const film = await evaluate("JSON.parse(document.querySelector('#leselangControlOperations').textContent)");
  assert.equal(film.control.scope, 'film'); assert.deepEqual(film.operations, LESELANG_FILM_OPERATIONS);
  assert.ok(film.control.operations.every(item => item.available));
  assert.equal(await evaluate("document.querySelector('#leselangControlApply').hidden"), true);
  await click('#leselangControlRun'); await enabled('#leselangControlRun');
  const episodes = await evaluate("JSON.parse(document.querySelector('#leselangControlResult').textContent)");
  assert.deepEqual(episodes.result.value, []); assert.deepEqual(await fingerprints(), before);
  report.steps.push('The Film catalog runs episode discovery in the native worker, returning an empty list on a non-film project.');
  await screenshot('film-1440.png');
  await input('#leselangControlScope', 'film-motion', 'change'); await enabled('#leselangControlRun');
  const motion = await evaluate("JSON.parse(document.querySelector('#leselangControlOperations').textContent)");
  assert.equal(motion.control.scope, 'film-motion'); assert.deepEqual(motion.operations, LESELANG_FILM_MOTION_OPERATIONS);
  assert.equal(await evaluate("document.querySelector('#leselangControlApply').hidden"), true);
  await click('#leselangControlRun'); await enabled('#leselangControlRun');
  assert.deepEqual(await evaluate("JSON.parse(document.querySelector('#leselangControlResult').textContent).result.value"), []);
  await input('#leselangControlExample', 'keyframeSmooth', 'change'); await click('#leselangControlLoadExample');
  assert.match(await evaluate("document.querySelector('#leselangControlSource').value"), /film\.keyframe\.smooth\(/);
  report.motion = { operations: motion.operations.length, render: motion.control.operations.filter(row => row.name.startsWith('studio.film.render.')) };
  // A host without a codec still offers saved review and delivery inspection.
  const renderEnabled = await evaluate("(await (await fetch('/api/capabilities')).json()).filmRender");
  assert.equal(typeof renderEnabled, 'boolean');
  assert.deepEqual(report.motion.render.map(row => [row.name, row.effect, row.available]),
    [['studio.film.render.plan', 'read', true], ['studio.film.render.status', 'read', renderEnabled]]);
  for (const [example, method, args] of [['renderPlan', 'plan', { episode_object_id:'' }], ['renderStatus', 'status', { episode_object_id:'', job_id:'' }]]) {
    await input('#leselangControlExample', example, 'change'); await click('#leselangControlLoadExample');
    await wait(() => evaluate("document.querySelector('#leselangControlSource').value.includes('studio.film.render." + method + "(')"), example);
    assert.deepEqual(await evaluate("JSON.parse(document.querySelector('#leselangControlArguments').value)"), args);
    assert.equal(await evaluate("document.querySelector('#leselangControlApply').hidden"), true);
  }
  await screenshot('film-render-1440.png');
  assert.deepEqual(await fingerprints(), before);
  report.motion.delivery = motion.control.operations.slice(-3);
  assert.deepEqual(report.motion.delivery.map(row => [row.name, row.effect, row.available]), [
    ['studio.film.reviews.page', 'read', true], ['studio.film.review.compare', 'read', true],
    ['studio.film.delivery.plan', 'read', true],
  ]);
  for (const [example, method] of [['reviewsPage', 'reviews.page'], ['reviewCompare', 'review.compare'], ['deliveryPlan', 'delivery.plan']]) {
    await input('#leselangControlExample', example, 'change'); await click('#leselangControlLoadExample');
    await wait(() => evaluate("document.querySelector('#leselangControlSource').value.includes('studio.film." + method + "(')"), example);
    assert.deepEqual(await evaluate("JSON.parse(document.querySelector('#leselangControlArguments').value)"), { episode_object_id:'' });
    assert.equal(await evaluate("document.querySelector('#leselangControlApply').hidden"), true);
  }
  await screenshot('film-delivery-1440.png');
  assert.deepEqual(await fingerprints(), before);
  report.steps.push('Film motion lists saved episodes and exposes ' + motion.operations.length + ' operations. Keyframe, render, review history, comparison and delivery plan examples load without an Apply action.');
  await input('#leselangControlScope', 'world', 'change'); await enabled('#leselangControlRun');
  assert.equal(await evaluate("document.querySelector('#leselangControlSource').value"), 'fn main() = studio.world.summary()');
  assert.equal(await evaluate("document.querySelector('#leselangControlReport').hidden"), true);
  assert.deepEqual(await fingerprints(), before);
  report.steps.push('Menu editing loads four read-only operations and its own draft. Switching back restores only the original World draft.');

  const invalid = 'fn main() = bind(note: "雪🚉", body: studio.world.absent())';
  await input('#leselangControlSource', invalid); await click('#leselangControlRun'); await enabled('#leselangControlRun');
  assert.equal(await evaluate("document.querySelector('#leselangControlReview').hidden"), true);
  assert.equal(await evaluate("document.querySelector('#leselangControlDiagnostic').hidden"), false);
  report.invalidDiagnostic = await evaluate("document.querySelector('#leselangControlDiagnostic').textContent");
  if (pinned) {
    assert.match(report.invalidDiagnostic, /unknown_operation/);
    report.errorSelection = await evaluate("((s) => s.value.slice(s.selectionStart, s.selectionEnd))(document.querySelector('#leselangControlSource'))");
    assert.equal(report.errorSelection, 'studio.world.absent');
    assert.match(await evaluate("document.querySelector('#leselangControlStatus').textContent"), /studio\.world\.absent/);
  } else {
    assert.match(report.invalidDiagnostic, /leselang_worker_failed/);
    assert.match(report.invalidDiagnostic, /catalog expression operation signature rejected/);
  }
  assert.equal(await evaluate("document.querySelector('#leselangControlSource').value"), invalid);
  assert.deepEqual(await fingerprints(), before);
  await screenshot('invalid-source-1440.png'); report.steps.push('Invalid native source exposes diagnostics and publishes no proposal or authored-file write.');

  const proposalSource = 'fn main(object_id: string, property_path: string, value: string) = studio.property.propose_set(object_id: object_id, property_path: property_path, value: value)';
  const parameters = JSON.stringify({ object_id: object.id, property_path: `/properties/${property}`, value: '125' }, null, 2);
  await input('#leselangControlSource', proposalSource); await input('#leselangControlArguments', parameters); await click('#leselangControlRun'); await enabled('#leselangControlRun');
  assert.equal(await evaluate("document.querySelector('#leselangControlReview').hidden"), false); await enabled('#leselangControlApply');
  report.review = await evaluate("document.querySelector('#leselangControlProposal').textContent"); assert.ok(report.review.includes('100')); assert.ok(report.review.includes('125')); assert.ok(report.review.includes(object.id));
  assert.deepEqual(await fingerprints(), before); assert.deepEqual(await authorFiles(), initialNames);
  await screenshot('proposal-1440.png'); report.steps.push('The real native property proposal displays object, field, values and source revisions while every initial authored file remains byte-for-byte unchanged.');

  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  for (const language of ['zh-CN', 'en', 'ja']) {
    // The same public translation port used by settings; the active proposal and
    // draft remain mounted instead of closing/recreating the control dialog.
    await evaluate(`(await import('/web/i18n/index.js')).applyLanguage(${JSON.stringify(language)})`);
    assert.equal(await evaluate("document.querySelector('#leselangControlSource').value"), proposalSource);
    assert.equal(await evaluate("document.querySelector('#leselangControlArguments').value"), parameters);
    assert.equal(await evaluate("document.querySelector('#leselangControlApply').disabled"), false);
    const layout = await evaluate("(() => { const d=document.querySelector('#leselangControlDialog'), r=d.getBoundingClientRect(); return { pageWidth:document.documentElement.scrollWidth, width:innerWidth, left:r.left,right:r.right,dialogClient:d.clientWidth,dialogScroll:d.scrollWidth,button:document.querySelector('#leselangControlApply').textContent}; })()");
    layout.selects = await evaluate(`[...document.querySelectorAll('.leselang-control-toolbar select')].map(el => {
      const style = getComputedStyle(el);
      return { id: el.id, appearance: style.appearance, hasArrow: style.backgroundImage !== 'none',
        color: style.color, surface: style.backgroundColor, label: el.selectedOptions[0]?.textContent };
    })`);
    assert.equal(layout.selects.length, 2);
    for (const select of layout.selects) {
      assert.ok(select.label && select.hasArrow, `${language}: visible choice and menu indicator for ${select.id}`);
      assert.equal(select.appearance, 'none', `${language}: no native light menu surface over the dark input`);
      assert.notEqual(select.surface, select.color);
    }
    assert.ok(layout.left >= 0 && layout.right <= 390, `${language}: dialog within viewport`); assert.ok(layout.dialogScroll <= layout.dialogClient + 1, `${language}: no dialog horizontal overflow`); assert.ok(layout.pageWidth <= layout.width, `${language}: no page horizontal overflow`); report.layouts[language] = layout;
    await evaluate("document.querySelector('#leselangControlReview').scrollIntoView({block:'start'})"); await screenshot(`proposal-${language}-390.png`);
  }
  assert.deepEqual(await fingerprints(), before); report.steps.push('Chinese, English and Japanese render the same proposal at 390 px without horizontal overflow or changing the source, named arguments or approved proposal.');
  await click('#leselangControlApply'); await wait(() => evaluate("document.querySelector('#leselangControlDialog').getAttribute('aria-busy') === 'false' && document.querySelector('#leselangControlRun').disabled === true && document.querySelector('#leselangControlReport').hidden === false"), 'explicit property apply and host refresh');
  report.appliedStatus = await evaluate("document.querySelector('#leselangControlStatus').textContent"); report.applyReceipt = await evaluate("JSON.parse(document.querySelector('#leselangControlResult').textContent)");
  assert.equal(report.applyReceipt.status, 'applied'); assert.equal(await fs.readFile(path.join(root, sourcePath), 'utf8'), sourceBefore.replace('生命：100', '生命：125'));
  const after = await fingerprints(); report.afterApply = after; report.changed = Object.keys(before).filter(name => before[name] !== after[name]); assert.deepEqual(report.changed, [sourcePath]); assert.deepEqual(await authorFiles(), initialNames);
  await wait(() => state(`appState.docs.some(doc => doc.id === ${JSON.stringify(object.id)} && Object.values(doc.fields || {}).some(field => String(field).includes('125'))) || appState.docs.some(doc=>doc.id === ${JSON.stringify(object.id)} && doc._sourceCachedText?.includes('生命：125'))`), 'ordinary UI refresh contains saved field');
  await screenshot('applied-ja-390.png'); report.steps.push('Exactly one explicit Apply changes only the reviewed 100→125 token, preserving BOM, CRLF and all other files; the ordinary Studio refresh displays the saved field.');

  await click('#leselangControlClose'); await wait(() => evaluate("!document.querySelector('#leselangControlDialog').open"), 'console close');
  await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1080, deviceScaleFactor: 1, mobile: false });
  await evaluate(`(() => import('/web/modules/app-state.js').then(({appState})=>{ const doc=appState.docs.find(item=>item.id===${JSON.stringify(object.id)}); const button=[...document.querySelectorAll('[data-path]')].find(node=>node.dataset.path===doc.path||node.dataset.pathKey===doc.path); if(!button)throw Error('Missing real document navigation');button.click(); }))()`);
  await enabled('#docEditBtn'); await click('#docEditBtn'); await wait(() => state('appState.isEditing'), 'ordinary editing'); await click('#docEditSourceModeBtn'); await wait(() => evaluate("document.querySelector('#docSourceEditor').checkVisibility() && !document.querySelector('#docSourceEditor').disabled"), 'ordinary source input');
  const draft = (await evaluate("document.querySelector('#docSourceEditor').value")) + '\n未保存的 Studio 草稿。\n'; await input('#docSourceEditor', draft); await wait(() => state('appState.editHasUnsavedChanges'), 'dirty source');
  const requestCount = report.requests.length; await click('#leselangControlBtn'); await wait(() => evaluate("document.querySelector('#leselangControlDialog').open"), 'dirty console opens explanatory state');
  assert.equal(await evaluate("document.querySelector('#leselangControlRun').disabled"), true); assert.equal(await evaluate("document.querySelector('#leselangControlApply').disabled"), true); assert.equal(report.requests.length, requestCount);
  assert.equal(await evaluate("document.querySelector('#docSourceEditor').value"), draft); assert.deepEqual(await fingerprints(), after); await screenshot('dirty-draft-protection.png');
  await click('#leselangControlClose'); assert.equal(await evaluate("document.querySelector('#docSourceEditor').value"), draft); assert.deepEqual(await fingerprints(), after);
  report.steps.push('An ordinary unsaved document draft blocks catalog/run/apply and remains unchanged in the editor; opening and closing the console adds zero control requests and zero authored writes.');
  assert.deepEqual(report.errors, []); assert.equal(report.requests.filter(item => item.url.endsWith('/apply')).length, 1);
  report.after = await fingerprints(); report.sourcesAfter = await sourceHashes(); assert.deepEqual(report.sourcesAfter, report.sourcesBefore); report.status = 'passed';
} catch (error) {
  await captureFailure?.().catch(() => {}); report.status = 'failed'; report.failure = String(error.stack || error); process.exitCode = 1;
} finally {
  if (socket) socket.close(); for (const cleanup of cleanups.reverse()) await cleanup();
  report.finishedAt = new Date().toISOString(); await fs.writeFile(path.join(output, 'browser.json'), json(report)); console.log(json(report));
}
