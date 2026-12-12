// Exercise ordinary author tools in a saved World while the host withholds
// Build and Run. Only the disposable workspace receives the camera changes.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { request, serve } from './helpers.mjs';
import { behaviorFixture, fingerprint, sceneId, json } from './helpers/world-behavior-create-fixture.mjs';
import { runCommand } from '../lib/process.mjs';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const output = path.resolve(process.env.VIENTO_SCENE_AUTHORING_OUTPUT || path.join(os.tmpdir(), 'viento-scene-authoring-' + Date.now()));
if (!output.startsWith(os.tmpdir() + path.sep)) throw Error('Use a new temporary directory for browser results.');
await fs.mkdir(output, { recursive: true });
assert.deepEqual(await fs.readdir(output), [], 'Use an empty output directory.');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const report = { startedAt: new Date().toISOString(), status: 'running', node: process.version,
  checks: [], requests: [], errors: [], screenshots: [], layouts: {}, limitations: [
    'Local Chrome HTTP editor using a copied Scene2D v2 workspace. No installed desktop, Android or engine execution.',
    'The camera workflow covers reviewed creation and a saved edit. Other tools are opened and cancelled without saving.',
  ] };
const verify = (condition, label) => { assert.ok(condition, label); report.checks.push(label); };
const wait = async (check, label) => {
  for (const end = Date.now() + 15000; Date.now() < end;) {
    if (await check()) return;
    await delay(50);
  }
  throw Error('Timed out waiting for ' + label);
};
const cleanups = [], fixture = { after: cleanup => cleanups.push(cleanup) };
const tools = {
  'scene.update': 'sceneCreate', 'behavior.create': 'sceneBehaviorCreate', 'audio.create': 'sceneAudioCreate',
  'animation.create': 'sceneAnimationCreate', 'physics2d.create': 'scenePhysics2DCreate',
  'camera2d.create': 'sceneCamera2D', 'hud2d.create': 'sceneHUD2D',
};
const selector = command => '[data-author-command="' + command + '"]';
let socket, captureFailure;
try {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-independent-host-'));
  fixture.after(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  const { root, scenePath } = await behaviorFixture(fixture);
  const read = file => fs.readFile(path.join(root, file), 'utf8');
  const workspace = JSON.parse(await read('workspace.json'));
  workspace.documentTypes.push({ id: 'document', label: 'Document / 文档', directory: '', parserProfile: 'structured' });
  await fs.writeFile(path.join(root, 'workspace.json'), json(workspace));
  await fs.mkdir(path.join(root, 'documents/cameras'), { recursive: true });
  const cameraPath = 'documents/cameras/independent.json', recordPath = 'metadata/documents/' + sceneId + '.json';
  const authorFiles = async () => Object.fromEntries(Object.entries(await fingerprint(root)).filter(([name]) =>
    name === 'workspace.json' || /^(documents|metadata|assets|templates)\//.test(name)));
  const changed = (before, after) => [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(key => before[key] !== after[key]).sort();
  const env = { ...process.env, VIENTO_APP_ROOT: appRoot, VIENTO_WORKSPACE_ROOT: root, VIENTO_DISABLE_PROJECT_BUILD: '1',
    XDG_CACHE_HOME: path.join(temporary, 'cache'), XDG_CONFIG_HOME: path.join(temporary, 'config'), XDG_DATA_HOME: path.join(temporary, 'data') };
  for (const key of ['VIENTO_SESSION_TOKEN', 'VIENTO_PREFERENCES_PATH', 'VIENTO_EXECUTION_BACKEND',
    'VIENTO_GODOT_BIN', 'VIENTO_BEVY_BIN', 'VIENTO_BEVY_RUST_CARGO']) delete env[key];
  await runCommand(process.execPath, [path.join(appRoot, 'scripts/ops/rebuild.mjs')], { cwd: appRoot, env });
  const base = await serve(fixture, appRoot, env);
  const capabilities = (await request(base, '/api/capabilities')).data;
  verify(capabilities.projectBuild === false && capabilities.semanticProjection === true,
    'The actual server exposes World queries with Build disabled.');
  const before = await authorFiles();
  report.before = before;
  const initialScene = await read(scenePath), initialRecord = await read(recordPath);
  assert.ok(initialRecord.includes('900719925474099312345'));
  const profile = path.join(temporary, 'chrome');
  await fs.mkdir(profile);
  const chrome = spawn(process.argv[2] || '/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu',
    '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + profile, '--remote-debugging-port=0',
    '--window-size=1440,1080', 'about:blank'], { stdio: 'ignore' });
  fixture.after(async () => {
    if (chrome.exitCode === null && chrome.signalCode === null) {
      const exited = once(chrome, 'exit'); chrome.kill(); await exited;
    }
  });
  let port;
  await wait(async () => {
    try { port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; return Boolean(port); }
    catch { return false; }
  }, 'Chrome');
  const pages = await fetch('http://127.0.0.1:' + port + '/json/list').then(response => response.json());
  socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
  await once(socket, 'open');
  const pending = new Map(), requestsById = new Map();
  let sequence = 0;
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++sequence; pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  socket.addEventListener('message', event => {
    const { id, method, params, error, result } = JSON.parse(event.data);
    if (id) {
      const target = pending.get(id); pending.delete(id);
      if (error) target?.reject(Error(error.message)); else target?.resolve(result);
    } else if (method === 'Runtime.exceptionThrown') report.errors.push(params.exceptionDetails);
    else if (method === 'Page.javascriptDialogOpening') void call('Page.handleJavaScriptDialog', { accept: true });
    else if (method === 'Network.responseReceived') {
      const entry = requestsById.get(params.requestId);
      if (entry) entry.status = params.response.status;
    } else if (method === 'Network.requestWillBeSent') {
      const req = params.request, url = new URL(req.url);
      if (url.pathname.startsWith('/api/')) {
        const entry = { path: url.pathname, method: req.method };
        if (req.postData && req.postData.startsWith('{')) {
          const { action, command, mode, objectId } = JSON.parse(req.postData);
          Object.assign(entry, { action, command, mode, objectId });
        }
        requestsById.set(params.requestId, entry);
        report.requests.push(entry);
      }
    }
  });
  const evaluate = async expression => {
    const reply = await call('Runtime.evaluate', { expression: '(async () => (' + expression + '))()', awaitPromise: true, returnByValue: true });
    if (reply.exceptionDetails) throw Error(JSON.stringify(reply.exceptionDetails));
    return reply.result.value;
  };
  const el = target => 'document.querySelector(' + JSON.stringify(target) + ')';
  const ready = target => wait(() => evaluate(el(target) + '?.checkVisibility() && !' + el(target) + '.disabled'), target);
  const click = async target => { await ready(target); await evaluate(el(target) + '.click()'); };
  const input = (target, value) => evaluate(`(() => { const input = ${el(target)}; input.value = ${JSON.stringify(value)};
    input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const screenshot = async name => {
    const result = await call('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(path.join(output, name), Buffer.from(result.data, 'base64')); report.screenshots.push(name);
  };
  captureFailure = async () => {
    await screenshot('failure.png');
    report.failurePage = await evaluate("[...document.querySelectorAll('dialog[open]')].map(d=>({id:d.id,text:d.innerText.slice(0,3500)}))");
  };
  await call('Runtime.enable'); await call('Page.enable'); await call('Network.enable');
  report.browser = (await call('Browser.getVersion')).product;
  await call('Page.navigate', { url: base + '/web/?mode=edit&authoring-smoke=disabled-build' });
  await wait(() => evaluate(`import('/web/modules/app-state.js').then(({appState:s}) =>
    s.editBackendAvailable && s.workspace?.id === ${JSON.stringify(workspace.id)} && s.docs.some(doc => doc.id === ${JSON.stringify(sceneId)})
    && !s.isLoadingSource && !s.isLoadingTemplate && !s.isLoadingFields)`), 'editor');
  await click('#worldBrowserBtn');
  verify(await evaluate("!document.querySelector('#projectBuildBtn')?.checkVisibility()"), 'The Build button is unavailable in this session.');
  const settled = prefix => wait(() => evaluate(`${el('#' + prefix + 'Dialog')}?.open
    && ${el('#' + prefix + 'Dialog')}.getAttribute('aria-busy') === 'false'`), prefix);
  const cancel = async prefix => {
    await click('#' + prefix + 'Cancel');
    await wait(() => evaluate(`!${el('#' + prefix + 'Dialog')}.open && document.querySelector('#worldBrowserDialog').open`), 'World return');
  };
  await click('#worldSceneCreate');
  await settled('sceneCreate');
  await ready('#sceneCreateName');
  await cancel('sceneCreate');
  assert.deepEqual(await authorFiles(), before);
  report.checks.push('The independent New Scene form can be opened and cancelled without writing.');
  await ready('#worldSearch');
  await input('#worldSearch', sceneId);
  await click('#worldObjects button.world-object');
  const expand = async () => {
    await ready('#worldObjectActions');
    if (await evaluate("document.querySelector('#worldObjectActionList').hidden")) await click('#worldObjectActions');
    await ready(selector('camera2d.create'));
  };
  const inspect = async () => {
    await expand();
    const url = '/api/world?' + new URLSearchParams({ command: 'object.actions', objectId: sceneId });
    const { status, data } = await request(base, url);
    assert.equal(status, 200);
    assert.equal(data.objectId, sceneId);
    assert.equal(data.targetKind, 'scene2d');
    assert.equal(data.sourceRevision, 'sha256:' + hash(initialScene));
    assert.deepEqual(data.actions.filter(row => row.id.startsWith('build.')).map(row => row.reason),
      ['build-unavailable', 'build-unavailable', 'build-unavailable']);
    assert.deepEqual(data.authoring.map(row => row.command).sort(), Object.keys(tools).sort());
    assert.ok(data.authoring.every(row => row.reason === null));
    const shown = await evaluate(`[...document.querySelectorAll('#worldObjectActionList [data-author-command]')]
      .filter(button => button.checkVisibility() && !button.disabled).map(button => button.dataset.authorCommand).sort()`);
    assert.deepEqual(shown, Object.keys(tools).sort());
    if (env.VIENTO_LESELANG_WORKER) {
      const payload = { action: 'run', scope: 'object-actions', source: 'fn main(id: string) = studio.object.actions(object_id: id)',
        arguments: { id: sceneId }, expectedWorldId: data.worldId, expectedRevision: data.revision };
      const run = await evaluate(`(await import('/web/modules/app-doc-service.js')).requestLeselangControl(${JSON.stringify(payload)})`);
      assert.equal(run.status, 'verified');
      assert.deepEqual(run.proposals, []);
      assert.deepEqual(JSON.parse(run.report.result.value), data);
    }
    return data;
  };
  if (env.VIENTO_LESELANG_WORKER) report.workerSha256 = hash(await fs.readFile(env.VIENTO_LESELANG_WORKER));
  else report.limitations.push('No explicit Lese worker configured. The VM comparison was skipped.');
  report.initialActions = await inspect();
  report.checks.push('All seven authoring tools are available while planning, generation and execution are disabled.');
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  for (const language of ['zh-CN', 'en', 'ja']) {
    await evaluate(`(await import('/web/i18n/index.js')).applyLanguage(${JSON.stringify(language)})`);
    await ready(selector('camera2d.create'));
    const layout = await evaluate(`(() => {
      const panel = document.querySelector('#worldObjectActionList');
      panel.querySelector('[data-author-command="animation.create"]').scrollIntoView({ block: 'center' });
      const buttons = [...panel.querySelectorAll('[data-author-command]')];
      return { viewport: innerWidth, width: panel.clientWidth, content: panel.scrollWidth,
        labels: buttons.map(b => b.textContent), fits: buttons.every(b => {
          const rect = b.getBoundingClientRect();
          return rect.width > 0 && rect.left >= 0 && rect.right <= innerWidth && b.scrollWidth <= b.clientWidth + 1;
        }) };
    })()`);
    report.layouts[language] = layout;
    verify(layout.viewport === 390 && layout.width >= layout.content - 1 && layout.labels.length === 7 && layout.fits,
      language + ' authoring tools fit at 390 pixels.');
    await screenshot('scene-tools-' + language + '-390.png');
  }
  assert.notDeepEqual(report.layouts.en.labels, report.layouts['zh-CN'].labels);
  assert.notDeepEqual(report.layouts.ja.labels, report.layouts['zh-CN'].labels);
  await call('Emulation.clearDeviceMetricsOverride');
  const open = async command => {
    await expand();
    await click(selector(command));
    await settled(tools[command]);
    assert.equal(await evaluate(`document.querySelectorAll('#${tools[command]}Dialog').length`), 1);
  };
  for (const [command, prefix] of Object.entries(tools)) {
    if (command === 'camera2d.create') continue;
    await open(command);
    if (command === 'scene.update') assert.equal(await evaluate("document.querySelector('#sceneCreateName').value"), JSON.parse(initialScene).title);
    if (command === 'hud2d.create') await ready('#sceneHUD2DCheck');
    await cancel(prefix);
    assert.deepEqual(await authorFiles(), before);
    report.checks.push(command + ' returned to the World without changing the author files.');
  }

  const reviewCamera = async x => {
    await input('#sceneCamera2DX', String(x));
    assert.equal(await evaluate("document.querySelector('#sceneCamera2DSave').disabled"), true);
    await click('#sceneCamera2DCheck');
    await ready('#sceneCamera2DSave');
    const text = await evaluate("document.querySelector('#sceneCamera2DText').textContent");
    const camera = JSON.parse(text);
    assert.equal(camera.sceneObjectId, sceneId);
    assert.deepEqual(camera.camera.center, [x, JSON.parse(initialScene).viewport[1] / 2]);
    return text;
  };
  const saveCamera = async text => {
    await click('#sceneCamera2DSave');
    await wait(async () => {
      try { return await read(cameraPath) === text; } catch (error) { if (error.code !== 'ENOENT') throw error; return false; }
    }, 'reviewed camera bytes');
    await settled('sceneCamera2D');
    await ready('#sceneCamera2DCheck');
    assert.equal(await evaluate("document.querySelector('#sceneCamera2DLocation').hidden"), true);
    await cancel('sceneCamera2D');
  };
  await open('camera2d.create');
  await ready('#sceneCamera2DPath');
  await input('#sceneCamera2DPath', cameraPath);
  const reviewed = await reviewCamera(352);
  assert.deepEqual(await authorFiles(), before);
  await saveCamera(reviewed);
  const created = await authorFiles();
  const posts = report.requests.filter(item => item.command === 'camera2d.create');
  assert.deepEqual(posts.map(item => item.mode), ['preview', 'apply']);
  const cameraId = posts[0].objectId;
  assert.equal(posts[1].objectId, cameraId);
  const cameraRecord = 'metadata/documents/' + cameraId + '.json';
  const registration = JSON.parse(await read(cameraRecord));
  assert.equal(registration.id, cameraId);
  assert.equal(registration.sourcePath, cameraPath);
  assert.deepEqual(registration.relations, [{ kind: 'references', targetId: sceneId, slot: 'scene' }]);
  const savedRecord = await read(recordPath);
  assert.deepEqual(JSON.parse(savedRecord).relations, [...JSON.parse(initialRecord).relations,
    { kind: 'references', targetId: cameraId, slot: 'camera2d' }]);
  assert.ok(savedRecord.includes('900719925474099312345'));
  assert.deepEqual(changed(before, created), [cameraPath, cameraRecord, recordPath].sort());
  report.created = created;
  report.checks.push('Camera preview changed nothing. Explicit creation wrote the reviewed source, its registration and one scene relation.');

  await open('camera2d.create');
  await ready('#sceneCamera2DCheck');
  assert.equal(await evaluate("document.querySelector('#sceneCamera2DX').value"), '352');
  const updatedText = await reviewCamera(288);
  assert.deepEqual(await authorFiles(), created);
  await saveCamera(updatedText);
  report.finalActions = await inspect();
  assert.notEqual(report.finalActions.revision, report.initialActions.revision);
  assert.equal(report.finalActions.worldId, report.initialActions.worldId);
  if (report.workerSha256) report.checks.push('The Rust Lese VM matched both complete action directories with zero proposals.');
  await open('camera2d.create');
  await ready('#sceneCamera2DCheck');
  assert.equal(await evaluate("document.querySelector('#sceneCamera2DX').value"), '288');
  await cancel('sceneCamera2D');
  await click('#worldClose');
  report.after = await authorFiles();
  assert.deepEqual(changed(created, report.after), [cameraPath]);
  assert.equal(await read(scenePath), initialScene);
  assert.equal(await read(cameraPath), updatedText);
  for (const kind of ['behavior', 'audio', 'animation', 'physics2d']) {
    assert.ok(report.requests.some(item => item.path === '/api/scene-' + kind + '-creation' && item.status === 200), kind);
  }
  const documentCalls = report.requests.filter(item => item.path === '/api/scene-author-document');
  assert.ok(documentCalls.every(item => item.status === 200));
  assert.ok(documentCalls.some(item => item.action === 'camera2d-inspect'));
  assert.ok(documentCalls.some(item => item.action === 'hud2d-inspect'));
  assert.equal(documentCalls.filter(item => item.action === 'camera2d-save').length, 1);
  report.checks.push('A subsequent reviewed camera edit changed only the camera source. Its new value survived reopening.');
  verify(!report.requests.some(item => item.path.startsWith('/api/project-build')), 'No project build requests were made.');
  assert.deepEqual(report.errors, []);
  report.status = 'passed';
} catch (error) {
  report.status = 'failed'; report.failure = String(error.stack || error);
  await captureFailure?.().catch(() => {});
  process.exitCode = 1;
} finally {
  socket?.close();
  for (const cleanup of cleanups.reverse()) await cleanup();
  report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'browser.json'), json(report));
  console.log(json({ status: report.status, checks: report.checks, failure: report.failure, errors: report.errors }));
}
