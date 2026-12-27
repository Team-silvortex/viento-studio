// Actual Studio authoring from an initialized official blank workspace.
// Project-library/native picker creation is explicitly outside this browser case.
import { editorHostInputs } from './helpers/editor-host-inputs.mjs';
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
import { GODOT_PROJECT_MENU_SCRIPT } from '../../engine/godot-project-menu-script.mjs';
import { parseJsonSource, locateJsonSource } from '../../engine/json-source.mjs';
import { listScriptStarters } from '../../engine/script-authoring.mjs';
import { getLeselangTool } from '../lib/leselang-tool.mjs';
import { captureBuildSnapshot } from '../adapters/node-build-snapshot.mjs';

import { editSavedMenuButtons, compareSavedMenuButtons, savedRetryLabel } from './helpers/saved-menu-buttons.mjs';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const inputMapReturnTrial = process.env.VIENTO_CREATE_MENU_INPUT_RETURN === '1';
const expectedDocuments = inputMapReturnTrial ? 11 : 10;
let createdInputMap = null;
const source = path.resolve(process.env.VIENTO_CREATE_MENU_SAMPLE_SOURCE || path.join(appRoot, 'examples/topdown-collect'));
const output = path.resolve(process.env.VIENTO_CREATE_MENU_OUTPUT || `/tmp/viento-first-menu-browser-${Date.now()}`);
if (!output.startsWith('/tmp/')) throw Error('This browser smoke writes evidence only beneath /tmp.');
await fs.mkdir(output, { recursive: true }); if ((await fs.readdir(output)).length) throw Error('Use a new empty evidence directory.');
const worker = await getLeselangTool(); assert.equal(worker.available, true, 'Prepare the real native Lese worker.');
const hash = value => createHash('sha256').update(value).digest('hex');
const sourceNames = editorHostInputs(['engine/project-menu-item-edit.mjs','engine/project-menu.mjs','engine/godot-project-menu-script.mjs','engine/godot-project-menu-parameters.mjs','engine/script-authoring.mjs','engine/script-parameter-interface.mjs','engine/script-parameter-discovery.mjs','engine/scene-behaviors.mjs','engine/scene-behaviors-edit.mjs','engine/json-source.mjs','web/modules/app-scene-behavior-menu-targets.js','web/modules/app-scene-behaviors.js','web/modules/app-scene-behavior-parameters.js','web/modules/app-scene-behavior-references.js','web/modules/app-script-create.js','web/modules/app-scene-behavior-create.js','web/modules/app-project-build.js','web/modules/app-project-assembly.js','web/modules/app-scene-create.js','web/modules/app-runtime.js','web/modules/app-state.js','web/modules/app-doc-service.js','scripts/lib/scene-behavior-reference-directory-service.mjs','scripts/lib/doc-api-service.mjs','scripts/lib/doc-server-routes.mjs','web/scene-behaviors.css','web/scene-behavior-menu-targets.css','web/i18n/en.js','web/i18n/ja.js']);
sourceNames.push('web/modules/app-assembly-input-map-return.js','web/modules/app-studio-system.js','web/modules/app-input-map.js','web/modules/app-project-menu-state-values.js','engine/scene-behavior-create-menu.mjs','engine/scene-behavior-create-references.mjs','web/modules/app-scene-behavior-create-menu.js','web/scene-behavior-create.css','engine/leselang-control.mjs','engine/leselang-control-manifest.mjs','scripts/lib/leselang-service.mjs','scripts/lib/leselang-runtime.mjs','scripts/tests/scene-behavior-create-menu-smoke.mjs');
sourceNames.push(
  'engine/editor-input-map.mjs', 'engine/assembly-input-map-return.mjs',
  'engine/project-assembly-return.mjs', 'engine/project-build-assembly-return.mjs',
  'engine/project-assembly-editor.mjs', 'engine/project-input-map.mjs', 'engine/editor-source.mjs',
  'engine/editor-source-cache.mjs', 'web/modules/app-editor-source.js',
);
const sourceHashes = async () => Object.fromEntries(await Promise.all(sourceNames.map(async name => [name, hash(await fs.readFile(path.join(appRoot, name)))])));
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
const cleanups = [], fixture = { after: callback => cleanups.push(callback) };
for (const name of ['web/modules/app-project-menu-buttons.js', 'web/modules/app-project-menu-order.js',
  'scripts/tests/helpers/saved-menu-buttons.mjs', 'web/modules/app-leselang-control.js']) {
  if (!sourceNames.includes(name)) sourceNames.push(name);
}
const report = { startedAt: new Date().toISOString(), steps: [], screenshots: [], errors: [], dialogs: [], layout: {}, stages: [], limitations: [
  'The harness initializes the official blank template layout with one generic document type and zero authored documents/assets/registrations. It does not automate desktop-library project creation, native folder pickers, installed Tauri or Android.',
  'Every definition, three scenes, ordinary official menu and signal TXT sources, behavior bindings and assembly are created through actual Studio controls; no prepared scene/gameplay metadata is injected.',
  'All menu targets are configured before first behavior Save. Directory reading/selection and pure fills have no write authority; first creation still requires full review and its ordinary transaction.',
  'This three-scene authoring slice is not a complete game-from-blank, installed-app or device claim; actual mouse/keyboard and offline ZIP are separately verified against the retained author-final bytes.'
] };
const wait = async (check, label, budget = 45000) => { for (const end = Date.now() + budget; Date.now() < end;) { if (await check()) return; await delay(80); } throw Error('Timed out: ' + label); };
let socket, captureFailure, confirmAccept = true;
try {
  report.sourcesBefore = await sourceHashes(); report.driverSha256 = hash(await fs.readFile(fileURLToPath(import.meta.url)));
  report.sampleBefore = await authorTree(source); report.node = { version: process.version, sha256: hash(await fs.readFile(process.execPath)) };
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-first-menu-browser-'));
  cleanups.push(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  const author = path.join(temporary, 'author'); await fs.mkdir(author);
  const blank = PROJECT_TEMPLATE_CATALOG.templates.find(row => row.packageId === 'org.viento.blank'); assert.ok(blank);
  const workspace = { format: 'viento-workspace', version: 3, id: randomUUID(), name: 'First menu creation trial', createdAt: 0,
    ...structuredClone(WORKSPACE_LAYOUT), documentTypes: structuredClone(blank.documentTypes) };
  await fs.writeFile(path.join(author, 'workspace.json'), JSON.stringify(workspace, null, 2) + '\n');
  for (const folder of ['documents', 'assets', 'templates', 'metadata/documents', 'metadata/assets']) await fs.mkdir(path.join(author, folder), { recursive: true });
  for (const [name, text] of Object.entries(blank.templates)) await fs.writeFile(path.join(author, 'templates', name), text);
  await registerWorkspace(author);
  const emptyRegistry = await readRegistry(author); assert.deepEqual(emptyRegistry.documents, []); assert.deepEqual(emptyRegistry.assets, []);
  report.initialization = { kind: 'harness-initialized-official-blank-template', templateId: blank.packageId, templateVersion: blank.version,
    authoredDocuments: 0, registeredDocuments: 0, assets: 0, documentTypes: workspace.documentTypes.map(row => row.id) };
  let definition, startScene, gameScene, resultScene, scriptRecord, auxiliaryRecord, assembly;
  const behaviors = {};
  const env = { ...process.env, VIENTO_APP_ROOT: appRoot, VIENTO_WORKSPACE_ROOT: author, VIENTO_LESELANG_WORKER: worker.executable,
    ...(process.env.VIENTO_GODOT_BIN ? { VIENTO_GODOT_BIN: process.env.VIENTO_GODOT_BIN } : {}), XDG_CACHE_HOME: path.join(temporary, 'cache'), XDG_CONFIG_HOME: path.join(temporary, 'config'), XDG_DATA_HOME: path.join(temporary, 'data') };
  delete env.VIENTO_SESSION_TOKEN; delete env.VIENTO_PREFERENCES_PATH;
  const initial = await authorTree(author); report.emptyAuthorBefore = initial;
  const rebuilt = await runCommand(process.execPath, [path.join(appRoot, 'scripts/ops/rebuild.mjs')], { cwd: appRoot, env }); assert.equal(rebuilt.code, 0, JSON.stringify(rebuilt));
  assert.deepEqual(await authorTree(author), initial, 'index rebuild preserves empty-template author bytes');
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
  const fill = (selector, value, event = 'input') => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true}));})()`);
  const value = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
  const enabled = selector => wait(() => evaluate(`document.querySelector(${JSON.stringify(selector)})?.disabled===false&&!document.querySelector(${JSON.stringify(selector)}).hidden`), selector + ' enabled');
  const screenshot = async name => { if (!(inputMapReturnTrial ? ['input-map-en-390.png','input-map-ja-390.png','input-map-zh-CN-390.png','assembly-returned.png','lese-input-map-location.png','failure.png'] : ['first-menu-en-390.png','first-menu-ja-390.png','first-menu-zh-CN-390.png','existing-menu-values.png','saved-menu-rename.png','saved-menu-compare.png','lese-first-menu-review.png','failure.png']).includes(name)) return; const image = await call('Page.captureScreenshot', { format: 'png' }), bytes = Buffer.from(image.data, 'base64'); await fs.writeFile(path.join(output, name), bytes); report.screenshots.push({ name, bytes: bytes.length, sha256: hash(bytes) }); };
  const open = async () => { await enabled('#sceneBehaviorsBtn'); await click('#sceneBehaviorsBtn'); await wait(() => evaluate(`document.querySelector('#sceneBehaviorsDialog').open&&!document.querySelector('#sceneBehaviorsFields').hidden&&!document.querySelector('#sceneBehaviorsInstance').disabled`), 'existing behavior fields ready'); };
  const close = async () => { await click('#sceneBehaviorsCancel'); await wait(() => evaluate("!document.querySelector('#sceneBehaviorsDialog').open"), 'existing behavior form closed'); };
  const openDocument = async record => {
    await wait(() => evaluate(`(()=>{const s=window.__referenceState;return !s.isSaving&&!s.isRebuilding&&!s.isLoadingSource&&s.docs.some(row=>row.id===${JSON.stringify(record.id)})})()`), 'registered document ready');
    const indexPath = await evaluate(`window.__referenceState.docs.find(row=>row.id===${JSON.stringify(record.id)}).path`);
    await wait(() => evaluate(`Array.from(document.querySelectorAll('#docList button[data-path]')).some(row=>row.dataset.path===${JSON.stringify(indexPath)})`), 'sidebar document ready');
    await evaluate(`Array.from(document.querySelectorAll('#docList button[data-path]')).find(row=>row.dataset.path===${JSON.stringify(indexPath)}).click()`);
    await wait(() => evaluate(`window.__referenceState.activePath===${JSON.stringify(indexPath)}&&!window.__referenceState.isLoadingSource`), 'document selected');
    await wait(async () => { const s = await evaluate(`({editing:window.__referenceState.isEditing,source:window.__referenceState.activeEditSource,canEdit:document.querySelector('#docEditBtn')?.disabled===false})`); if (s.editing && (s.source === record.sourcePath || s.source.endsWith('/' + record.sourcePath))) return true; if (!s.editing && s.canEdit) await click('#docEditBtn'); return false; }, 'source edit ready');
    await enabled('#docEditSourceModeBtn'); await click('#docEditSourceModeBtn'); await enabled('#sceneBehaviorsBtn');
  };
  captureFailure = async () => { await screenshot('failure.png'); report.pageFailure = await evaluate(`({text:document.body.innerText,source:document.querySelector('#docSourceEditor')?.value,menuStatus:document.querySelector('#sceneBehaviorCreateMenuStatus')?.textContent})`); };
  await call('Runtime.enable'); await call('Page.enable'); report.browser = (await call('Browser.getVersion')).product;
  await call('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const original=window.fetch;window.__referenceReads=0;window.fetch=async(input,init)=>{if(String(input)==='/api/scene-behavior-reference-directory'){window.__referenceReads++;const response=await original(input,init);if(window.__holdReference){window.__holdReference=false;await new Promise(resolve=>window.__releaseReference=resolve);}return response;}return original(input,init);};})()` });
  await call('Page.navigate', { url: `${base}/web/?mode=edit` });
  await wait(() => evaluate(`document.readyState==='complete'&&(await import('/web/modules/app-state.js')).appState.editBackendAvailable`), 'Studio startup');
  await evaluate(`window.__referenceState=(await import('/web/modules/app-state.js')).appState`);

  const record = async sourcePath => { const rows = (await readRegistry(author)).documents; const found = rows.find(row => row.sourcePath === sourcePath); assert.ok(found, 'saved registration ' + sourcePath); return found; };
  const savedIdle = () => wait(() => evaluate(`!window.__referenceState.isSaving&&!window.__referenceState.isRebuilding&&!window.__referenceState.isLoadingSource&&!window.__referenceState.editHasUnsavedChanges`), 'ordinary save idle');
  const saveOrdinary = async file => { await enabled('#docSaveBtn'); await click('#docSaveBtn'); await wait(async () => { try { return (await readRegistry(author)).documents.some(row => row.sourcePath === file); } catch { return false; } }, 'ordinary registered Save ' + file); await savedIdle(); };
  const closeBuild = async () => { await click('#projectBuildClose'); await wait(() => evaluate(`!document.querySelector('#projectBuildDialog').open`), 'build closed'); };
  const openBuild = async target => { if (!await evaluate(`document.querySelector('#projectBuildDialog').open`)) { await enabled('#projectBuildBtn'); await click('#projectBuildBtn'); } if (target) { await enabled('#projectBuildScene'); await fill('#projectBuildScene', target, 'change'); } };
  let previous = initial;
  const stage = async name => { const after = await authorTree(author), changedPaths = [...new Set([...Object.keys(previous), ...Object.keys(after)])].filter(p => previous[p] !== after[p]).sort(); report.stages.push({ name, changedPaths, hashes: Object.fromEntries(changedPaths.map(p => [p, after[p] || null])) }); previous = after; return after; };
  function bindingBytes(content) {
    const parsed=parseJsonSource(content);assert.equal(parsed.ok,true);
    return Object.fromEntries(parsed.value.bindings.map((binding,index)=>{const loc=locateJsonSource(parsed,'/bindings/'+index);assert.equal(loc.exact,true);return[binding.bindingId,content.slice(loc.start,loc.end)];}));
  }
  await wait(()=>evaluate("window.__referenceState.workspace?.name === 'First menu creation trial'"),'correct empty workspace loaded');
  if(inputMapReturnTrial){
    await openBuild();await enabled('#projectBuildAssembly');await click('#projectBuildAssembly');await enabled('#projectAssemblyCreateInputMap');
    await fill('#projectAssemblyName','Empty project pending assembly');const beforeEmpty=await authorTree(author);
    await click('#projectAssemblyCreateInputMap');await enabled('#inputMapCheck');await click('#inputMapCancel');await enabled('#assemblyInputMapReturn');await click('#assemblyInputMapReturn');
    await wait(()=>evaluate("document.querySelector('#projectAssemblyDialog').open&&!document.querySelector('#projectAssemblyCheck').disabled"),'empty project returns to assembly');
    assert.equal(await value('#projectAssemblyName'),'Empty project pending assembly');assert.equal(await evaluate("document.querySelector('#projectAssemblyMembers').options.length"),0);assert.equal(await evaluate("document.querySelector('#projectAssemblySave').disabled"),true);assert.deepEqual(await authorTree(author),beforeEmpty);
    await click('#projectAssemblyCancel');await wait(()=>evaluate("!document.querySelector('#projectAssemblyDialog').open"),'empty pending assembly discarded');await closeBuild();report.emptyAssemblyReturn={ok:true,registeredDocuments:0,noWrite:true};
  }
  await enabled('#docCreateBtn');await click('#docCreateBtn');await wait(()=>evaluate("window.__referenceState.isCreating&&!window.__referenceState.isLoadingTemplate"),'first ordinary definition');
  await fill('#docCreatePathInput','documents/definition.md');await fill('#docSourceEditor','# Menu actor\n\nA single generic definition, authored from blank.\n');await saveOrdinary('documents/definition.md');definition=await record('documents/definition.md');await stage('ordinary definition saved');
  await openBuild();
  async function createScene(title,sourcePath,background) {
    await enabled('#projectBuildCreateScene');await click('#projectBuildCreateScene');await enabled('#sceneCreateCheck');
    await fill('#sceneCreateName',title);await fill('#sceneCreatePath',sourcePath);await fill('#sceneCreateType','document','change');await fill('#sceneCreateBackground',background);
    await fill('#sceneActor0Object',definition.id,'change');await fill('#sceneActor0Controls','none','change');await fill('#sceneActor0Speed','0');
    const before=await authorTree(author);await click('#sceneCreateCheck');await enabled('#sceneCreateSave');assert.deepEqual(await authorTree(author),before);
    await click('#sceneCreateSave');await wait(async()=>{try{return(await fs.readFile(path.join(author,sourcePath),'utf8')).includes(title);}catch{return false;}},'saved scene '+title);
    await enabled('#sceneCreateClose');await click('#sceneCreateClose');await wait(()=>evaluate("!document.querySelector('#sceneCreateDialog').open"),'scene creator closed');
    const saved=await record(sourcePath);await stage('scene '+title+' saved');return saved;
  }
  startScene=await createScene('Start · 开始 · 開始','documents/scenes/start.json','#173047');
  gameScene=await createScene('Game · 关卡 · ゲーム','documents/scenes/game.json','#173e28');
  resultScene=await createScene('Game · 关卡 · ゲーム','documents/scenes/result.json','#472d17');await closeBuild();
  async function createScript(starter,sourcePath,expected) {
    const before=await authorTree(author);await enabled('#scriptCreateBtn');await click('#scriptCreateBtn');await enabled('#scriptCreateApply');
    await fill('#scriptCreateStarter',starter,'change');await fill('#scriptCreateType','document','change');await fill('#scriptCreatePath',sourcePath);await enabled('#scriptCreateApply');
    assert.equal(await evaluate("document.querySelector('#scriptCreateSource').textContent"),expected);
    await click('#scriptCreateApply');await wait(()=>evaluate("!document.querySelector('#scriptCreateDialog').open&&window.__referenceState.isCreating"),'ordinary script draft');
    assert.deepEqual(await authorTree(author),before);await saveOrdinary(sourcePath);assert.equal(await fs.readFile(path.join(author,sourcePath),'utf8'),expected);
    await stage('ordinary '+starter+' script saved');return record(sourcePath);
  }
  scriptRecord=await createScript('godot-project-menu','documents/scripts/menu.txt',GODOT_PROJECT_MENU_SCRIPT);
  auxiliaryRecord=await createScript('godot-signal','documents/scripts/sentinel.txt',listScriptStarters().find(row=>row.id==='godot-signal').content);
  await openBuild(startScene.id);await enabled('#projectBuildAssembly');await click('#projectBuildAssembly');await enabled('#projectAssemblyNew');await click('#projectAssemblyNew');await enabled('#projectAssemblyCheck');
  await fill('#projectAssemblyName','Menu targets trial');await fill('#projectAssemblyPath','documents/projects/trial.json');await fill('#projectAssemblyType','document','change');
  for(const member of[startScene,gameScene,resultScene]){await fill('#projectAssemblyCandidate',member.id,'change');await click('#projectAssemblyAdd');}
  await fill('#projectAssemblyEntry',startScene.id,'change');const beforeAssembly=await authorTree(author);await click('#projectAssemblyCheck');await enabled('#projectAssemblySave');assert.deepEqual(await authorTree(author),beforeAssembly);
  if(inputMapReturnTrial){
    const fields=()=>evaluate(`({name:document.querySelector('#projectAssemblyName').value,path:document.querySelector('#projectAssemblyPath').value,type:document.querySelector('#projectAssemblyType').value,entry:document.querySelector('#projectAssemblyEntry').value,map:document.querySelector('#projectAssemblyInputMap').value,members:Array.from(document.querySelector('#projectAssemblyMembers').options).map(o=>o.value),selected:document.querySelector('#projectAssemblyMembers').value})`);
    const activeSource = () => evaluate(`(() => {
      const s = window.__referenceState;
      return { path: s.activeEditSource, row: s.activeEditPath, selected: s.activePath, version: s.activeEditSourceVersion,
        editing: s.isEditing, creating: s.isCreating, dirty: s.editHasUnsavedChanges,
        text: document.querySelector('#docSourceEditor').value };
    })()`);
    const held = await fields(), originalSource = await activeSource();
    assert.equal(held.map, '');
    const begin=async()=>{await enabled('#projectAssemblyCreateInputMap');await click('#projectAssemblyCreateInputMap');await enabled('#inputMapCheck');assert.equal(await evaluate("document.querySelector('#projectAssemblyDialog').open||document.querySelector('#projectBuildDialog').open"),false);};
    const back=async()=>{await enabled('#assemblyInputMapReturn');await click('#assemblyInputMapReturn');await wait(()=>evaluate("document.querySelector('#projectAssemblyDialog').open&&!document.querySelector('#projectAssemblyCheck').disabled"),'returned assembly ready');};
    await begin();await click('#inputMapCancel');await back();
    assert.deepEqual(await activeSource(), originalSource, 'cancelling the picker keeps the current document');
    assert.deepEqual(await fields(),held);assert.equal(await evaluate("document.querySelector('#projectAssemblySave').disabled"),true);assert.deepEqual(await authorTree(author),beforeAssembly);
    await begin();await fill('#inputMapPath','documents/input/pause-and-restart.json');await fill('#inputMapType','document','change');
    async function action(name,key){await fill('#inputMapName',name);await fill('#inputMapKeyChoice',key,'change');await click('#inputMapAddKey');await fill('#inputMapKeys','KeyA','change');await click('#inputMapRemoveKey');}
    await action('pause','KeyP');await click('#inputMapAddAction');await action('restart_game','KeyR');
    for(const language of['en','ja','zh-CN']){await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await evaluate("(await import('/web/i18n/index.js')).applyLanguage("+JSON.stringify(language)+")");const layout=await evaluate("(()=>{const d=document.querySelector('#inputMapDialog');return{page:document.documentElement.scrollWidth,width:innerWidth,client:d.clientWidth,scroll:d.scrollWidth,path:document.querySelector('#inputMapPath').value,name:document.querySelector('#inputMapName').value}})()");assert.ok(layout.page<=390&&layout.scroll<=layout.client+1,JSON.stringify(layout));assert.equal(layout.path,'documents/input/pause-and-restart.json');assert.equal(layout.name,'restart_game');report.layout['input-'+language]=layout;await screenshot('input-map-'+language+'-390.png');}await call('Emulation.clearDeviceMetricsOverride');
    await click('#inputMapCheck');await enabled('#inputMapApply');const mapSource=await evaluate("document.querySelector('#inputMapAfter').textContent");assert.deepEqual(JSON.parse(mapSource).actions,[{name:'pause',keys:['KeyP']},{name:'restart_game',keys:['KeyR']}]);
    await click('#inputMapApply');await wait(()=>evaluate("!document.querySelector('#inputMapDialog').open&&window.__referenceState.isCreating"),'ordinary map source draft');assert.deepEqual(await authorTree(author),beforeAssembly);assert.equal(await evaluate("document.querySelector('#assemblyInputMapReturn').disabled"),true);
    await saveOrdinary('documents/input/pause-and-restart.json');createdInputMap=await record('documents/input/pause-and-restart.json');assert.equal(await fs.readFile(path.join(author,createdInputMap.sourcePath),'utf8'),mapSource);await stage('ordinary input map saved while assembly draft held');
    const savedMap = await activeSource();
    assert.ok([createdInputMap.sourcePath, 'docs-standard/' + createdInputMap.sourcePath].includes(savedMap.path));
    assert.equal(savedMap.row, savedMap.selected);
    assert.ok(savedMap.editing && !savedMap.creating && !savedMap.dirty);
    assert.equal(savedMap.text, mapSource.replaceAll('\r\n', '\n'));
    assert.equal(savedMap.version, 'sha256:' + hash(mapSource));
    await back();
    assert.deepEqual(await activeSource(), savedMap, 'resuming the assembly leaves the saved map in the editor');
    assert.deepEqual(await fields(),held,'all held fields preserved; no automatic input-map choice');assert.equal(await evaluate("document.querySelector('#projectAssemblySave').disabled"),true);assert.equal(await evaluate("Array.from(document.querySelector('#projectAssemblyInputMap').options).filter(o=>o.value==="+JSON.stringify(createdInputMap.id)+").length"),1);
    await fill('#projectAssemblyInputMap',createdInputMap.id,'change');await click('#projectAssemblyCheck');await enabled('#projectAssemblySave');const chosen=await fields();
    const beforeCancel=await authorTree(author);await begin();assert.equal(await evaluate("document.querySelector('#inputMapCreateFields').hidden"),false,'active saved map still opens a new map');assert.equal(await value('#inputMapPath'),'documents/input/input-map.json');await click('#inputMapCancel');await back();assert.deepEqual(await fields(),chosen,'saved loaded choice survives a cancelled second create');assert.deepEqual(await authorTree(author),beforeCancel);assert.equal(await evaluate("document.querySelector('#projectAssemblySave').disabled"),true);
    assert.deepEqual(await activeSource(), savedMap, 'a second cancelled create keeps the saved map and revision');
    await click('#projectAssemblyCheck');await enabled('#projectAssemblySave');await screenshot('assembly-returned.png');
    report.inputMapReturn={ok:true,record:createdInputMap,content:mapSource,sourceRevision:'sha256:'+hash(mapSource),initialHeld:held,chosen,explicitSelection:true,firstCancelPreserved:true,secondCreateWasForced:true,secondCancelPreservedChoice:true,noAutomaticSave:true,oldReviewRetired:true,mainSourceNotNavigated:true,returnedSource:{path:savedMap.path,version:savedMap.version}};
    report.steps.push('Unsaved assembly → cancelled new input map → explicit return; ordinary new pause/restart map Save → return with title/path/type/order/entry/member/map choice preserved and old review retired; saved-map source still forces a separate create; only explicit map choice + new review permit assembly Save.');
  }
  await click('#projectAssemblySave');await wait(async()=>{try{return(await readRegistry(author)).documents.some(row=>row.sourcePath==='documents/projects/trial.json');}catch{return false;}},'assembly saved');
  assembly=await record('documents/projects/trial.json');await enabled('#projectAssemblyCancel');await click('#projectAssemblyCancel');await wait(()=>evaluate("!document.querySelector('#projectAssemblyDialog').open"),'assembly creator closed');await stage('three-member assembly saved');

  if (inputMapReturnTrial) {
    const saved = JSON.parse(await fs.readFile(path.join(author, assembly.sourcePath), 'utf8'));
    assert.equal(saved.inputMapId, createdInputMap.id, 'explicit map choice survives assembly publication');
    assert.deepEqual(saved.sceneIds, report.inputMapReturn.chosen.members);
    assert.equal(saved.entrySceneId, report.inputMapReturn.chosen.entry);
    assert.equal(await fs.readFile(path.join(author, createdInputMap.sourcePath), 'utf8'), report.inputMapReturn.content);
    report.inputMapReturn.savedInputMapId = saved.inputMapId;
  }
  await closeBuild();
  const beforeBehaviors=await authorTree(author), twin=path.join(temporary,'lese'); await fs.cp(author,twin,{recursive:true});
  const menuControl=suffix=>'#sceneBehaviorCreateMenu'+suffix;
  const initialParameters="{\n  \"ti\\u0074le\" : \"Creation menu · メニュー\",\n  \"items_\\u006ason\" : \"[{\\\"id\\\":\\\"finish\\\",\\\"label\\\":\\\"Exit\\\",\\\"command\\\":\\\"finish\\\"}]\",\n  \"display_mode\" : \"scene\"\n}";
  const param=()=>value('#sceneBehaviorCreateParameters');
  const initialRetryValues={score:0,health:3,door_open:false,chapter:'Courtyard · 庭院 · 中庭 🎮'};
  const finalRetryValues={...initialRetryValues,health:5,chapter:'Reopened · 再開 · 继续 🎮'};
  const valuesControl=(prefix,suffix)=>'#'+prefix+suffix;
  const valueRows=prefix=>evaluate(`Array.from(document.querySelectorAll('[id^="${prefix}Row"][id$="Key"]')).map(e=>({id:e.id.slice(0,-3),key:e.value,type:document.querySelector('#'+e.id.slice(0,-3)+'Type').value,value:document.querySelector('#'+e.id.slice(0,-3)+'Value').value}))`);
  async function loadValues(prefix,itemId) {
    await enabled(valuesControl(prefix,'Select'));assert.equal(await value(valuesControl(prefix,'Select')),'','no automatic state-item selection');
    await fill(valuesControl(prefix,'Select'),itemId,'change');await enabled(valuesControl(prefix,'Load'));await click(valuesControl(prefix,'Load'));
    await enabled(valuesControl(prefix,'Add'));
  }
  async function addValues(prefix,values) {
    for(const[key,current]of Object.entries(values)){
      await click(valuesControl(prefix,'Add'));const rows=await valueRows(prefix),row=rows.at(-1);assert.ok(row);
      await fill('#'+row.id+'Key',key);const type=typeof current;await fill('#'+row.id+'Type',type,'change');
      await fill('#'+row.id+'Value',String(current),type==='boolean'?'change':'input');
    }
  }
  async function applyValues(prefix,expected,readParameters) {
    await enabled(valuesControl(prefix,'Apply'));await click(valuesControl(prefix,'Apply'));
    await wait(async()=>JSON.stringify(JSON.parse((await readParameters()).items_json).find(item=>item.id==='retry').values)===JSON.stringify(expected),'explicit typed state values applied');
  }

  async function menuLoad(){await enabled(menuControl('Load'));await click(menuControl('Load'));await enabled(menuControl('Assembly'));assert.equal(await value(menuControl('Assembly')),'');await fill(menuControl('Assembly'),assembly.id,'change');await enabled(menuControl('Target'));}
  async function append(id,label,command,target){if(await value(menuControl('Assembly'))!==assembly.id)await menuLoad();await fill(menuControl('NewId'),id);await fill(menuControl('NewLabel'),label);await fill(menuControl('Command'),command,'change');await fill(menuControl('Target'),target,'change');await enabled(menuControl('Append'));await click(menuControl('Append'));await wait(async()=>JSON.parse(JSON.parse(await param()).items_json).some(item=>item.id===id),'first menu append '+id);return param();}
  async function createBehavior(name,scene){
    await openBuild(scene.id);await enabled('#projectBuildCreateBehavior');await click('#projectBuildCreateBehavior');await enabled('#sceneBehaviorCreateCheck');
    await fill('#sceneBehaviorCreateType','document','change');await fill('#sceneBehaviorCreatePath','documents/behaviors/'+name+'.json');await fill('#sceneBehaviorCreateSource',scriptRecord.id,'change');await fill('#sceneBehaviorCreateParameters',initialParameters);
    const selected=await value('#sceneBehaviorCreateBindingList');
    if(name==='start'){
      await click('#sceneBehaviorCreateAddBinding');await fill('#sceneBehaviorCreateSource',auxiliaryRecord.id,'change');assert.equal(await evaluate("document.querySelector('#sceneBehaviorCreateMenu').hidden"),true);
      await fill('#sceneBehaviorCreateBindingList',selected,'change');assert.equal(await param(),initialParameters);
    }
    const before=await authorTree(author);await click('#sceneBehaviorCreateCheck');await enabled('#sceneBehaviorCreateSave');const approved=await value('#sceneBehaviorCreateParameters');
    await menuLoad();assert.equal(await param(),approved);assert.equal(await evaluate("document.querySelector('#sceneBehaviorCreateSave').disabled"),false,'read/selection retains approval');
    const targets=await evaluate("Array.from(document.querySelector('#sceneBehaviorCreateMenuTarget').options).filter(o=>o.value).map(o=>({id:o.value,label:o.textContent}))");
    assert.equal(targets.some(row=>row.id===scene.id),false,'no self target');
    if(name==='start'){
      const sameName=targets.filter(row=>[gameScene.id,resultScene.id].includes(row.id));assert.equal(sameName.length,2);assert.notEqual(sameName[0].label,sameName[1].label);
      await append('go','See result · 查看结果 · 結果へ','scene',gameScene.id);
      await menuLoad();const beforeRetarget=await param(),parsed=parseJsonSource(beforeRetarget),location=locateJsonSource(parsed,'/items_json');assert.equal(location.exact,true);
      await fill(menuControl('Item'),'go','change');await fill(menuControl('Target'),resultScene.id,'change');await enabled(menuControl('Use'));await click(menuControl('Use'));await wait(async()=>JSON.parse(JSON.parse(await param()).items_json).find(row=>row.id==='go').targetSceneId===resultScene.id,'retarget before first save');
      const afterRetarget=await param();assert.equal(beforeRetarget.slice(0,location.start),afterRetarget.slice(0,location.start));assert.ok(afterRetarget.includes('"ti\\u0074le"'));assert.ok(afterRetarget.includes('"items_\\u006ason"'));
      await append('retry','Retry game · 重试关卡 · ゲーム再試行','retry',gameScene.id);assert.deepEqual(JSON.parse(JSON.parse(await param()).items_json).at(-1).values,{});
      await menuLoad();await click('#sceneBehaviorCreateCheck');await enabled('#sceneBehaviorCreateSave');
      const previewText = () => evaluate("document.querySelector('#sceneBehaviorCreateSourceText').textContent");
      const beforePreview = await previewText(); assert.ok(beforePreview);
      const beforeValues=await param();await loadValues('sceneBehaviorCreateMenuValues','retry');
      assert.equal(await param(),beforeValues);assert.equal(await evaluate("document.querySelector('#sceneBehaviorCreateSave').disabled"),false);
      await addValues('sceneBehaviorCreateMenuValues',initialRetryValues);assert.equal(await param(),beforeValues,'typed local rows do not alter parameters');
      assert.equal(await previewText(), beforePreview, 'local typed draft keeps the unchanged preview');
      assert.equal(await evaluate("document.querySelector('#sceneBehaviorCreateSave').disabled"), true, 'block Save until the local edit is applied or discarded');
      await click('#sceneBehaviorCreateMenuValuesDiscard'); await enabled('#sceneBehaviorCreateSave');
      assert.equal(await previewText(), beforePreview); assert.equal(await param(), beforeValues);
      assert.equal(await value('#sceneBehaviorCreateMenuValuesSelect'), 'retry', 'discard keeps the explicitly selected button');
      await enabled('#sceneBehaviorCreateMenuValuesLoad'); await click('#sceneBehaviorCreateMenuValuesLoad');
      await enabled('#sceneBehaviorCreateMenuValuesAdd');
      await addValues('sceneBehaviorCreateMenuValues', initialRetryValues);
      await applyValues('sceneBehaviorCreateMenuValues',initialRetryValues,async()=>JSON.parse(await param()));
      assert.equal(await evaluate("document.querySelector('#sceneBehaviorCreateSave').disabled"),true,'changed state values revoke old review');
      report.steps.push('First-create typed state rows set number/boolean/Unicode String values before Save; read/local edits preserve parameters and review, explicit fill revokes old review.');

      await click('#sceneBehaviorCreateCheck');await enabled('#sceneBehaviorCreateSave');await menuLoad();
      await fill(menuControl('Item'),'go','change');await fill(menuControl('Target'),resultScene.id,'change');await enabled(menuControl('Use'));const noOp=await param();await click(menuControl('Use'));await enabled(menuControl('Use'));assert.equal(await param(),noOp);assert.equal(await evaluate("document.querySelector('#sceneBehaviorCreateSave').disabled"),false,'no-op retains approval');
      await loadValues('sceneBehaviorCreateMenuValues','retry');const typedBeforeLanguage=await valueRows('sceneBehaviorCreateMenuValues');
      for(const language of['en','ja','zh-CN']){await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false});await evaluate("(await import('/web/i18n/index.js')).applyLanguage("+JSON.stringify(language)+")");await evaluate("document.querySelector('#sceneBehaviorCreateMenuValuesSelect').scrollIntoView({block:'start'})");assert.deepEqual(await valueRows('sceneBehaviorCreateMenuValues'),typedBeforeLanguage,'language preserves typed state rows');const layout=await evaluate("(()=>{const d=document.querySelector('#sceneBehaviorCreateDialog');return{page:document.documentElement.scrollWidth,width:innerWidth,client:d.clientWidth,scroll:d.scrollWidth,assembly:document.querySelector('#sceneBehaviorCreateMenuAssembly').value,title:document.querySelector('#sceneBehaviorCreateMenuTitle').textContent};})()");assert.ok(layout.page<=390&&layout.scroll<=layout.client+1,JSON.stringify(layout));assert.equal(layout.assembly,assembly.id);report.layout[language]=layout;await screenshot('first-menu-'+language+'-390.png');}
      await call('Emulation.clearDeviceMetricsOverride');
    }else await append('back','Back · 返回 · 戻る','scene',startScene.id);
    assert.deepEqual(await authorTree(author),before,'reads and parameter edits do not save');assert.equal(await evaluate("document.querySelector('#sceneBehaviorCreateSave').disabled"),name==='start'?false:true);
    await click('#sceneBehaviorCreateCheck');await enabled('#sceneBehaviorCreateSave');const candidate=await evaluate("document.querySelector('#sceneBehaviorCreateSourceText').textContent");
    const model=JSON.parse(candidate),binding=model.bindings.find(b=>b.bindingId===selected);assert.equal(binding.implementation.sourceObjectId,scriptRecord.id);
    await screenshot('first-'+name+'-review.png');await click('#sceneBehaviorCreateSave');await enabled('#sceneBehaviorCreateOpen');const saved=await record('documents/behaviors/'+name+'.json');
    assert.equal(await fs.readFile(path.join(author,saved.sourcePath),'utf8'),candidate);
    await click('#sceneBehaviorCreateClose');await wait(()=>evaluate("!document.querySelector('#sceneBehaviorCreateDialog').open"),'first behavior closed');await closeBuild();
    await stage('first '+name+' behavior saved without existing-editor detour');return {record:saved,content:candidate,bindingId:selected,parameters:binding.parameters};
  }
  // Cancel the first creation after a real nested menu edit; no author files exist yet.
  await openBuild(startScene.id);await click('#projectBuildCreateBehavior');await enabled('#sceneBehaviorCreateCheck');await fill('#sceneBehaviorCreateSource',scriptRecord.id,'change');await fill('#sceneBehaviorCreateParameters',initialParameters);await menuLoad();await append('cancelled','Cancelled local button','scene',gameScene.id);await click('#sceneBehaviorCreateCancel');await wait(()=>evaluate("!document.querySelector('#sceneBehaviorCreateDialog').open"),'creation canceled');await closeBuild();assert.deepEqual(await authorTree(author),beforeBehaviors);
  for(const[name,scene]of[['start',startScene],['game',gameScene],['result',resultScene]])behaviors[name]=await createBehavior(name,scene);
  let finalSaved=await authorTree(author);assert.equal((await readRegistry(author)).documents.length,expectedDocuments);
  await call('Page.navigate',{url:base+'/web/?mode=edit&menu-reopened=1'});await wait(()=>evaluate("location.search.includes('menu-reopened=1')&&document.readyState==='complete'&&(await import('/web/modules/app-state.js')).appState.workspace?.name==='First menu creation trial'"),'saved workspace reopened');await evaluate("window.__referenceState=(await import('/web/modules/app-state.js')).appState");
  for(const name of['start','game','result']){await openDocument(behaviors[name].record);await open();await fill('#sceneBehaviorsBinding',behaviors[name].bindingId,'change');const names=await evaluate("Object.fromEntries(Array.from(document.querySelectorAll('#sceneBehaviorsParameters input[id$=\"Name\"]')).map((row,index)=>[row.value,document.querySelector('#sceneBehaviorsParam'+index+'Value').value]))");assert.deepEqual(names,behaviors[name].parameters);await close();}
  assert.deepEqual(await authorTree(author),finalSaved);assert.equal(await fs.readFile(path.join(author,scriptRecord.sourcePath),'utf8'),GODOT_PROJECT_MENU_SCRIPT);
  await openDocument(behaviors.start.record);await open();await fill('#sceneBehaviorsBinding',behaviors.start.bindingId,'change');
  const existingPrefix='#sceneBehaviorsMenuTargets';await enabled(existingPrefix+'Load');await click(existingPrefix+'Load');
  await enabled(existingPrefix+'Assembly');await fill(existingPrefix+'Assembly',assembly.id,'change');await enabled(existingPrefix+'Target');
  const beforeExisting=await authorTree(author),beforeExistingSource=behaviors.start.content;
  await loadValues('sceneBehaviorMenuValues','retry');const existingRows=await valueRows('sceneBehaviorMenuValues');assert.equal(existingRows.length,4);
  for(const[key,next]of Object.entries(finalRetryValues)){const row=existingRows.find(row=>row.key===key);assert.ok(row);await fill('#'+row.id+'Value',String(next),typeof next==='boolean'?'change':'input');}
  const existingParameters=()=>evaluate("Object.fromEntries(Array.from(document.querySelectorAll('#sceneBehaviorsParameters input[id$=\"Name\"]')).map((row,index)=>[row.value,document.querySelector('#sceneBehaviorsParam'+index+'Value').value]))");
  await applyValues('sceneBehaviorMenuValues',finalRetryValues,existingParameters);assert.deepEqual(await authorTree(author),beforeExisting);
  // A state edit keeps the original catalog and selects the button for ordering.
  // Moving away and back must preserve the complete decoded menu source.
  const beforeOrder = (await existingParameters()).items_json;
  const originalIds = JSON.parse(beforeOrder).map(item => item.id);
  assert.equal(originalIds.at(-1), 'retry');
  await enabled(existingPrefix + 'MoveUp');
  assert.equal(await value(existingPrefix + 'Order'), 'retry');
  await click(existingPrefix + 'MoveUp');
  await enabled(existingPrefix + 'MoveDown');
  const shifted = JSON.parse((await existingParameters()).items_json);
  assert.deepEqual(shifted.map(item => item.id), [...originalIds.slice(0, -2), 'retry', originalIds.at(-2)]);
  assert.deepEqual(shifted.at(-2).values, finalRetryValues);
  await click(existingPrefix + 'MoveDown');
  await wait(async () => (await existingParameters()).items_json === beforeOrder, 'existing item source round trip');
  await enabled(existingPrefix + 'MoveUp');
  assert.equal(await value(existingPrefix + 'Assembly'), assembly.id);
  assert.equal(await value(existingPrefix + 'Order'), 'retry');
  assert.deepEqual(await authorTree(author), beforeExisting);
  report.steps.push('The reopened menu retained its selection after state insertion. Moving Retry up and back preserved the exact menu text before normal review and save.');
  const savedButtonSteps = await editSavedMenuButtons({ enabled, click, fill, wait, evaluate, value, parameters: existingParameters,
    initialValues: finalRetryValues, screenshot });
  assert.deepEqual(await authorTree(author), beforeExisting);
  await enabled('#sceneBehaviorsCheck');await click('#sceneBehaviorsCheck');await enabled('#sceneBehaviorsApply');
  const candidate=await evaluate("document.querySelector('#sceneBehaviorsAfter').textContent"),beforeBindings=bindingBytes(beforeExistingSource),afterBindings=bindingBytes(candidate);
  for(const[id,raw]of Object.entries(beforeBindings))if(id!==behaviors.start.bindingId)assert.equal(afterBindings[id],raw,'unrelated binding bytes unchanged');
  await screenshot('existing-menu-values.png');await click('#sceneBehaviorsApply');await wait(()=>evaluate("!document.querySelector('#sceneBehaviorsDialog').open"),'existing state values applied to ordinary draft');
  assert.deepEqual(await authorTree(author),beforeExisting);await saveOrdinary(behaviors.start.record.sourcePath);
  assert.equal(await fs.readFile(path.join(author,behaviors.start.record.sourcePath),'utf8'),candidate);
  behaviors.start.content=candidate;behaviors.start.parameters=JSON.parse(candidate).bindings.find(row=>row.bindingId===behaviors.start.bindingId).parameters;
  finalSaved=await authorTree(author);assert.deepEqual(finalSaved,{...beforeExisting,[behaviors.start.record.sourcePath]:hash(candidate)});
  await openDocument(behaviors.start.record);await open();await fill('#sceneBehaviorsBinding',behaviors.start.bindingId,'change');assert.deepEqual(await existingParameters(),behaviors.start.parameters);await close();assert.deepEqual(await authorTree(author),finalSaved);
  report.steps.push('Saved existing menu edits typed state values, checks/reviews/applies then ordinary Save; reopened values and unrelated binding raw bytes remain exact.');
  report.savedButtonComparisons = await compareSavedMenuButtons({ enabled, click, fill, wait, evaluate, value, sceneId: startScene.id,
    assemblyId: assembly.id, steps: savedButtonSteps, screenshot });
  assert.deepEqual(await authorTree(author), finalSaved);
  report.steps.push('Saved menu actions and the four menu-edit examples agreed. Only ordinary Save wrote the changed Retry label.');

  const finalDirectory=path.join(output,'author-final');await fs.mkdir(finalDirectory);for(const name of Object.keys(finalSaved)){const target=path.join(finalDirectory,name);await fs.mkdir(path.dirname(target),{recursive:true});await fs.copyFile(path.join(author,name),target);}assert.deepEqual(await authorTree(finalDirectory),finalSaved);
  const captured=await captureBuildSnapshot(author,assembly.id);assert.equal(captured.ok,true,JSON.stringify(captured.diagnostics));assert.equal(captured.plan.scenes.length,3);
  report.identities={definition:definition.id,startScene:startScene.id,gameScene:gameScene.id,resultScene:resultScene.id,menuScript:scriptRecord.id,sentinelScript:auxiliaryRecord.id,assembly:assembly.id};
  report.plan={ok:true,snapshotId:captured.snapshotId,assemblyId:assembly.id,title:'Menu targets trial',sceneCount:3};report.authorFinal={path:finalDirectory,hashes:finalSaved,registeredDocuments:expectedDocuments,registeredAssets:0};
  const twinEnv={...env,VIENTO_WORKSPACE_ROOT:twin,XDG_CACHE_HOME:path.join(temporary,'lese-cache'),XDG_CONFIG_HOME:path.join(temporary,'lese-config'),XDG_DATA_HOME:path.join(temporary,'lese-data')};await runCommand(process.execPath,[path.join(appRoot,'scripts/ops/rebuild.mjs')],{cwd:appRoot,env:twinEnv});const twinBase=await serve(fixture,appRoot,twinEnv);
  const beforeBehaviorCount = (await readRegistry(twin)).documents.length;
  assert.equal(beforeBehaviorCount + Object.keys(behaviors).length, expectedDocuments);
  await call('Page.navigate',{url:twinBase+'/web/?mode=edit'});
  await wait(()=>evaluate(`location.origin===${JSON.stringify(new URL(twinBase).origin)}&&document.readyState==='complete'&&(await import('/web/modules/app-state.js')).appState.editBackendAvailable&&!!document.querySelector('#leselangControlBtn')`),'twin editor ready');
  await evaluate("window.__referenceState=(await import('/web/modules/app-state.js')).appState");await wait(()=>evaluate(`window.__referenceState.docs.length===${beforeBehaviorCount}&&!!window.__referenceState.activePath&&!window.__referenceState.isLoadingSource&&!window.__referenceState.isLoadingFields`),'twin initial source ready');await enabled('#docEditBtn');await click('#docEditBtn');await enabled('#docEditSourceModeBtn');await click('#docEditSourceModeBtn');await enabled('#docSourceEditor');await wait(()=>evaluate("window.__referenceState.isEditing&&!window.__referenceState.isLoadingSource&&!window.__referenceState.isLoadingFields&&!window.__referenceState.editHasUnsavedChanges"),'twin saved edit baseline ready');await enabled('#leselangControlBtn');await click('#leselangControlBtn');await enabled('#leselangControlRun');
  const lese=async(source,args)=>{await fill('#leselangControlSource',source);await fill('#leselangControlArguments',JSON.stringify(args,null,2));await enabled('#leselangControlRun');await click('#leselangControlRun');await wait(()=>evaluate("document.querySelector('#leselangControlDialog').getAttribute('aria-busy')==='false'"),'real native Lese run');const text=await evaluate("document.querySelector('#leselangControlResult').textContent");assert.ok(text,await evaluate("document.querySelector('#leselangControlDiagnostic').textContent"));return JSON.parse(text);};
  const runs=[];
  if (inputMapReturnTrial) {
    const before = await authorTree(twin);
    const result = await lese('fn main(object: string) = studio.object.source_location(object_id: object, property_path: "/actions")', { object: createdInputMap.id });
    const located = JSON.parse(result.result.value);
    assert.equal(located.objectId, createdInputMap.id);
    assert.equal(located.sourcePath, createdInputMap.sourcePath);
    assert.equal(located.sourceRevision, report.inputMapReturn.sourceRevision);
    assert.equal(located.location.exact, true);
    assert.equal(located.location.propertyPath, '/actions');
    assert.equal(located.location.encoding, 'utf-16');
    assert.deepEqual(JSON.parse(report.inputMapReturn.content.slice(located.location.start, located.location.end)), JSON.parse(report.inputMapReturn.content).actions);
    assert.deepEqual(await authorTree(twin), before, 'Lese navigation only reads the saved input map');
    report.inputMapReturn.leseLocation = located;
    await screenshot('lese-input-map-location.png');
  }

  const targets = [['start', startScene], ['game', gameScene], ['result', resultScene]];
  for (const [index, [name, scene]] of targets.entries()) {
    const before=await authorTree(twin);const available=await lese('fn main(scene: string) = studio.behavior.creation.menu.assemblies.page(scene_object_id: scene, offset: 0)',{scene:scene.id});assert.deepEqual(available.result.value,[assembly.id]);
    const members=await lese('fn main(scene: string, assembly: string) = studio.behavior.creation.menu.members.page(scene_object_id: scene, assembly_object_id: assembly, offset: 0)',{scene:scene.id,assembly:assembly.id});assert.deepEqual(new Set(members.result.value),new Set([startScene.id,gameScene.id,resultScene.id]));
    let parameters=initialParameters;const appendLese=async(id,label,command,target)=>{const result=await lese('fn main(scene: string, assembly: string, parameters: string, item: string, label: string, command: string, target: string) = studio.behavior.creation.menu.append(scene_object_id: scene, assembly_object_id: assembly, parameters: parameters, item_id: item, label: label, command: command, target_scene_id: target)',{scene:scene.id,assembly:assembly.id,parameters,item:id,label,command,target});parameters=result.result.value;runs.push({name,kind:'append',result});};
    if(name==='start'){
      await appendLese('go','See result · 查看结果 · 結果へ','scene',gameScene.id);const retarget=await lese('fn main(scene: string, assembly: string, parameters: string, item: string, target: string) = studio.behavior.creation.menu.set_target(scene_object_id: scene, assembly_object_id: assembly, parameters: parameters, item_id: item, target_scene_id: target)',{scene:scene.id,assembly:assembly.id,parameters,item:'go',target:resultScene.id});parameters=retarget.result.value;runs.push({name,kind:'retarget',result:retarget});await appendLese('retry',savedRetryLabel,'retry',gameScene.id);
    }else await appendLese('back','Back · 返回 · 戻る','scene',startScene.id);
    if(name==='start'){
      const changed=await lese('fn main(scene: string, assembly: string, parameters: string, values: string) = studio.behavior.creation.menu.set_values(scene_object_id: scene, assembly_object_id: assembly, parameters: parameters, item_id: "retry", values_json: values)',{scene:scene.id,assembly:assembly.id,parameters,values:JSON.stringify(finalRetryValues)});
      parameters=changed.result.value;runs.push({name,kind:'set_values',result:changed});
    }
    assert.deepEqual(JSON.parse(parameters),behaviors[name].parameters);assert.deepEqual(await authorTree(twin),before,'real Lese discovery/fill has no writes');
    const proposal=await lese('fn main(scene: string, path: string, content: string) = studio.behavior.propose_create(scene_object_id: scene, document_type: "document", source_path: path, content: content)',{scene:scene.id,path:behaviors[name].record.sourcePath,content:behaviors[name].content});await enabled('#leselangControlApply');assert.equal(await evaluate("document.querySelector('#leselangControlProposalContent').textContent"),behaviors[name].content);assert.deepEqual(await authorTree(twin),before);if(name==='start')await screenshot('lese-first-menu-review.png');
    await click('#leselangControlApply');
    await wait(async () => {
      try {
        const rows = (await readRegistry(twin)).documents;
        return rows.length === beforeBehaviorCount + index + 1
          && rows.some(row => row.sourcePath === behaviors[name].record.sourcePath);
      } catch { return false; }
    }, 'explicit Lese behavior apply for ' + name);
    await wait(()=>evaluate("document.querySelector('#leselangControlDialog').getAttribute('aria-busy')==='false'"),'Lese applied refresh');assert.equal(await fs.readFile(path.join(twin,behaviors[name].record.sourcePath),'utf8'),behaviors[name].content);
    const replay=await fetch(twinBase+'/api/leselang/apply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({proposalId:proposal.result.value})});assert.equal(replay.status,404);await enabled('#leselangControlRefresh');await click('#leselangControlRefresh');await enabled('#leselangControlRun');
  }
  const twinPlan=await captureBuildSnapshot(twin,assembly.id);assert.equal(twinPlan.ok,true,JSON.stringify(twinPlan.diagnostics));const twinSaved=await authorTree(twin),twinEvidence=path.join(output,'lese');await fs.mkdir(twinEvidence);const twinFinal=path.join(twinEvidence,'author-final');await fs.mkdir(twinFinal);for(const name of Object.keys(twinSaved)){const target=path.join(twinFinal,name);await fs.mkdir(path.dirname(target),{recursive:true});await fs.copyFile(path.join(twin,name),target);}await fs.writeFile(path.join(twinEvidence,'browser.json'),JSON.stringify({ok:true,identities:report.identities,plan:{...report.plan,snapshotId:twinPlan.snapshotId},authorFinal:{path:twinFinal,hashes:twinSaved},menu:{expectedRetryValues:finalRetryValues}},null,2)+'\n');
  report.lese={worker:{executable:worker.executable,sha256:hash(await fs.readFile(worker.executable))},copiedPreBehaviorWorkspace:true,runs,authorFinal:twinSaved};
  report.menu={parameters:behaviors.start.parameters,cancelPreserved:true,reopened:true,firstCreationAndExistingValues:true,expectedRetryValues:finalRetryValues,firstRetryValues:initialRetryValues,sentinelBindingPreserved:true};report.beforeBehavior=beforeBehaviors;
  report.steps.push('Official blank initialization → definition, three scenes, two exact scripts and assembly through actual Studio controls; three menu declarations configured by saved names BEFORE first Save. No manual member UUID insertion or existing behavior editor configuration detour.');
  report.steps.push('Cancel/read/selection/fresh review/pure no-op do not save. Explicit first-creation saves source/registration/scene relation. A twin copied before behavior creation runs real Rust directory+pure menu fill, then existing reviewed single-dispatch behavior.create; duplicate apply refused.');
  report.sampleAfter=await authorTree(source);assert.deepEqual(report.sampleAfter,report.sampleBefore);report.sourcesAfter=await sourceHashes();assert.deepEqual(report.sourcesAfter,report.sourcesBefore);assert.equal(hash(await fs.readFile(fileURLToPath(import.meta.url))),report.driverSha256);assert.deepEqual(report.errors,[]);report.ok=true;
} catch(error) {report.ok=false;report.failure=error.stack;process.exitCode=1;console.error(error);try{await captureFailure?.();}catch(failure){report.captureFailure=failure.message;}}
finally {socket?.close();for(const cleanup of cleanups.reverse())try{await cleanup();}catch(error){report.ok=false;report.errors.push({cleanup:error.message});process.exitCode=1;}report.finishedAt=new Date().toISOString();await fs.writeFile(path.join(output,'browser.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({ok:report.ok,output,screenshots:report.screenshots.length,failure:report.failure},null,2));}
