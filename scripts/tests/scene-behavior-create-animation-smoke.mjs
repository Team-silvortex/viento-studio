// Real authoring controls, then the same task through Lese's real Rust VM.
// Only the empty official template is seeded. No authored document is injected.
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
import { listScriptStarters } from '../../engine/script-authoring.mjs';
import { captureBuildSnapshot } from '../adapters/node-build-snapshot.mjs';
import { getLeselangTool } from '../lib/leselang-tool.mjs';

const app = fileURLToPath(new URL('../../', import.meta.url));
const output = path.resolve(process.env.VIENTO_CREATE_ANIMATION_OUTPUT || `/tmp/viento-create-animation-${Date.now()}`);
assert.ok(output.startsWith('/tmp/')); await fs.mkdir(output, { recursive: true }); assert.deepEqual(await fs.readdir(output), []);
const worker = await getLeselangTool(); assert.equal(worker.available, true, 'Explicitly prepare the real native Lese worker.');
const sha = bytes => createHash('sha256').update(bytes).digest('hex'), json = value => JSON.stringify(value, null, 2) + '\n';
const sources = editorHostInputs(['engine/scene-behavior-create-animation.mjs', 'engine/leselang-control.mjs', 'scripts/lib/leselang-service.mjs', 'scripts/lib/doc-api-service.mjs',
  'web/modules/app-scene-behavior-create-animation.js', 'web/modules/app-scene-behavior-create.js', 'web/modules/app-project-build.js', 'web/modules/app-runtime.js',
  'web/modules/app-leselang-control.js', 'web/scene-behavior-create.css', 'web/i18n/en.js', 'web/i18n/ja.js', 'scripts/tests/scene-behavior-create-animation-smoke.mjs']);
