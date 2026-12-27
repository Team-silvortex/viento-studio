// Actual Chrome + HTTP Studio + optional explicit Rust Lese worker. Disposable
// drama author files only; capability observation itself must perform no writes.
import { editorHostInputs } from './helpers/editor-host-inputs.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID, createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { request, serve } from './helpers.mjs';
import { runCommand } from '../lib/process.mjs';
import { createWorldCommandService } from '../adapters/node-world-commands.mjs';
import { createWorldQueryService } from '../adapters/node-world-projection.mjs';
import { registerWorkspace } from '../lib/workspace.mjs';
import { PROJECT_TEMPLATE_CATALOG, WORKSPACE_LAYOUT } from '../lib/project-layout.mjs';
const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const output = path.resolve(process.env.VIENTO_PROJECT_CAPABILITIES_BROWSER_OUTPUT || `/tmp/viento-project-capabilities-browser-${Date.now()}`);
if (!output.startsWith('/tmp/')) throw Error('Use a new evidence directory under /tmp.');
await fs.mkdir(output, { recursive: true }); if ((await fs.readdir(output)).length) throw Error('Use an empty evidence directory.');
const hash = bytes => createHash('sha256').update(bytes).digest('hex'), json = value => JSON.stringify(value, null, 2) + '\n';
const cleanups = [], fixture = { after: cleanup => cleanups.push(cleanup) };
const sourceFiles = editorHostInputs(['engine/project-capabilities.mjs', 'engine/studio-modules.mjs', 'engine/world-query.mjs', 'scripts/adapters/node-world-projection.mjs', 'scripts/adapters/node-world-snapshot.mjs',
  'engine/object-actions.mjs', 'engine/saved-query-data.mjs', 'web/modules/app-object-actions.js', 'web/modules/app-world-browser.js',
  'web/modules/app-runtime.js', 'web/world-browser.css', 'scripts/world.mjs', 'scripts/lib/doc-server-routes.mjs',
  'scripts/lib/leselang-service.mjs', 'engine/leselang-control.mjs', 'engine/leselang-control-manifest.mjs',
  'web/modules/app-project-capabilities.js', 'web/modules/app-project-settings.js', 'web/editor-layout.css', 'web/i18n/en.js', 'web/i18n/ja.js', 'scripts/tests/project-capabilities-smoke.mjs']);
