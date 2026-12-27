// Full ordinary Studio creation from an initialized official blank workspace.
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
import { fillFirstRestartValues } from './helpers/full-blank-state-values.mjs';
import { fillFirstMenuButtons } from './helpers/full-blank-menu-buttons.mjs';
import { LESELANG_STATE_OPERATIONS, LESELANG_STATE_SCOPE, LESELANG_MENU_OPERATIONS, LESELANG_MENU_SCOPE, LESELANG_ANIMATION_OPERATIONS, LESELANG_ANIMATION_SCOPE, LESELANG_TASK_OPERATIONS } from '../../engine/leselang-control.mjs';
import { listScriptStarters } from '../../engine/script-authoring.mjs';
import { createFullBlankSceneFacilities } from './helpers/full-blank-topdown-authoring.mjs';
import { createFullBlankPlayerProjection } from './helpers/full-blank-topdown-projection.mjs';
import { captureBuildSnapshot } from '../adapters/node-build-snapshot.mjs';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));

const animationRoute = process.env.VIENTO_TOPDOWN_ANIMATION ?? 'initial';
assert.ok(['initial', 'copy-after-save'].includes(animationRoute));
const source = path.resolve(process.env.VIENTO_FULL_BLANK_TOPDOWN_SOURCE || path.join(appRoot, 'examples/topdown-collect'));
const output = path.resolve(process.env.VIENTO_FULL_BLANK_TOPDOWN_OUTPUT || `/tmp/viento-full-blank-topdown-browser-${Date.now()}`);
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
      if (name.startsWith('scripts/tests/') && !['scripts/tests/full-blank-topdown-smoke.mjs', 'scripts/tests/helpers.mjs', 'scripts/tests/helpers/full-blank-topdown-authoring.mjs', 'scripts/tests/helpers/full-blank-topdown-projection.mjs', 'scripts/tests/helpers/full-blank-menu-buttons.mjs', 'scripts/tests/helpers/full-blank-state-values.mjs', 'scripts/tests/helpers/projection-choice.mjs'].includes(name)) continue;
      result[name] = hash(await fs.readFile(file));
    }
  }
  return Object.fromEntries(Object.entries(result).sort());
}
const cleanups = [], fixture = { after: callback => cleanups.push(callback) };
const report = { animationRoute, startedAt: new Date().toISOString(), steps: [], screenshots: [], errors: [], dialogs: [], layout: {}, stages: [], limitations: [
  'Harness initializes only the official blank template layout with zero documents, assets or registrations. Desktop-library/native-folder project creation and installed Studio are outside this case.',
  'All definitions, scenes, physics, source documents, input map, assembly, HUD and behaviors are created and saved using actual Studio controls. Controller/zone/door ordinary TXT content is explicitly reused from the public reference; no prepared scene, metadata, registration or behavior is injected.',
  'This author task constructs the full four-scene top-down game, importing public CC0 media and entering three public ordinary gameplay scripts. Native execution, relocated build-source delivery, persistent progress, sustained execution, installed acceptance and standalone delivery remain independently verified scopes.',
  'Actual Rust VM pure parameter edits and saved-object reads run through the same HTTP service without author publication. Native keyboard movement and collection are verified by a separate driver.'
] };
const wait = async (check, label, budget = 45000) => { for (const end = Date.now() + budget; Date.now() < end;) { if (await check()) return; await delay(80); } throw Error('Timed out: ' + label); };
let socket, captureFailure, confirmAccept = true;
try {
  report.sourcesBefore = await sourceHashes(); report.driverSha256 = hash(await fs.readFile(fileURLToPath(import.meta.url)));
  report.executionTools = Object.fromEntries(await Promise.all([['leseWorker', process.env.VIENTO_LESELANG_WORKER], ['godot', process.env.VIENTO_GODOT_BIN]].filter(([, file]) => file).map(async ([name, file]) => [name, { path: file, sha256: hash(await fs.readFile(file)) }])));
  report.sampleBefore = await authorTree(source); report.node = { version: process.version, sha256: hash(await fs.readFile(process.execPath)) };
  const sourceTexts = Object.fromEntries(await Promise.all(['controller', 'zone', 'door'].map(async name => [name, await fs.readFile(path.join(source, 'documents/scripts', name + '.txt'), 'utf8')])));
  report.reusedAuthorSource = Object.fromEntries(Object.entries(sourceTexts).map(([name, text]) => [name, { sourcePath: 'examples/topdown-collect/documents/scripts/' + name + '.txt', sha256: hash(text), bytes: Buffer.byteLength(text) }]));
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-full-blank-topdown-browser-'));
  cleanups.push(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  const author = path.join(temporary, 'author'); await fs.mkdir(author);
  const blank = PROJECT_TEMPLATE_CATALOG.templates.find(row => row.packageId === 'org.viento.blank'); assert.ok(blank);
  const workspace = { format: 'viento-workspace', version: 3, id: randomUUID(), name: 'Full from blank Crystal Courtyard', createdAt: 0,
    ...structuredClone(WORKSPACE_LAYOUT), documentTypes: structuredClone(blank.documentTypes) };
  await fs.writeFile(path.join(author, 'workspace.json'), JSON.stringify(workspace, null, 2) + '\n');
  for (const folder of ['documents', 'assets', 'templates', 'metadata/documents', 'metadata/assets']) await fs.mkdir(path.join(author, folder), { recursive: true });
  for (const [name, text] of Object.entries(blank.templates)) await fs.writeFile(path.join(author, 'templates', name), text);
  await registerWorkspace(author);
  const emptyRegistry = await readRegistry(author); assert.deepEqual(emptyRegistry.documents, []); assert.deepEqual(emptyRegistry.assets, []);
  report.initialization = { kind: 'harness-initialized-official-blank-template', templateId: blank.packageId, templateVersion: blank.version, authoredDocuments: 0, registeredDocuments: 0, assets: 0, documentTypes: workspace.documentTypes.map(row => row.id) };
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
  await call('Page.addScriptToEvaluateOnNewDocument', { source: "(()=>{window.__creationParameterRequests=[];const original=window.fetch.bind(window);window.fetch=async(input,init)=>{const url=String(input),response=await original(input,init);if(url.includes('/api/scene-behavior-creation')||url.includes('/api/world/commands')||url.includes('/api/project-build')){let body=null,result=null;try{body=JSON.parse(init?.body||'null')}catch{}try{result=await response.clone().json()}catch{}window.__creationParameterRequests.push({url,method:init?.method||'GET',body,status:response.status,result});}return response;};})()" });
  await call('Page.navigate', { url: `${base}/web/?mode=edit` });
  await wait(() => evaluate(`document.readyState==='complete'&&(await import('/web/modules/app-state.js')).appState.editBackendAvailable`), 'Studio startup');
  await evaluate(`window.__referenceState=(await import('/web/modules/app-state.js')).appState`);

  const record = async sourcePath => { const rows = (await readRegistry(author)).documents; const found = rows.find(row => row.sourcePath === sourcePath); assert.ok(found, 'saved registration ' + sourcePath); return found; };
  const savedIdle = () => wait(() => evaluate(`!window.__referenceState.isSaving&&!window.__referenceState.isRebuilding&&!window.__referenceState.isLoadingSource&&!window.__referenceState.editHasUnsavedChanges`), 'ordinary save idle');
  const saveOrdinary = async file => { await enabled('#docSaveBtn'); await click('#docSaveBtn'); await wait(async () => { try { return (await readRegistry(author)).documents.some(row => row.sourcePath === file); } catch { return false; } }, 'ordinary registered Save ' + file); await savedIdle(); };
  const closeBuild = async () => { await click('#projectBuildClose'); await wait(() => evaluate(`!document.querySelector('#projectBuildDialog').open`), 'build closed'); };
  const openBuild = async target => { if (!await evaluate(`document.querySelector('#projectBuildDialog').open`)) { await enabled('#projectBuildBtn'); await click('#projectBuildBtn'); } if (target) { await enabled('#projectBuildScene'); await wait(() => evaluate(`Array.from(document.querySelector('#projectBuildScene').options).some(row=>row.value===${JSON.stringify(target)})`), 'build target registered'); await fill('#projectBuildScene', target, 'change'); } };
  let previous = initial;
  const stage = async name => { const after = await authorTree(author), changedPaths = [...new Set([...Object.keys(previous), ...Object.keys(after)])].filter(p => previous[p] !== after[p]).sort(); report.stages.push({ name, changedPaths, hashes: Object.fromEntries(changedPaths.map(p => [p, after[p] || null])) }); previous = after; console.log('Stage: ' + name); return after; };

  async function createDefinition(sourcePath, text) {
    if (await evaluate('window.__referenceState.isEditing')) { await enabled('#docEditBtn'); await click('#docEditBtn'); await wait(() => evaluate('!window.__referenceState.isEditing'), 'leave saved document editing'); }
    const before = await authorTree(author);
    await enabled('#docCreateBtn'); await click('#docCreateBtn'); await wait(() => evaluate(`window.__referenceState.isCreating&&!window.__referenceState.isLoadingTemplate`), 'ordinary document draft');
    await fill('#docCreateTypeSelect', 'document', 'change'); await fill('#docCreatePathInput', sourcePath); await fill('#docSourceEditor', text);
    assert.deepEqual(await authorTree(author), before); await saveOrdinary(sourcePath); assert.equal(await fs.readFile(path.join(author, sourcePath), 'utf8'), text); const saved = await record(sourcePath); await stage('UI ordinary definition Save: ' + sourcePath); return saved;
  }
  const definitions = {};
  for (const [name, text] of Object.entries({ player: '# Traveler\n\n## Background\nA traveler crossing the crystal courtyard.\n', crystal: '# Crystal\n\nA one-use collectible.\n', gate: '# Gate\n\nA locked physical doorway.\n', hazard: '# Hazard\n\nEntry costs one health.\n', wall: '# Wall\n\nA solid courtyard boundary.\n', exit: '# Exit\n\nFinish after opening the gate.\n', media: '# Courtyard media\n\nSix original SVG images and three WAV sounds reused from the public Crystal Courtyard example under CC0-1.0. Scripts and other author text use GNU GPL v3.\n' })) definitions[name] = await createDefinition('documents/definitions/' + name + '.md', text);
  await openDocument(definitions.media, { behavior: false }); await enabled('#docMediaInsertBtn'); await click('#docMediaInsertBtn');
  await wait(() => evaluate(`document.querySelector('#docMediaDialog').open`), 'ordinary asset import');
  const assetNames = ['player.svg', 'crystal.svg', 'gate.svg', 'hazard.svg', 'wall.svg', 'floor.svg', 'pickup.wav', 'hurt.wav', 'win.wav'];
  const dom = await call('DOM.getDocument'), fileInput = await call('DOM.querySelector', { nodeId: dom.root.nodeId, selector: '#docMediaFileInput' });
  await call('DOM.setFileInputFiles', { nodeId: fileInput.nodeId, files: assetNames.map(name => path.join(source, 'assets', name)) });
  await wait(async () => (await readRegistry(author)).assets.length === assetNames.length && await evaluate(`!document.querySelector('#docMediaDialog').open&&window.__referenceState.editHasUnsavedChanges`), 'nine real media assets imported and inserted');
  await saveOrdinary(definitions.media.sourcePath);
  const assets = Object.fromEntries((await readRegistry(author)).assets.map(row => [row.name, row]));
  for (const name of assetNames) assert.deepEqual(await fs.readFile(path.join(author, 'assets', assets[name].location.path)), await fs.readFile(path.join(source, 'assets', name)), 'actual imported media: ' + name);
  report.importedMedia = Object.fromEntries(assetNames.map(name => [name, { id: assets[name].id, bytes: assets[name].content.size, sha256: assets[name].content.sha256, sourcePath: 'assets/' + assets[name].location.path }]));
  await stage('UI import nine CC0 SVG/WAV files and ordinary media document Save');
  const ports = { author, click, fill, value, enabled, wait, evaluate, openBuild, closeBuild, openDocument, saveOrdinary, record, authorTree, stage, screenshot };
  const playerProjection = await createFullBlankPlayerProjection(ports, { definition: definitions.player, imageResourceId: assets['player.svg'].id });
  const playerObject = playerProjection.record || playerProjection;
  report.playerProjection = playerProjection;
  await openBuild();
  const levelActors = [
    { object: playerObject, position: [140,380], size: [40,40], controls: 'arrows', speed: 260, image: 'player.svg', projection: true },
    ...[[300,240],[570,480],[900,240]].map(position => ({ object: definitions.crystal, position, size:[40,48], image:'crystal.svg' })),
    {object:definitions.hazard,position:[600,300],size:[128,96],image:'hazard.svg'},
    {object:definitions.gate,position:[1080,380],size:[28,560],image:'gate.svg'},
    {object:definitions.exit,position:[1180,380],size:[64,140],image:'floor.svg'},
    ...[[[640,100],[1280,24]],[[640,660],[1280,24]],[[36,380],[24,560]],[[1244,380],[24,560]]].map(([position,size])=>({object:definitions.wall,position,size,image:'wall.svg'}))
  ];
  async function createScene(name, title, actors, background = '#101b29') {
    const sourcePath = 'documents/scenes/' + name + '.json', before = await authorTree(author);
    await enabled('#projectBuildCreateScene'); await click('#projectBuildCreateScene'); await enabled('#sceneCreateCheck');
    await fill('#sceneCreateName', title); await fill('#sceneCreatePath', sourcePath); await fill('#sceneCreateType', 'document', 'change');
    await fill('#sceneCreateBackground', background); await fill('#sceneCreateViewport0', '960'); await fill('#sceneCreateViewport1', '540');
    for (const [index, actor] of actors.entries()) {
      if (index) await click('#sceneCreateAdd'); const prefix = '#sceneActor' + index;
      await fill(prefix + 'Object', actor.object.id, 'change');
      for (let axis=0;axis<2;axis++) await fill(prefix + 'position' + axis, String(actor.position[axis]));
      if (actor.projection) { assert.equal(await evaluate(`document.querySelector(${JSON.stringify(prefix + 'UseProjection')}).checked`), true); }
      else { for(let axis=0;axis<2;axis++) await fill(prefix + 'size' + axis, String(actor.size[axis])); await fill(prefix + 'Controls', actor.controls || 'none', 'change'); await fill(prefix + 'Speed', String(actor.speed || 0)); await fill(prefix + 'Color', '#ffffff'); await fill(prefix + 'Image', assets[actor.image].id, 'change'); }
    }
    await click('#sceneCreateCheck'); await enabled('#sceneCreateSave'); assert.deepEqual(await authorTree(author), before);
    const reviewed = await evaluate(`document.querySelector('#sceneCreateSource').textContent`), declaration = JSON.parse(reviewed); assert.equal(declaration.actors.length, actors.length);
    await click('#sceneCreateSave'); await wait(async()=>{try{return await fs.readFile(path.join(author,sourcePath),'utf8')===reviewed;}catch{return false;}}, 'ordinary scene Save: ' + name);
    await enabled('#sceneCreateClose'); await click('#sceneCreateClose'); await wait(()=>evaluate(`!document.querySelector('#sceneCreateDialog').open`),'scene creator closed');
    const saved = { ...await record(sourcePath), declaration }; await stage('UI Scene2D creation: ' + name); return saved;
  }
  const simpleActor = {object:definitions.player,position:[480,450],size:[40,40],image:'player.svg'};
  const scenes = {};
  scenes.start = await createScene('start','Crystal Courtyard · From blank',[simpleActor], '#162334');
  scenes.level = await createScene('level','Collect three crystals. Reach the exit.',levelActors);
  scenes.win = await createScene('win','Courtyard complete',[simpleActor], '#163628');
  scenes.fail = await createScene('fail','Try the courtyard again',[simpleActor], '#361d29');
  const actorIds = scenes.level.declaration.actors.map(row=>row.instanceId), playerId=actorIds[0]; assert.equal(new Set(actorIds).size,11);
  await closeBuild();
  async function createScript(name, starterId, text) {
    const sourcePath = 'documents/scripts/' + name + '.txt', before = await authorTree(author);
    await enabled('#scriptCreateBtn'); await click('#scriptCreateBtn'); await enabled('#scriptCreateApply');
    await fill('#scriptCreateStarter', starterId, 'change'); await fill('#scriptCreateType', 'document', 'change'); await fill('#scriptCreatePath', sourcePath);
    await click('#scriptCreateApply'); await wait(()=>evaluate(`!document.querySelector('#scriptCreateDialog').open&&window.__referenceState.isCreating`),'ordinary TXT draft');
    if(text) await fill('#docSourceEditor',text); assert.deepEqual(await authorTree(author),before); await saveOrdinary(sourcePath);
    const saved=await record(sourcePath), expected=text || listScriptStarters().find(row=>row.id===starterId).content;
    assert.equal(await fs.readFile(path.join(author,sourcePath),'utf8'),expected); await stage('UI ordinary script Save: ' + name); return saved;
  }
  const scripts = {};
  for(const name of ['controller','zone','door']) scripts[name]=await createScript(name,'godot-node',sourceTexts[name]);
  for(const [name,starter] of [['event-navigation','godot-event-scene-switch'],['event-audio','godot-project-event-audio'],['menu','godot-project-menu'],['pause','godot-project-pause'],['restart','godot-action-scene-restart']]) scripts[name]=await createScript(name,starter);
  await enabled('#inputMapBtn'); await click('#inputMapBtn'); await enabled('#inputMapCheck'); await fill('#inputMapPath','documents/inputs/keyboard.json'); await fill('#inputMapType','document','change');
  for(const [index,[name,key]] of [['pause','KeyP'],['restart_game','KeyR']].entries()) {
    if(index) await click('#inputMapAddAction'); await fill('#inputMapName',name); await fill('#inputMapKeyChoice',key,'change'); await click('#inputMapAddKey'); await fill('#inputMapKeys','KeyA','change'); await click('#inputMapRemoveKey');
  }
  const beforeInput=await authorTree(author); await click('#inputMapCheck'); await enabled('#inputMapApply'); await click('#inputMapApply'); await wait(()=>evaluate(`!document.querySelector('#inputMapDialog').open&&window.__referenceState.isCreating`),'input-map draft'); assert.deepEqual(await authorTree(author),beforeInput); await saveOrdinary('documents/inputs/keyboard.json');
  const mapRecord=await record('documents/inputs/keyboard.json'); assert.deepEqual(JSON.parse(await fs.readFile(path.join(author,mapRecord.sourcePath),'utf8')).actions,[{name:'pause',keys:['KeyP']},{name:'restart_game',keys:['KeyR']}]); await stage('UI pause/restart input map Save');
  await openBuild(scenes.start.id); await enabled('#projectBuildAssembly'); await click('#projectBuildAssembly'); await enabled('#projectAssemblyNew'); await click('#projectAssemblyNew'); await enabled('#projectAssemblyCheck');
  await fill('#projectAssemblyName','From blank Crystal Courtyard'); await fill('#projectAssemblyPath','documents/projects/game.json'); await fill('#projectAssemblyType','document','change');
  for(const member of Object.values(scenes)){await fill('#projectAssemblyCandidate',member.id,'change');await click('#projectAssemblyAdd');}
  await fill('#projectAssemblyEntry',scenes.start.id,'change'); await fill('#projectAssemblyInputMap',mapRecord.id,'change');
  const beforeAssembly=await authorTree(author); await click('#projectAssemblyCheck'); await enabled('#projectAssemblySave'); assert.deepEqual(await authorTree(author),beforeAssembly);
  const assemblySource=await evaluate(`document.querySelector('#projectAssemblySource').textContent`); await click('#projectAssemblySave'); await wait(async()=>{try{return await fs.readFile(path.join(author,'documents/projects/game.json'),'utf8')===assemblySource && await evaluate("document.querySelector('#projectAssemblyDialog').getAttribute('aria-busy')==='false'");}catch{return false;}},'four-scene assembly saved and receipt settled');
  const assembly=await record('documents/projects/game.json'); assert.equal(await fs.readFile(path.join(author,assembly.sourcePath),'utf8'),assemblySource);
  await click('#projectAssemblyCancel'); await wait(()=>evaluate(`!document.querySelector('#projectAssemblyDialog').open`),'assembly closed'); await closeBuild(); await stage('UI four-scene assembly Save');
  const facilities=await createFullBlankSceneFacilities(ports,{animationRoute,levelScene:scenes.level,winScene:scenes.win,playerId,crystalIds:actorIds.slice(1,4),assets}); report.facilities=facilities;
  await openBuild(scenes.level.id); await enabled('#projectBuildScenePhysics2D'); await click('#projectBuildScenePhysics2D'); await enabled('#scenePhysics2DCreateWidth');
  await fill('#scenePhysics2DCreateType','document','change'); await fill('#scenePhysics2DCreatePath','documents/physics/level.json');
  const kinds=['character','sensor','sensor','sensor','sensor','static','sensor','static','static','static','static'];
  const bodyShapes=levelActors.map((row,index)=>index===0?[32,32]:row.size);
  for(let index=0;index<actorIds.length;index++){
    if(index)await click('#scenePhysics2DCreateAdd'); await fill('#scenePhysics2DCreateInstance',actorIds[index],'change'); await fill('#scenePhysics2DCreateKind',kinds[index],'change'); await fill('#scenePhysics2DCreateShape','box','change');
    await fill('#scenePhysics2DCreateWidth',String(bodyShapes[index][0]));await fill('#scenePhysics2DCreateHeight',String(bodyShapes[index][1]));await fill('#scenePhysics2DCreateLayer',kinds[index]==='sensor'?'2':'1');await fill('#scenePhysics2DCreateMask','1');
    if(index===0)await fill('#scenePhysics2DCreateResponse','slide','change');
  }
  const beforePhysics=await authorTree(author);await click('#scenePhysics2DCreateCheck');await enabled('#scenePhysics2DCreateSave');assert.deepEqual(await authorTree(author),beforePhysics);
  const physicsSource=await evaluate(`document.querySelector('#scenePhysics2DCreateSourceText').textContent`);assert.equal(JSON.parse(physicsSource).bodies.length,11);
  await screenshot('full-eleven-bodies-reviewed.png');await click('#scenePhysics2DCreateSave');await enabled('#scenePhysics2DCreateOpen');const physics=await record('documents/physics/level.json');assert.equal(await fs.readFile(path.join(author,physics.sourcePath),'utf8'),physicsSource);await stage('UI all eleven physics bodies: one creation transaction');
  await click('#scenePhysics2DCreateClose');await wait(()=>evaluate(`!document.querySelector('#scenePhysics2DCreateDialog').open`),'physics creator closed');await closeBuild();
  const responseData=async response=>{const data=await response.json();assert.equal(response.ok,true,JSON.stringify(data));return data.data||data;};
  const vmRuns=[];
  async function vmRun(program, args, scope) {
    const control = await responseData(await fetch(base + '/api/leselang' + (scope ? '?scope=' + scope : '')));
    assert.equal(control.protocolVersion, 4);
    if (scope === LESELANG_STATE_SCOPE) {
      assert.deepEqual(control.operations, LESELANG_STATE_OPERATIONS);
      assert.equal(control.canPropose, false);
    } else if (scope === LESELANG_MENU_SCOPE) {
      assert.deepEqual(control.operations, LESELANG_MENU_OPERATIONS);
    } else if (scope) {
      assert.equal(scope, LESELANG_ANIMATION_SCOPE);
      assert.deepEqual(control.operations, LESELANG_ANIMATION_OPERATIONS);
    } else {
      assert.equal(control.operations.length, 32);
      report.leseCatalog ||= { operations: control.operations, control: control.control, protocolVersion: control.protocolVersion };
    }
    const data = await responseData(await fetch(base + '/api/leselang/run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        scope, source: program, arguments: args, expectedWorldId: control.world.id, expectedRevision: control.world.revision, ...(scope === LESELANG_MENU_SCOPE || scope === LESELANG_STATE_SCOPE ? {} : { allowProposals: false }),
      }),
    }));
    assert.equal(data.status, 'verified'); assert.equal(data.scope, scope); assert.deepEqual(data.proposals, []);
    vmRuns.push({ scope, program, arguments: args, expectedWorld: control.world, report: data.report });
    return data.report.result.value;
  }
  const params=()=>value('#sceneBehaviorCreateParameters');
  async function putScalar(name,type,text){await enabled('#sceneBehaviorCreateScalarsNew');await click('#sceneBehaviorCreateScalarsNew');await fill('#sceneBehaviorCreateScalarsName',name);await fill('#sceneBehaviorCreateScalarsType',type,'change');await fill('#sceneBehaviorCreateScalarsValue',text,type==='boolean'?'change':'input');await enabled('#sceneBehaviorCreateScalarsUse');await click('#sceneBehaviorCreateScalarsUse');await wait(async()=>JSON.parse(await params())[name]===(type==='number'?Number(text):type==='boolean'?text==='true':text),'typed parameter inserted: '+name);}
  async function configureScalars(scene, values){let raw=await params();for(const [name,item]of Object.entries(values)){const type=typeof item;await putScalar(name,type==='string'?'string':type,String(item));raw=await vmRun('fn main(scene: string, parameters: string, parameter: string, value_type: string, value: string) = studio.behavior.creation.parameters.set(scene_object_id: scene, parameters: parameters, parameter: parameter, value_type: value_type, value: value)',{scene:scene.id,parameters:raw,parameter:name,value_type:type,value:String(item)});}assert.equal(await params(),raw,'same actual GUI/VM scalar fragment');return raw;}
  async function named(scene,parameter,kind,id){await enabled('#sceneBehaviorCreateReferencesLoad');await click('#sceneBehaviorCreateReferencesLoad');await enabled('#sceneBehaviorCreateReferencesKind');if(kind!=='instance'){await enabled('#sceneBehaviorCreateReferencesAssembly');await fill('#sceneBehaviorCreateReferencesAssembly',assembly.id,'change');await enabled('#sceneBehaviorCreateReferencesKind');}await fill('#sceneBehaviorCreateReferencesKind',kind,'change');await fill('#sceneBehaviorCreateReferencesParameter',parameter,'change');await enabled('#sceneBehaviorCreateReferencesChoice');await fill('#sceneBehaviorCreateReferencesChoice',id,'change');const before=await params();await click('#sceneBehaviorCreateReferencesUse');await wait(async()=>JSON.parse(await params())[parameter]===id,'named reference inserted');const vm=await vmRun('fn main(scene: string, parameters: string, parameter: string, value: string) = studio.behavior.creation.parameters.set(scene_object_id: scene, parameters: parameters, parameter: parameter, value_type: "string", value: value)',{scene:scene.id,parameters:before,parameter,value:id});assert.equal(await params(),vm);}
  async function audioTarget(scene,trackId){await enabled('#sceneBehaviorCreateAudioLoad');await click('#sceneBehaviorCreateAudioLoad');await enabled('#sceneBehaviorCreateAudioTrack');await fill('#sceneBehaviorCreateAudioTrack',trackId,'change');await fill('#sceneBehaviorCreateAudioParameter','track_id','change');const before=await params();await enabled('#sceneBehaviorCreateAudioUse');await click('#sceneBehaviorCreateAudioUse');await wait(async()=>JSON.parse(await params()).track_id===trackId,'named audio track inserted');const vm=await vmRun('fn main(scene: string, parameters: string, value: string) = studio.behavior.creation.parameters.set(scene_object_id: scene, parameters: parameters, parameter: "track_id", value_type: "string", value: value)',{scene:scene.id,parameters:before,value:trackId});assert.equal(await params(),vm);}
  async function createBehavior(scene,name,bindings){await openBuild(scene.id);await enabled('#projectBuildCreateBehavior');await click('#projectBuildCreateBehavior');await enabled('#sceneBehaviorCreateParameters');await fill('#sceneBehaviorCreateType','document','change');const file='documents/behaviors/'+name+'.json';await fill('#sceneBehaviorCreatePath',file);const before=await authorTree(author);const expected=[];
    for(const [index,binding]of bindings.entries()){if(index)await click('#sceneBehaviorCreateAddBinding');await fill('#sceneBehaviorCreateSource',scripts[binding.script].id,'change');await fill('#sceneBehaviorCreateInstance',binding.instanceId||scene.declaration.actors[0].instanceId,'change');
      if (binding.script === 'restart') {
        report.restartEditing = await fillFirstRestartValues({ scriptId: scripts.restart.id, params, vmRun, enabled, click, fill,
          value, wait, call, evaluate, screenshot });
      } else await configureScalars(scene,binding.values||{});
      for (const ref of binding.refs || []) await named(scene, ...ref);
      if (binding.track) await audioTarget(scene, binding.track);
      if (binding.script === 'menu') {
        await fillFirstMenuButtons({ sceneId: scene.id, assemblyId: assembly.id, params, vmRun, enabled, click, fill, value, wait,
          call, evaluate, screenshot, report, exerciseRemoval: name === 'start' });
      }
      if (binding.menu) await appendMenu(scene, binding.menu);
      expected.push(JSON.parse(await params()));
    }
    await click('#sceneBehaviorCreateCheck');await enabled('#sceneBehaviorCreateSave');assert.deepEqual(await authorTree(author),before);const reviewed=await evaluate(`document.querySelector('#sceneBehaviorCreateSourceText').textContent`),declaration=JSON.parse(reviewed);assert.deepEqual(declaration.bindings.map(row=>row.parameters),expected);assert.equal(declaration.bindings.length,bindings.length);
    if(name==='level')for(const language of ['en','ja','zh-CN']){await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await evaluate(`(await import('/web/i18n/index.js')).applyLanguage(${JSON.stringify(language)})`);await evaluate(`document.querySelector('#sceneBehaviorCreateBindingList').scrollIntoView({block:'center'})`);const measured=await evaluate(`(()=>{const d=document.querySelector('#sceneBehaviorCreateDialog');return{page:document.documentElement.scrollWidth,width:innerWidth,client:d.clientWidth,scroll:d.scrollWidth,bindings:document.querySelector('#sceneBehaviorCreateBindingList').options.length,saveDisabled:document.querySelector('#sceneBehaviorCreateSave').disabled}})()`);assert.ok(measured.page<=391&&measured.scroll<=measured.client+1,JSON.stringify(measured));assert.equal(measured.bindings,14);assert.equal(measured.saveDisabled,false);report.layout[language]=measured;await screenshot('full-level-fourteen-bindings-'+language+'-390.png');}await call('Emulation.clearDeviceMetricsOverride');await evaluate(`(await import('/web/i18n/index.js')).applyLanguage('en')`);
    await screenshot('full-'+name+'-behaviors-reviewed.png');await click('#sceneBehaviorCreateSave');await enabled('#sceneBehaviorCreateOpen');const saved=await record(file);assert.equal(await fs.readFile(path.join(author,file),'utf8'),reviewed);await stage('UI first behavior transaction: '+name+' ('+bindings.length+' bindings)');await click('#sceneBehaviorCreateOpen');await wait(()=>evaluate(`!document.querySelector('#sceneBehaviorCreateDialog').open&&!document.querySelector('#projectBuildDialog').open`),'saved behavior source opened');return{...saved,declaration,content:reviewed};}
  async function appendMenu(scene,item){const prefix='#sceneBehaviorCreateMenu';await enabled(prefix+'Load');await click(prefix+'Load');await enabled(prefix+'Assembly');await fill(prefix+'Assembly',assembly.id,'change');await enabled(prefix+'Target');await fill(prefix+'NewId',item.id);await fill(prefix+'NewLabel',item.label);await fill(prefix+'Command','retry','change');await fill(prefix+'Target',scenes.level.id,'change');const original=await params();await enabled(prefix+'Append');await click(prefix+'Append');await wait(async()=>JSON.parse(JSON.parse(await params()).items_json).some(row=>row.id===item.id),'append named menu item');const vm=await vmRun('fn main(scene: string, assembly: string, parameters: string, item: string, label: string, target: string) = studio.behavior.creation.menu.append(scene_object_id: scene, assembly_object_id: assembly, parameters: parameters, item_id: item, label: label, command: "retry", target_scene_id: target)',{scene:scene.id,assembly:assembly.id,parameters:original,item:item.id,label:item.label,target:scenes.level.id});assert.equal(await params(),vm);
    await enabled(prefix+'Load');await click(prefix+'Load');await enabled(prefix+'Assembly');await fill(prefix+'Assembly',assembly.id,'change');await enabled(prefix+'Target');
    const valuesPrefix='sceneBehaviorCreateMenuValues';await enabled('#'+valuesPrefix+'Select');await fill('#'+valuesPrefix+'Select',item.id,'change');await click('#'+valuesPrefix+'Load');await enabled('#'+valuesPrefix+'Add');for(const[key,current]of Object.entries({score:0,health:3,door_open:false})){await click('#'+valuesPrefix+'Add');const last=await evaluate(`Array.from(document.querySelectorAll('[id^="${valuesPrefix}Row"][id$="Key"]')).at(-1).id.slice(0,-3)`);await fill('#'+last+'Key',key);const type=typeof current;await fill('#'+last+'Type',type,'change');await fill('#'+last+'Value',String(current),type==='boolean'?'change':'input');}
    const beforeValues=await params();await enabled('#'+valuesPrefix+'Apply');await click('#'+valuesPrefix+'Apply');await wait(async()=>JSON.parse(JSON.parse(await params()).items_json).find(row=>row.id===item.id).values?.health===3,'typed retry initial values');const final=await vmRun('fn main(scene: string, assembly: string, parameters: string, item: string, values: string) = studio.behavior.creation.menu.set_values(scene_object_id: scene, assembly_object_id: assembly, parameters: parameters, item_id: item, values_json: values)',{scene:scene.id,assembly:assembly.id,parameters:beforeValues,item:item.id,values:JSON.stringify({score:0,health:3,door_open:false})});assert.equal(await params(),final);}
  const behaviors={};
  behaviors.start=await createBehavior(scenes.start,'start',[{script:'menu',values:{title:'Crystal Courtyard',display_mode:'scene'},menu:{id:'start',label:'Start game'}}]);
  const levelBindings=[{script:'controller',instanceId:playerId,values:{score_goal:3}},...actorIds.slice(1,4).map(instanceId=>({script:'zone',instanceId,values:{kind:'collect',player_instance_id:''},refs:[['player_instance_id','instance',playerId]]})),{script:'zone',instanceId:actorIds[4],values:{kind:'hazard',player_instance_id:''},refs:[['player_instance_id','instance',playerId]]},{script:'zone',instanceId:actorIds[6],values:{kind:'exit',player_instance_id:''},refs:[['player_instance_id','instance',playerId]]},{script:'door',instanceId:actorIds[5]},...[[scenes.win,'game.complete','win'],[scenes.fail,'game.failed','lose']].map(([target,event,filter])=>({script:'event-navigation',instanceId:playerId,values:{event_name:event,target_scene_id:'',payload_filter:filter},refs:[['target_scene_id','scene',target.id]]})),...[[0,'game.collect'],[1,'game.hazard']].map(([index,event])=>({script:'event-audio',instanceId:playerId,values:{event_name:event,track_id:''},track:facilities.audioLevel.document.tracks[index].id})),{script:'pause',instanceId:playerId,values:{action_name:'',paused_text:'Paused',resume_text:'Release controls to resume'},refs:[['action_name','action','pause']]},{script:'menu',instanceId:playerId,values:{title:'Courtyard paused',display_mode:'paused'}},{script:'restart',instanceId:playerId,refs:[['action_name','action','restart_game']]}];assert.equal(levelBindings.length,14);
  behaviors.level=await createBehavior(scenes.level,'level',levelBindings);
  behaviors.win=await createBehavior(scenes.win,'win',[{script:'menu',values:{title:'You opened the courtyard',display_mode:'scene'},menu:{id:'retry',label:'Play again'}}]);
  behaviors.fail=await createBehavior(scenes.fail,'fail',[{script:'menu',values:{title:'Try the courtyard again',display_mode:'scene'},menu:{id:'retry',label:'Try again'}}]);
  const saved=await authorTree(author),beforeReloadRequests=await evaluate('window.__creationParameterRequests');await call('Page.reload');await wait(()=>evaluate(`document.readyState==='complete'&&(await import('/web/modules/app-state.js')).appState.editBackendAvailable`),'ordinary Studio reopen');await evaluate(`window.__referenceState=(await import('/web/modules/app-state.js')).appState`);
  for(const name of ['level','start','win','fail']){await openDocument(behaviors[name]);assert.equal(await value('#docSourceEditor'),behaviors[name].content.replace(/\r\n?/g,'\n'));}assert.deepEqual(await authorTree(author),saved);await screenshot('full-game-saved-reopened.png');
  const finalRegistry=await readRegistry(author);for(const row of finalRegistry.documents){const summary=await vmRun('fn main(object: string) = studio.object.summary(object_id: object)',{object:row.id});assert.equal(JSON.parse(summary).id,row.id);}
  const animationTracks = (await vmRun('fn main(scene: string) = studio.animation.creation.tracks.page(scene_object_id: scene, offset: 0)',
    { scene: scenes.level.id }, LESELANG_ANIMATION_SCOPE)).map(JSON.parse);
  assert.deepEqual(animationTracks, facilities.animation.document.tracks.map(track => ({
    trackId: track.id, instanceId: track.instanceId, property: track.property, interpolation: track.interpolation, keyframeCount: 2,
  })));
  const physicsSummary=JSON.parse(await vmRun('fn main(scene: string) = studio.physics2d.creation.summary(scene_object_id: scene)',{scene:scenes.level.id}));assert.equal(physicsSummary.manifest.bodyCount,11);const targets=await vmRun('fn main(scene: string) = studio.physics2d.creation.targets.page(scene_object_id: scene, offset: 0)',{scene:scenes.level.id});assert.ok(targets.length>0);
  assert.deepEqual(await authorTree(author),saved);report.lese={operations:32,animationTracks,taskReadOperations:LESELANG_TASK_OPERATIONS.length,authorWrites:0,proposals:0,runs:vmRuns,physicsSummary,limitations:['Same saved GUI author project, exact pure-fragment parity and saved reads; no autonomous Lese project creation or task execution.']};
  const captured=await captureBuildSnapshot(author,assembly.id);assert.equal(captured.ok,true,JSON.stringify(captured.diagnostics));assert.equal(captured.plan.scenes.length,4);const plannedLevel=captured.plan.scenes.find(row=>row.scene.objectId===scenes.level.id);assert.equal(plannedLevel.behaviors.bindings.length,14);assert.equal(plannedLevel.physics.document.bodies.length,11);assert.ok(plannedLevel.camera2d);assert.ok(plannedLevel.hud2d);assert.ok(plannedLevel.audio);assert.ok(plannedLevel.animation);
  assert.deepEqual(plannedLevel.animation.document, facilities.animation.document);
  await openBuild(assembly.id);await enabled('#projectBuildToolCheck');await click('#projectBuildToolCheck');await enabled('#projectBuildPlan');await click('#projectBuildPlan');await enabled('#projectBuildGenerate');await screenshot('full-game-gui-plan.png');await click('#projectBuildGenerate');
  await wait(()=>evaluate(`(()=>{const row=window.__creationParameterRequests.filter(row=>row.url.includes('/api/project-build')&&row.result?.data?.job?.kind==='build').at(-1);if(row&&['failed','cancelled','timeout'].includes(row.result.data.job.status))throw Error(JSON.stringify(row.result.data.job));return row?.result?.data?.job?.status==='succeeded';})()`),'ordinary GUI four-scene build succeeded',120000);await screenshot('full-game-gui-build-complete.png');assert.deepEqual(await authorTree(author),saved);report.guiBuild=await evaluate(`window.__creationParameterRequests.filter(row=>row.url.includes('/api/project-build')&&row.result?.data?.job?.kind==='build'&&row.result.data.job.status==='succeeded').at(-1).result.data`);await closeBuild();
  report.requests=[...beforeReloadRequests,...await evaluate('window.__creationParameterRequests')];const physicsApplies=report.requests.filter(row=>row.body?.command==='physics2d.create'&&row.body.mode==='apply');assert.equal(physicsApplies.length,1);assert.equal(report.requests.filter(row=>row.body?.command==='behavior.create'&&row.body.mode==='apply').length,4);
  report.authoring={assembly,scenes,actorIds,definitions,playerProjection,scripts,physics,behaviors};report.plan={ok:true,snapshotId:captured.snapshotId,entrySceneId:captured.plan.entrySceneId,sceneIds:captured.plan.scenes.map(row=>row.scene.objectId),requiredCapabilities:captured.plan.requiredCapabilities};
  const finalDirectory=path.join(output,'author-final');await fs.mkdir(finalDirectory);for(const name of Object.keys(saved)){if(name!=='workspace.json'&&!/^(documents|templates|metadata|assets)\//.test(name))continue;const file=path.join(finalDirectory,name);await fs.mkdir(path.dirname(file),{recursive:true});await fs.copyFile(path.join(author,name),file);}assert.deepEqual(await authorTree(finalDirectory),saved);report.authorFinal={path:finalDirectory,hashes:saved,registryDocumentCount:finalRegistry.documents.length,registryAssetCount:finalRegistry.assets.length};
  report.sampleAfter=await authorTree(source);assert.deepEqual(report.sampleAfter,report.sampleBefore);report.sourcesAfter=await sourceHashes();assert.deepEqual(report.sourcesAfter,report.sourcesBefore);assert.equal(hash(await fs.readFile(fileURLToPath(import.meta.url))),report.driverSha256);assert.deepEqual(report.errors,[]);report.ok=true;
} catch (error) { report.ok = false; report.failure = error.stack; process.exitCode = 1; console.error(error); try { await captureFailure?.(); } catch (failure) { report.captureFailure = failure.message; } }
finally {
  socket?.close(); for (const cleanup of cleanups.reverse()) try { await cleanup(); } catch (error) { report.ok = false; report.errors.push({ cleanup: error.message }); process.exitCode = 1; }
  report.finishedAt = new Date().toISOString(); await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ ok: report.ok, output, screenshots: report.screenshots.length, steps: report.steps, failure: report.failure }, null, 2));
}
