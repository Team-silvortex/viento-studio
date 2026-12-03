// Real Chrome proof of shared decoded-image ownership across preview and layout editors.
// Run: VIENTO_IMAGE_RESOURCES_OUTPUT=/empty/path node scripts/tests/scene-preview-image-resources-smoke.mjs [chromium]
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { deflateSync } from 'node:zlib';
import strictAssert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { serve } from './helpers.mjs';
import { runCommand } from '../lib/process.mjs';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { createWorldCommandService } from '../adapters/node-world-commands.mjs';
import { readWorldProjection } from '../adapters/node-world-projection.mjs';
import { registerWorkspace } from '../lib/workspace.mjs';
import { importMediaAsset } from '../lib/media-assets.mjs';
import { PROJECT_TEMPLATE_CATALOG, WORKSPACE_LAYOUT } from '../lib/project-layout.mjs';

let assertionCount = 0;
const assert = new Proxy(strictAssert, { get(target, key) { const value = Reflect.get(target, key); return typeof value === 'function' ? (...args) => { assertionCount++; return Reflect.apply(value, target, args); } : value; } });
const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const output = path.resolve(process.env.VIENTO_IMAGE_RESOURCES_OUTPUT || path.join(os.tmpdir(), `viento-image-resources-${Date.now()}`));
await fs.mkdir(output, { recursive: true });
if ((await fs.readdir(output)).length) throw new Error('Choose an empty VIENTO_IMAGE_RESOURCES_OUTPUT; old evidence is immutable.');
const cleanups = [], t = { after: cleanup => cleanups.push(cleanup) };
const report = { startedAt: new Date().toISOString(), assertions: 0, steps: [], errors: [], limitations: [
  'Actual local HTTP editor and headless Chrome software canvas; no installed Tauri, Android, GPU, RSS or project-capacity acceptance.',
  'One legal 4096 by 4096 PNG and four existing layout entry paths. Legal 2048² actor sizes decode a shared 2048² canvas in each workflow. Pixel-copy counters distinguish full-size canvas copies from required image decode and renderer drawing.',
  'The historical clone loop is replayed once as an explicit reference operation on the same real decoded canvas; this is not a run of the entire old application.',
] };
const sources = ['engine/scene-preview-image-resources.mjs', 'web/modules/scene-preview-image-resources.js', 'web/modules/app-scene-preview.js',
  'web/modules/app-scene-layout.js', 'web/modules/app-scene-composition-layout.js', 'web/modules/app-scene-composition-batch-layout.js',
  'web/modules/app-project-build.js', 'web/modules/app-scene-authoring.js', 'scripts/tests/scene-preview-image-resources-smoke.mjs'];
