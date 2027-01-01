// Real browser Scene2D authoring preview: no runtime tool and no persistent preview output.
// Run: VIENTO_SCENE_PREVIEW_OUTPUT=/empty/evidence/path node scripts/tests/scene-preview-smoke.mjs [chromium]
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { serve } from './helpers.mjs';
import { preparedBrowserHost } from './helpers/prepared-editor-runtime.mjs';
import { previewEnvironment } from './helpers/scene-preview-environment.mjs';
import { runCommand } from '../lib/process.mjs';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { createWorldCommandService } from '../adapters/node-world-commands.mjs';
import { readWorldProjection } from '../adapters/node-world-projection.mjs';
import { registerWorkspace } from '../lib/workspace.mjs';
import { importMediaAsset } from '../lib/media-assets.mjs';
import { getProjectionTemplates, lockProjectionTemplate } from '../../engine/object-projection.mjs';
import { PROJECT_TEMPLATE_CATALOG, WORKSPACE_LAYOUT } from '../lib/project-layout.mjs';

const appRoot = process.env.VIENTO_TEST_DESKTOP_RUNTIME ?? fileURLToPath(new URL('../../', import.meta.url));
const output = path.resolve(process.env.VIENTO_SCENE_PREVIEW_OUTPUT || path.join(os.tmpdir(), `viento-scene-preview-evidence-${Date.now()}`));
await fs.mkdir(output, { recursive: true });
if ((await fs.readdir(output)).length) throw new Error('Choose an empty VIENTO_SCENE_PREVIEW_OUTPUT directory; prior evidence is immutable.');
const cleanups = [], t = { after: cleanup => cleanups.push(cleanup) };
const report = { startedAt: new Date().toISOString(), browser: '', steps: [], errors: [], svgRequests: [], limitations: [
  'HTTP editor and real Chrome canvas only; packaged Tauri IPC and Android were not exercised.',
  'This is a static authoring preview. No Godot tool, runtime movement, audio, or gameplay was used.',
] };
let socket, captureFailure;
const wait = async (check, label, milliseconds = 45000) => {
  for (let elapsed = 0; elapsed < milliseconds; elapsed += 100) { if (await check()) return; await delay(100); }
  throw new Error(`Timed out: ${label}`);
};
const json = value => JSON.stringify(value, null, 2) + '\n';
async function sourceTree(root) {
  const result = {};
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath || entry.path, entry.name), relative = path.relative(root, file);
    if (relative.startsWith('.viento/')) continue;
    result[relative] = buildHash(await fs.readFile(file));
  }
  return result;
}
// Opt in with the same native worker as the command tests. Compare one
// saved observation through the editor, World HTTP and the real VM.
async function checkFieldReads(evaluate, get, root, objectId, ids, preview, worker) {
  const query = parameters => get('/api/world?' + new URLSearchParams({ ...parameters, objectId }));
  const list = await query({ command: 'scene.instances' });
  assert.deepEqual(list.instanceIds, ids);
  const read = async (instanceId, field, stale = false) => {
    const request = { action: 'run', scope: 'object-actions', expectedWorldId: list.worldId, expectedRevision: list.revision,
      source: instanceId
        ? 'fn main(scene: string, actor: string, key: string) = studio.scene.actor_field(scene_object_id: scene, instance_id: actor, field: key)'
        : 'fn main(scene: string) = studio.scene.instances.page(scene_object_id: scene, offset: 0)',
      arguments: instanceId ? { scene: objectId, actor: instanceId, key: field } : { scene: objectId } };
    const call = `(await import('/web/modules/app-doc-service.js')).requestLeselangControl(${JSON.stringify(request)})`;
    if (stale) {
      assert.deepEqual(await evaluate(call + '.catch(({ status, code }) => ({ status, code }))'),
        { status: 409, code: 'leselang_world_changed' });
      return;
    }
    const result = await evaluate(call);
    assert.equal(result.status, 'verified');
    assert.deepEqual(result.proposals, []);
    assert.equal(result.report.effects, 1);
    return instanceId ? JSON.parse(result.report.result.value) : result.report.result.value;
  };
  assert.deepEqual(await read(), ids);
  const rows = [];
  for (const [index, instanceId] of ids.entries()) {
    const actor = preview.actors[index], source = preview.sourceLocations.actors[index];
    for (const field of ['position', 'size', 'size/0', 'size/1', 'color', 'speed', 'controls', 'imageResourceId']) {
      const item = await read(instanceId, field);
      assert.deepEqual(item, await query({ command: 'scene.actor_field', instanceId, field, expectedRevision: list.revision }));
      const value = field === 'size/0' ? actor.size[0] : field === 'size/1' ? actor.size[1] : actor[field] ?? null;
      const location = source.fields[field], origin = source.fieldOrigins[field];
      assert.deepEqual(item, { worldId: list.worldId, revision: list.revision, objectId, sourceRevision: list.sourceRevision,
        instanceId, definitionId: actor.objectId, field, origin, value, location });
      const { sourcePath, sourceRevision, propertyPath, sourceRange: range } = location;
      const text = await fs.readFile(path.join(root, sourcePath), 'utf8');
      assert.equal(sourceRevision, 'sha256:' + buildHash(text));
      if (range.exact) {
        const literal = JSON.parse(text.slice(range.start, range.end));
        assert.deepEqual(field === 'imageResourceId' && literal === '' ? null : literal, value);
      }
      rows.push({ index, field, value, origin, propertyPath, exact: range.exact });
    }
  }
  return { read, snapshot: { ...list, workerSha256: buildHash(await fs.readFile(worker)), rows } };
}
try {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-scene-preview-browser-'));
  cleanups.push(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  const root = path.join(temporary, 'workspace'), template = PROJECT_TEMPLATE_CATALOG.templates.find(item => item.packageId === 'org.viento.blank');
  const write = async (relative, content) => { const file = path.join(root, relative); await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, content); };
  for (const name of ['documents', 'templates', 'metadata/documents', 'metadata/assets', 'assets']) await fs.mkdir(path.join(root, name), { recursive: true });
  await write('workspace.json', json({ format: 'viento-workspace', version: 3, id: randomUUID(), name: 'Scene preview smoke', createdAt: 0,
    ...WORKSPACE_LAYOUT, documentTypes: template.documentTypes }));
  for (const [name, content] of Object.entries(template.templates)) await write(`templates/${name}`, content);
  await registerWorkspace(root);
  const execute = createWorldCommandService(root);
  const create = async (command, sourcePath, content) => {
    const view = await readWorldProjection(root), request = { command, mode: 'apply', worldId: view.world.id, baseRevision: view.world.revision,
      actorRef: { kind: 'tool', id: 'scene-preview-smoke' }, objectId: randomUUID(), documentType: 'document', sourcePath, content };
    await execute(request); return request;
  };
  const core = await create('object.create', 'documents/core.md', '\uFEFF# Traveler / 旅人\r\n\r\n故事属于原 OC。  \r\n');
  const images = [];
  for (const color of ['#44aaee', '#ee6644']) {
    const bytes = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><script>fetch('http://127.0.0.1:9/viento-preview-script');top.__sceneSvgExecuted=true;</script><image href="http://127.0.0.1:9/viento-preview-external.png" width="1" height="1"/><rect width="32" height="32" fill="${color}"/></svg>`);
    const imported = await importMediaAsset(root, Readable.from([bytes]), `${color.slice(1)}.svg`); images.push(imported.asset);
  }
  const variants = [];
  for (const [index, suffix] of ['rpg-player', 'rpg-npc'].entries()) {
    const selected = getProjectionTemplates().find(item => item.id.endsWith(`.${suffix}`));
    const declaration = { format: 'viento-object-projection', schemaVersion: 1, title: index ? 'Traveler · NPC' : 'Traveler · Player', sourceObjectId: core.objectId,
      template: await lockProjectionTemplate(selected, { digest: buildHash }),
      configuration: { ...Object.fromEntries(selected.fields.map(field => [field.id, field.default])),
        ...(index ? { image: '', width: 96, height: 54, speed: 0 } : { image: images[0].id, speed: 180 }) } };
    variants.push(await create('projection.create', `documents/projections/${suffix}.json`, json(declaration)));
  }
  const declaration = { format: 'viento-scene2d', schemaVersion: 1, title: 'A · 旅人😀 inherited and overridden', viewport: [640, 480], background: '#101827', actors: [
    { objectId: variants[0].objectId, position: [160, 200], useProjectionDefaults: true },
    { objectId: variants[1].objectId, position: [380, 200], useProjectionDefaults: true, size: [120, 60], imageResourceId: images[1].id },
  ] };
  const scene = await create('scene.create', 'documents/scenes/a.json', '\uFEFF' + json(declaration).replaceAll('\n', '\r\n'));
  const alternate = await create('scene.create', 'documents/scenes/b.json', json({ ...declaration, title: 'B · plain inherited shape',
    actors: [{ objectId: variants[0].objectId, position: [300, 200], useProjectionDefaults: true, imageResourceId: null, color: '#44ee99' }] }));
  const overlap = await create('scene.create', 'documents/scenes/overlap.json', json({ ...declaration, title: 'D · tint and draw order', actors: [
    { objectId: variants[0].objectId, position: [300, 200], useProjectionDefaults: true, color: '#808080' },
    { objectId: variants[1].objectId, position: [300, 200], useProjectionDefaults: true, size: [40, 40], imageResourceId: images[1].id },
  ] }));
  const invalid = await create('scene.create', 'documents/scenes/invalid.json', json({ ...declaration, title: 'C · invalid scene' }));
  // Each instance has the same appearance and speed, with a different reason
  // for having no image. The projection's two size fields also differ.
  const instanceIds = [randomUUID(), randomUUID(), randomUUID()];
  const instances = await create('scene.create', 'documents/scenes/instances.json', json({
    ...declaration, schemaVersion: 2, title: 'E · Three guides',
    actors: instanceIds.map((instanceId, i) => ({ instanceId, objectId: variants[1].objectId, position: [120 + 200 * i, 200],
      ...(i === 2 ? { size: [96, 54], color: '#ffffff', speed: 0, controls: 'none' } : { useProjectionDefaults: true }),
      ...(i === 1 ? { speed: 0, imageResourceId: null } : {}),
    })),
  }));
  await write(invalid.sourcePath, json({ ...declaration, title: 'C · invalid scene', viewport: [0, 480] }));
  const env = previewEnvironment(appRoot, root, temporary);
  const host = await preparedBrowserHost(report);
  const worker = process.env.VIENTO_LESELANG_TEST_WORKER;
  if (worker) env.VIENTO_LESELANG_WORKER = worker;
  // The desktop entry owns its index build and session.
  if (!host) await runCommand(process.execPath, [path.join(appRoot, 'scripts/ops/rebuild.mjs')], { cwd: appRoot, env });
  const initial = await sourceTree(root), base = await (host?.start ?? serve)(t, appRoot, env);
  const profile = path.join(temporary, 'chrome'); await fs.mkdir(profile);
  const chrome = spawn(process.argv[2] || '/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--window-size=1440,1100', 'about:blank'], { stdio: 'ignore' });
  cleanups.push(async () => { if (chrome.exitCode === null && chrome.signalCode === null) { const exited = once(chrome, 'exit'); chrome.kill(); await exited; } });
  let port;
  await wait(async () => { try { port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; return !!port; } catch { return false; } }, 'Chrome');
  const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json());
  socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl); await once(socket, 'open');
  const pending = new Map(); let sequence = 0;
  socket.addEventListener('message', event => { const value = JSON.parse(event.data); if (value.id) {
    const request = pending.get(value.id); pending.delete(value.id); value.error ? request?.reject(new Error(value.error.message)) : request?.resolve(value.result);
  } else if (value.method === 'Runtime.exceptionThrown') report.errors.push(value.params.exceptionDetails);
    else if (value.method === 'Network.requestWillBeSent' && value.params.request.url.includes('127.0.0.1:9/viento-preview-')) report.svgRequests.push(value.params.request.url); });
  const call = (method, params = {}) => new Promise((resolve, reject) => { const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  const evaluate = async expression => { const result = await call('Runtime.evaluate', { expression: `(async () => (${expression}))()`, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails)); return result.result.value; };
  const get = async route => {
    const reply = await evaluate(`(async () => { const response = await fetch(${JSON.stringify(route)});
      return { status: response.status, body: await response.json() }; })()`);
    assert.equal(reply.status, 200, route);
    return reply.body.data || reply.body;
  };
  const state = () => get('/api/project-build');
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const fill = (selector, value, event = 'input') => evaluate(`(() => { const input = document.querySelector(${JSON.stringify(selector)}); input.value = ${JSON.stringify(value)}; input.dispatchEvent(new Event(${JSON.stringify(event)}, { bubbles: true })); })()`);
  const enabled = selector => wait(() => evaluate(`document.querySelector(${JSON.stringify(selector)})?.disabled === false && !document.querySelector(${JSON.stringify(selector)}).hidden`), `${selector} enabled`);
  const screenshot = async name => { const value = await call('Page.captureScreenshot', { format: 'png' }); await fs.writeFile(path.join(output, name), Buffer.from(value.data, 'base64')); };
  captureFailure = async () => { await screenshot('failure.png'); report.pageFailure = await evaluate(`({ text: document.body.innerText, captures: window.__sceneCaptures, html: document.querySelector('#projectBuildPreviewPanel')?.innerHTML })`); report.serviceFailure = await state(); };
  await call('Runtime.enable'); await call('Page.enable'); await call('Network.enable'); report.browser = (await call('Browser.getVersion')).product;
  if (host) await host.open({ base, call, ready: selector => wait(() => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`), selector) });
  else await call('Page.navigate', { url: `${base}/web/?mode=edit` });
  await wait(() => evaluate(`document.readyState === 'complete' && (await import('/web/modules/app-state.js')).appState.editBackendAvailable && document.querySelector('#projectBuildBtn')?.hidden === false`), 'preview-capable editor');
  assert.equal((await state()).available, false); assert.equal((await state()).job, null);
  // Observe actual public API responses, with an opt-in delayed delivery for the race check.
  await evaluate(`(() => { const original = window.fetch.bind(window); window.__sceneCaptures = []; window.fetch = async (input, init) => {
    const response = await original(input, init); const url = typeof input === 'string' ? input : input.url;
    if (url.includes('/api/rebuild') && window.__holdNextRebuild) {
      window.__holdNextRebuild = false;
      await new Promise(resolve => { window.__finishRebuild = resolve; });
    }
    if (url.includes('command=scene.actor_field_preview') && window.__holdNextField) {
      window.__holdNextField = false;
      await new Promise(resolve => { window.__releaseField = resolve; });
      window.__returnedField = true;
    }
    if (url.includes('/api/scene-preview') && init?.method === 'POST') {
      const body = await response.clone().json(); window.__sceneCaptures.push(body.data || body);
      if (window.__holdNextPreview) { window.__holdNextPreview = false; window.__heldPreview = true; await new Promise(resolve => { window.__releasePreview = resolve; }); }
    } return response;
  }; })()`);
  const latest = () => evaluate('window.__sceneCaptures.at(-1)');
  const select = async id => { await enabled('#projectBuildScene'); await fill('#projectBuildScene', id, 'change'); };
  const colorBounds = color => evaluate(`(() => { const canvas = document.querySelector('#scenePreviewCanvas'); if (!canvas?.width || !canvas.height) return null;
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data, rgb = ${JSON.stringify(color)}, result = { x: canvas.width, y: canvas.height, right: -1, bottom: -1, count: 0 };
    for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) { const i = (y * canvas.width + x) * 4;
      if (data[i + 3] > 250 && rgb.every((v, j) => Math.abs(v - data[i + j]) < 2)) { result.x = Math.min(result.x, x); result.y = Math.min(result.y, y); result.right = Math.max(result.right, x); result.bottom = Math.max(result.bottom, y); result.count++; }
    } return result.count ? { ...result, width: result.right - result.x + 1, height: result.bottom - result.y + 1 } : null; })()`);
  const colors = { blue: [68, 170, 238], orange: [238, 102, 68], green: [68, 238, 153] };
  const waitScene = async id => { await wait(async () => (await latest())?.scene?.objectId === id && (await latest())?.ok, `capture ${id}`); await enabled('#scenePreviewRefresh'); };
  await click('#projectBuildBtn'); await enabled('#projectBuildScene'); await select(scene.objectId);
  await click('#projectBuildTabPreview'); await waitScene(scene.objectId);
  await wait(async () => Boolean(await colorBounds(colors.blue)) && Boolean(await colorBounds(colors.orange)), 'decoded SVG images');
  assert.equal(await evaluate(`window.__sceneSvgExecuted === undefined`), true); assert.deepEqual(report.svgRequests, []);
  const first = await latest(); assert.deepEqual(first.scene.viewport, [640, 480]); assert.equal(first.actors.length, 2);
  assert.deepEqual(first.actors[0].size, [80, 80]); assert.equal(first.actors[0].speed, 180); assert.equal(first.actors[0].imageResourceId, images[0].id);
  assert.deepEqual(first.actors[1].size, [120, 60]); assert.equal(first.actors[1].imageResourceId, images[1].id);
  const before = await colorBounds(colors.blue), other = await colorBounds(colors.orange);
  assert.ok(Math.abs(other.width / before.width - 1.5) < .05); assert.ok(Math.abs(other.height / before.height - .75) < .05);
  assert.ok(Math.abs((other.x + other.right - before.x - before.right) / 2 / before.width - 220 / 80) < .1);
  assert.equal(await evaluate(`document.querySelector('#projectBuildTabPreview').getAttribute('aria-selected')`), 'true');
  assert.equal(await evaluate(`document.querySelector('#projectBuildTaskPanel').hidden`), true);
  await evaluate(`document.querySelector('#scenePreviewCanvas').scrollIntoView({ block: 'center' })`);
  await screenshot('preview-inherited-zh.png');
  report.steps.push('No Godot is configured: the Preview tab renders both frozen SVG images at inherited/overridden sizes and center positions, with source-aware resolved projection fields. No build job runs.');

  const canvasPoint = async (x, y) => evaluate(`(() => { const c = document.querySelector('#scenePreviewCanvas'); c.scrollIntoView({ block: 'center' }); const b = c.getBoundingClientRect(); return { x: b.left + ${x} / c.width * b.width, y: b.top + ${y} / c.height * b.height }; })()`);
  const tap = async point => {
    const location = () => evaluate(`(() => { const c = document.querySelector('#scenePreviewCanvas'), target = document.elementFromPoint(${point.x}, ${point.y}); return { bounds: c.getBoundingClientRect().toJSON(), target: target?.id || target?.tagName, scroll: document.querySelector('#projectBuildDialog').scrollTop, selected: document.querySelector('#scenePreviewSelection').textContent }; })()`);
    const sample = { point, before: await location() }; (report.pointerSamples ||= []).push(sample);
    assert.equal(sample.before.target, 'scenePreviewCanvas', 'Position the target inside the visible preview before sending input.');
    await call('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point }); sample.pressed = await location();
    await call('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point }); sample.after = await location();
  };
  await tap(await canvasPoint((before.x + before.right) / 2, (before.y + before.bottom) / 2));
  await wait(() => evaluate(`document.querySelector('#scenePreviewInspector').textContent.includes('Traveler · Player')`), 'canvas hit selection');
  assert.equal(await evaluate(`document.querySelector('#scenePreviewInspector').textContent.includes('180')`), true);
  await click('#scenePreviewZoomIn');
  const zoomed = await colorBounds(colors.blue); assert.ok(zoomed.width > before.width * 1.15, 'zoom visibly enlarges the image');
  await click('#scenePreviewZoomOut'); await click('#scenePreviewFit');
  const gridBefore = await evaluate(`document.querySelector('#scenePreviewCanvas').toDataURL()`);
  await click('#scenePreviewGrid');
  assert.notEqual(await evaluate(`document.querySelector('#scenePreviewCanvas').toDataURL()`), gridBefore, 'grid changes rendered pixels');
  const panBefore = await colorBounds(colors.blue), origin = await evaluate(`(() => { const b = document.querySelector('#scenePreviewCanvas').getBoundingClientRect(); return { x: b.left + 20, y: b.top + 20 }; })()`);
  await call('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...origin });
  await call('Input.dispatchMouseEvent', { type: 'mouseMoved', button: 'left', buttons: 1, x: origin.x + 40, y: origin.y + 30 });
  await call('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, x: origin.x + 40, y: origin.y + 30 });
  const panned = await colorBounds(colors.blue); assert.ok(Math.abs(panned.x - panBefore.x - 40) <= 2); assert.ok(Math.abs(panned.y - panBefore.y - 30) <= 2);
  await click('#scenePreviewFit'); await click('#scenePreviewGrid');
  report.steps.push('Real pointer selection opens the correct actor inspector. Zoom, grid, pointer pan and Fit visibly affect only the camera and overlay.');

  await select(overlap.objectId); await waitScene(overlap.objectId);
  const tintedColor = [34, 85, 119];
  await wait(async () => Boolean(await colorBounds(tintedColor)) && Boolean(await colorBounds(colors.orange)), 'tint and draw-order images');
  const tint = await colorBounds(tintedColor), top = await colorBounds(colors.orange);
  assert.ok(Math.abs(tint.width / top.width - 2) < .12);
  await tap(await canvasPoint((top.x + top.right) / 2, (top.y + top.bottom) / 2));
  await wait(() => evaluate(`document.querySelector('#scenePreviewInspector').textContent.includes('Traveler · NPC')`), 'topmost actor hit');
  await screenshot('preview-tint-order-zh.png');
  report.steps.push('A second layout multiplies the inherited image by its RGBA tint and draws the later actor on top; a real center click selects that top actor.');

  await select(alternate.objectId); await waitScene(alternate.objectId);
  await wait(async () => Boolean(await colorBounds(colors.green)), 'explicit null image shows plain color');
  assert.equal(await colorBounds(colors.blue), null); assert.equal(await colorBounds(colors.orange), null);
  assert.equal(Object.hasOwn((await latest()).actors[0], 'imageResourceId'), false);
  await evaluate(`document.querySelector('#projectBuildTabPreview').focus()`);
  await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight' });
  await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight' });
  assert.equal(await evaluate(`document.querySelector('#projectBuildTabBuild').getAttribute('aria-selected')`), 'true');
  assert.equal(await evaluate(`document.querySelector('#projectBuildPreviewPanel').hidden`), true);
  await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowLeft', code: 'ArrowLeft' });
  await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowLeft', code: 'ArrowLeft' });
  assert.equal(await evaluate(`document.querySelector('#projectBuildTabPreview').getAttribute('aria-selected')`), 'true');
  assert.equal(await evaluate(`document.activeElement.id`), 'projectBuildTabPreview');
  await wait(async () => Boolean(await colorBounds(colors.green)), 'preview returns after keyboard tab');
  for (const language of ['en', 'ja']) {
    await evaluate(`(await import('/web/i18n/index.js')).applyLanguage(${JSON.stringify(language)})`);
    if (language === 'ja') await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
    await evaluate(`document.querySelector('#scenePreviewCanvas').scrollIntoView({ block: 'center' })`);
    await screenshot(`preview-${language === 'ja' ? 'narrow-' : ''}${language}.png`);
    assert.equal(await evaluate(`document.querySelector('#projectBuildDialog').scrollWidth <= document.querySelector('#projectBuildDialog').clientWidth`), true, `${language} dialog fits`);
    assert.equal(await evaluate(`document.querySelector('#projectBuildPreviewPanel').scrollWidth <= document.querySelector('#projectBuildPreviewPanel').clientWidth`), true, `${language} preview fits`);
    assert.equal(await evaluate(`document.querySelector('#projectBuildTabPreview').textContent.trim()`), language === 'en' ? 'Scene preview' : 'シーンプレビュー');
  }
  await call('Emulation.clearDeviceMetricsOverride');
  await evaluate(`(await import('/web/i18n/index.js')).applyLanguage('zh-CN')`);
  report.steps.push('Explicit imageResourceId:null removes inherited imagery. Arrow-key tab navigation maintains ARIA/focus, while English/Japanese and a 390px viewport retain the same scene without horizontal overflow.');

  // A response for A arrives after B is already visible; A must not replace B.
  await evaluate('window.__holdNextPreview = true'); await select(scene.objectId);
  await wait(() => evaluate('window.__heldPreview === true'), 'delayed A response');
  await select(alternate.objectId); await waitScene(alternate.objectId);
  await wait(async () => Boolean(await colorBounds(colors.green)), 'B wins race');
  await evaluate('window.__releasePreview()'); await delay(300);
  assert.equal(await evaluate(`document.querySelector('#projectBuildScene').value`), alternate.objectId);
  assert.ok(await colorBounds(colors.green)); assert.equal(await colorBounds(colors.blue), null);
  assert.equal(await colorBounds(colors.orange), null);
  await screenshot('preview-request-race-zh.png');
  report.steps.push('A delayed old-scene response cannot replace a newer scene or restore its old images after rapid selection.');

  await select(invalid.objectId);
  await wait(async () => (await latest())?.ok === false, 'invalid scene diagnosis');
  await enabled('#scenePreviewRefresh');
  assert.equal(await colorBounds(colors.green), null); assert.equal(await colorBounds(colors.blue), null);
  assert.ok((await latest()).diagnostics.some(value => value.code === 'build_scene_value' && value.propertyPath === '/viewport'));
  assert.equal(await evaluate(`document.querySelector('#projectBuildPreviewPanel').textContent.includes('viewport')`), true);
  await evaluate(`document.querySelector('#scenePreviewDiagnostics').scrollIntoView({ block: 'center' })`);
  await screenshot('preview-invalid-scene-zh.png');
  assert.deepEqual(await sourceTree(root), initial); assert.equal((await state()).job, null);
  report.steps.push('Invalid scene dimensions clear old pixels and show a source-located diagnostic. All previews, tab switches and gestures leave authoring files byte-identical and never create a build job.');

  await select(scene.objectId); await waitScene(scene.objectId);
  await wait(async () => Boolean(await colorBounds(colors.blue)), 'restore scene A');
  await enabled('#scenePreviewEdit'); await click('#scenePreviewEdit'); await enabled('#sceneCreateCheck');
  await fill('#sceneCreateName', 'A · 旅人😀 preview follows save'); await fill('#sceneActor0position0', '210');
  await click('#sceneCreateCheck'); await enabled('#sceneCreateSave'); await click('#sceneCreateSave');
  await enabled('#sceneCreateClose'); await click('#sceneCreateClose');
  await wait(async () => (await latest())?.scene?.title === 'A · 旅人😀 preview follows save', 'saved scene refresh');
  await wait(async () => Boolean(await colorBounds(colors.blue)), 'saved scene pixels');
  assert.deepEqual((await latest()).actors[0].position, [210, 200]);
  const savedText = await fs.readFile(path.join(root, scene.sourcePath), 'utf8'); assert.equal(savedText[0], '\uFEFF'); assert.ok(savedText.includes('\r\n'));
  const saved = await sourceTree(root), changed = Object.keys(saved).filter(file => saved[file] !== initial[file]).sort();
  assert.deepEqual(changed, [scene.sourcePath]);
  await screenshot('preview-after-scene-edit-zh.png');
  report.steps.push('Edit scene opens from the preview. Saving updates the title and actor position in a fresh preview while preserving scene UUID, BOM/CRLF and every other authored file.');

  const previousCapture = (await latest()).previewId;
  await click('#scenePreviewRefresh'); await wait(async () => (await latest())?.previewId !== previousCapture && (await latest())?.scene?.objectId === scene.objectId, 'explicit preview refresh');
  await wait(async () => Boolean(await colorBounds(colors.blue)), 'refreshed pixels');
  assert.deepEqual(await sourceTree(root), saved); assert.equal((await state()).job, null);
  await evaluate(`document.querySelector('#projectBuildDialog').scrollTop = 0`);
  await screenshot('preview-tab-overview-zh.png');
  await evaluate(`document.querySelector('#scenePreviewObjects button[data-object-id="${variants[0].objectId}"]').click()`);
  await enabled('#scenePreviewActorSource'); await click('#scenePreviewActorSource');
  await wait(() => evaluate(`!document.querySelector('#projectBuildDialog').open && (await import('/web/modules/app-state.js')).appState.activePath.endsWith(${JSON.stringify(variants[0].sourcePath)})`), 'projection source navigation');
  await click('#projectBuildBtn'); await waitScene(scene.objectId); await wait(async () => Boolean(await colorBounds(colors.blue)), 'preview reopen');
  await evaluate(`document.querySelector('#scenePreviewObjects button[data-object-id="${variants[0].objectId}"]').click()`);
  await enabled('#scenePreviewOriginSource'); await click('#scenePreviewOriginSource');
  await wait(() => evaluate(`!document.querySelector('#projectBuildDialog').open && (await import('/web/modules/app-state.js')).appState.activePath.endsWith(${JSON.stringify(core.sourcePath)})`), 'original OC navigation');
  assert.deepEqual(await sourceTree(root), saved); assert.equal((await state()).job, null);
  report.steps.push('Actor and original-OC source links return to the corresponding document; reopening Preview retains the selected scene and reads a fresh snapshot. Navigation is read-only.');
  const selectActor = async () => {
    await click('#projectBuildBtn'); await waitScene(scene.objectId);
    await wait(() => evaluate(`Boolean(document.querySelector('#scenePreviewObjects button[data-object-id="${variants[0].objectId}"]'))`), 'source actor available');
    await evaluate(`document.querySelector('#scenePreviewObjects button[data-object-id="${variants[0].objectId}"]').click()`);
  };
  const selection = () => evaluate(`(() => { const input = document.querySelector('#docSourceEditor'); return {
    value: input.value, start: input.selectionStart, end: input.selectionEnd,
    text: input.value.slice(input.selectionStart, input.selectionEnd), status: document.querySelector('#docEditStatus').textContent }; })()`);
  await selectActor();
  await click('#scenePreviewProperties button[aria-label="查看 位置（中心） 的来源"]');
  await wait(async () => (await selection()).status.includes('已定位来源字段'), 'exact scene source range');
  await wait(() => evaluate(`document.activeElement.id === 'docSourceEditor'`), 'source editor focus after modal close');
  const selectedPosition = await selection();
  assert.deepEqual(JSON.parse(selectedPosition.text), [210, 200]);
  assert.equal(selectedPosition.value[0], '\uFEFF'); assert.ok(selectedPosition.value.includes('旅人😀'));
  assert.ok(!selectedPosition.value.includes('\r')); assert.ok(savedText.includes('\r\n'));
  await screenshot('source-position-zh.png');
  await selectActor();
  await click('#scenePreviewProperties button[aria-label="查看 速度 的来源"]');
  await wait(async () => (await selection()).status.includes('/configuration/speed'), 'inherited speed range');
  await wait(() => evaluate(`document.activeElement.id === 'docSourceEditor'`), 'inherited source editor focus');
  assert.equal((await selection()).text, '180');
  await screenshot('source-inherited-speed-zh.png');
  await selectActor();
  await click('#scenePreviewProperties button[aria-label="打开投影原文 · 尺寸"]');
  await wait(async () => (await selection()).status.includes('未选择近似范围'), 'composite field fallback');
  assert.equal((await selection()).start, (await selection()).end);
  report.steps.push('Field links select the exact JSON value in the actual source textarea: the saved scene position survives BOM, CRLF, Chinese and emoji offset conversion, and inherited speed selects the projection configuration. Composite size opens its document without selecting an approximate range.');
  await selectActor();
  const externalText = savedText.replace('旅人😀 preview follows save', '外部修改😀 preview follows save');
  await write(scene.sourcePath, externalText);
  await click('#scenePreviewProperties button[aria-label="查看 位置（中心） 的来源"]');
  await wait(async () => (await selection()).status.includes('原文已变化'), 'stale source range rejected');
  await wait(() => evaluate(`document.activeElement.id === 'docSourceEditor'`), 'stale source editor focus');
  const stale = await selection(); assert.equal(stale.start, stale.end); assert.ok(stale.value.includes('外部修改😀'));
  assert.equal(await fs.readFile(path.join(root, scene.sourcePath), 'utf8'), externalText);
  await screenshot('source-stale-zh.png');
  await write(scene.sourcePath, savedText);
  assert.deepEqual(await sourceTree(root), saved);
  report.steps.push('Changing the scene on disk after preview capture opens the current source and reports a stale location with no selection or write. Restoring the test fixture restores every author-file hash.');
  const chooseInstance = async index => {
    const selector = '#scenePreviewObjects button[data-actor-id="' + instanceIds[index] + '"]';
    await enabled(selector); await click(selector);
    assert.equal(await evaluate(`document.querySelector(${JSON.stringify(selector)}).getAttribute('aria-pressed')`), 'true');
  };
  await click('#projectBuildBtn'); await select(instances.objectId); await waitScene(instances.objectId);
  const guides = await latest();
  const beforeEdit = worker && await checkFieldReads(evaluate, get, root, instances.objectId, instanceIds, guides, worker);
  assert.deepEqual(guides.actors.map(actor => [actor.instanceId, actor.objectId, actor.size, actor.speed, actor.imageResourceId]),
    instanceIds.map(id => [id, variants[1].objectId, [96, 54], 0, undefined]));
  assert.deepEqual(guides.sourceLocations.actors.map(row => [row.fieldOrigins.imageResourceId, row.fieldOrigins.speed]),
    [['projection', 'projection'], ['cleared', 'override'], ['unset', 'scene']]);
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  for (const [language, empty, cleared, unset, override] of [
    ['en', 'No image set in the projection', 'Image cleared for this instance', 'No image specified in the scene', 'Overridden by this instance'],
    ['ja', '投影に画像が設定されていません', 'このインスタンスで画像を解除', 'シーンで画像が指定されていません', 'このインスタンスで投影の値を上書き'],
    ['zh-CN', '投影未设置图片', '此实例已清除图片', '场景未指定图片', '此实例覆盖了投影值'],
  ]) {
    await evaluate(`(await import('/web/i18n/index.js')).applyLanguage(${JSON.stringify(language)})`);
    for (const [index, image] of [empty, cleared, unset].entries()) {
      await chooseInstance(index);
      const labels = await evaluate("Array.from(document.querySelectorAll('#scenePreviewProperties dd small'), el => el.textContent)");
      assert.equal(labels[5], image);
      if (index === 1) assert.equal(labels[3], override);
      assert.ok(await evaluate("['projectBuildDialog', 'projectBuildPreviewPanel', 'scenePreviewProperties'].every(id => { const el = document.getElementById(id); return el.scrollWidth <= el.clientWidth + 1; })"), language);
      if (index === 1) {
        const [whole, width, height] = await evaluate("Array.from(document.querySelectorAll('#scenePreviewProperties dd')[1].querySelectorAll('button'), b => b.getBoundingClientRect().toJSON())");
        assert.ok(whole.bottom < width.top && width.right < height.left && width.top === height.top, language);
        await evaluate("document.querySelector('#scenePreviewProperties dd:last-of-type').scrollIntoView({ block: 'center' })");
        await screenshot('instance-clear-' + language + '-390.png');
      }
    }
  }
  await call('Emulation.clearDeviceMetricsOverride');
  report.steps.push('Three instances of one projection had equal speeds and no image. The inspector distinguished inherited, cleared and unspecified imagery in Chinese, English and Japanese at 390 px.');
  for (const [index, label, sourcePath, pointer, text] of [
    [0, '宽度', variants[1].sourcePath, '/configuration/width', '96'],
    [0, '高度', variants[1].sourcePath, '/configuration/height', '54'],
    [0, '场景图片', variants[1].sourcePath, '/configuration/image', '""'],
    [1, '场景图片', instances.sourcePath, '/actors/1/imageResourceId', 'null'],
    [1, '速度', instances.sourcePath, '/actors/1/speed', '0'],
  ]) {
    if (!await evaluate("document.querySelector('#projectBuildDialog').open")) {
      await click('#projectBuildBtn'); await waitScene(instances.objectId);
    }
    await chooseInstance(index);
    await click('#scenePreviewProperties button[aria-label="查看 ' + label + ' 的来源"]');
    await wait(() => evaluate("document.activeElement.id === 'docSourceEditor'"), 'editor focus for ' + pointer);
    const field = await selection();
    assert.ok(field.status.includes(pointer), field.status);
    assert.equal(field.text, text);
    assert.ok((await evaluate("(await import('/web/modules/app-state.js')).appState.activePath")).endsWith(sourcePath));
  }
  await screenshot('instance-speed-source-zh.png');
  assert.deepEqual(await sourceTree(root), saved); assert.equal((await state()).job, null);
  report.steps.push('Width and height selected different projection values. The image links selected an empty string in the projection and null in the scene. The local speed link selected the override even though its value equals the default.');
  // Keep the other two instances at the inherited / authored value. A
  // saved consumer sees no draft, then needs a new observation after save.
  const target = path.join(root, instances.sourcePath), caret = await selection();
  assert.equal(caret.value, await fs.readFile(target, 'utf8'));
  assert.equal(caret.text, '0');
  const changedText = caret.value.slice(0, caret.start) + '125' + caret.value.slice(caret.end);
  const dirty = () => evaluate("document.querySelector('#docEditDirtyIndicator').classList.contains('is-unsaved')");
  await call('Input.insertText', { text: '125' });
  await enabled('#docSaveBtn'); assert.equal(await dirty(), true);
  assert.equal((await selection()).value, changedText);
  if (beforeEdit) {
    const unchanged = await beforeEdit.read(instanceIds[1], 'speed');
    assert.equal(unchanged.value, 0);
    assert.equal(unchanged.sourceRevision, beforeEdit.snapshot.sourceRevision);
    assert.equal((await selection()).value, changedText);
  }
  assert.deepEqual(await sourceTree(root), saved);
  await click('#docSaveBtn');
  await wait(async () => !await dirty() && await fs.readFile(target, 'utf8') === changedText, 'save one speed');
  const expectedFiles = { ...saved, [instances.sourcePath]: buildHash(changedText) };
  assert.deepEqual(await sourceTree(root), expectedFiles);
  if (beforeEdit) await beforeEdit.read(instanceIds[1], 'speed', true);
  await click('#projectBuildBtn');
  await wait(async () => (await latest())?.scene?.sourceRevision === 'sha256:' + buildHash(changedText), 'updated scene revision');
  await waitScene(instances.objectId);
  const updated = await latest();
  assert.deepEqual(updated.actors.map(actor => actor.speed), [0, 125, 0]);
  assert.deepEqual(updated.sourceLocations.actors.map(row => row.fieldOrigins.speed), ['projection', 'override', 'scene']);
  await chooseInstance(1);
  const inspector = await evaluate(`(() => {
    const cell = document.querySelector('#scenePreviewProperties button[aria-label="查看 速度 的来源"]').closest('dd');
    cell.scrollIntoView({ block: 'center' });
    return [cell.firstChild.textContent, cell.querySelector('small').textContent];
  })()`);
  assert.deepEqual(inspector, ['125', '此实例覆盖了投影值']);
  await screenshot('instance-speed-after-zh.png');
  if (worker) {
    const afterEdit = await checkFieldReads(evaluate, get, root, instances.objectId, instanceIds, updated, worker);
    const { snapshot: before } = beforeEdit, { snapshot: after } = afterEdit;
    assert.equal(after.worldId, before.worldId);
    assert.notEqual(after.revision, before.revision);
    assert.deepEqual(after.rows, before.rows.map(row => row.index === 1 && row.field === 'speed' ? { ...row, value: 125 } : row));
    report.vmRead = { before, after, savedWhileDirty: 0, stale: 'leselang_world_changed' };
    report.steps.push('The real Lese VM, World HTTP and the editor agreed on 24 fields before and after save. A VM read during editing saw the saved speed. The old revision was refused after save.');
  }
  assert.deepEqual(await sourceTree(root), expectedFiles);
  assert.equal((await state()).job, null);
  report.steps.push('Typing over the selected speed and saving changed only the second occurrence. Reopening preview kept the scene and the other two speeds.');

  // Change the first occurrence through the inspector. Its field source is
  // the projection, but the only editable target here is the scene itself.
  const writes = [];
  socket.addEventListener('message', event => {
    if (!event.data.includes('Network.requestWillBeSent')) return;
    const { method, params } = JSON.parse(event.data);
    if (method !== 'Network.requestWillBeSent' || params.request.method !== 'POST') return;
    const route = new URL(params.request.url).pathname;
    if (route === '/api/doc' || route === '/api/world/commands') writes.push(route);
  });
  const press = async selector => {
    await enabled(selector);
    const point = await evaluate('((e) => { e.scrollIntoView({block:"center", behavior:"instant"});' +
      'const r = e.getBoundingClientRect(), x = r.left + r.width/2, y = r.top + r.height/2;' +
      'return e.contains(document.elementFromPoint(x,y)) && {x,y}; })(document.querySelector(' + JSON.stringify(selector) + '))');
    assert.ok(point, 'Reachable by pointer: ' + selector);
    for (const type of ['mousePressed', 'mouseReleased']) await call('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
  };
  const editSpeed = '[data-scene-field-edit="speed"]';
  const openSpeed = async (value, inherited) => {
    await chooseInstance(0); await press(editSpeed);
    await wait(() => evaluate("document.querySelector('#sceneFieldDialog')?.open && document.activeElement.id === 'sceneFieldValue'"), 'selected instance field');
    assert.ok((await evaluate("document.querySelector('#sceneFieldInstance').textContent")).includes(instanceIds[0]));
    assert.equal(await evaluate("document.querySelector('#sceneFieldValue').value"), String(value));
    assert.equal(await evaluate("document.querySelector('#sceneFieldReset').hidden"), inherited);
    assert.equal(await evaluate("document.querySelector('#sceneFieldApply').disabled"), true);
  };
  const reviewSpeed = async (from, to) => {
    await press('#sceneFieldCheck'); await enabled('#sceneFieldApply');
    const labels = await evaluate("['Before','After'].map(id => document.getElementById('sceneField' + id).textContent)");
    assert.deepEqual(labels, [from, to]);
    return labels;
  };
  const applySpeed = async (draft, files, saves) => {
    await press('#sceneFieldApply');
    await wait(() => evaluate("!document.querySelector('dialog[open]') && document.activeElement.id === 'docSourceEditor'"), 'return to the same editable source');
    const source = await selection();
    assert.equal(source.value, draft); assert.equal(await dirty(), true);
    assert.match(source.status, /尚未保存/);
    assert.deepEqual(await sourceTree(root), files);
    assert.deepEqual(writes, Array(saves).fill('/api/doc'));
  };
  const saveAndReopen = async (content, speed, origin, duringRebuild = false) => {
    if (duringRebuild) await evaluate('window.__holdNextRebuild = true');
    await enabled('#docSaveBtn'); await click('#docSaveBtn');
    await wait(async () => !await dirty() && await fs.readFile(target, 'utf8') === content, 'ordinary save of the instance edit');
    if (duringRebuild) await wait(() => evaluate('typeof window.__finishRebuild === "function"'), 'held rebuild response');
    const hash = buildHash(content), previous = (await latest()).previewId;
    await enabled('#projectBuildBtn'); await click('#projectBuildBtn');
    await wait(async () => {
      const next = await latest();
      return next?.previewId !== previous && next?.scene?.sourceRevision === 'sha256:' + hash;
    }, 'reopened saved instance revision');
    await waitScene(instances.objectId);
    const next = await latest();
    assert.deepEqual(next.actors.map(actor => actor.instanceId), instanceIds);
    assert.deepEqual(next.actors.map(actor => actor.speed), [speed, 125, 0]);
    if (duringRebuild) {
      await chooseInstance(0);
      const controls = '#scenePreviewEdit, #scenePreviewLayoutEdit, [data-scene-field-edit]';
      const editable = () => evaluate(`[...document.querySelectorAll('${controls}')].map(button => !button.disabled)`);
      assert.deepEqual(await editable(), Array(5).fill(false));
      await evaluate(`(() => {
        window.__fieldOpener = document.querySelector('${editSpeed}');
        window.__finishRebuild();
      })()`);
      await wait(async () => (await editable()).filter(Boolean).length === 5, 'scene and instance controls recover after save');
      assert.equal(await evaluate(`window.__fieldOpener === document.querySelector('${editSpeed}')`), true);
      assert.equal((await latest()).previewId, next.previewId);
      results.reopenedDuringRebuild = true;
      report.steps.push('The author reopened the saved scene during indexing. All five edit controls recovered without reloading the preview or replacing the selected instance button.');
    }
    assert.deepEqual(next.sourceLocations.actors.map(row => row.fieldOrigins.speed), [origin, 'override', 'scene']);
    assert.deepEqual(await sourceTree(root), { ...expectedFiles, [instances.sourcePath]: hash });
    return hash;
  };
  const history = async (key, expected, unsaved) => {
    for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', {
      type, key, code: 'Key' + key.toUpperCase(), windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0), modifiers: 2,
    });
    assert.equal((await selection()).value, expected, 'Ctrl+' + key);
    assert.equal(await dirty(), unsaved);
    assert.deepEqual(await sourceTree(root), expectedFiles); assert.deepEqual(writes, []);
  };
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  const results = report.instanceFieldEdit = { instanceId: instanceIds[0], initialSha256: buildHash(changedText) };
  const inherited = '0 · 继承自投影', override = '37.5 · 此实例覆盖了投影值';
  // The World, including any partial directory, is a saved observation. A
  // local override must leave this directory only when its scene is saved.
  async function checkShared(phase, follows) {
    const view = await get('/api/world'), objectId = variants[1].objectId;
    const expectedRevision = view.revision;
    const directory = await get('/api/world?' + new URLSearchParams({ command: 'scene.projection_uses', objectId, expectedRevision }));
    assert.equal(directory.revision, expectedRevision);
    assert.equal(directory.unresolved, 1); // invalid.json cannot establish inheritance.
    assert.equal(directory.limited, false);
    const group = directory.instances.filter(row => row.sceneId === instances.objectId);
    assert.deepEqual(group.map(row => row.instanceId), instanceIds);
    assert.deepEqual(group.map(row => row.actorIndex), [0, 1, 2]);
    assert.deepEqual(group.map(row => row.keys.includes('speed')), [follows, false, false]);
    assert.equal(directory.instances.some(row => row.sceneId === scene.objectId && row.keys.includes('speed')), true);
    if (worker) {
      const request = { action: 'run', scope: 'object-actions', expectedWorldId: view.worldId, expectedRevision,
        source: 'fn main(p: string) = studio.scene.projection_uses.page(projection_object_id: p, offset: 0)',
        arguments: { p: objectId } };
      const result = await evaluate("(await import('/web/modules/app-doc-service.js')).requestLeselangControl(" + JSON.stringify(request) + ")");
      assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []);
      const [head, ...rows] = result.report.result.value.map(value => JSON.parse(value));
      assert.equal(head.total, rows.length); assert.equal(head.unresolved, 1); assert.equal(head.limited, false);
      const target = view.objects.find(item => item.id === objectId);
      assert.equal(target.properties[head.propertyPaths.speed.slice('/properties/'.length)].configurationId, 'speed');
      assert.deepEqual(rows, directory.instances);
    }
    (report.sharedUsage ||= []).push({ phase, revision: directory.revision, unresolved: directory.unresolved,
      total: directory.instances.length, followsSpeed: group.map(row => row.keys.includes('speed')), vm: Boolean(worker) });
  }
  async function verifyIntent(value, expected) {
    if (!worker) return;
    const snapshot = await latest(), objectId = instances.objectId, instanceId = instanceIds[0];
    const set = value !== undefined, expectedRevision = snapshot.sceneEditing.baseRevision;
    const request = { action: 'run', scope: 'object-actions', expectedWorldId: snapshot.sceneEditing.worldId, expectedRevision,
      source: set
        ? 'fn main(scene: string, actor: string, value: string) = studio.scene.preview_set(scene_object_id: scene, instance_id: actor, field: "speed", value: value)'
        : 'fn main(scene: string, actor: string) = studio.scene.preview_inherit(scene_object_id: scene, instance_id: actor, field: "speed")',
      arguments: { scene: objectId, actor: instanceId, ...(set && { value }) } };
    const result = await evaluate("(await import('/web/modules/app-doc-service.js')).requestLeselangControl(" + JSON.stringify(request) + ")");
    assert.equal(result.status, 'verified'); assert.deepEqual(result.proposals, []);
    const row = JSON.parse(result.report.result.value);
    assert.deepEqual(row, await get('/api/world?' + new URLSearchParams({ command: 'scene.actor_field_preview', objectId,
      instanceId, field: 'speed', expectedRevision, ...(set ? { action: 'set', value } : { action: 'inherit' }) })));
    assert.equal(row.afterSourceRevision, 'sha256:' + buildHash(expected));
    (results.vmPreviews ||= []).push(row);
  }
  await openSpeed(0, true);
  results.equalValueReview = await reviewSpeed(inherited, '0 · 此实例覆盖了投影值');
  await press('#sceneFieldCancel');
  assert.equal(await evaluate("document.activeElement.dataset.sceneFieldEdit"), 'speed');
  assert.equal((await selection()).value, changedText); assert.equal(await dirty(), false);
  assert.deepEqual(await sourceTree(root), expectedFiles); assert.deepEqual(writes, []);
  results.cancelPreservedSource = true;

  // The original editor remains on the projection during a conflict or a
  // cancelled handoff. Only a successful, current action can switch sources.
  await press('#scenePreviewProperties button[aria-label="查看 速度 的来源"]');
  await wait(() => evaluate("document.activeElement.id === 'docSourceEditor'"), 'open the projected default');
  const originalProjection = variants[1].content;
  assert.equal((await selection()).value, originalProjection);
  await click('#projectBuildBtn'); await waitScene(instances.objectId);
  await openSpeed(0, true); await call('Input.insertText', { text: '37.5' });
  await reviewSpeed(inherited, override);
  const external = JSON.parse(originalProjection); external.configuration.speed = 25;
  await write(variants[1].sourcePath, json(external));
  await press('#sceneFieldApply');
  await wait(() => evaluate("document.querySelector('#sceneFieldMessage')?.textContent.includes('投影已变化')"), 'projection-only conflict');
  assert.equal(await evaluate("document.querySelector('#sceneFieldApply').disabled"), true);
  assert.equal((await selection()).value, originalProjection); assert.equal(await dirty(), false);
  assert.deepEqual(await sourceTree(root), { ...expectedFiles, [variants[1].sourcePath]: buildHash(json(external)) });
  assert.deepEqual(writes, []);
  await screenshot('instance-field-stale-zh-390.png');
  await press('#sceneFieldCancel'); await write(variants[1].sourcePath, originalProjection);
  const oldId = (await latest()).previewId;
  await click('#scenePreviewRefresh'); await wait(async () => (await latest()).previewId !== oldId, 'refresh after conflict');
  await waitScene(instances.objectId);
  results.projectionConflictKeptEditor = true;
  await openSpeed(0, true); await reviewSpeed(inherited, '0 · 此实例覆盖了投影值');
  await evaluate('window.__holdNextField = true');
  await press('#sceneFieldApply');
  await wait(() => evaluate("typeof window.__releaseField === 'function'"), 'pending field confirmation');
  await press('#sceneFieldCancel');
  await evaluate('window.__releaseField()');
  await wait(() => evaluate('window.__returnedField'), 'late field confirmation released');
  assert.equal((await selection()).value, originalProjection);
  assert.equal(await evaluate("document.querySelector('#projectBuildDialog').open"), true);
  assert.deepEqual(await sourceTree(root), expectedFiles); assert.deepEqual(writes, []);
  results.lateReplyIgnored = true;
  report.steps.push('An external projection-only change and a delayed confirmation after Cancel both left the previous source active. No author write was sent.');

  await openSpeed(0, true);
  await call('Input.insertText', { text: '37.5' });
  await reviewSpeed(inherited, override);
  results.width = await evaluate('window.innerWidth'); assert.equal(results.width, 390);
  results.fits = await evaluate("['projectBuildDialog', 'projectBuildPreviewPanel', 'scenePreviewProperties', 'sceneFieldDialog'].every(id => { const e = document.getElementById(id); return e.scrollWidth <= e.clientWidth + 1; })");
  assert.equal(results.fits, true);
  await screenshot('instance-field-review-zh-390.png');
  const overrideText = changedText.replace(/^( +)"useProjectionDefaults": true$/m, '$&,\n$1"speed": 37.5');
  assert.equal(JSON.parse(overrideText).actors[0].speed, 37.5);
  await verifyIntent('37.5', overrideText);
  await applySpeed(overrideText, expectedFiles, 0);
  await checkShared('override-draft', true);
  results.writesBeforeSave = writes.length;
  await evaluate("document.querySelector('#docSourceEditor').scrollIntoView({ block: 'center' })");
  await screenshot('instance-field-draft-zh-390.png');
  await history('z', changedText, false); await history('y', overrideText, true);
  results.undoRedo = true;
  results.overrideSha256 = await saveAndReopen(overrideText, 37.5, 'override', true);
  await checkShared('override-saved', false);
  assert.deepEqual(writes, ['/api/doc']);
  report.steps.push('At 390 px, canceling an equal-value override kept the inherited speed. Applying 37.5 changed only the first occurrence in the source draft. Ctrl+Z and Ctrl+Y restored the exact text and dirty state. Only ordinary Save wrote the scene.');

  await openSpeed(37.5, false); await press('#sceneFieldInherit');
  assert.equal(await evaluate("document.querySelector('#sceneFieldValue').disabled"), true);
  await reviewSpeed(override, inherited);
  await screenshot('instance-field-inherit-zh-390.png');
  await verifyIntent(undefined, changedText);
  await applySpeed(changedText, { ...expectedFiles, [instances.sourcePath]: results.overrideSha256 }, 1);
  await checkShared('inherit-draft', false);
  results.restoredSha256 = await saveAndReopen(changedText, 0, 'projection');
  await checkShared('inherit-saved', true);
  assert.equal(report.sharedUsage[1].revision, report.sharedUsage[2].revision);
  assert.equal(report.sharedUsage[0].revision, report.sharedUsage[3].revision);
  assert.notEqual(report.sharedUsage[0].revision, report.sharedUsage[1].revision);
  assert.equal(results.restoredSha256, results.initialSha256);
  assert.deepEqual(writes, ['/api/doc', '/api/doc']);
  results.documentSaves = writes.length; results.siblingsUnchanged = true;
  if (worker) {
    assert.equal(results.vmPreviews[0].afterSourceRevision, 'sha256:' + results.overrideSha256);
    assert.equal(results.vmPreviews[1].afterSourceRevision, 'sha256:' + results.restoredSha256);
    report.steps.push('The Rust VM and World predicted both source revisions before the author confirmed and saved. Neither preview created proposals.');
  }
  // A plain actor permits a local value but cannot inherit. Preview both
  // remaining controls, and leave the editor and disk unchanged on Escape.
  await chooseInstance(2);
  for (const [field, value, after] of [['color', '#7F80A090', '#7F80A090'], ['controls', 'arrows', '方向键']]) {
    await press('[data-scene-field-edit="' + field + '"]');
    assert.equal(await evaluate("document.querySelector('#sceneFieldReset').hidden"), true);
    if (field === 'color') await call('Input.insertText', { text: value });
    else await fill('#sceneFieldValue', value, 'change');
    await press('#sceneFieldCheck'); await enabled('#sceneFieldApply');
    assert.equal(await evaluate("document.querySelector('#sceneFieldAfter').textContent"), after + ' · 场景中的值');
    for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await wait(() => evaluate("!document.querySelector('#sceneFieldDialog').open"), 'dismiss ' + field);
    assert.equal(await evaluate("document.activeElement.dataset.sceneFieldEdit"), field);
    assert.equal((await selection()).value, changedText); assert.equal(await dirty(), false);
  }
  assert.deepEqual(await sourceTree(root), expectedFiles); assert.deepEqual(writes, ['/api/doc', '/api/doc']);
  results.localColorControls = true;
  assert.equal((await state()).job, null);
  await call('Emulation.clearDeviceMetricsOverride');
  report.steps.push('Restoring inheritance removed only the local speed. A second ordinary Save and fresh preview recovered the exact original scene bytes, preserving the other two instances, projection and all other author files.');
  await host?.verify();
  report.created = { coreId: core.objectId, projectionIds: variants.map(value => value.objectId), imageIds: images.map(value => value.id), sceneIds: [scene.objectId, alternate.objectId, overlap.objectId, invalid.objectId, instances.objectId] };
  report.authorFiles = await sourceTree(root); report.captures = await evaluate('window.__sceneCaptures');
  assert.deepEqual(report.errors, []); assert.deepEqual(report.svgRequests, []); report.steps.push('SVG images render as image content: embedded script and external-image URLs never execute or request network access.'); report.ok = true;
} catch (error) {
  report.ok = false; report.failure = error.stack; console.error(error); process.exitCode = 1;
  try { await captureFailure?.(); } catch (captureError) { report.captureFailure = captureError.message; }
} finally {
  socket?.close();
  for (const cleanup of cleanups.reverse()) try { await cleanup(); } catch (error) { report.ok = false; report.errors.push({ cleanup: error.message }); process.exitCode = 1; }
  report.finishedAt = new Date().toISOString(); await fs.writeFile(path.join(output, 'browser.json'), json(report));
  console.log(JSON.stringify({ ok: report.ok, steps: report.steps, limitations: report.limitations, failure: report.failure, output }, null, 2));
}
