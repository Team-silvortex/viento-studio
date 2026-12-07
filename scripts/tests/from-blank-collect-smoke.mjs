// Actual Studio authoring from an initialized official blank workspace.
// Project-library/native picker creation is explicitly outside this browser case.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import '../adapters/node-studio-core.mjs';
import { serve } from './helpers.mjs';
import { runCommand } from '../lib/process.mjs';
import { readRegistry, registerWorkspace } from '../lib/workspace.mjs';
import { PROJECT_TEMPLATE_CATALOG, WORKSPACE_LAYOUT } from '../lib/project-layout.mjs';
import { GODOT_ACTION_SCENE_RETRY_SCRIPT } from '../../engine/godot-scene-retry-script.mjs';
import { captureBuildSnapshot } from '../adapters/node-build-snapshot.mjs';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));

const source = path.resolve(process.env.VIENTO_FROM_BLANK_COLLECT_SOURCE || path.join(appRoot, 'examples/topdown-collect'));
const output = path.resolve(process.env.VIENTO_FROM_BLANK_COLLECT_OUTPUT || `/tmp/viento-from-blank-collect-browser-${Date.now()}`);
if (!output.startsWith('/tmp/')) throw Error('Evidence must use a new directory beneath /tmp.');
await fs.mkdir(output, { recursive: true }); if ((await fs.readdir(output)).length) throw Error('Evidence directory must be empty.');
const hash = value => createHash('sha256').update(value).digest('hex');
async function authorTree(root) {
  const result = {};
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath || entry.path, entry.name), name = path.relative(root, file);
    if (name.split(path.sep).some(part => part.startsWith('.'))) continue;
    result[name] = hash(await fs.readFile(file));
  }
  return Object.fromEntries(Object.entries(result).sort());
}
async function sourceHashes() {
  const result = {};
  for (const folder of ['engine', 'scripts', 'web']) {
    for (const entry of await fs.readdir(path.join(appRoot, folder), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const file = path.join(entry.parentPath || entry.path, entry.name), name = path.relative(appRoot, file);
      if (name.startsWith('scripts/tests/') && !['scripts/tests/from-blank-collect-smoke.mjs', 'scripts/tests/helpers.mjs'].includes(name)) continue;
      result[name] = hash(await fs.readFile(file));
    }
  }
  return Object.fromEntries(Object.entries(result).sort());
}
const cleanups = [], fixture = { after: callback => cleanups.push(callback) };
const report = { startedAt: new Date().toISOString(), steps: [], screenshots: [], errors: [], dialogs: [], layout: {}, stages: [], limitations: [
  'Harness initializes only the official blank template layout with zero documents, assets or registrations. Desktop-library/native-folder project creation and installed Studio are outside this case.',
  'All definitions, scenes, physics, source documents, input map, assembly, HUD and behaviors are created and saved using actual Studio controls. Controller/zone ordinary TXT content is explicitly reused from the public reference; no prepared scene, metadata, registration or behavior is injected.',
  'This is a bounded moving-player/one-collectible author task. Complete Crystal Courtyard, gates, win/loss, sustained execution, persistent progress, installed acceptance and offline delivery remain separate work.',
  'Actual Rust VM pure parameter edits and saved-object reads run through the same HTTP service without author publication. Native keyboard movement and collection are verified by a separate driver.'
] };
const wait = async (check, label, budget = 45000) => { for (const end = Date.now() + budget; Date.now() < end;) { if (await check()) return; await delay(80); } throw Error('Timed out: ' + label); };
let socket, captureFailure, confirmAccept = true;
try {
  report.sourcesBefore = await sourceHashes(); report.driverSha256 = hash(await fs.readFile(fileURLToPath(import.meta.url)));
  report.executionTools = Object.fromEntries(await Promise.all([['leseWorker', process.env.VIENTO_LESELANG_WORKER], ['godot', process.env.VIENTO_GODOT_BIN]].filter(([, file]) => file).map(async ([name, file]) => [name, { path: file, sha256: hash(await fs.readFile(file)) }])));
  report.sampleBefore = await authorTree(source); report.node = { version: process.version, sha256: hash(await fs.readFile(process.execPath)) };
  const sourceTexts = Object.fromEntries(await Promise.all(['controller', 'zone'].map(async name => [name, await fs.readFile(path.join(source, 'documents/scripts', name + '.txt'), 'utf8')])));
  report.reusedAuthorSource = Object.fromEntries(Object.entries(sourceTexts).map(([name, text]) => [name, { sourcePath: 'examples/topdown-collect/documents/scripts/' + name + '.txt', sha256: hash(text), bytes: Buffer.byteLength(text) }]));
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-from-blank-collect-browser-'));
  cleanups.push(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  const author = path.join(temporary, 'author'); await fs.mkdir(author);
  const blank = PROJECT_TEMPLATE_CATALOG.templates.find(row => row.packageId === 'org.viento.blank'); assert.ok(blank);
  const workspace = { format: 'viento-workspace', version: 3, id: randomUUID(), name: 'From blank collection trial', createdAt: 0,
    ...structuredClone(WORKSPACE_LAYOUT), documentTypes: structuredClone(blank.documentTypes) };
  await fs.writeFile(path.join(author, 'workspace.json'), JSON.stringify(workspace, null, 2) + '\n');
  for (const folder of ['documents', 'assets', 'templates', 'metadata/documents', 'metadata/assets']) await fs.mkdir(path.join(author, folder), { recursive: true });
  for (const [name, text] of Object.entries(blank.templates)) await fs.writeFile(path.join(author, 'templates', name), text);
  await registerWorkspace(author);
  const emptyRegistry = await readRegistry(author); assert.deepEqual(emptyRegistry.documents, []); assert.deepEqual(emptyRegistry.assets, []);
  report.initialization = { kind: 'harness-initialized-official-blank-template', templateId: blank.packageId, templateVersion: blank.version, authoredDocuments: 0, registeredDocuments: 0, assets: 0, documentTypes: workspace.documentTypes.map(row => row.id) };
  let definition, tokenDefinition, retryScene, levelScene, mapRecord, assembly, hudRecord, physicsRecord;
  let controllerRecord, zoneRecord, retryRecord, retryBehavior, levelBehavior;
  const env = { ...process.env, VIENTO_APP_ROOT: appRoot, VIENTO_WORKSPACE_ROOT: author,
    ...(process.env.VIENTO_GODOT_BIN ? { VIENTO_GODOT_BIN: process.env.VIENTO_GODOT_BIN } : {}),
    XDG_CACHE_HOME: path.join(temporary, 'cache'), XDG_CONFIG_HOME: path.join(temporary, 'config'), XDG_DATA_HOME: path.join(temporary, 'data') };
  delete env.VIENTO_SESSION_TOKEN; delete env.VIENTO_PREFERENCES_PATH;
  const initial = await authorTree(author); report.emptyAuthorBefore = initial;
  const rebuilt = await runCommand(process.execPath, [path.join(appRoot, 'scripts/ops/rebuild.mjs')], { cwd: appRoot, env });
  assert.equal(rebuilt.code, 0, JSON.stringify(rebuilt)); assert.deepEqual(await authorTree(author), initial);

  const base = await serve(fixture, appRoot, env), profile = path.join(temporary, 'chrome'); await fs.mkdir(profile);
  const chrome = spawn(process.argv[2] || '/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--window-size=1440,1100', 'about:blank'], { stdio: 'ignore' });
  cleanups.push(async () => { if (chrome.exitCode === null && chrome.signalCode === null) { const ended = once(chrome, 'exit'); chrome.kill(); await ended; } });
  let port; await wait(async () => { try { port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; return Boolean(port); } catch { return false; } }, 'Chrome startup');
  const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(value => value.json()); socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl); await once(socket, 'open');
  const requests = new Map(); let sequence = 0;
  const call = (method, params = {}) => new Promise((resolve, reject) => { const id = ++sequence; requests.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  socket.addEventListener('message', event => {
    const value = JSON.parse(event.data);
    if (value.id) { const request = requests.get(value.id); requests.delete(value.id); value.error ? request?.reject(Error(value.error.message)) : request?.resolve(value.result); }
    else if (value.method === 'Runtime.exceptionThrown') report.errors.push(value.params.exceptionDetails);
    else if (value.method === 'Page.javascriptDialogOpening') { report.dialogs.push({ type: value.params.type, message: value.params.message, accepted: confirmAccept }); void call('Page.handleJavaScriptDialog', { accept: confirmAccept }); }
  });
  const evaluate = async expression => { const value = await call('Runtime.evaluate', { expression: `(async()=>(${expression}))()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (value.exceptionDetails) throw Error(JSON.stringify(value.exceptionDetails)); return value.result.value; };
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const fill = (selector, value, event = 'input') => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(e.disabled)throw Error('Cannot fill a disabled ordinary control: '+${JSON.stringify(selector)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true}));})()`);
  const value = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
  const enabled = selector => wait(() => evaluate(`document.querySelector(${JSON.stringify(selector)})?.disabled===false&&!document.querySelector(${JSON.stringify(selector)}).hidden`), selector + ' enabled');
  const screenshot = async name => { const image = await call('Page.captureScreenshot', { format: 'png' }), bytes = Buffer.from(image.data, 'base64'); await fs.writeFile(path.join(output, name), bytes); report.screenshots.push({ name, bytes: bytes.length, sha256: hash(bytes) }); };
  const openDocument = async (record, { behavior = true } = {}) => {
    await wait(() => evaluate(`(()=>{const s=window.__referenceState;return !s.isSaving&&!s.isRebuilding&&!s.isLoadingSource&&s.docs.some(row=>row.id===${JSON.stringify(record.id)})})()`), 'registered document ready');
    const indexPath = await evaluate(`window.__referenceState.docs.find(row=>row.id===${JSON.stringify(record.id)}).path`);
    await wait(() => evaluate(`Array.from(document.querySelectorAll('#docList button[data-path]')).some(row=>row.dataset.path===${JSON.stringify(indexPath)})`), 'sidebar document ready');
    await evaluate(`Array.from(document.querySelectorAll('#docList button[data-path]')).find(row=>row.dataset.path===${JSON.stringify(indexPath)}).click()`);
    await wait(() => evaluate(`window.__referenceState.activePath===${JSON.stringify(indexPath)}&&!window.__referenceState.isLoadingSource`), 'document selected');
    await wait(async () => { const s = await evaluate(`({editing:window.__referenceState.isEditing,source:window.__referenceState.activeEditSource,canEdit:document.querySelector('#docEditBtn')?.disabled===false})`); if (s.editing && (s.source === record.sourcePath || s.source.endsWith('/' + record.sourcePath))) return true; if (!s.editing && s.canEdit) await click('#docEditBtn'); return false; }, 'source edit ready');
    await enabled('#docEditSourceModeBtn'); await click('#docEditSourceModeBtn'); if (behavior) await enabled('#sceneBehaviorsBtn');
  };
  captureFailure = async () => { await screenshot('failure.png'); report.pageFailure = await evaluate(`({text:document.body.innerText,source:document.querySelector('#docSourceEditor')?.value,state:window.__referenceState,creationStatus:document.querySelector('#sceneBehaviorCreateStatus')?.textContent,parameterError:document.querySelector('#sceneBehaviorCreateParameterError')?.textContent,requests:window.__creationParameterRequests})`); };
  await call('Runtime.enable'); await call('Page.enable'); report.browser = (await call('Browser.getVersion')).product;
  await call('Page.addScriptToEvaluateOnNewDocument', { source: "(()=>{window.__creationParameterRequests=[];const original=window.fetch.bind(window);window.fetch=async(input,init)=>{const url=String(input),response=await original(input,init);if(url.includes('/api/scene-behavior-creation')||url.includes('/api/world/commands')){let body=null,result=null;try{body=JSON.parse(init?.body||'null')}catch{}try{result=await response.clone().json()}catch{}window.__creationParameterRequests.push({url,method:init?.method||'GET',body,status:response.status,result});}return response;};})()" });
  await call('Page.navigate', { url: `${base}/web/?mode=edit` });
  await wait(() => evaluate(`document.readyState==='complete'&&(await import('/web/modules/app-state.js')).appState.editBackendAvailable`), 'Studio startup');
  await evaluate(`window.__referenceState=(await import('/web/modules/app-state.js')).appState`);

  const record = async sourcePath => { const rows = (await readRegistry(author)).documents; const found = rows.find(row => row.sourcePath === sourcePath); assert.ok(found, 'saved registration ' + sourcePath); return found; };
  const savedIdle = () => wait(() => evaluate(`!window.__referenceState.isSaving&&!window.__referenceState.isRebuilding&&!window.__referenceState.isLoadingSource&&!window.__referenceState.editHasUnsavedChanges`), 'ordinary save idle');
  const saveOrdinary = async file => { await enabled('#docSaveBtn'); await click('#docSaveBtn'); await wait(async () => { try { return (await readRegistry(author)).documents.some(row => row.sourcePath === file); } catch { return false; } }, 'ordinary registered Save ' + file); await savedIdle(); };
  const closeBuild = async () => { await click('#projectBuildClose'); await wait(() => evaluate(`!document.querySelector('#projectBuildDialog').open`), 'build closed'); };
  const openBuild = async target => { if (!await evaluate(`document.querySelector('#projectBuildDialog').open`)) { await enabled('#projectBuildBtn'); await click('#projectBuildBtn'); } if (target) { await enabled('#projectBuildScene'); await fill('#projectBuildScene', target, 'change'); } };
  let previous = initial;
  const stage = async name => { const after = await authorTree(author), changedPaths = [...new Set([...Object.keys(previous), ...Object.keys(after)])].filter(p => previous[p] !== after[p]).sort(); report.stages.push({ name, changedPaths, hashes: Object.fromEntries(changedPaths.map(p => [p, after[p] || null])) }); previous = after; console.log('Stage: ' + name); return after; };

  async function createDefinition(sourcePath, text) {
    if (await evaluate('window.__referenceState.isEditing')) { await enabled('#docEditBtn'); await click('#docEditBtn'); await wait(() => evaluate('!window.__referenceState.isEditing'), 'leave saved document editing'); }
    const before = await authorTree(author);
    await enabled('#docCreateBtn'); await click('#docCreateBtn'); await wait(() => evaluate(`window.__referenceState.isCreating&&!window.__referenceState.isLoadingTemplate`), 'ordinary document draft');
    await fill('#docCreateTypeSelect', 'document', 'change'); await fill('#docCreatePathInput', sourcePath); await fill('#docSourceEditor', text);
    assert.deepEqual(await authorTree(author), before); await saveOrdinary(sourcePath); assert.equal(await fs.readFile(path.join(author, sourcePath), 'utf8'), text); const saved = await record(sourcePath); await stage('UI ordinary definition Save: ' + sourcePath); return saved;
  }
  definition = await createDefinition('documents/player.md', '# Player\n\nA movable authored character.\n');
  tokenDefinition = await createDefinition('documents/token.md', '# Token\n\nA collectible authored object.\n');
  report.steps.push('Create and ordinarily save Player and Token definitions from the empty generic template.');
  await openBuild();
  async function createScene(title, sourcePath, level) {
    const before = await authorTree(author);
    await enabled('#projectBuildCreateScene'); await click('#projectBuildCreateScene'); await enabled('#sceneCreateCheck');
    await fill('#sceneCreateName', title); await fill('#sceneCreatePath', sourcePath); await fill('#sceneCreateType', 'document', 'change');
    await fill('#sceneCreateBackground', level ? '#122b22' : '#30182c'); await fill('#sceneCreateViewport0', '640'); await fill('#sceneCreateViewport1', '540');
    await fill('#sceneActor0Object', definition.id, 'change'); await fill('#sceneActor0position0', '120'); await fill('#sceneActor0position1', '260');
    await fill('#sceneActor0size0', '32'); await fill('#sceneActor0size1', '32'); await fill('#sceneActor0Color', '#81d8b9');
    await fill('#sceneActor0Controls', level ? 'arrows' : 'none', 'change'); await fill('#sceneActor0Speed', level ? '160' : '0');
    if (level) {
      await click('#sceneCreateAdd'); await fill('#sceneActor1Object', tokenDefinition.id, 'change');
      await fill('#sceneActor1position0', '320'); await fill('#sceneActor1position1', '260'); await fill('#sceneActor1size0', '40'); await fill('#sceneActor1size1', '40');
      await fill('#sceneActor1Color', '#ffd36b'); await fill('#sceneActor1Controls', 'none', 'change'); await fill('#sceneActor1Speed', '0');
    }
    await click('#sceneCreateCheck'); await enabled('#sceneCreateSave'); assert.deepEqual(await authorTree(author), before);
    const reviewedScene = await evaluate(`document.querySelector('#sceneCreateSource').textContent`), declaration = JSON.parse(reviewedScene);
    assert.equal(declaration.schemaVersion, 2); assert.equal(declaration.actors.length, level ? 2 : 1);
    await click('#sceneCreateSave'); await wait(async () => { try { return (await fs.readFile(path.join(author, sourcePath), 'utf8')).includes(title); } catch { return false; } }, 'scene saved: ' + title);
    await enabled('#sceneCreateClose'); await click('#sceneCreateClose'); await wait(() => evaluate(`!document.querySelector('#sceneCreateDialog').open`), 'scene creator closed');
    assert.equal(await fs.readFile(path.join(author, sourcePath), 'utf8'), reviewedScene); const saved = await record(sourcePath); await stage('UI scene creation: ' + title); return { ...saved, declaration };
  }
  retryScene = await createScene('Start collection', 'documents/scenes/start.json', false);
  levelScene = await createScene('Collect one token', 'documents/scenes/level.json', true);
  const playerId = levelScene.declaration.actors[0].instanceId, tokenId = levelScene.declaration.actors[1].instanceId;
  assert.notEqual(playerId, tokenId); await closeBuild();
  async function createScript(name, starter, text) {
    const sourcePath = 'documents/scripts/' + name + '.txt', before = await authorTree(author);
    await enabled('#scriptCreateBtn'); await click('#scriptCreateBtn'); await enabled('#scriptCreateApply');
    await fill('#scriptCreateStarter', starter, 'change'); await fill('#scriptCreateType', 'document', 'change'); await fill('#scriptCreatePath', sourcePath);
    await enabled('#scriptCreateApply'); await click('#scriptCreateApply'); await wait(() => evaluate(`!document.querySelector('#scriptCreateDialog').open&&window.__referenceState.isCreating`), 'ordinary TXT draft');
    if (text) await fill('#docSourceEditor', text);
    assert.deepEqual(await authorTree(author), before); await saveOrdinary(sourcePath); const saved = await record(sourcePath);
    if (text) assert.equal(await fs.readFile(path.join(author, sourcePath), 'utf8'), text);
    await stage('UI ordinary TXT Save: ' + name); return saved;
  }
  controllerRecord = await createScript('controller', 'godot-node', sourceTexts.controller);
  zoneRecord = await createScript('zone', 'godot-node', sourceTexts.zone);
  retryRecord = await createScript('retry', 'godot-action-scene-retry', GODOT_ACTION_SCENE_RETRY_SCRIPT);
  report.steps.push('Create empty Node TXT drafts and use the built-in source editor/ordinary Save for the explicitly reused public controller and zone sources; save the official retry starter separately.');
  await enabled('#inputMapBtn'); await click('#inputMapBtn'); await enabled('#inputMapCheck');
  await fill('#inputMapPath', 'documents/input/keyboard.json'); await fill('#inputMapType', 'document', 'change'); await fill('#inputMapName', 'start_retry');
  await fill('#inputMapKeyChoice', 'Enter', 'change'); await click('#inputMapAddKey'); await fill('#inputMapKeys', 'KeyA', 'change'); await click('#inputMapRemoveKey');
  const beforeMap = await authorTree(author); await click('#inputMapCheck'); await enabled('#inputMapApply'); await click('#inputMapApply');
  await wait(() => evaluate(`!document.querySelector('#inputMapDialog').open&&window.__referenceState.isCreating`), 'input map ordinary draft');
  assert.deepEqual(await authorTree(author), beforeMap); await saveOrdinary('documents/input/keyboard.json'); mapRecord = await record('documents/input/keyboard.json'); assert.deepEqual(JSON.parse(await fs.readFile(path.join(author, mapRecord.sourcePath), 'utf8')).actions, [{ name: 'start_retry', keys: ['Enter'] }]); await stage('UI custom Enter action Save');
  await openBuild(retryScene.id); await enabled('#projectBuildAssembly'); await click('#projectBuildAssembly'); await enabled('#projectAssemblyNew'); await click('#projectAssemblyNew'); await enabled('#projectAssemblyCheck');
  await fill('#projectAssemblyName', 'From blank collection'); await fill('#projectAssemblyPath', 'documents/projects/collect.json'); await fill('#projectAssemblyType', 'document', 'change');
  for (const member of [retryScene, levelScene]) { await fill('#projectAssemblyCandidate', member.id, 'change'); await click('#projectAssemblyAdd'); }
  await fill('#projectAssemblyEntry', retryScene.id, 'change'); await fill('#projectAssemblyInputMap', mapRecord.id, 'change');
  const beforeAssembly = await authorTree(author); await click('#projectAssemblyCheck'); await enabled('#projectAssemblySave'); assert.deepEqual(await authorTree(author), beforeAssembly); const reviewedAssembly = await evaluate(`document.querySelector('#projectAssemblySource').textContent`); await click('#projectAssemblySave');
  await wait(async () => { try { return (await readRegistry(author)).documents.some(row => row.sourcePath === 'documents/projects/collect.json'); } catch { return false; } }, 'assembly saved');
  assembly = await record('documents/projects/collect.json'); assert.equal(await fs.readFile(path.join(author, assembly.sourcePath), 'utf8'), reviewedAssembly); await enabled('#projectAssemblyCancel'); await click('#projectAssemblyCancel'); await wait(() => evaluate(`!document.querySelector('#projectAssemblyDialog').open`), 'assembly closed'); await stage('UI two-scene assembly Save');
  await fill('#projectBuildScene', levelScene.id, 'change'); await enabled('#projectBuildSceneHUD2D'); await click('#projectBuildSceneHUD2D');
  await wait(() => evaluate(`document.querySelector('#sceneHUD2DDialog').open&&document.querySelector('#sceneHUD2DDialog').getAttribute('aria-busy')==='false'&&!document.querySelector('#sceneHUD2DFields').disabled`), 'HUD creation ready');
  await fill('#sceneHUD2DPath', 'documents/hud/level.json'); await fill('#sceneHUD2DType', 'document', 'change');
  for (const [key, prefix, y] of [['score', 'Score: ', '48'], ['health', 'Health: ', '104']]) {
    await click('#sceneHUD2DAddLabel'); await fill('#sceneHUD2DContentKind', 'state', 'change'); await fill('#sceneHUD2DKey', key); await fill('#sceneHUD2DPrefix', prefix); await fill('#sceneHUD2DMissing', 'not initialized');
    await fill('#sceneHUD2DX', '40'); await fill('#sceneHUD2DY', y); await fill('#sceneHUD2DWidth', '400'); await fill('#sceneHUD2DHeight', '48'); await fill('#sceneHUD2DFontSize', '32');
  }
  const beforeHud = await authorTree(author); await enabled('#sceneHUD2DCheck'); await click('#sceneHUD2DCheck'); await enabled('#sceneHUD2DSave'); assert.deepEqual(await authorTree(author), beforeHud);
  const hudText = await evaluate(`document.querySelector('#sceneHUD2DReviewText').textContent`); await click('#sceneHUD2DSave');
  await wait(async () => { try { return await fs.readFile(path.join(author, 'documents/hud/level.json'), 'utf8') === hudText; } catch { return false; } }, 'HUD saved');
  await wait(() => evaluate(`document.querySelector('#sceneHUD2DDialog').getAttribute('aria-busy')==='false'`), 'HUD Save confirmed'); hudRecord = await record('documents/hud/level.json');
  await click('#sceneHUD2DCancel'); await wait(() => evaluate(`!document.querySelector('#sceneHUD2DDialog').open`), 'HUD closed'); await stage('UI score and health HUD Save');

  // The first-physics creator reviews every body before its single atomic Save.
  // No source-editor handoff, unsaved append or second publication is needed.
  await enabled('#projectBuildScenePhysics2D'); await click('#projectBuildScenePhysics2D'); await enabled('#scenePhysics2DCreateWidth');
  await fill('#scenePhysics2DCreateType', 'document', 'change'); await fill('#scenePhysics2DCreatePath', 'documents/physics/level.json');
  await fill('#scenePhysics2DCreateInstance', playerId, 'change'); await fill('#scenePhysics2DCreateKind', 'character', 'change'); await fill('#scenePhysics2DCreateShape', 'box', 'change');
  await fill('#scenePhysics2DCreateWidth', '32'); await fill('#scenePhysics2DCreateHeight', '32'); await fill('#scenePhysics2DCreateLayer', '1'); await fill('#scenePhysics2DCreateMask', '1');
  const playerPhysicsBody = await value('#scenePhysics2DCreateBodies');
  await enabled('#scenePhysics2DCreateAdd'); await click('#scenePhysics2DCreateAdd'); await enabled('#scenePhysics2DCreateInstance');
  const tokenPhysicsBody = await value('#scenePhysics2DCreateBodies'); assert.notEqual(playerPhysicsBody, tokenPhysicsBody);
  await fill('#scenePhysics2DCreateInstance', tokenId, 'change'); await fill('#scenePhysics2DCreateKind', 'sensor', 'change'); await fill('#scenePhysics2DCreateShape', 'box', 'change');
  await fill('#scenePhysics2DCreateWidth', '40'); await fill('#scenePhysics2DCreateHeight', '40'); await fill('#scenePhysics2DCreateLayer', '2'); await fill('#scenePhysics2DCreateMask', '1');
  assert.equal(await evaluate(`document.querySelector('#scenePhysics2DCreateBodies').options.length`), 2);
  await fill('#scenePhysics2DCreateBodies', playerPhysicsBody, 'change'); assert.equal(await value('#scenePhysics2DCreateInstance'), playerId); assert.equal(await value('#scenePhysics2DCreateWidth'), '32'); assert.equal(await value('#scenePhysics2DCreateKind'), 'character');
  await fill('#scenePhysics2DCreateBodies', tokenPhysicsBody, 'change'); assert.equal(await value('#scenePhysics2DCreateInstance'), tokenId); assert.equal(await value('#scenePhysics2DCreateWidth'), '40'); assert.equal(await value('#scenePhysics2DCreateKind'), 'sensor');
  const beforePhysics = await authorTree(author); await click('#scenePhysics2DCreateCheck'); await enabled('#scenePhysics2DCreateSave'); assert.deepEqual(await authorTree(author), beforePhysics);
  const physicalSource = await evaluate(`document.querySelector('#scenePhysics2DCreateSourceText').textContent`), reviewedPhysics = JSON.parse(physicalSource);
  assert.equal(reviewedPhysics.bodies.length, 2);
  assert.deepEqual(reviewedPhysics.bodies.map(row => [row.id, row.instanceId, row.kind, row.shape, row.offset, row.layer, row.mask]), [
    [playerPhysicsBody, playerId, 'character', { kind: 'box', size: [32, 32] }, [0, 0], 1, 1],
    [tokenPhysicsBody, tokenId, 'sensor', { kind: 'box', size: [40, 40] }, [0, 0], 2, 1]
  ]);
  await screenshot('physics-two-bodies-first-create-reviewed-desktop.png');
  report.physicsLayout = {};
  for (const language of ['en', 'ja', 'zh-CN']) {
    await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false }); await evaluate(`(await import('/web/i18n/index.js')).applyLanguage(${JSON.stringify(language)})`);
    await evaluate(`document.querySelector('#scenePhysics2DCreateBodies').scrollIntoView({block:'center'})`);
    const measured = await evaluate(`(()=>{const d=document.querySelector('#scenePhysics2DCreateDialog');return{page:document.documentElement.scrollWidth,width:innerWidth,client:d.clientWidth,scroll:d.scrollWidth,body:document.querySelector('#scenePhysics2DCreateBodies').value,bodyCount:document.querySelector('#scenePhysics2DCreateBodies').options.length,saveDisabled:document.querySelector('#scenePhysics2DCreateSave').disabled}})()`);
    assert.ok(measured.page <= 391 && measured.scroll <= measured.client + 1, JSON.stringify(measured)); assert.equal(measured.body, tokenPhysicsBody); assert.equal(measured.bodyCount, 2); assert.equal(measured.saveDisabled, false); assert.equal(await evaluate(`document.querySelector('#scenePhysics2DCreateSourceText').textContent`), physicalSource);
    report.physicsLayout[language] = measured; await screenshot('physics-two-bodies-first-create-' + language + '-390.png');
  }
  await call('Emulation.clearDeviceMetricsOverride'); await evaluate(`(await import('/web/i18n/index.js')).applyLanguage('en')`);
  await click('#scenePhysics2DCreateSave'); await enabled('#scenePhysics2DCreateOpen'); physicsRecord = await record('documents/physics/level.json'); assert.equal(await fs.readFile(path.join(author, physicsRecord.sourcePath), 'utf8'), physicalSource);
  const afterPhysics = await authorTree(author), physicsChanges = [...new Set([...Object.keys(beforePhysics), ...Object.keys(afterPhysics)])].filter(name => beforePhysics[name] !== afterPhysics[name]).sort();
  assert.deepEqual(physicsChanges, [physicsRecord.sourcePath, `metadata/documents/${physicsRecord.id}.json`, `metadata/documents/${levelScene.id}.json`].sort());
  await stage('UI first two-body physics transaction');
  report.physicsCreation = { firstPreviewBodyCount: 2, savedBodyCount: 2, savedSource: physicalSource, sourcePath: physicsRecord.sourcePath, changedPaths: physicsChanges, singleSave: true, sourceEditorHandoff: false, bodyIds: [playerPhysicsBody, tokenPhysicsBody] };
  await screenshot('physics-two-bodies-first-create-saved-desktop.png');
  await enabled('#scenePhysics2DCreateClose'); await click('#scenePhysics2DCreateClose'); await wait(() => evaluate(`!document.querySelector('#scenePhysics2DCreateDialog').open&&document.querySelector('#projectBuildDialog').open`), 'two-body creator returns to build');
  report.steps.push('Create the Player character and Token sensor together in the first physics creator. Switching between named bodies retains their settings; review both bodies before one atomic Save changes exactly the physics source, its registration and the scene relation. Return directly to build without a source-editor handoff or second publication.');

  const responseData = async response => { const result = await response.json(); assert.equal(response.ok, true, JSON.stringify(result)); return result.data || result; };
  const params = () => value('#sceneBehaviorCreateParameters');
  const vmRuns = [];
  async function vmRun(program, args) {
    const control = await responseData(await fetch(base + '/api/leselang'));
    assert.equal(control.operations.length, 32); assert.equal(control.protocolVersion, 4); assert.deepEqual(['read', 'pure', 'propose'].map(effect => control.control.operations.filter(row => row.effect === effect).length), [23, 6, 3]);
    report.leseCatalog ||= { operations: control.operations, control: control.control, protocolVersion: control.protocolVersion };
    const result = await responseData(await fetch(base + '/api/leselang/run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ source: program, arguments: args, expectedWorldId: control.world.id, expectedRevision: control.world.revision, allowProposals: false }) }));
    assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []); vmRuns.push({ program, arguments: args, expectedWorld: control.world, report: result.report }); return result.report.result.value;
  }
  async function putScalar(name, type, text) {
    await enabled('#sceneBehaviorCreateScalarsNew'); await click('#sceneBehaviorCreateScalarsNew'); await fill('#sceneBehaviorCreateScalarsName', name); await fill('#sceneBehaviorCreateScalarsType', type, 'change');
    await fill('#sceneBehaviorCreateScalarsValue', text, type === 'boolean' ? 'change' : 'input'); assert.equal(await evaluate(`document.querySelector('#sceneBehaviorCreateCheck').disabled`), true);
    await enabled('#sceneBehaviorCreateScalarsUse'); await click('#sceneBehaviorCreateScalarsUse'); await wait(async () => Object.hasOwn(JSON.parse(await params()), name), 'typed parameter inserted: ' + name);
  }
  async function fillNamed(parameter, kind, id) {
    await enabled('#sceneBehaviorCreateReferencesLoad'); await click('#sceneBehaviorCreateReferencesLoad'); await enabled('#sceneBehaviorCreateReferencesKind');
    if (kind !== 'instance') { await enabled('#sceneBehaviorCreateReferencesAssembly'); await fill('#sceneBehaviorCreateReferencesAssembly', assembly.id, 'change'); await enabled('#sceneBehaviorCreateReferencesKind'); }
    await fill('#sceneBehaviorCreateReferencesKind', kind, 'change'); await fill('#sceneBehaviorCreateReferencesParameter', parameter, 'change'); await enabled('#sceneBehaviorCreateReferencesChoice');
    await fill('#sceneBehaviorCreateReferencesChoice', id, 'change'); await enabled('#sceneBehaviorCreateReferencesUse'); await click('#sceneBehaviorCreateReferencesUse'); await wait(async () => JSON.parse(await params())[parameter] === id, 'named parameter inserted: ' + parameter);
  }
  async function vmEquivalent(scene, events, expected) {
    let raw = '{}';
    for (const event of events) raw = await vmRun('fn main(scene: string, parameters: string, parameter: string, value_type: string, value: string) = studio.behavior.creation.parameters.set(scene_object_id: scene, parameters: parameters, parameter: parameter, value_type: value_type, value: value)', { scene: scene.id, parameters: raw, parameter: event.name, value_type: event.type, value: event.value });
    assert.equal(raw, expected, 'real Rust VM and GUI produce the exact parameter fragment'); return raw;
  }
  async function openCreator(scene, sourcePath) {
    await openBuild(scene.id); await enabled('#projectBuildCreateBehavior'); await click('#projectBuildCreateBehavior'); await enabled('#sceneBehaviorCreateParameters');
    await fill('#sceneBehaviorCreateType', 'document', 'change'); await fill('#sceneBehaviorCreatePath', sourcePath);
  }
  async function saveCreator(scene, sourcePath, before, expectedRows) {
    await enabled('#sceneBehaviorCreateCheck'); await click('#sceneBehaviorCreateCheck'); await enabled('#sceneBehaviorCreateSave');
    const candidate = await evaluate(`document.querySelector('#sceneBehaviorCreateSourceText').textContent`), parsed = JSON.parse(candidate);
    assert.deepEqual(parsed.bindings.map(row => row.parameters), expectedRows); assert.ok(parsed.bindings.every(row => row.events.length === 0)); assert.deepEqual(await authorTree(author), before);
    await click('#sceneBehaviorCreateSave'); await enabled('#sceneBehaviorCreateOpen'); const saved = await record(sourcePath);
    assert.equal(await fs.readFile(path.join(author, sourcePath), 'utf8'), candidate);
    const after = await authorTree(author), changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(name => before[name] !== after[name]).sort();
    assert.deepEqual(changed, [sourcePath, `metadata/documents/${saved.id}.json`, `metadata/documents/${scene.id}.json`].sort());
    await stage('UI configured first behavior transaction: ' + sourcePath);
    await click('#sceneBehaviorCreateOpen'); await wait(() => evaluate(`!document.querySelector('#sceneBehaviorCreateDialog').open&&!document.querySelector('#projectBuildDialog').open`), 'saved behavior source opened');
    assert.equal(await value('#docSourceEditor'), candidate.replace(/\r\n?|\r/g, '\n')); return { ...saved, content: candidate, bindingIds: parsed.bindings.map(row => row.bindingId), changedPaths: changed };
  }
  const retryValues = { action_name: 'start_retry', target_scene_id: '', state_values_json: '{"score":0,"health":3,"door_open":false}' };
  const beforeRetry = await authorTree(author); await openCreator(retryScene, 'documents/behaviors/start.json'); await fill('#sceneBehaviorCreateSource', retryRecord.id, 'change');
  for (const [name, item] of Object.entries(retryValues)) await putScalar(name, 'string', item);
  await fillNamed('target_scene_id', 'scene', levelScene.id); const retryRaw = await params();
  await vmEquivalent(retryScene, [...Object.entries(retryValues).map(([name, item]) => ({ name, type: 'string', value: item })), { name: 'target_scene_id', type: 'string', value: levelScene.id }], retryRaw);
  assert.deepEqual(await authorTree(author), beforeRetry); retryBehavior = await saveCreator(retryScene, 'documents/behaviors/start.json', beforeRetry, [{ ...retryValues, target_scene_id: levelScene.id }]);

  const beforeLevel = await authorTree(author); await openCreator(levelScene, 'documents/behaviors/level.json'); await fill('#sceneBehaviorCreateSource', controllerRecord.id, 'change'); await fill('#sceneBehaviorCreateInstance', playerId, 'change');
  await putScalar('score_goal', 'number', '1'); const controllerRaw = await params(); const controllerBinding = await value('#sceneBehaviorCreateBindingList');
  await vmEquivalent(levelScene, [{ name: 'score_goal', type: 'number', value: '1' }], controllerRaw);
  await click('#sceneBehaviorCreateAddBinding'); await fill('#sceneBehaviorCreateSource', zoneRecord.id, 'change'); await fill('#sceneBehaviorCreateInstance', tokenId, 'change');
  await putScalar('kind', 'string', 'collect'); await putScalar('player_instance_id', 'string', ''); await fillNamed('player_instance_id', 'instance', playerId); const zoneRaw = await params();
  const zoneBinding = await value('#sceneBehaviorCreateBindingList');
  await vmEquivalent(levelScene, [{ name: 'kind', type: 'string', value: 'collect' }, { name: 'player_instance_id', type: 'string', value: '' }, { name: 'player_instance_id', type: 'string', value: playerId }], zoneRaw);
  const inspection = await vmRun('fn main(scene: string, instance: string) = studio.behavior.creation.instance.summary(scene_object_id: scene, instance_id: instance)', { scene: levelScene.id, instance: playerId });
  assert.ok(inspection.includes(playerId));
  await enabled('#sceneBehaviorCreateCheck'); await click('#sceneBehaviorCreateCheck'); await enabled('#sceneBehaviorCreateSave');
  for (const language of ['en', 'ja', 'zh-CN']) {
    await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false }); await evaluate(`(await import('/web/i18n/index.js')).applyLanguage(${JSON.stringify(language)})`);
    await evaluate(`document.querySelector('#sceneBehaviorCreateScalars').scrollIntoView({block:'center'})`);
    const measured = await evaluate(`(()=>{const d=document.querySelector('#sceneBehaviorCreateDialog');return{page:document.documentElement.scrollWidth,width:innerWidth,client:d.clientWidth,scroll:d.scrollWidth,parameters:document.querySelector('#sceneBehaviorCreateParameters').value,binding:document.querySelector('#sceneBehaviorCreateBindingList').value,saveDisabled:document.querySelector('#sceneBehaviorCreateSave').disabled}})()`);
    assert.ok(measured.page <= 391 && measured.scroll <= measured.client + 1, JSON.stringify(measured)); assert.equal(measured.parameters, zoneRaw); assert.equal(measured.binding, zoneBinding); assert.equal(measured.saveDisabled, false);
    report.layout[language] = measured; await screenshot('collection-binding-' + language + '-390.png');
  }
  await call('Emulation.clearDeviceMetricsOverride'); await evaluate(`(await import('/web/i18n/index.js')).applyLanguage('en')`);
  await fill('#sceneBehaviorCreateBindingList', controllerBinding, 'change'); assert.equal(await params(), controllerRaw); await fill('#sceneBehaviorCreateBindingList', zoneBinding, 'change'); assert.equal(await params(), zoneRaw);
  assert.deepEqual(await authorTree(author), beforeLevel); await screenshot('collection-first-behavior-reviewed-desktop.png');
  levelBehavior = await saveCreator(levelScene, 'documents/behaviors/level.json', beforeLevel, [{ score_goal: 1 }, { kind: 'collect', player_instance_id: playerId }]);
  report.steps.push('Build both first behavior documents through typed scalar controls, choose the destination scene and player through named directories, compare exact fragments with the real Rust VM before Save, then commit their ordinary three-file transactions. Collection uses direct script/project-event ports and empty events arrays.');

  const saved = await authorTree(author), requestsBeforeReload = await evaluate('window.__creationParameterRequests');
  await call('Page.reload'); await wait(() => evaluate(`document.readyState==='complete'&&(await import('/web/modules/app-state.js')).appState.editBackendAvailable`), 'Studio ordinary reopen'); await evaluate(`window.__referenceState=(await import('/web/modules/app-state.js')).appState`);
  await openDocument(levelBehavior); assert.equal(await value('#docSourceEditor'), levelBehavior.content.replace(/\r\n?/g, '\n')); await screenshot('collection-saved-reopened-desktop.png'); assert.deepEqual(await authorTree(author), saved);
  report.requests = [...requestsBeforeReload, ...await evaluate('window.__creationParameterRequests')];
  const physicsApplies = report.requests.filter(row => row.url.includes('/api/world/commands') && row.body?.command === 'physics2d.create' && row.body.mode === 'apply'); assert.equal(physicsApplies.length, 1); assert.equal(physicsApplies[0].status, 200); assert.equal(physicsApplies[0].body.content, physicalSource); report.physicsCreation.applyRequest = physicsApplies[0];
  const applies = report.requests.filter(row => row.url.includes('/api/world/commands') && row.body?.command === 'behavior.create' && row.body.mode === 'apply'); assert.equal(applies.length, 2); assert.ok(applies.every(row => row.status === 200));
  for (const row of [definition, tokenDefinition, retryScene, levelScene, controllerRecord, zoneRecord, retryRecord, physicsRecord, hudRecord, assembly, mapRecord, retryBehavior, levelBehavior]) {
    const summary = await vmRun('fn main(object: string) = studio.object.summary(object_id: object)', { object: row.id }); assert.equal(JSON.parse(summary).id, row.id);
  }
  const physicsSummary = JSON.parse(await vmRun('fn main(scene: string) = studio.physics2d.creation.summary(scene_object_id: scene)', { scene: levelScene.id }));
  assert.equal(physicsSummary.status, 'ready'); assert.equal(physicsSummary.targetCount, 2); assert.equal(physicsSummary.manifest.bodyCount, 2); assert.equal(physicsSummary.manifest.objectId, physicsRecord.id); assert.equal(physicsSummary.manifest.sourcePath, physicsRecord.sourcePath);
  const physicsTargets = (await vmRun('fn main(scene: string) = studio.physics2d.creation.targets.page(scene_object_id: scene, offset: 0)', { scene: levelScene.id })).map(row => JSON.parse(row));
  assert.deepEqual(physicsTargets.map(row => row.instanceId).sort(), [playerId, tokenId].sort());
  for (const [instanceId, object] of [[playerId, definition], [tokenId, tokenDefinition]]) {
    const target = physicsTargets.find(row => row.instanceId === instanceId); assert.equal(target.objectId, object.id); assert.equal(target.sourcePath, object.sourcePath); assert.equal(typeof target.name, 'string'); assert.ok(target.name.length > 0);
  }
  assert.equal(vmRuns.length, 24); assert.deepEqual(await authorTree(author), saved); report.lese = { existingWorldOperations: 32, authorWrites: 0, proposals: 0, exactGuiFragments: { retry: retryRaw, controller: controllerRaw, zone: zoneRaw }, instanceInspection: inspection, physicsDiscovery: { summary: physicsSummary, targets: physicsTargets, actualVmRuns: 2 }, runs: vmRuns };
  const finalRegistry = await readRegistry(author); assert.equal(finalRegistry.documents.length, 13); assert.equal(finalRegistry.assets.length, 0);
  const captured = await captureBuildSnapshot(author, assembly.id); assert.equal(captured.ok, true, JSON.stringify(captured.diagnostics)); assert.equal(captured.plan.scenes.length, 2); assert.equal(captured.plan.entrySceneId, retryScene.id);
  const plannedLevel = captured.plan.scenes.find(row => row.scene.objectId === levelScene.id); assert.equal(plannedLevel.behaviors.bindings.length, 2); assert.equal(plannedLevel.physics.document.bodies.length, 2);
  const finalDirectory = path.join(output, 'author-final'); await fs.mkdir(finalDirectory);
  for (const name of Object.keys(saved)) { if (name !== 'workspace.json' && !/^(documents|templates|metadata|assets)\//.test(name)) continue; const file = path.join(finalDirectory, name); await fs.mkdir(path.dirname(file), { recursive: true }); await fs.copyFile(path.join(author, name), file); }
  assert.deepEqual(await authorTree(finalDirectory), saved); report.authorFinal = { path: finalDirectory, hashes: saved, registryDocumentCount: finalRegistry.documents.length, registryAssetCount: 0 };
  report.authoring = { assembly: { id: assembly.id, sourcePath: assembly.sourcePath }, startScene: { id: retryScene.id, sourcePath: retryScene.sourcePath }, levelScene: { id: levelScene.id, sourcePath: levelScene.sourcePath }, playerInstanceId: playerId, tokenInstanceId: tokenId, playerStart: [120, 260], tokenPosition: [320, 260], scriptSources: { controller: controllerRecord, zone: zoneRecord, retry: retryRecord }, physics: physicsRecord, hud: hudRecord, startBehavior: retryBehavior, levelBehavior };
  report.plan = { ok: true, snapshotId: captured.snapshotId, entrySceneId: captured.plan.entrySceneId, sceneIds: captured.plan.scenes.map(row => row.scene.objectId), requiredCapabilities: captured.plan.requiredCapabilities };
  report.steps.push('Reload the ordinary saved behavior, read all thirteen saved object identities through the actual Rust VM, inspect the saved two-body physics directory and both named targets through two actual VM reads, capture a valid two-scene plan and retain its sole final author workspace. Native keyboard movement/one-time collection is a separate acceptance.');
  report.sampleAfter = await authorTree(source); assert.deepEqual(report.sampleAfter, report.sampleBefore); report.sourcesAfter = await sourceHashes(); assert.deepEqual(report.sourcesAfter, report.sourcesBefore); assert.equal(hash(await fs.readFile(fileURLToPath(import.meta.url))), report.driverSha256); assert.deepEqual(report.errors, []); report.ok = true;
} catch (error) { report.ok = false; report.failure = error.stack; process.exitCode = 1; console.error(error); try { await captureFailure?.(); } catch (failure) { report.captureFailure = failure.message; } }
finally {
  socket?.close(); for (const cleanup of cleanups.reverse()) try { await cleanup(); } catch (error) { report.ok = false; report.errors.push({ cleanup: error.message }); process.exitCode = 1; }
  report.finishedAt = new Date().toISOString(); await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ ok: report.ok, output, screenshots: report.screenshots.length, steps: report.steps, failure: report.failure }, null, 2));
}