const hashes = async () => Object.fromEntries(await Promise.all(sources.map(async name => [name, buildHash(await fs.readFile(path.join(appRoot, name)))])));
const json = value => JSON.stringify(value, null, 2) + '\n';
const wait = async (check, label, timeout = 45000) => { for (let elapsed = 0; elapsed < timeout; elapsed += 100) { if (await check()) return; await delay(100); } throw new Error(`Timed out: ${label}`); };
async function sourceTree(root) {
  const result = {};
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath || entry.path, entry.name), relative = path.relative(root, file);
    if (!relative.startsWith('.viento/')) result[relative] = buildHash(await fs.readFile(file));
  }
  return result;
}
function largePng() {
  // A real 4096² PNG. Legal 2048² actor targets resample it below the preview pixel budget.
  const crc = bytes => { let value = -1; for (const byte of bytes) { value ^= byte; for (let i = 0; i < 8; i++) value = value >>> 1 ^ (value & 1 ? 0xedb88320 : 0); } return (value ^ -1) >>> 0; };
  const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]), result = Buffer.alloc(body.length + 8); result.writeUInt32BE(data.length); body.copy(result, 4); result.writeUInt32BE(crc(body), body.length + 4); return result; };
  const size = 4096, row = Buffer.alloc(size * 4 + 1), pixels = Buffer.alloc(row.length * size);
  for (let x = 0; x < size; x++) { row[x * 4 + 1] = 23; row[x * 4 + 2] = 151; row[x * 4 + 3] = 109; row[x * 4 + 4] = 255; }
  for (let y = 0; y < size; y++) row.copy(pixels, y * row.length);
  const header = Buffer.alloc(13); header.writeUInt32BE(size); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header), chunk('IDAT', deflateSync(pixels, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
let socket, captureFailure;
try {
  report.sourceBefore = await hashes();
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-image-resource-browser-'));
  cleanups.push(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  const root = path.join(temporary, 'workspace'), template = PROJECT_TEMPLATE_CATALOG.templates.find(item => item.packageId === 'org.viento.blank');
  const write = async (relative, content) => { const file = path.join(root, relative); await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, content); };
  for (const name of ['documents', 'templates', 'metadata/documents', 'metadata/assets', 'assets']) await fs.mkdir(path.join(root, name), { recursive: true });
  await write('workspace.json', json({ format: 'viento-workspace', version: 3, id: randomUUID(), name: 'Image lease proof', createdAt: 0, ...WORKSPACE_LAYOUT, documentTypes: template.documentTypes }));
  for (const [name, content] of Object.entries(template.templates)) await write(`templates/${name}`, content);
  await registerWorkspace(root);
  const execute = createWorldCommandService(root);
  const create = async (command, sourcePath, content) => {
    const view = await readWorldProjection(root), request = { command, mode: 'apply', worldId: view.world.id, baseRevision: view.world.revision,
      actorRef: { kind: 'tool', id: 'scene-preview-image-resources-smoke' }, objectId: randomUUID(), documentType: 'document', sourcePath, content };
    await execute(request); return request;
  };
  const object = await create('object.create', 'documents/subject.md', '# Shared image / 共用画像\n\nResource lifetime fixture.\n');
  const bytes = largePng(), image = (await importMediaAsset(root, Readable.from([bytes]), 'large-4096.png')).asset;
  report.fixture = { decodedWidth: 2048, decodedHeight: 2048, actorSize: [2048, 2048], imageId: image.id, encodedBytes: bytes.length, sha256: buildHash(bytes), width: 4096, height: 4096, decodedPixels: 4194304, rgbaEstimateBytes: 16777216 };
  const actorId = randomUUID();
  const source = json({ format: 'viento-scene2d', schemaVersion: 2, title: 'Saved large image', viewport: [4096, 4096], background: '#101827', actors: [
    { instanceId: actorId, objectId: object.objectId, position: [2048, 2048], size: [2048, 2048], color: '#ffffff', speed: 0, controls: 'none', imageResourceId: image.id },
  ] });
  const scene = await create('scene.create', 'documents/scenes/large.json', source);
  const recipe = { format: 'viento-scene-composition', schemaVersion: 1, scene: { title: 'Large composition', viewport: [4096, 4096], background: '#101827' },
    fragments: [{ fragmentId: 'image', groups: [], actors: [{ key: 'picture', objectId: object.objectId, position: [2048, 2048], size: [2048, 2048], color: '#ffffff', speed: 0, controls: 'none', imageResourceId: image.id }] }],
    placements: [{ placementId: randomUUID(), fragmentId: 'image', actorIds: { picture: randomUUID() }, groupIds: {} },
      { placementId: randomUUID(), fragmentId: 'image', offset: [1024, 0], actorIds: { picture: randomUUID() }, groupIds: {} }] };
  const recipeSource = json(recipe), recipeDocument = await create('object.create', 'documents/scenes/recipe.json', recipeSource);
  const env = { ...process.env, VIENTO_APP_ROOT: appRoot, VIENTO_WORKSPACE_ROOT: root, XDG_CACHE_HOME: path.join(temporary, 'cache') };
  delete env.VIENTO_GODOT_BIN; delete env.VIENTO_SESSION_TOKEN; delete env.VIENTO_PREFERENCES_PATH;
  await runCommand(process.execPath, [path.join(appRoot, 'scripts/ops/rebuild.mjs')], { cwd: appRoot, env });
  const initial = await sourceTree(root), base = await serve(t, appRoot, env);
  const profile = path.join(temporary, 'chrome'); await fs.mkdir(profile);
  const chrome = spawn(process.argv[2] || '/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--window-size=1440,1100', 'about:blank'], { stdio: 'ignore' });
  cleanups.push(async () => { if (chrome.exitCode === null && chrome.signalCode === null) { const exited = once(chrome, 'exit'); chrome.kill(); await exited; } });
  let port;
  await wait(async () => { try { port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; return !!port; } catch { return false; } }, 'Chrome');
  const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json());
  socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl); await once(socket, 'open');
  const pending = new Map(); let sequence = 0;
  const call = (method, params = {}) => new Promise((resolve, reject) => { const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  socket.addEventListener('message', event => { const value = JSON.parse(event.data); if (value.id) {
    const request = pending.get(value.id); pending.delete(value.id); value.error ? request?.reject(new Error(value.error.message)) : request?.resolve(value.result);
  } else if (value.method === 'Runtime.exceptionThrown') report.errors.push(value.params.exceptionDetails);
    else if (value.method === 'Page.javascriptDialogOpening') { (report.confirmations ||= []).push(value.params.message); void call('Page.handleJavaScriptDialog', { accept: true }); } });
  const evaluate = async expression => { const result = await call('Runtime.evaluate', { expression: `(async () => (${expression}))()`, awaitPromise: true, returnByValue: true }); if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails)); return result.result.value; };
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const fill = (selector, value, event = 'input') => evaluate(`(() => { const input = document.querySelector(${JSON.stringify(selector)}); if(input.id === 'docSourceEditor' && (document.querySelector('#projectBuildDialog').open || input.disabled || !input.checkVisibility())) throw Error('Source editor is not interactive'); input.value = ${JSON.stringify(value)}; input.dispatchEvent(new Event(${JSON.stringify(event)}, { bubbles: true })); })()`);
  const enabled = selector => wait(() => evaluate(`document.querySelector(${JSON.stringify(selector)})?.disabled === false && !document.querySelector(${JSON.stringify(selector)}).hidden`), `${selector} enabled`);
  const screenshot = async name => { const value = await call('Page.captureScreenshot', { format: 'png' }), bytes = Buffer.from(value.data, 'base64'); await fs.writeFile(path.join(output, name), bytes); (report.screenshots ||= []).push({ path: name, bytes: bytes.length, sha256: buildHash(bytes) }); };
  captureFailure = async () => { await screenshot('failure.png'); report.pageFailure = await evaluate(`({ text: document.body.innerText, probe: window.__imageProbe?.snapshot(), captures: window.__sceneCaptures, editor: document.querySelector('#docSourceEditor')?.value })`); };
  await call('Runtime.enable'); await call('Page.enable'); report.browser = (await call('Browser.getVersion')).product;
  await call('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    const nativeCreate = Document.prototype.createElement, nativeDraw = CanvasRenderingContext2D.prototype.drawImage;
    const ids = new WeakMap(), canvases = [], phases = {}; let nextId = 0;
    const identify = canvas => { if (!ids.has(canvas)) { ids.set(canvas, ++nextId); canvases.push(canvas); } return ids.get(canvas); };
    const probe = window.__imageProbe = { phase: 'startup',
      snapshot() { return { phase: this.phase, phases: structuredClone(phases), canvases: canvases.map(canvas => ({ uid: ids.get(canvas), id: canvas.id, width: canvas.width, height: canvas.height, connected: canvas.isConnected })) }; },
      referenceClone(uid) { const source = canvases.find(canvas => ids.get(canvas) === uid); if (!source || source.width !== 2048 || source.height !== 2048) throw Error('Reference requires actual current decoded 2048-square canvas'); this.phase = 'historical-reference-clone'; const copy = document.createElement('canvas'); copy.width = source.width; copy.height = source.height; copy.getContext('2d').drawImage(source, 0, 0); const result = { sourceUid: uid, targetUid: identify(copy), pixels: copy.width * copy.height }; copy.width = 0; copy.height = 0; this.phase = 'after-reference'; return result; }
    };
    Document.prototype.createElement = function(name, ...rest) { const result = nativeCreate.call(this, name, ...rest); if (String(name).toLowerCase() === 'canvas') identify(result); return result; };
    CanvasRenderingContext2D.prototype.drawImage = function(source, ...args) {
      const target = this.canvas, targetUid = identify(target), sourceIsCanvas = source instanceof HTMLCanvasElement, sourceUid = sourceIsCanvas ? identify(source) : null;
      const phase = phases[probe.phase] ||= { decodeCalls: 0, cloneCalls: 0, clonePixels: 0, frameCalls: 0, draws: [] };
      const decode = source instanceof HTMLImageElement && target.width === 2048 && target.height === target.width && !target.id;
      const clone = sourceIsCanvas && source.width === 2048 && source.height === source.width && target.width === source.width && target.height === source.height && !target.id;
      const frame = sourceIsCanvas && source.width === 2048 && source.height === source.width && !!target.id;
      if (decode) phase.decodeCalls++; if (clone) { phase.cloneCalls++; phase.clonePixels += target.width * target.height; } if (frame) phase.frameCalls++;
      if ((decode || clone || frame) && phase.draws.length < 128) phase.draws.push({ kind: decode ? 'decode' : clone ? 'clone' : 'frame', sourceUid, targetUid, targetId: target.id, width: target.width, height: target.height });
      return nativeDraw.call(this, source, ...args);
    };
  })()` });
  await call('Page.navigate', { url: `${base}/web/?mode=edit` });
  await wait(() => evaluate(`document.readyState === 'complete' && (await import('/web/modules/app-state.js')).appState.editBackendAvailable && !document.querySelector('#projectBuildBtn').hidden`), 'editor');
  await evaluate(`(() => { const original = window.fetch.bind(window); window.__sceneCaptures = []; window.__writeRequests = []; window.fetch = async(input, init) => { const response = await original(input, init), url = typeof input === 'string' ? input : input.url; if(url.includes('/api/scene-preview') && init?.method === 'POST') { const body = await response.clone().json(); window.__sceneCaptures.push({ request: JSON.parse(init.body), status: response.status, payload: body.data || body }); } if(init?.method && !['GET','HEAD'].includes(init.method.toUpperCase())) window.__writeRequests.push({url,method:init.method,status:response.status}); return response; }; })()`);
  const count = () => evaluate('window.__sceneCaptures.length'), latest = () => evaluate('window.__sceneCaptures.at(-1)');
  const ready = async (previous = -1) => { await wait(async () => await count() > previous && !await evaluate(`document.querySelector('#projectBuildPreviewPanel').getAttribute('aria-busy') === 'true'`), 'preview and decode'); const captured = await latest(); assert.equal(captured.status, 200); assert.equal(captured.payload.ok, true); return captured; };
  const phase = name => evaluate(`window.__imageProbe.phase = ${JSON.stringify(name)}`);
  const probe = () => evaluate('window.__imageProbe.snapshot()');
  const decoded = async () => (await probe()).canvases.filter(canvas => !canvas.id && canvas.width === 2048 && canvas.height === canvas.width);
  const canvas = uid => evaluate(`window.__imageProbe.snapshot().canvases.find(canvas => canvas.uid === ${uid})`);
  const noCopies = async name => { const state = await probe(), result = state.phases[name]; assert.ok(result, `phase ${name} has actual image drawing`); assert.equal(result.cloneCalls, 0); assert.equal(result.clonePixels, 0); assert.ok(result.frameCalls > 0); (report.phases ||= []).push({ name, result, liveDecoded: state.canvases.filter(c => !c.id && c.width === 2048 && c.height === c.width).length }); return result; };
  const openPreview = async id => { await click('#projectBuildBtn'); await enabled('#projectBuildScene'); await fill('#projectBuildScene', id, 'change'); await click('#projectBuildTabPreview'); await enabled('#scenePreviewRefresh'); return ready(); };
  const refresh = async draft => { const before = await count(); await enabled(draft ? '#scenePreviewDraftRefresh' : '#scenePreviewRefresh'); await click(draft ? '#scenePreviewDraftRefresh' : '#scenePreviewRefresh'); return ready(before); };
  const closePreview = async () => { await click('#projectBuildClose'); await wait(() => evaluate(`!document.querySelector('#projectBuildDialog').open`), 'preview closed'); };
  const sourceEditor = async () => { await click('#scenePreviewSource'); await wait(() => evaluate(`document.activeElement.id === 'docSourceEditor' && !document.querySelector('#projectBuildDialog').open`), 'ordinary source editor'); };
  const editor = () => evaluate(`document.querySelector('#docSourceEditor').value`);
  const layoutOpen = async draft => { await enabled(draft ? '#scenePreviewDraftLayoutEdit' : '#scenePreviewLayoutEdit'); await click(draft ? '#scenePreviewDraftLayoutEdit' : '#scenePreviewLayoutEdit'); await wait(() => evaluate(`document.querySelector('#sceneLayoutDialog').open && !document.querySelector('#sceneLayoutX').disabled`), 'scene layout'); };
  const layoutClose = async () => { await click('#sceneLayoutCancel'); await wait(() => evaluate(`!document.querySelector('#sceneLayoutDialog').open`), 'scene layout closed'); };

  await phase('saved-preview'); await openPreview(scene.objectId); await refresh(false);
  assert.equal((await decoded()).length, 1); const first = (await decoded())[0];
  report.reference = await evaluate(`window.__imageProbe.referenceClone(${first.uid})`);
  assert.equal(report.reference.pixels, 4194304); const reference = (await probe()).phases['historical-reference-clone']; assert.equal(reference.cloneCalls, 1); assert.equal(reference.clonePixels, 4194304);
  await phase('saved-layout'); await layoutOpen(false); await delay(120); await noCopies('saved-layout'); assert.equal((await decoded()).length, 1);
  await screenshot('saved-layout-shared-image.png');
  // Fault probe: the real parent's refresh/close handlers run while the child owns its snapshot.
  await phase('saved-parent-refresh'); await refresh(false); assert.equal((await canvas(first.uid)).width, 2048); assert.equal((await decoded()).length, 2);
  await closePreview(); await wait(async () => (await decoded()).length === 1, 'parent replacement image released after close event'); assert.equal((await canvas(first.uid)).width, 2048); assert.equal((await decoded()).length, 1);
  await phase('saved-child-after-parent-close'); await click('#sceneLayoutZoomIn'); await delay(120); const held = await noCopies('saved-child-after-parent-close');
  assert.ok(held.draws.some(draw => draw.kind === 'frame' && draw.sourceUid === first.uid && draw.targetId === 'sceneLayoutCanvas'));
  await layoutClose(); await wait(async () => (await decoded()).length === 0, 'child image released after close event'); assert.equal((await canvas(first.uid)).width, 0); assert.equal((await decoded()).length, 0); assert.deepEqual(await sourceTree(root), initial);
  report.steps.push('Saved layout draws the same single decoded 2048² canvas without a resource clone. Parent refresh temporarily owns a replacement while child retains old pixels; parent close releases its replacement, child still renders old snapshot, and final child close zeros the last resource.');

  await phase('source-preview'); await openPreview(scene.objectId); await sourceEditor();
  const draftSource = source.replace('Saved large image', 'Draft image / 草稿 / 下書き'); await fill('#docSourceEditor', draftSource);
  await openPreview(scene.objectId); const draft = await refresh(true); assert.equal(draft.request.draft.content, draftSource);
  await phase('source-layout'); await layoutOpen(true); await delay(100); await noCopies('source-layout'); assert.equal((await decoded()).length, 1);
  await fill('#sceneLayoutX', '2075', 'change'); await enabled('#sceneLayoutCheck'); await click('#sceneLayoutCheck'); await enabled('#sceneLayoutSave');
  const reviewed = await evaluate(`document.querySelector('#sceneLayoutSource').textContent`); assert.equal(JSON.parse(reviewed).actors[0].position[0], 2075); assert.equal(await editor(), draftSource); assert.deepEqual(await sourceTree(root), initial);
  const beforeApply = await count(); await click('#sceneLayoutSave'); await wait(() => evaluate(`!document.querySelector('#sceneLayoutDialog').open`), 'apply source layout'); await ready(beforeApply); assert.equal(await editor(), reviewed); assert.deepEqual(await sourceTree(root), initial);
  await screenshot('source-layout-applied-memory.png'); await closePreview(); await enabled('#docSaveBtn'); await click('#docSaveBtn');
  await wait(() => evaluate(`!(await import('/web/modules/app-state.js')).appState.editHasUnsavedChanges`), 'ordinary Save');
  assert.equal(await fs.readFile(path.join(root, scene.sourcePath), 'utf8'), reviewed);
  const afterSave = await sourceTree(root); assert.deepEqual(Object.keys(initial).filter(name => initial[name] !== afterSave[name]), [scene.sourcePath]); assert.deepEqual(Object.keys(afterSave).sort(), Object.keys(initial).sort());
  report.normalSave = { onlyChangedFile: scene.sourcePath, sha256: buildHash(reviewed), position: [2075, 2048] };
  report.steps.push('Dirty source opens shared-image layout, reviews a coordinate-only patch, applies to memory with original bytes preserved, then uses ordinary Save. Exactly one declared scene source file changes; fixture assets and registrations remain exact.');

  await phase('composition-preview'); await openPreview(recipeDocument.objectId); await refresh(false); await sourceEditor(); assert.equal(await editor(), recipeSource);
  await openPreview(recipeDocument.objectId); await refresh(false); await click(`#scenePreviewObjects button[data-actor-id="${recipe.placements[0].actorIds.picture}"]`);
  await phase('composition-single-layout'); await enabled('#scenePreviewCompositionLayout'); await click('#scenePreviewCompositionLayout'); await wait(() => evaluate(`document.querySelector('#sceneCompositionLayoutDialog')?.open && !document.querySelector('#sceneCompositionLayoutX').disabled`), 'composition single layout');
  await delay(100); await noCopies('composition-single-layout'); assert.equal((await decoded()).length, 1); await screenshot('composition-single-shared-image.png');
  await click('#sceneCompositionLayoutCancel'); await wait(() => evaluate(`!document.querySelector('#sceneCompositionLayoutDialog').open`), 'composition single cancel');
  await phase('composition-batch-layout'); await enabled('#scenePreviewCompositionBatchLayout'); await click('#scenePreviewCompositionBatchLayout'); await wait(() => evaluate(`document.querySelector('#sceneCompositionBatchLayoutDialog')?.open && !document.querySelector('#sceneCompositionBatchLayoutSelectAll').disabled`), 'composition batch layout');
  await delay(100); await noCopies('composition-batch-layout'); assert.equal((await decoded()).length, 1); await screenshot('composition-batch-shared-image.png');
  await click('#sceneCompositionBatchLayoutCancel'); await wait(() => evaluate(`!document.querySelector('#sceneCompositionBatchLayoutDialog').open`), 'composition batch cancel'); await closePreview(); await wait(async () => (await decoded()).length === 0, 'decoded resources released after close event'); assert.equal((await decoded()).length, 0); assert.deepEqual(await sourceTree(root), afterSave);
  report.steps.push('Saved composition source opens both single-instance and batch layout canvas editors. Both draw their original 2048² static decoded image with zero full-size resource copies; cancellation preserves exact recipe source and all author files.');

  for (let iteration = 0; iteration < 3; iteration++) {
    await phase(`repeat-${iteration}`); await openPreview(scene.objectId); await refresh(false); await layoutOpen(false); await delay(50); assert.equal((await decoded()).length, 1); await layoutClose(); await closePreview(); await wait(async () => (await decoded()).length === 0, 'decoded resources released after close event'); assert.equal((await decoded()).length, 0); await noCopies(`repeat-${iteration}`);
  }
  report.steps.push('Three further saved-preview/layout open-close cycles leave zero live 2048² decoded resources after both owners close.');
  report.probe = await probe(); assert.ok(report.probe.canvases.filter(canvas => !canvas.id).every(canvas => canvas.width === 0 && canvas.height === 0), 'all retained test references to decoded/resource canvases have released backing dimensions');
  report.captures = await evaluate('window.__sceneCaptures'); report.requests = await evaluate('window.__writeRequests');
  const authorRequests = report.requests.filter(item => item.url.includes('/api/world/commands') || /\/api\/doc(?:\?|$)/.test(item.url)); assert.equal(authorRequests.length, 1); assert.equal(authorRequests[0].status, 200); assert.ok(/\/api\/doc(?:\?|$)/.test(authorRequests[0].url));
  assert.deepEqual(await sourceTree(root), afterSave); assert.deepEqual(report.errors, []); report.sourceAfter = await hashes(); assert.deepEqual(report.sourceAfter, report.sourceBefore, 'production and driver frozen throughout actual Chrome proof');
  report.ok = true;
} catch(error) { report.ok = false; report.failure = error.stack; console.error(error); process.exitCode = 1; try { await captureFailure?.(); } catch(failure) { report.captureFailure = failure.message; } }
finally { socket?.close(); for(const cleanup of cleanups.reverse()) try { await cleanup(); } catch(error) { report.ok = false; report.errors.push({ cleanup: error.message }); process.exitCode = 1; }
  report.assertions = assertionCount; report.finishedAt = new Date().toISOString(); await fs.writeFile(path.join(output, 'browser.json'), json(report)); console.log(JSON.stringify({ ok: report.ok, assertions: report.assertions, steps: report.steps, failure: report.failure, output }, null, 2)); }
