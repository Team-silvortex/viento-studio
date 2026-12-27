// Actual Studio HTTP UI over a copied reference-game workspace. All writes stay
// in /tmp; this checks author inspection/edit/save/build, not from-blank creation.
import { editorHostInputs } from './helpers/editor-host-inputs.mjs';
import { buildSnapshotFiles } from './helpers/build-snapshot-sources.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import '../adapters/node-studio-core.mjs';
import { serve, request } from './helpers.mjs';
import { runCommand } from '../lib/process.mjs';
import { readRegistry } from '../lib/workspace.mjs';
import { parseJsonSource, locateJsonSource } from '../../engine/json-source.mjs';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const canonical = path.join(appRoot, 'examples/topdown-collect');
const source = path.resolve(process.env.VIENTO_TOPDOWN_SOURCE || canonical);
const output = path.resolve(process.env.VIENTO_EXISTING_SCRIPT_RETURN_OUTPUT || `/tmp/viento-existing-script-return-${Date.now()}`);
const tool = process.env.VIENTO_GODOT_BIN;
if (!tool || !path.isAbsolute(tool)) throw Error('Set VIENTO_GODOT_BIN to an absolute trusted tool path.');
if (!output.startsWith('/tmp/')) throw Error('This smoke writes evidence only beneath /tmp.');
await fs.mkdir(output, { recursive: true }); if ((await fs.readdir(output)).length) throw Error('Use a new empty evidence directory.');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const sourceNames = editorHostInputs(['web/modules/app-scene-script-return.js', 'web/modules/app-scene-script-return-host.js', 'web/modules/app-studio-system.js', 'web/modules/app-project-build.js', 'web/modules/app-runtime.js', 'web/modules/app-state.js', 'web/modules/app-doc-service.js', 'web/modules/app-scene-preview.js', 'web/modules/app-scene-preview-canvas.js', 'web/modules/app-scene-physics2d.js', 'web/modules/app-scene-hud2d.js', 'web/modules/app-scene-behaviors.js', 'web/modules/app-scene-behavior-parameters.js', 'engine/scene-behaviors-edit.mjs', 'engine/godot-project-menu-script.mjs', 'engine/godot-project-pause-script.mjs', 'engine/godot-scene-restart-script.mjs', 'web/i18n/en.js', 'web/i18n/ja.js', 'scripts/adapters/node-project-build.mjs', ...buildSnapshotFiles, 'scripts/lib/doc-api-service.mjs', 'scripts/lib/doc-server-routes.mjs']);
const sourceHashes = async () => Object.fromEntries(await Promise.all(sourceNames.map(async name => [name, hash(await fs.readFile(path.join(appRoot, name)))])));
async function authorTree(root) {
  const hashes = {};
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath || entry.path, entry.name), name = path.relative(root, file);
    if (name.split(path.sep).some(part => part.startsWith('.'))) continue;
    hashes[name] = hash(await fs.readFile(file));
  }
  return Object.fromEntries(Object.entries(hashes).sort());
}
function bindingBytes(content) {
  const parsed = parseJsonSource(content); assert.equal(parsed.ok, true);
  return Object.fromEntries(parsed.value.bindings.map((binding, index) => {
    const range = locateJsonSource(parsed, `/bindings/${index}`); assert.equal(range.exact, true);
    return [binding.bindingId, content.slice(range.start, range.end)];
  }));
}
const cleanups = [], fixture = { after: callback => cleanups.push(callback) };
const report = { startedAt: new Date().toISOString(), steps: [], screenshots: [], jobs: [], errors: [], dialogs: [], layout: {}, limitations: [
  'Real Chrome/HTTP authoring on a disposable copy of the reference game; not installed Tauri, Android or from-blank game creation.',
  'Only one new ordinary script/source registration and one existing behavior source are saved. A network failure is deliberately injected before one Save request reaches the server.',
  'New scripts are not automatically related or bound. The workflow retains the original raw source and multi-binding form; explicit Check/Apply and ordinary Save remain separate.',
  'A concurrent ordinary document API write changes then restores the original behavior baseline to verify return conflicts; no direct author file write is used for that case.',
  'No generated engine/runtime, gameplay input, persistent game save or AI assistant control is covered by this editor-navigation case.'
] };
const wait = async (check, label, budget = 45000) => { for (const end = Date.now() + budget; Date.now() < end;) { if (await check()) return; await delay(100); } throw Error('Timed out: ' + label); };
let socket, captureFailure, confirmAccept = false, author;
try {
  report.sourcesBefore = await sourceHashes(); report.driverSha256 = hash(await fs.readFile(fileURLToPath(import.meta.url)));
  report.sampleBefore = await authorTree(source); report.node = { version: process.version, sha256: hash(await fs.readFile(process.execPath)) }; report.tool = { executable: tool, sha256: hash(await fs.readFile(tool)), version: (await runCommand(tool, ['--version'], { cwd: appRoot })).stdout.trim() };
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-topdown-author-browser-'));
  cleanups.push(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  author = path.join(temporary, 'author'); await fs.cp(source, author, { recursive: true, filter: name => !path.basename(name).startsWith('.') });
  const registry = await readRegistry(author), documents = [];
  for (const record of registry.documents) {
    const content = await fs.readFile(path.join(author, record.sourcePath), 'utf8'); let value; try { value = JSON.parse(content.replace(/^\ufeff/, '')); } catch {}
    documents.push({ record, content, value });
  }
  const assembly = documents.find(row => row.record.sourcePath === 'documents/projects/game.json') || documents.find(row => row.value?.format === 'viento-project-assembly');
  const level = documents.find(row => row.record.sourcePath === 'documents/scenes/level.json') || documents.find(row => row.value?.format === 'viento-scene2d' && row.record.relations?.some(relation => relation.slot === 'physics2d'));
  assert.ok(assembly && level, 'sample has a saved registered assembly and physical level');
  const physics = documents.find(row => row.value?.format === 'viento-scene-physics2d' && row.value.sceneObjectId === level.record.id);
  const hud = documents.find(row => row.value?.format === 'viento-scene-hud2d' && row.value.sceneObjectId === level.record.id);
  const behavior = documents.find(row => row.value?.format === 'viento-scene-behaviors' && row.value.sceneObjectId === level.record.id);
  assert.ok(behavior, 'sample has registered level behaviors');
  const flowScripts = Object.fromEntries(['menu', 'pause', 'restart'].map(name => {
    const document = documents.find(row => row.record.sourcePath === `documents/scripts/${name}.txt`); assert.ok(document, 'registered flow script ' + name); return [name, document];
  }));
  const flowBindings = Object.fromEntries(Object.entries(flowScripts).map(([name, document]) => {
    const binding = behavior.value.bindings.find(row => row.implementation.sourceObjectId === document.record.id); assert.ok(binding, 'existing flow binding ' + name); return [name, binding];
  }));
  assert.equal(behavior.value.bindings.length, 14, 'integrated official level has 14 saved bindings');
  const controller = documents.find(row => row.record.sourcePath === 'documents/scripts/controller.txt') || documents.find(row => /controller/i.test(row.record.sourcePath) && /^extends Node/m.test(row.content));
  const guide = documents.find(row => /\.md$/i.test(row.record.sourcePath) && /guide|说明|玩法|操作/i.test(row.record.sourcePath + ' ' + (row.record.title || '')));
  const editDoc = guide || controller; assert.ok(physics && hud && editDoc, 'sample has registered physics, HUD and editable guide/controller');
  report.sample = { source, assembly: assembly.record, level: level.record, physics: physics.record, hud: hud.record, behavior: behavior.record, flowScripts: Object.fromEntries(Object.entries(flowScripts).map(([name, row]) => [name, row.record])), flowBindings, bindingCount: behavior.value.bindings.length, controller: controller?.record, guide: guide?.record, edited: editDoc.record, sceneCount: assembly.value.sceneIds.length, actorCount: level.value.actors.length, bodyCount: physics.value.bodies.length, hudElements: hud.value.elements.length, preexistingSample: true };
  const env = { ...process.env, VIENTO_APP_ROOT: appRoot, VIENTO_WORKSPACE_ROOT: author, VIENTO_GODOT_BIN: tool, VIENTO_EXECUTION_BACKEND: 'org.viento.godot4', XDG_CACHE_HOME: path.join(temporary, 'cache'), XDG_CONFIG_HOME: path.join(temporary, 'config') };
  delete env.VIENTO_SESSION_TOKEN; delete env.VIENTO_PREFERENCES_PATH;
  const rebuilt = await runCommand(process.execPath, [path.join(appRoot, 'scripts/ops/rebuild.mjs')], { cwd: appRoot, env }); assert.equal(rebuilt.code, 0, JSON.stringify(rebuilt));
  const initial = await authorTree(author); assert.deepEqual(initial, report.sampleBefore, 'index rebuild must preserve sample author bytes');
  const base = await serve(fixture, appRoot, env), state = async () => { const result = await fetch(`${base}/api/project-build`).then(r => r.json()); return result.data || result; };
  const profile = path.join(temporary, 'chrome'); await fs.mkdir(profile);
  const chrome = spawn(process.argv[2] || '/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--window-size=1440,1100', 'about:blank'], { stdio: 'ignore' });
  cleanups.push(async () => { if (chrome.exitCode === null && chrome.signalCode === null) { const exited = once(chrome, 'exit'); chrome.kill(); await exited; } });
  let port; await wait(async () => { try { port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; return Boolean(port); } catch { return false; } }, 'Chrome startup');
  const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json()); socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl); await once(socket, 'open');
  const pending = new Map(); let sequence = 0;
  const call = (method, params = {}) => new Promise((resolve, reject) => { const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  socket.addEventListener('message', event => { const data = JSON.parse(event.data); if (data.id) { const p = pending.get(data.id); pending.delete(data.id); data.error ? p?.reject(Error(data.error.message)) : p?.resolve(data.result); } else if (data.method === 'Runtime.exceptionThrown') report.errors.push(data.params.exceptionDetails); else if (data.method === 'Page.javascriptDialogOpening') { report.dialogs.push({ type: data.params.type, message: data.params.message, accepted: confirmAccept }); void call('Page.handleJavaScriptDialog', { accept: confirmAccept }); } });
  const evaluate = async expression => { const result = await call('Runtime.evaluate', { expression: `(async()=>(${expression}))()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails)); return result.result.value; };
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const value = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
  const fill = (selector, value, event = 'input') => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true}));})()`);
  const enabled = selector => wait(() => evaluate(`document.querySelector(${JSON.stringify(selector)})?.disabled===false&&document.querySelector(${JSON.stringify(selector)}).checkVisibility()`), selector + ' enabled');
  const screenshot = async name => { const result = await call('Page.captureScreenshot', { format: 'png' }), bytes = Buffer.from(result.data, 'base64'); await fs.writeFile(path.join(output, name), bytes); report.screenshots.push({ name, bytes: bytes.length, sha256: hash(bytes) }); };
  const idle = () => wait(() => evaluate(`(()=>{const s=window.__topdownState;return !s.isSaving&&!s.isRebuilding&&!s.isLoadingSource})()`), 'editor idle');
  const openDocument = async record => {
    await idle();
    await wait(() => evaluate(`window.__topdownState.docs.some(row=>row.id===${JSON.stringify(record.id)})`), 'registered document index loaded');
    const indexPath = await evaluate(`(()=>{const d=window.__topdownState.docs.find(row=>row.id===${JSON.stringify(record.id)});if(!d)throw Error('Registered sample document missing from index');return d.path;})()`);
    await wait(() => evaluate(`Array.from(document.querySelectorAll('#docList button[data-path]')).some(button=>button.dataset.path===${JSON.stringify(indexPath)})`), 'document sidebar rendered');
    await evaluate(`Array.from(document.querySelectorAll('#docList button[data-path]')).find(button=>button.dataset.path===${JSON.stringify(indexPath)}).click()`);
    await wait(() => evaluate(`window.__topdownState.activePath===${JSON.stringify(indexPath)}&&!window.__topdownState.isLoadingSource`), 'selected ' + record.sourcePath);
    await wait(async () => { const s = await evaluate(`({editing:window.__topdownState.isEditing,source:window.__topdownState.activeEditSource,loading:window.__topdownState.isLoadingSource,canEdit:document.querySelector('#docEditBtn')?.disabled===false})`); if (s.editing && (s.source === record.sourcePath || s.source.endsWith('/' + record.sourcePath)) && !s.loading) return true; if (!s.editing && !s.loading && s.canEdit) await click('#docEditBtn'); return false; }, 'editing ' + record.sourcePath);
    await enabled('#docEditSourceModeBtn'); await click('#docEditSourceModeBtn');
    await wait(() => evaluate(`document.querySelector('#docSourceEditor').checkVisibility()&&!document.querySelector('#docSourceEditor').disabled`), 'source editor visible');
  };
  const openBuild = async target => { if (!await evaluate(`document.querySelector('#projectBuildDialog')?.open`)) { await enabled('#projectBuildBtn'); await click('#projectBuildBtn'); } await enabled('#projectBuildScene'); await fill('#projectBuildScene', target, 'change'); };
  const closeBuild = async () => { await click('#projectBuildClose'); await wait(() => evaluate(`!document.querySelector('#projectBuildDialog').open`), 'build closed'); };
  const language = async value => { await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false }); await evaluate(`(await import('/web/i18n/index.js')).applyLanguage(${JSON.stringify(value)})`); };
  const resetSize = async () => { await call('Emulation.clearDeviceMetricsOverride'); await evaluate(`(await import('/web/i18n/index.js')).applyLanguage('zh-CN')`); };
  const parameters = () => evaluate(`Object.fromEntries(Array.from(document.querySelectorAll('#sceneBehaviorsParameters input[id$="Name"]')).map((row,index)=>[row.value,document.querySelector('#sceneBehaviorsParam'+index+'Value').value]))`);
  const rowValueSelector = async name => {
    const index = await evaluate(`Array.from(document.querySelectorAll('#sceneBehaviorsParameters input[id$="Name"]')).findIndex(row=>row.value===${JSON.stringify(name)})`);
    assert.ok(index >= 0, 'parameter row ' + name); return '#sceneBehaviorsParam' + index + 'Value';
  };
  const openBehavior = async () => { await enabled('#sceneBehaviorsBtn'); await click('#sceneBehaviorsBtn'); await enabled('#sceneBehaviorsAddBinding'); };
  const closeBehavior = async () => { await click('#sceneBehaviorsCancel'); await wait(() => evaluate(`!document.querySelector('#sceneBehaviorsDialog').open`), 'behavior closed'); };
  const selectFlow = async name => {
    const binding = flowBindings[name]; await fill('#sceneBehaviorsBinding', binding.bindingId, 'change');
    assert.equal(await value('#sceneBehaviorsSource'), binding.implementation.sourceObjectId); assert.equal(await value('#sceneBehaviorsInstance'), binding.instanceId);
    assert.deepEqual(await parameters(), Object.fromEntries(Object.entries(binding.parameters).map(([key, val]) => [key, String(val)])));
  };
  const modalLayout = async selector => evaluate(`(()=>{const d=document.querySelector(${JSON.stringify(selector)});return {noOverflow:d.scrollWidth<=d.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1,title:d.querySelector('h2')?.textContent,width:innerWidth,height:innerHeight};})()`);
  captureFailure = async () => { await screenshot('failure.png'); report.pageFailure = await evaluate(`({text:document.body.innerText,source:document.querySelector('#docSourceEditor')?.value,state:window.__topdownState,requests:window.__existingReturnRequests})`); report.serviceFailure = await state(); };
  await call('Runtime.enable'); await call('Page.enable'); report.browser = (await call('Browser.getVersion')).product;
  await call('Page.navigate', { url: `${base}/web/?mode=edit` });
  await wait(() => evaluate(`document.readyState==='complete'&&(await import('/web/modules/app-state.js')).appState.editBackendAvailable&&document.querySelector('#projectBuildBtn')?.hidden===false`), 'Studio startup');
  await evaluate(`window.__topdownState=(await import('/web/modules/app-state.js')).appState`);


  await evaluate(`(()=>{window.__existingReturnRequests=[];window.__failNextScriptSave=false;const original=window.fetch.bind(window);window.fetch=async(input,init)=>{const url=String(input);let body;try{body=JSON.parse(init?.body||'null')}catch{};if(window.__failNextScriptSave&&url.includes('/api/doc')&&init?.method==='POST'&&body?.path?.endsWith('/existing-return.txt')){window.__failNextScriptSave=false;window.__existingReturnRequests.push({url,method:'POST',body,rejectedBeforeDispatch:true});throw Error('Deliberate transport failure before dispatch');}const response=await original(input,init);if(url.includes('/api/doc')||url.includes('scene-behavior'))window.__existingReturnRequests.push({url,method:init?.method||'GET',body,status:response.status});return response;};})()`);
  await openDocument(behavior.record);
  const baseContent = behavior.content, rawDraft = baseContent + '\n \t\n', bindingRawBefore = bindingBytes(rawDraft);
  await fill('#docSourceEditor', rawDraft); await wait(() => evaluate('window.__topdownState.editHasUnsavedChanges'), 'raw behavior draft dirty');
  await evaluate(`(()=>{const e=document.querySelector('#docSourceEditor');e.setSelectionRange(12,24);e.scrollTop=50;})()`);
  await openBehavior(); await selectFlow('menu');
  const wantedTitle = 'Retained draft · Author / 作者 / 作者';
  await fill(await rowValueSelector('title'), wantedTitle); await enabled('#sceneBehaviorsCheck'); await click('#sceneBehaviorsCheck'); await enabled('#sceneBehaviorsApply');
  assert.equal(await evaluate("document.querySelector('#sceneBehaviorsBefore').textContent"), rawDraft);
  for (const lang of ['en','ja','zh-CN']) {
    await language(lang); const layout=await modalLayout('#sceneBehaviorsDialog');assert.equal(layout.noOverflow,true,JSON.stringify(layout));report.layout['entry-'+lang]=layout;
    await evaluate("document.querySelector('#sceneBehaviorsNewScript').scrollIntoView({block:'center'})");await screenshot('entry-'+lang+'-390.png');
  }
  await resetSize();
  await enabled('#sceneBehaviorsNewScript'); await click('#sceneBehaviorsNewScript'); await enabled('#scriptCreateApply');
  assert.equal(await evaluate("document.querySelector('#sceneBehaviorsDialog').open"),false);
  assert.deepEqual(await authorTree(author),initial,'parking dirty raw and reviewed form writes nothing');
  confirmAccept=true;await click('#scriptCreateCancel');confirmAccept=false;
  await enabled('#sceneBehaviorScriptReturn');await click('#sceneBehaviorScriptReturn');await enabled('#sceneBehaviorsCheck');
  assert.equal(await value('#docSourceEditor'),rawDraft.replace(/\r\n?/g,'\n'));assert.equal(await evaluate('window.__topdownState.editHasUnsavedChanges'),true);
  assert.equal(await value(await rowValueSelector('title')),wantedTitle);assert.equal(await value('#sceneBehaviorsBinding'),flowBindings.menu.bindingId);
  assert.equal(await evaluate("document.querySelector('#sceneBehaviorsApply').disabled"),true);assert.equal(await evaluate("document.querySelector('#sceneBehaviorsReview').hidden"),true);
  assert.deepEqual(await authorTree(author),initial);report.steps.push('Cancel script chooser, explicitly return, retain dirty raw bytes and selected reviewed form; old approval is revoked without any author write.');
  await enabled('#sceneBehaviorsNewScript');await click('#sceneBehaviorsNewScript');await enabled('#scriptCreateApply');
  await fill('#scriptCreateStarter','godot-node','change');await fill('#scriptCreatePath','documents/scripts/existing-return.txt');await enabled('#scriptCreateApply');await click('#scriptCreateApply');
  await wait(()=>evaluate('window.__topdownState.isCreating&&window.__topdownState.editHasUnsavedChanges'),'ordinary script draft');
  assert.equal(await evaluate("document.querySelector('#sceneBehaviorScriptReturn').disabled"),true);assert.deepEqual(await authorTree(author),initial);
  await fill('#docSourceEditor',(await value('#docSourceEditor'))+'\n# ordinary script author edit\n');
  await evaluate('window.__failNextScriptSave=true');await enabled('#docSaveBtn');await click('#docSaveBtn');await idle();
  assert.equal(await evaluate('window.__failNextScriptSave'),false);assert.equal(await evaluate('window.__topdownState.isCreating&&window.__topdownState.editHasUnsavedChanges'),true);
  assert.equal(await evaluate("document.querySelector('#sceneBehaviorScriptReturn').disabled"),true);assert.deepEqual(await authorTree(author),initial);
  await enabled('#docSaveBtn');await click('#docSaveBtn');await wait(()=>evaluate('!window.__topdownState.isCreating&&!window.__topdownState.editHasUnsavedChanges&&!window.__topdownState.isSaving&&!window.__topdownState.isRebuilding'),'ordinary script saved');
  const scriptSaved=await authorTree(author),newFiles=Object.keys(scriptSaved).filter(p=>!Object.hasOwn(initial,p));assert.equal(newFiles.length,2);assert.ok(newFiles.includes('documents/scripts/existing-return.txt'));
  for(const [p,h]of Object.entries(initial))assert.equal(scriptSaved[p],h,'existing author file retained '+p);
  await screenshot('script-saved-before-explicit-return.png');
  await enabled('#sceneBehaviorScriptReturn');await click('#sceneBehaviorScriptReturn');await enabled('#sceneBehaviorsCheck');
  assert.equal(await value('#docSourceEditor'),rawDraft.replace(/\r\n?/g,'\n'));assert.equal(await value(await rowValueSelector('title')),wantedTitle);
  assert.equal(await evaluate("document.querySelector('#sceneBehaviorsApply').disabled"),true);
  assert.equal(await evaluate("document.querySelector('#sceneBehaviorsSource').options.length"),8,'unrelated new script is not auto-added');
  assert.deepEqual(await authorTree(author),scriptSaved);report.steps.push('A failed ordinary Save keeps both drafts and blocks return; retry saves exactly script+registration, then explicit return restores raw source and form without auto-linking.');
  await click('#sceneBehaviorsCheck');await enabled('#sceneBehaviorsApply');
  const afterContent=await evaluate("document.querySelector('#sceneBehaviorsAfter').textContent");assert.equal(await evaluate("document.querySelector('#sceneBehaviorsBefore').textContent"),rawDraft);
  const candidate=JSON.parse(afterContent),expected=structuredClone(behavior.value);expected.bindings.find(b=>b.bindingId===flowBindings.menu.bindingId).parameters.title=wantedTitle;assert.deepEqual(candidate,expected);
  const bindingRawAfter=bindingBytes(afterContent);for(const [id,bytes]of Object.entries(bindingRawBefore))if(id!==flowBindings.menu.bindingId)assert.equal(bindingRawAfter[id],bytes,'untouched binding raw bytes '+id);
  assert.ok(afterContent.endsWith('\n \t\n'),'retained trailing source bytes preserved');
  for(const lang of ['en','ja','zh-CN']){await language(lang);const layout=await modalLayout('#sceneBehaviorsDialog');assert.equal(layout.noOverflow,true);report.layout['review-'+lang]=layout;await evaluate("document.querySelector('#sceneBehaviorsReview').scrollIntoView({block:'center'})");await screenshot('review-'+lang+'-390.png');}
  await resetSize();await click('#sceneBehaviorsApply');await wait(()=>evaluate("!document.querySelector('#sceneBehaviorsDialog').open"),'applied only to draft');assert.deepEqual(await authorTree(author),scriptSaved);
  await enabled('#docSaveBtn');await click('#docSaveBtn');await idle();await wait(()=>evaluate('!window.__topdownState.editHasUnsavedChanges'),'saved behavior clean');
  const saved=await authorTree(author);assert.deepEqual(saved,{...scriptSaved,[behavior.record.sourcePath]:hash(afterContent)});
  await openDocument(behavior.record);await openBehavior();await fill('#sceneBehaviorsBinding',flowBindings.menu.bindingId,'change');assert.equal(await value(await rowValueSelector('title')),wantedTitle);await closeBehavior();
  report.steps.push('Fresh complete Check review preserves thirteen other binding source ranges and retained trailing raw bytes; Apply writes only the editor draft, ordinary Save persists the one selected title and reopen reads it.');
  // Verify an actual concurrent baseline change blocks return and preserves the
  // parked source/form; restoring the exact baseline enables explicit retry.
  const conflictDraft=afterContent+'\n  \n';await fill('#docSourceEditor',conflictDraft);await openBehavior();await fill('#sceneBehaviorsBinding',flowBindings.menu.bindingId,'change');await fill(await rowValueSelector('title'),wantedTitle+' [conflict retained]');
  await enabled('#sceneBehaviorsNewScript');await click('#sceneBehaviorsNewScript');await enabled('#scriptCreateApply');confirmAccept=true;await click('#scriptCreateCancel');confirmAccept=false;
  const before=await request(base,'/api/doc?path='+encodeURIComponent(behavior.record.sourcePath));assert.equal(before.status,200);
  const changed=await request(base,'/api/doc',{path:behavior.record.sourcePath,content:before.data.content+'\n',expectedVersion:before.data.version});assert.equal(changed.status,200);
  await enabled('#sceneBehaviorScriptReturn');await click('#sceneBehaviorScriptReturn');await wait(()=>evaluate("!document.querySelector('#sceneBehaviorScriptReturn').disabled"),'conflicted return settled');
  assert.equal(await evaluate("document.querySelector('#sceneBehaviorsDialog').open"),false);assert.equal(await evaluate("document.querySelector('#sceneBehaviorScriptTools').hidden"),false);
  assert.equal(await evaluate("document.querySelector('#sceneBehaviorsDialog').dataset.dirty"),'true');await screenshot('concurrent-baseline-return-blocked.png');
  const latest=await request(base,'/api/doc?path='+encodeURIComponent(behavior.record.sourcePath));const restored=await request(base,'/api/doc',{path:behavior.record.sourcePath,content:afterContent,expectedVersion:latest.data.version});assert.equal(restored.status,200);
  await click('#sceneBehaviorScriptReturn');await enabled('#sceneBehaviorsCheck');assert.equal(await value('#docSourceEditor'),conflictDraft.replace(/\r\n?/g,'\n'));assert.equal(await value(await rowValueSelector('title')),wantedTitle+' [conflict retained]');
  assert.equal(await evaluate("document.querySelector('#sceneBehaviorsApply').disabled"),true);confirmAccept=true;await closeBehavior();await click('#docCancelBtn');confirmAccept=false;await idle();
  assert.deepEqual(await authorTree(author),saved);report.steps.push('Concurrent ordinary API baseline write blocks return with both drafts retained. Restoring exact original bytes enables explicit retry; canceling the restored form/raw draft preserves saved data.');
  report.authorBefore=initial;report.authorAfter=await authorTree(author);report.newAuthorPaths=newFiles;report.changedExistingAuthorPaths=Object.keys(initial).filter(p=>report.authorAfter[p]!==initial[p]);assert.deepEqual(report.changedExistingAuthorPaths,[behavior.record.sourcePath]);
  report.requests=await evaluate('window.__existingReturnRequests');report.sampleAfter=await authorTree(source);assert.deepEqual(report.sampleAfter,report.sampleBefore);
  report.sourcesAfter=await sourceHashes();assert.deepEqual(report.sourcesAfter,report.sourcesBefore);assert.deepEqual(report.errors,[]);report.ok=true;
  await fs.copyFile(fileURLToPath(import.meta.url),path.join(output,'driver.mjs'));await fs.writeFile(path.join(output,'behavior-before.json'),rawDraft);await fs.writeFile(path.join(output,'behavior-after.json'),afterContent);
} catch (error) { report.ok = false; report.failure = error.stack; process.exitCode = 1; console.error(error); try { await captureFailure?.(); } catch (failure) { report.captureFailure = failure.message; } }
finally {
  socket?.close();
  for (const cleanup of cleanups.reverse()) try { await cleanup(); } catch (error) { report.ok = false; report.errors.push({ cleanup: error.message }); process.exitCode = 1; }
  report.finishedAt = new Date().toISOString(); await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(report, null, 2) + '\n'); console.log(JSON.stringify({ ok: report.ok, output, screenshots: report.screenshots.length, steps: report.steps, failure: report.failure }, null, 2));
}