const fingerprints = async root => {
  const result = {};
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) if (entry.isFile()) {
    const file = path.join(entry.parentPath || entry.path, entry.name), name = path.relative(root, file);
    if (!name.split(path.sep).some(part => part.startsWith('.'))) result[name] = sha(await fs.readFile(file));
  }
  return Object.fromEntries(Object.entries(result).sort());
};
const hashes = async () => Object.fromEntries(await Promise.all(sources.map(async p => [p, sha(await fs.readFile(path.join(app, p)))])));
const cleanups = [], t = { after: fn => cleanups.push(fn) };
const report = { status: 'running', startedAt: new Date().toISOString(), steps: [], screenshots: [], errors: [], requests: [], layouts: {}, limitations: [
  'Initial workspace/template folders are harness-initialized; library and native picker creation are not automated.',
  'Definition, scene, two official scripts, animation, named clips, assembly and first behavior are authored through actual Studio controls and ordinary source Save.',
  'Lese comparison starts from a copy of the GUI-authored pre-behavior workspace. It is a separate control-path task, not a second all-from-empty project.',
  'Real Chrome and native Rust worker; actual Godot execution is a separate observer smoke. No installed Tauri, device or independent distribution claim.'
] };
const wait = async (fn, label) => { for (const end = Date.now() + 45000; Date.now() < end;) { if (await fn()) return; await delay(80); } throw Error('Timed out: ' + label); };
let socket, evaluate, call;
try {
  report.sourcesBefore = await hashes();
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-create-animation-ui-')); cleanups.push(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 15, retryDelay: 100 }));
  const author = path.join(temporary, 'author'), twin = path.join(temporary, 'lese'); await fs.mkdir(author);
  const blank = PROJECT_TEMPLATE_CATALOG.templates.find(row => row.packageId === 'org.viento.blank'); assert.ok(blank);
  await fs.writeFile(path.join(author, 'workspace.json'), json({ format: 'viento-workspace', version: 3, id: randomUUID(), name: 'First animation binding', createdAt: 0,
    ...structuredClone(WORKSPACE_LAYOUT), documentTypes: structuredClone(blank.documentTypes) }));
  for (const folder of ['documents', 'assets', 'templates', 'metadata/documents', 'metadata/assets']) await fs.mkdir(path.join(author, folder), { recursive: true });
  for (const [name, content] of Object.entries(blank.templates)) await fs.writeFile(path.join(author, 'templates', name), content);
  await registerWorkspace(author); assert.equal((await readRegistry(author)).documents.length, 0);
  const envFor = (root, suffix) => { const env = { ...process.env, VIENTO_APP_ROOT: app, VIENTO_WORKSPACE_ROOT: root, VIENTO_LESELANG_WORKER: worker.executable,
    XDG_CACHE_HOME: path.join(temporary, `cache-${suffix}`), XDG_CONFIG_HOME: path.join(temporary, `config-${suffix}`), XDG_DATA_HOME: path.join(temporary, `data-${suffix}`) };
    delete env.VIENTO_SESSION_TOKEN; delete env.VIENTO_PREFERENCES_PATH; return env; };
  const env = envFor(author, 'gui'); await runCommand(process.execPath, [path.join(app, 'scripts/ops/rebuild.mjs')], { cwd: app, env });
  const base = await serve(t, app, env), profile = path.join(temporary, 'chrome'); await fs.mkdir(profile);
  const chrome = spawn('/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--window-size=1440,1100', 'about:blank'], { stdio: 'ignore' });
  cleanups.push(async () => { if (chrome.exitCode === null && chrome.signalCode === null) { const ended = once(chrome, 'exit'); chrome.kill(); await ended; } });
  let port; await wait(async () => { try { port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; return Boolean(port); } catch { return false; } }, 'Chrome');
  const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json()); socket = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl); await once(socket, 'open');
  let sequence = 0; const pending = new Map(), network = new Map();
  call = (method, params = {}) => new Promise((resolve, reject) => { const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  socket.addEventListener('message', event => { const message = JSON.parse(event.data); if (message.id) { const p = pending.get(message.id); if (p) { pending.delete(message.id); message.error ? p.reject(Error(JSON.stringify(message.error))) : p.resolve(message.result); } return; }
    if (message.method === 'Runtime.exceptionThrown') report.errors.push(message.params.exceptionDetails);
    if (message.method === 'Page.javascriptDialogOpening') void call('Page.handleJavaScriptDialog', { accept: true });
    if (message.method === 'Network.requestWillBeSent' && new URL(message.params.request.url).pathname.startsWith('/api/')) {
      const request = message.params.request, row = { url: new URL(request.url).pathname, method: request.method, body: request.postData ? JSON.parse(request.postData) : null }; network.set(message.params.requestId, row); report.requests.push(row);
    }
    if (message.method === 'Network.responseReceived' && network.has(message.params.requestId)) network.get(message.params.requestId).status = message.params.response.status;
  });
  evaluate = async expression => { const result = await call('Runtime.evaluate', { expression: `(async()=>(${expression}))()`, awaitPromise: true, returnByValue: true, userGesture: true }); if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails)); return result.result.value; };
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const fill = (selector, value, event = 'input') => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.value=${JSON.stringify(value)};e.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true}));})()`);
  const value = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).value`);
  const enabled = selector => wait(() => evaluate(`document.querySelector(${JSON.stringify(selector)})?.disabled===false&&!document.querySelector(${JSON.stringify(selector)}).hidden`), selector);
  const screenshot = async name => { const result = await call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(output, name), Buffer.from(result.data, 'base64')); report.screenshots.push(name); };
  const navigate = async url => { await call('Page.navigate', { url: url + '/web/?mode=edit' }); await wait(() => evaluate(`!!document.querySelector('#docCreateBtn')`), 'document shell'); await evaluate(`(window.__animationState=(await import('/web/modules/app-state.js')).appState,true)`); await wait(() => evaluate(`window.__animationState.editBackendAvailable&&!window.__animationState.isLoadingSource`), 'editor'); };
  const idle = () => wait(() => evaluate(`!window.__animationState.isSaving&&!window.__animationState.isRebuilding&&!window.__animationState.isLoadingSource&&!window.__animationState.editHasUnsavedChanges`), 'saved idle');
  const record = async (root, sourcePath) => { const row = (await readRegistry(root)).documents.find(row => row.sourcePath === sourcePath); assert.ok(row, sourcePath); return row; };
  const save = async file => { await enabled('#docSaveBtn'); await click('#docSaveBtn'); await wait(async () => (await readRegistry(author)).documents.some(row => row.sourcePath === file), 'registered ' + file); await idle(); };
  const openSource = async row => { await wait(() => evaluate(`window.__animationState.docs.some(d=>d.id===${JSON.stringify(row.id)})`), 'indexed source');
    await evaluate(`(()=>{const p=window.__animationState.docs.find(d=>d.id===${JSON.stringify(row.id)}).path;Array.from(document.querySelectorAll('#docList button[data-path]')).find(b=>b.dataset.path===p).click();})()`);
    await wait(() => evaluate(`window.__animationState.activePath===window.__animationState.docs.find(d=>d.id===${JSON.stringify(row.id)}).path&&!window.__animationState.isLoadingSource`), 'source selected');
    await wait(async()=>{const s=await evaluate(`({editing:window.__animationState.isEditing,source:window.__animationState.activeEditSource,canEdit:document.querySelector('#docEditBtn')?.disabled===false})`);if(s.editing&&(s.source===row.sourcePath||s.source.endsWith('/'+row.sourcePath)))return true;if(!s.editing&&s.canEdit)await click('#docEditBtn');return false;},'source edit ready');
    await enabled('#docEditSourceModeBtn'); await click('#docEditSourceModeBtn'); await enabled('#docSourceEditor'); };
  const openBuild = async sceneId => { if (!await evaluate(`document.querySelector('#projectBuildDialog').open`)) { await enabled('#projectBuildBtn'); await click('#projectBuildBtn'); } if (sceneId) { await enabled('#projectBuildScene'); await fill('#projectBuildScene', sceneId, 'change'); } };
  const closeBuild = async () => { await click('#projectBuildClose'); await wait(() => evaluate(`!document.querySelector('#projectBuildDialog').open`), 'build closed'); };
  await call('Runtime.enable'); await call('Page.enable'); await call('Network.enable'); await call('Network.setCacheDisabled', { cacheDisabled: true }); await navigate(base);
  report.initial = await fingerprints(author); await enabled('#docCreateBtn'); await click('#docCreateBtn'); await wait(() => evaluate(`window.__animationState.isCreating&&!window.__animationState.isLoadingTemplate`), 'ordinary new source');
  await fill('#docCreatePathInput', 'documents/actor.md'); await fill('#docSourceEditor', '# Animated actor\n\nOrdinary authored definition.\n'); await save('documents/actor.md'); const definition = await record(author, 'documents/actor.md');
  await openBuild(); await enabled('#projectBuildCreateScene'); await click('#projectBuildCreateScene'); await enabled('#sceneCreateCheck');
  await fill('#sceneCreateName', 'Named animation scene'); await fill('#sceneCreatePath', 'documents/scenes/main.json'); await fill('#sceneCreateType', 'document', 'change'); await fill('#sceneActor0Object', definition.id, 'change'); await fill('#sceneActor0Controls', 'none', 'change'); await fill('#sceneActor0Speed', '0');
  await click('#sceneCreateCheck'); await enabled('#sceneCreateSave'); await click('#sceneCreateSave'); await enabled('#sceneCreateClose'); await click('#sceneCreateClose'); const scene = await record(author, 'documents/scenes/main.json'); await closeBuild();
  const createScript = async (id, file) => { const starter = listScriptStarters().find(s => s.id === id); assert.ok(starter); await enabled('#scriptCreateBtn'); await click('#scriptCreateBtn'); await enabled('#scriptCreateApply'); await fill('#scriptCreateStarter', id, 'change'); await fill('#scriptCreateType', 'document', 'change'); await fill('#scriptCreatePath', file); await click('#scriptCreateApply'); await wait(() => evaluate(`!document.querySelector('#scriptCreateDialog').open&&window.__animationState.isCreating`), 'script draft'); await save(file); assert.equal(await fs.readFile(path.join(author, file), 'utf8'), starter.content); return record(author, file); };
  const subscriber = await createScript('godot-project-animation-event', 'documents/scripts/play-clip.txt'), publisher = await createScript('godot-project-events', 'documents/scripts/checkpoint.txt');
  await openBuild(scene.id); await enabled('#projectBuildSceneAnimation'); await click('#projectBuildSceneAnimation'); await enabled('#sceneAnimationCreateCheck');
  await fill('#sceneAnimationCreateType', 'document', 'change'); await fill('#sceneAnimationCreatePath', 'documents/animations/main.json'); await fill('#sceneAnimationCreateProperty', 'offset2d', 'change'); await fill('#sceneAnimationCreateDuration', '2'); await fill('#sceneAnimationCreateLoop', 'false', 'change'); await fill('#sceneAnimationCreateEndX', '100'); await fill('#sceneAnimationCreateEndY', '0');
  await click('#sceneAnimationCreateCheck'); await enabled('#sceneAnimationCreateSave'); await click('#sceneAnimationCreateSave'); await enabled('#sceneAnimationCreateClose'); await click('#sceneAnimationCreateClose'); await closeBuild(); const animation = await record(author, 'documents/animations/main.json');
  await openSource(animation); const animationSource = JSON.parse(await value('#docSourceEditor')); animationSource.schemaVersion = 3; animationSource.clips = [
    { id: randomUUID(), name: '演出 / Action', startSeconds: 0, endSeconds: .5, loop: false }, { id: randomUUID(), name: '演出 / Action', startSeconds: 1, endSeconds: 2, loop: false } ];
  await fill('#docSourceEditor', json(animationSource)); await save(animation.sourcePath);
  await openBuild(scene.id); await enabled('#projectBuildAssembly'); await click('#projectBuildAssembly'); await enabled('#projectAssemblyNew'); await click('#projectAssemblyNew'); await enabled('#projectAssemblyCheck');
  await fill('#projectAssemblyName', 'Animation creation trial'); await fill('#projectAssemblyPath', 'documents/projects/game.json'); await fill('#projectAssemblyType', 'document', 'change'); await fill('#projectAssemblyCandidate', scene.id, 'change'); await click('#projectAssemblyAdd'); await fill('#projectAssemblyEntry', scene.id, 'change'); await click('#projectAssemblyCheck'); await enabled('#projectAssemblySave'); await click('#projectAssemblySave'); await enabled('#projectAssemblyCancel'); await click('#projectAssemblyCancel'); await closeBuild(); const assembly = await record(author, 'documents/projects/game.json');
  const beforeBehavior = await fingerprints(author); assert.equal((await readRegistry(author)).documents.length, 6); await fs.cp(author, twin, { recursive: true });
  report.steps.push('Starting with the empty official template, ordinary controls save six documents: definition, scene, two unchanged official scripts, animation with two same-name clips, and assembly.');
  await openBuild(scene.id); await enabled('#projectBuildCreateBehavior'); await click('#projectBuildCreateBehavior'); await enabled('#sceneBehaviorCreateParameters'); await fill('#sceneBehaviorCreateType', 'document', 'change'); await fill('#sceneBehaviorCreatePath', 'documents/behaviors/main.json'); await fill('#sceneBehaviorCreateSource', subscriber.id, 'change');
  const parameterSource = '{\n  "event_name" : "checkpoint",\n  "clip_\\u0069d" : ""\n}'; await fill('#sceneBehaviorCreateParameters', parameterSource);
  const anim = suffix => '#sceneBehaviorCreateAnimation' + suffix;
  await enabled(anim('Load')); await click(anim('Load')); await enabled(anim('Clip')); assert.equal(await value('#sceneBehaviorCreateParameters'), parameterSource); assert.deepEqual(await fingerprints(author), beforeBehavior);
  const choices = await evaluate(`Array.from(document.querySelector(${JSON.stringify(anim('Clip'))}).options).filter(o=>o.value).map(o=>({id:o.value,label:o.textContent}))`);
  assert.deepEqual(choices.map(row => row.id), animationSource.clips.map(row => row.id)); assert.notEqual(choices[0].label, choices[1].label);
  await fill(anim('Clip'), animationSource.clips[1].id, 'change'); await fill(anim('Parameter'), 'clip_id', 'change'); assert.equal(await value('#sceneBehaviorCreateParameters'), parameterSource);
  await enabled(anim('Use')); await click(anim('Use')); await wait(() => evaluate(`document.querySelector('#sceneBehaviorCreateParameters').value.includes(${JSON.stringify(animationSource.clips[1].id)})`), 'explicit clip insertion');
  const expectedParameters = parameterSource.replace(' : ""', ' : "' + animationSource.clips[1].id + '"'); assert.equal(await value('#sceneBehaviorCreateParameters'), expectedParameters); assert.deepEqual(await fingerprints(author), beforeBehavior);
  await evaluate(`document.querySelector('#sceneBehaviorCreateAnimation').scrollIntoView({block:'start'})`); await screenshot('creation-clip-choice-desktop.png');
  await click('#sceneBehaviorCreateAddBinding'); await fill('#sceneBehaviorCreateSource', publisher.id, 'change'); await click('#sceneBehaviorCreateCheck'); await enabled('#sceneBehaviorCreateSave'); const candidate = await evaluate(`document.querySelector('#sceneBehaviorCreateSourceText').textContent`);
  assert.deepEqual(await fingerprints(author), beforeBehavior); const planned = JSON.parse(candidate); assert.equal(planned.bindings.length, 2); assert.equal(planned.bindings[0].parameters.clip_id, animationSource.clips[1].id);
  await screenshot('creation-review-desktop.png');
  for (const language of ['zh-CN', 'en', 'ja']) { await evaluate(`(await import('/web/i18n/index.js')).applyLanguage(${JSON.stringify(language)})`); await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    await evaluate(`document.querySelector('#sceneBehaviorCreateSourceText').scrollIntoView({block:'center'})`);
    report.layouts[language] = await evaluate(`(()=>{const d=document.querySelector('#sceneBehaviorCreateDialog');return {page:document.documentElement.scrollWidth,width:innerWidth,client:d.clientWidth,scroll:d.scrollWidth};})()`); assert.ok(report.layouts[language].page <= 390); assert.ok(report.layouts[language].scroll <= report.layouts[language].client + 1); await screenshot(`creation-${language}-390.png`); }
  await call('Emulation.clearDeviceMetricsOverride'); await click('#sceneBehaviorCreateSave'); await wait(async () => (await readRegistry(author)).documents.length === 7, 'ordinary behavior apply'); await enabled('#sceneBehaviorCreateClose'); await click('#sceneBehaviorCreateClose'); await closeBuild();
  const saved = await fingerprints(author); assert.equal(await fs.readFile(path.join(author, 'documents/behaviors/main.json'), 'utf8'), candidate);
  report.guiChanged = [...new Set([...Object.keys(beforeBehavior), ...Object.keys(saved)])].filter(p => beforeBehavior[p] !== saved[p]).sort(); assert.equal(report.guiChanged.length, 3);
  report.steps.push('First creation chooses the second same-name clip and one existing String explicitly; read/selection/review are zero-write. One ordinary behavior transaction saves the exact reviewed source and two registrations.');
  const twinEnv = envFor(twin, 'lese'); await runCommand(process.execPath, [path.join(app, 'scripts/ops/rebuild.mjs')], { cwd: app, env: twinEnv }); const twinBase = await serve(t, app, twinEnv); await navigate(twinBase);
  await enabled('#leselangControlBtn'); await click('#leselangControlBtn'); await enabled('#leselangControlRun');
  const lese = async (source, args) => { await fill('#leselangControlSource', source); await fill('#leselangControlArguments', json(args)); await enabled('#leselangControlRun'); await click('#leselangControlRun');
    await wait(() => evaluate(`document.querySelector('#leselangControlDialog').getAttribute('aria-busy')==='false'`), 'native Lese run'); const text = await evaluate(`document.querySelector('#leselangControlResult').textContent`); assert.ok(text, await evaluate(`document.querySelector('#leselangControlDiagnostic').textContent`)); return JSON.parse(text); };
  const clips = await lese('fn main(scene: string) = studio.animation.clips.page(scene_object_id: scene, offset: 0)', { scene: scene.id }); assert.equal(clips.result.type, 'string_list'); assert.deepEqual(clips.result.value, animationSource.clips.map(c => c.id));
  const filled = await lese('fn main(scene: string, parameters: string, parameter: string, clip: string) = studio.behavior.creation.animation.fill(scene_object_id: scene, parameters: parameters, parameter: parameter, clip_id: clip)', { scene: scene.id, parameters: parameterSource, parameter: 'clip_id', clip: animationSource.clips[1].id }); assert.equal(filled.result.value, expectedParameters);
  assert.deepEqual(await fingerprints(twin), beforeBehavior);
  const proposed = await lese('fn main(scene: string, path: string, content: string) = studio.behavior.propose_create(scene_object_id: scene, document_type: "document", source_path: path, content: content)', { scene: scene.id, path: 'documents/behaviors/main.json', content: candidate });
  assert.equal(proposed.result.type, 'string'); await enabled('#leselangControlApply'); assert.deepEqual(await fingerprints(twin), beforeBehavior);
  const reviewText = await evaluate(`document.querySelector('#leselangControlReview').textContent`); assert.equal(await evaluate(`document.querySelector('#leselangControlProposalContent').textContent`),candidate); assert.ok(reviewText.includes(scene.id)); await evaluate(`document.querySelector('#leselangControlProposalContent').scrollIntoView({block:'start'})`); await screenshot('lese-creation-review-desktop.png');
  await click('#leselangControlApply'); await wait(async () => (await readRegistry(twin)).documents.length === 7, 'Lese explicit apply'); await wait(() => evaluate(`document.querySelector('#leselangControlDialog').getAttribute('aria-busy')==='false'`), 'Lese refresh');
  assert.equal(await fs.readFile(path.join(twin, 'documents/behaviors/main.json'), 'utf8'), candidate);
  const twinAfter = await fingerprints(twin); report.leseChanged = [...new Set([...Object.keys(beforeBehavior), ...Object.keys(twinAfter)])].filter(p => beforeBehavior[p] !== twinAfter[p]).sort(); assert.equal(report.leseChanged.length, 3);
  const replay = await fetch(twinBase + '/api/leselang/apply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: json({ proposalId: proposed.result.value }) }); assert.equal(replay.status, 404);
  report.steps.push('A twin pre-behavior workspace runs real Rust clip discovery, the identical pure String-token fill, behavior preview and explicit Lese apply. Exactly three files change; duplicate apply is rejected.');
  for (const [name, root] of [['gui', author], ['lese', twin]]) { const captured = await captureBuildSnapshot(root, assembly.id); assert.equal(captured.ok, true, JSON.stringify(captured.diagnostics)); assert.equal(captured.plan.scenes[0].behaviors.bindings.length, 2);
    await fs.writeFile(path.join(output, `${name}-plan.json`), json(captured)); const final = path.join(output, `${name}-author`); await fs.cp(root, final, { recursive: true }); assert.deepEqual(await fingerprints(final), await fingerprints(root)); }
  report.identities = { definition: definition.id, scene: scene.id, animation: animation.id, assembly: assembly.id, subscriber: subscriber.id, publisher: publisher.id, clips: animationSource.clips, bindings: planned.bindings.map(b => b.bindingId), instanceId: planned.bindings[0].instanceId };
  report.beforeBehavior = beforeBehavior; report.guiAfter = saved; report.leseAfter = twinAfter; report.worker = { executable: worker.executable, sha256: sha(await fs.readFile(worker.executable)) };
  report.sourcesAfter = await hashes(); assert.deepEqual(report.sourcesAfter, report.sourcesBefore); assert.deepEqual(report.errors, []); report.status = 'passed';
} catch (error) { report.status = 'failed'; report.failure = error.stack; process.exitCode = 1; try { if (evaluate) report.failurePage = await evaluate(`({text:document.body.innerText,dialogs:Array.from(document.querySelectorAll('dialog[open]'),d=>d.id)})`); if (call) { const png = await call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(output, 'failure.png'), Buffer.from(png.data, 'base64')); } } catch {} }
finally { socket?.close(); for (const cleanup of cleanups.reverse()) { try { await cleanup(); } catch (error) { report.cleanupError = error.message; } } report.finishedAt = new Date().toISOString(); await fs.writeFile(path.join(output, 'browser.json'), json(report)); console.log(json({ output, status: report.status, failure: report.failure })); }