const sourceHashes = async () => Object.fromEntries(await Promise.all(sourceFiles.map(async name => [name, hash(await fs.readFile(path.join(appRoot, name)))])));
const report = { startedAt: new Date().toISOString(), status: 'running', node: process.version, checks: [], screenshots: [], errors: [], requests: [], layouts: {}, limitations: [
  'Actual Chrome and local HTTP editor; no installed Tauri, Android or game engine execution claim.',
  'The driver seeds a disposable drama workspace. Author profiles are changed only by explicit test fixture writes for absent/null/future-schema phases.',
  'Late-response probes hold only project.capabilities and object.actions GETs and mask transport cancellation. The real controllers decide whether to show those replies.',
  'Workspace replacement is an explicit browser-state test probe, not a claim of ordinary project switching while a modal is open.',
] };
const verify = (condition, label) => { assert.ok(condition, label); report.checks.push(label); };
const wait = async (check, label, budget = 45000) => { for (const end = Date.now() + budget; Date.now() < end;) { if (await check()) return; await delay(60); } throw Error(`Timed out: ${label}`); };
let socket, captureFailure;
try {
  report.sourcesBefore = await sourceHashes();
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-capability-browser-author-'));
  cleanups.push(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  const root = path.join(temporary, 'workspace'), template = PROJECT_TEMPLATE_CATALOG.templates.find(value => value.packageId === 'org.viento.oc-drama');
  const write = async (name, content) => { const file = path.join(root, name); await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, content); };
  for (const folder of ['documents', 'templates', 'metadata/documents', 'metadata/assets', 'assets']) await fs.mkdir(path.join(root, folder), { recursive: true });
  const requirements = { format: 'viento-studio-profile', schemaVersion: 1, required: [
    { capability: 'document.edit', apiVersion: 1 }, { capability: 'robotics.motion', apiVersion: 1 },
  ], optional: [{ capability: 'language.json', apiVersion: 2 }] };
  let manifest = { format: 'viento-workspace', version: 3, id: randomUUID(), name: 'Capability requirements 剧本', createdAt: 0,
    ...WORKSPACE_LAYOUT, documentTypes: template.documentTypes, projectTemplate: { packageId: template.packageId, version: template.version }, studioProfile: requirements };
  await write('workspace.json', json(manifest)); for (const [name, content] of Object.entries(template.templates)) await write(`templates/${name}`, content);
  await registerWorkspace(root);
  const query = createWorldQueryService(root), execute = createWorldCommandService(root), view = await query({ command: 'world.inspect' });
  const sourcePath = 'documents/scenes/dialogue.md', original = '\ufeff# 第一场 / First scene\r\n\r\n00:00:01:12\r\n\r\n人物甲：你是谁？\r\n\r\n人物乙：旅人。\r\n\r\n人物甲：我也是。\r\n';
  const objectId = randomUUID(); await execute({ command: 'object.create', mode: 'apply', worldId: view.worldId, baseRevision: view.revision,
    actorRef: { kind: 'tool', id: 'project-capabilities-smoke' }, objectId, documentType: 'scene', sourcePath, content: original });
  const sceneId = randomUUID(), sceneContent = JSON.stringify({
    format: 'viento-scene2d', schemaVersion: 1, title: 'Stage', viewport: [640, 480], background: '#101820',
    actors: [{ objectId, position: [200, 180], size: [32, 32], color: '#eeeeee', speed: 100, controls: 'arrows' }],
  });
  await execute({ command: 'scene.create', mode: 'apply', worldId: view.worldId, baseRevision: (await query()).revision,
    actorRef: { kind: 'tool', id: 'project-capabilities-smoke' }, objectId: sceneId, documentType: 'document', sourcePath: 'documents/scenes/stage.json', content: sceneContent });
  const fingerprints = async () => { const result = {}; for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) if (entry.isFile()) {
    const name = path.relative(root, path.join(entry.parentPath || entry.path, entry.name));
    if (name.startsWith('.viento/cache/') || name.endsWith('.lock')) continue; result[name] = hash(await fs.readFile(path.join(root, name)));
  } return Object.fromEntries(Object.entries(result).sort()); };
  const env = { ...process.env, VIENTO_APP_ROOT: appRoot, VIENTO_WORKSPACE_ROOT: root,
    XDG_CACHE_HOME: path.join(temporary, 'cache'), XDG_CONFIG_HOME: path.join(temporary, 'config'), XDG_DATA_HOME: path.join(temporary, 'data') };
  for (const key of ['VIENTO_SESSION_TOKEN', 'VIENTO_PREFERENCES_PATH', 'VIENTO_GODOT_BIN', 'VIENTO_BEVY_BIN', 'VIENTO_EXECUTION_BACKEND']) delete env[key];
  env.VIENTO_GODOT_BIN = path.join(temporary, 'missing-godot');
  await runCommand(process.execPath, [path.join(appRoot, 'scripts/ops/rebuild.mjs')], { cwd: appRoot, env });
  const base = await serve(fixture, appRoot, env), before = await fingerprints(); report.authorBefore = before;
  const expected = await query({ command: 'project.capabilities' }); report.expected = expected;
  const browserProfile = path.join(temporary, 'chrome'); await fs.mkdir(browserProfile);
  const chrome = spawn(process.argv[2] || '/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${browserProfile}`, '--remote-debugging-port=0', '--window-size=1440,1080', 'about:blank'], { stdio: 'ignore' });
  cleanups.push(async () => { if (chrome.exitCode === null && chrome.signalCode === null) { const exited = once(chrome, 'exit'); chrome.kill(); await exited; } });
  let port; await wait(async () => { try { port = (await fs.readFile(path.join(browserProfile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; return Boolean(port); } catch { return false; } }, 'Chrome');
  const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json());
  socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl); await once(socket, 'open');
  const pending = new Map(); let sequence = 0, interception = null, held = null;
  const call = (method, params = {}) => new Promise((resolve, reject) => { const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  socket.addEventListener('message', event => {
    const value = JSON.parse(event.data);
    if (value.id) { const target = pending.get(value.id); pending.delete(value.id); value.error ? target?.reject(new Error(value.error.message)) : target?.resolve(value.result); }
    else if (value.method === 'Runtime.exceptionThrown') report.errors.push(value.params.exceptionDetails);
    else if (value.method === 'Page.javascriptDialogOpening') void call('Page.handleJavaScriptDialog', { accept: true });
    else if (value.method === 'Network.requestWillBeSent' && new URL(value.params.request.url).pathname.startsWith('/api/')) {
      const request = value.params.request; report.requests.push({ url: new URL(request.url).pathname + new URL(request.url).search, method: request.method, ...(request.postData ? { body: JSON.parse(request.postData) } : {}) });
    } else if (value.method === 'Fetch.requestPaused') {
      const pause = value.params, command = new URL(pause.request.url).searchParams.get('command');
      if (interception && command === (interception === 'late-selection' ? 'object.actions' : 'project.capabilities')) { held = pause; interception = null; }
      else void call('Fetch.continueRequest', { requestId: pause.requestId });
    }
  });
  const evaluate = async expression => { const result = await call('Runtime.evaluate', { expression: `(async () => (${expression}))()`, awaitPromise: true, returnByValue: true }); if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails)); return result.result.value; };
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const input = (selector, value, event = 'input') => evaluate(`(() => { const target = document.querySelector(${JSON.stringify(selector)}); target.value = ${JSON.stringify(value)}; target.dispatchEvent(new Event(${JSON.stringify(event)}, { bubbles: true })); })()`);
  const state = expression => evaluate(`(await import('/web/modules/app-state.js')).appState.${expression}`);
  const screenshot = async name => { const result = await call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(output, name), Buffer.from(result.data, 'base64')); report.screenshots.push(name); };
  captureFailure = async () => { await screenshot('failure.png'); report.failurePage = await evaluate("({text:document.body.innerText,status:document.querySelector('#projectCapabilitiesStatus')?.textContent,open:document.querySelector('#projectSettingsDialog')?.open})"); };
  await call('Runtime.enable'); await call('Page.enable'); await call('Network.enable'); report.browser = (await call('Browser.getVersion')).product;
  await call('Page.navigate', { url: `${base}/web/?mode=edit&capabilities-smoke=actual-http` });
  await wait(() => evaluate(`(() => import('/web/modules/app-state.js').then(({appState}) => appState.editBackendAvailable && appState.workspace?.id === ${JSON.stringify(manifest.id)} && appState.docs.some(doc => doc.id === ${JSON.stringify(objectId)}) && !appState.isLoadingSource && !appState.isLoadingTemplate && !appState.isLoadingFields))()`), 'editor workspace and document ready');
  await wait(() => evaluate("document.querySelector('#projectSettingsBtn')?.checkVisibility()"), 'project settings');
  await click('#projectSettingsBtn'); await wait(() => evaluate("document.querySelector('#projectSettingsDialog')?.open && document.querySelector('#projectTypeFields')?.disabled === false"), 'template configuration');
  verify(!await evaluate("document.querySelector('#projectCapabilities').open"), 'Capability details start folded.');
  verify(report.requests.every(request => !request.url.includes('command=project.capabilities')), 'Ordinary settings opening does not read the full capability directory.');
  await input('#projectTypeList', 'scene', 'change'); const draft = '# Unsaved template / 未保存\n\n人物甲：do not discard';
  await input('#projectTemplateContent', draft); await click('#projectCapabilities > summary');
  await wait(() => evaluate("document.querySelector('#projectCapabilitiesRequests').children.length === 3"), 'saved requirements');
  verify(await evaluate("document.querySelector('#projectTypeList').value === 'scene' && document.querySelector('#projectSettingsDialog').dataset.dirty === 'true'"), 'Reading requirements preserves selected type and dirty state.');
  verify(await evaluate(`document.querySelector('#projectTemplateContent').value === ${JSON.stringify(draft)}`), 'Reading requirements preserves the unsaved template text.');
  const rows = await evaluate("[...document.querySelectorAll('#projectCapabilitiesRequests li')].map(item=>({capability:item.querySelector('code').textContent,status:item.dataset.status,text:item.textContent}))");
  assert.deepEqual(rows.map(({ capability, status }) => ({ capability, status })), expected.plan.requests.map(({ capability, status }) => ({ capability, status })));
  verify(rows.some(row => row.capability === 'robotics.motion' && row.status === 'missing'), 'Unknown requested capabilities remain visible.');
  verify(rows.some(row => row.capability === 'language.json' && row.status === 'version_unsupported'), 'Unsupported interface versions remain visible.');
  verify(await evaluate(`document.querySelector('#projectCapabilitiesOrigin').textContent.includes(${JSON.stringify(expected.revision)})`), 'The view identifies the same saved World revision as the shared query service.');
  await click('#projectCapabilitiesRefresh'); await wait(() => evaluate("document.querySelector('#projectCapabilities').getAttribute('aria-busy') === 'false'"), 'refresh');
  verify(await evaluate(`document.querySelector('#projectTemplateContent').value === ${JSON.stringify(draft)} && document.querySelector('#projectTypeList').value === 'scene'`), 'Explicit refresh preserves template draft and selection.');
  for (const language of ['zh-CN', 'en', 'ja']) {
    await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    await evaluate(`(await import('/web/i18n/index.js')).applyLanguage(${JSON.stringify(language)})`);
    await evaluate("document.querySelector('#projectCapabilities').scrollIntoView({block:'start'})");
    const layout = await evaluate("(() => { const dialog=document.querySelector('#projectSettingsDialog'), rect=dialog.getBoundingClientRect(); return {pageWidth:document.documentElement.scrollWidth,width:innerWidth,left:rect.left,right:rect.right,client:dialog.clientWidth,scroll:dialog.scrollWidth,title:document.querySelector('#projectCapabilities > summary').textContent,note:document.querySelector('#projectCapabilities > p').textContent}; })()");
    verify(layout.left >= 0 && layout.right <= 390 && layout.scroll <= layout.client + 1 && layout.pageWidth <= layout.width, `${language} capability requirements fit a 390px viewport.`);
    verify(await evaluate(`document.querySelector('#projectTemplateContent').value === ${JSON.stringify(draft)} && document.querySelector('#projectSettingsDialog').dataset.dirty === 'true'`), `${language} translation preserves the template draft.`);
    report.layouts[language] = layout; await screenshot(`capabilities-${language}-390.png`);
  }
  assert.deepEqual(await fingerprints(), before); verify(true, 'Read, refresh and translation phases preserve every authored file byte.');
  await call('Fetch.enable', { patterns: [{ urlPattern: '*/api/world?*', requestStage: 'Request' }] });
  interception = 'failure'; await click('#projectCapabilitiesRefresh'); await wait(() => held, 'held capability GET');
  await call('Fetch.fulfillRequest', { requestId: held.requestId, responseCode: 503, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(json({ error: 'Temporary source read failure' })).toString('base64') }); held = null;
  await wait(() => evaluate("document.querySelector('#projectCapabilities').getAttribute('aria-busy') === 'false'"), 'local read failure');
  verify(await evaluate("!document.querySelector('#projectTemplateSave').disabled && !document.querySelector('#projectSettingsClose').disabled && !document.querySelector('#projectCapabilitiesRefresh').disabled"), 'A capability read failure does not block template editing, close or retry.');
  verify(await evaluate(`document.querySelector('#projectTemplateContent').value === ${JSON.stringify(draft)}`), 'A capability read failure preserves the author draft.');
  await click('#projectCapabilitiesRefresh'); await wait(() => evaluate("document.querySelector('#projectCapabilitiesRequests').children.length === 3"), 'retry');
  await evaluate("(() => { const originalFetch=window.fetch; window.fetch=(url,options={})=>['project.capabilities','object.actions'].includes(new URL(url,location.href).searchParams.get('command'))?originalFetch(url,(({signal,...rest})=>rest)(options)):originalFetch(url,options); })()");
  report.cancellationProbe = 'Only capability and object action GET cancellation is ignored by the test transport.';
  interception = 'late-close'; await click('#projectCapabilitiesRefresh'); await wait(() => held, 'late capability GET');
  const old = held; held = null; const oldBody = await fetch(old.request.url).then(response => response.text());
  await click('#projectSettingsClose'); await wait(() => evaluate("!document.querySelector('#projectSettingsDialog').open"), 'close with explicit discard');
  await click('#projectSettingsBtn'); await wait(() => evaluate("document.querySelector('#projectSettingsDialog').open && document.querySelector('#projectTypeFields').disabled === false"), 'reopen');
  await call('Fetch.fulfillRequest', { requestId: old.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(oldBody).toString('base64') });
  await delay(120);
  verify(await evaluate("!document.querySelector('#projectCapabilities').open && document.querySelector('#projectCapabilitiesRequests').children.length === 0"), 'A late successful response cannot populate reopened settings.');
  await click('#projectCapabilities > summary'); await wait(() => evaluate("document.querySelector('#projectCapabilitiesRequests').children.length === 3"), 'new session read');
  interception = 'workspace-replacement'; await click('#projectCapabilitiesRefresh'); await wait(() => held, 'workspace replacement GET');
  const replaced = held; held = null; const replacedBody = await fetch(replaced.request.url).then(response => response.text());
  await evaluate("(() => import('/web/modules/app-state.js').then(({appState})=>{window.__capabilityOriginalWorkspace=appState.workspace;appState.workspace=structuredClone(appState.workspace);} ))()");
  await call('Fetch.fulfillRequest', { requestId: replaced.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(replacedBody).toString('base64') });
  await wait(() => evaluate("document.querySelector('#projectCapabilities').getAttribute('aria-busy') === 'false'"), 'replaced workspace response ignored');
  verify(await evaluate("document.querySelector('#projectCapabilitiesRequests').children.length === 0"), 'Replacing the workspace object invalidates an in-flight response even with the same project ID.');
  await evaluate("(() => import('/web/modules/app-state.js').then(({appState})=>{appState.workspace=window.__capabilityOriginalWorkspace;delete window.__capabilityOriginalWorkspace;} ))()");
  await click('#projectSettingsClose'); await click('#projectSettingsBtn'); await wait(() => evaluate("document.querySelector('#projectSettingsDialog').open && document.querySelector('#projectTypeFields').disabled === false"), 'fresh profile session');
  await click('#projectCapabilities > summary'); await wait(() => evaluate("document.querySelector('#projectCapabilitiesRequests').children.length === 3"), 'fresh valid profile');
  assert.deepEqual(await fingerprints(), before); verify(true, 'Failures, retries, late responses and workspace replacement perform zero authored writes.');
  report.profileStates = [];
  for (const [kind, declaration] of [['absent', undefined], ['invalid-null', null], ['invalid-future', { ...requirements, schemaVersion: 8 }], ['valid-empty', { ...requirements, required: [], optional: [] }]]) {
    const next = { ...manifest }; if (kind === 'absent') delete next.studioProfile; else next.studioProfile = declaration;
    await write('workspace.json', json(next)); const staged = await fingerprints();
    const directory = await query({ command: 'project.capabilities' });
    await click('#projectCapabilitiesRefresh'); await wait(() => evaluate("document.querySelector('#projectCapabilities').getAttribute('aria-busy') === 'false'"), kind);
    verify(await evaluate(`document.querySelector('#projectCapabilitiesOrigin').textContent.includes(${JSON.stringify(directory.revision)})`), `${kind} refresh is bound to its new saved revision.`);
    verify(await evaluate("document.querySelectorAll('#projectCapabilitiesRequests code').length === 0 && !document.querySelector('#projectTemplateSave').disabled"), `${kind} does not prevent template editing.`);
    assert.deepEqual(await fingerprints(), staged); report.profileStates.push({ kind, state: directory.profileState, status: await evaluate("document.querySelector('#projectCapabilitiesStatus').textContent") });
  }
  await write('workspace.json', json(manifest)); const restored = await fingerprints(); assert.deepEqual(restored, before);
  await click('#projectSettingsClose');

  // A prose scene and explicit Scene2D coexist. Observe the actual World controller,
  // replay its GET against HTTP, then compare with the CLI on this same revision.
  const selectObject = async id => {
    await input('#worldSearch', id);
    assert.equal(await evaluate("document.querySelectorAll('#worldObjects button.world-object').length"), 1);
    await click('#worldObjects button.world-object');
    assert.equal(await evaluate("document.querySelector('#worldObjectActions')?.disabled"), false);
    assert.deepEqual(await readRows(), []);
  };
  const readRows = () => evaluate(`[...document.querySelectorAll('#worldObjectActionList [data-action-id]')].map(row =>
    ({id:row.dataset.actionId, output:row.dataset.actionOutput, status:row.dataset.actionStatus, reason:row.dataset.actionReason || null}))`);
  const actionRequests = () => report.requests.filter(request => request.url.includes('command=object.actions'));
  const inspectActions = async (id, targetKind, content) => {
    await selectObject(id);
    const count = actionRequests().length;
    await click('#worldObjectActions');
    await wait(() => evaluate("document.querySelector('#worldObjectActionList [data-action-id]')?.checkVisibility()"), targetKind + ' actions visible');
    assert.equal(actionRequests().length, count + 1);
    const { url, method } = actionRequests().at(-1);
    assert.equal(method, 'GET');
    assert.deepEqual(Object.fromEntries(new URL(url, base).searchParams), { command: 'object.actions', objectId: id, expectedRevision: expected.revision });
    const response = await request(base, url);
    assert.equal(response.status, 200);
    const actions = response.data;
    assert.equal(actions.worldId, expected.worldId);
    assert.equal(actions.revision, expected.revision);
    assert.equal(actions.objectId, id);
    assert.equal(actions.targetKind, targetKind);
    assert.equal(actions.sourceRevision, 'sha256:' + hash(content));
    assert.deepEqual(await readRows(), actions.actions);
    const cli = await runCommand(process.execPath, [path.join(appRoot, 'scripts/world.mjs'), '--root', root,
      '--command', 'object.actions', '--object', id, '--revision', expected.revision], { cwd: appRoot, env });
    assert.deepEqual(JSON.parse(cli.stdout), actions);
    return actions;
  };
  await click('#worldBrowserBtn');
  await wait(() => evaluate("document.querySelector('#worldBrowserDialog').open && document.querySelectorAll('#worldObjects button.world-object:enabled').length === 2"), 'both saved objects');
  verify(actionRequests().length === 0, 'Opening the object browser does not eagerly request actions.');
  const documentActions = await inspectActions(objectId, 'document', original);
  assert.deepEqual(documentActions.actions.map(row => row.id).sort(), ['document.html', 'document.markdown', 'workspace.archive']);
  verify(documentActions.actions.every(row => row.status === 'available'), 'A prose document of type scene offers reading copies and an author archive without an engine.');
  const sceneActions = await inspectActions(sceneId, 'scene2d', sceneContent);
  report.objectActions = { document: documentActions, scene2d: sceneActions };
  if (process.platform === 'linux') {
    assert.equal(sceneActions.actions.find(row => row.id === 'build.plan')?.status, 'available');
    for (const id of ['build.generate', 'build.run']) {
      const row = sceneActions.actions.find(row => row.id === id);
      assert.equal(row?.status, 'blocked');
      assert.equal(row.reason, 'tool-missing');
    }
    verify(true, 'A missing tool blocks generation and running, leaving Scene2D planning available.');
  }
  verify(true, 'GUI rows, actual HTTP and the World CLI agree for both saved selections at the same revision.');
  const countBeforeTranslation = actionRequests().length;
  for (const [language, label] of [['zh-CN', '操作与输出'], ['en', 'Actions and outputs'], ['ja', '操作と出力']]) {
    await evaluate(`(await import('/web/i18n/index.js')).applyLanguage(${JSON.stringify(language)})`);
    assert.equal(await evaluate("document.querySelector('#worldObjectActions').textContent"), label);
    assert.deepEqual(await readRows(), sceneActions.actions);
    verify(await evaluate("(() => { const panel=document.querySelector('#worldObjectActionList'); return panel.checkVisibility() && panel.scrollWidth <= panel.clientWidth + 1 && panel.getBoundingClientRect().right <= innerWidth; })()"),
      `${language} preserves the selected actions and fits the 390px view.`);
  }
  assert.equal(actionRequests().length, countBeforeTranslation);
  await evaluate("document.querySelector('#worldObjectActionList').scrollIntoView({block:'center'})");
  await screenshot('object-actions-scene-390.png');

  await selectObject(objectId);
  interception = 'late-selection'; await click('#worldObjectActions'); await wait(() => held, 'held object action GET');
  const late = held; held = null;
  const oldActions = await fetch(late.request.url).then(response => response.text());
  assert.deepEqual(JSON.parse(oldActions).data, documentActions);
  await selectObject(sceneId); await click('#worldObjectActions');
  await wait(async () => (await readRows()).length === sceneActions.actions.length, 'current Scene2D actions');
  await call('Fetch.fulfillRequest', { requestId: late.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'application/json' }], body: Buffer.from(oldActions).toString('base64') });
  await delay(120);
  assert.deepEqual(await readRows(), sceneActions.actions);
  await click('#worldClose');
  assert.deepEqual(await fingerprints(), before);
  verify(true, 'A late prose action response cannot replace Scene2D outputs after switching objects. Every authored byte is unchanged.');

  const worker = process.env.VIENTO_LESELANG_WORKER;
  if (worker) {
    report.worker = { sha256: hash(await fs.readFile(worker)), bytes: (await fs.stat(worker)).size };
    await click('#leselangControlBtn'); await wait(() => evaluate("document.querySelector('#leselangControlRun').disabled === false"), 'real Lese console');
    await input('#leselangControlSource', 'fn main() = studio.project.capabilities.summary()'); await click('#leselangControlRun');
    await wait(() => evaluate("document.querySelector('#leselangControlRun').disabled === false && !document.querySelector('#leselangControlReport').hidden"), 'real Rust Lese read');
    const result = await evaluate("JSON.parse(document.querySelector('#leselangControlResult').textContent)");
    verify(result.profile === 'lese.operations' && result.result.type === 'string', 'The actual Lese console executes the capability read through the Rust worker.');
    const summary = JSON.parse(result.result.value); verify(summary.revision === expected.revision && summary.projectId === manifest.id && summary.hostAvailabilityVerified === false, 'The real Rust VM observes the same saved requirement revision and registered-only scope.');
    report.leseSummary = summary; await screenshot('capabilities-real-lese.png'); await click('#leselangControlClose');
    for (const actions of [documentActions, sceneActions]) {
      const payload = { action: 'run', scope: 'object-actions', source: 'fn main(object: string) = studio.object.actions(object_id: object)',
        arguments: { object: actions.objectId }, expectedWorldId: actions.worldId, expectedRevision: actions.revision };
      const run = await evaluate(`(await import('/web/modules/app-doc-service.js')).requestLeselangControl(${JSON.stringify(payload)})`);
      assert.equal(run.status, 'verified');
      assert.equal(run.scope, 'object-actions');
      assert.deepEqual(run.proposals, []);
      assert.deepEqual(JSON.parse(run.report.result.value), actions);
    }
    verify(true, 'The browser transport and Rust Lese worker return both saved action directories unchanged with zero proposals.');
  } else report.limitations.push('No explicit VIENTO_LESELANG_WORKER was supplied; actual VM execution was not exercised by this browser run.');
  verify(await fs.readFile(path.join(root, sourcePath), 'utf8') === original, 'Original drama BOM, CRLF, timecode and repeated dialogue remain byte-for-byte intact.');
  assert.deepEqual(await fingerprints(), before); report.authorAfter = await fingerprints();
  verify(report.requests.every(request => request.method === 'GET' || request.url === '/api/leselang/run'), 'Only explicit read-only Lese runs issue non-GET requests.');
  assert.deepEqual(report.errors, []); report.sourcesAfter = await sourceHashes(); assert.deepEqual(report.sourcesAfter, report.sourcesBefore); report.status = 'passed';
} catch (error) { report.status = 'failed'; report.failure = String(error.stack || error); await captureFailure?.().catch(() => {}); process.exitCode = 1;
} finally {
  if (socket) socket.close(); for (const cleanup of cleanups.reverse()) await cleanup(); report.finishedAt = new Date().toISOString();
  await fs.writeFile(path.join(output, 'browser.json'), json(report)); console.log(json(report));
}
