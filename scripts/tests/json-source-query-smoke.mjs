// Actual HTTP editor, Chrome and native Lese VM against a disposable author tree.
// VIENTO_JSON_SOURCE_EVIDENCE=/empty/directory VIENTO_LESELANG_WORKER=/worker node scripts/tests/json-source-query-smoke.mjs [chrome]
import { buildSnapshotFiles } from './helpers/build-snapshot-sources.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { serve } from './helpers.mjs';
import { runCommand } from '../lib/process.mjs';
import { buildHash } from '../adapters/node-build-snapshot.mjs';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const output = path.resolve(process.env.VIENTO_JSON_SOURCE_EVIDENCE || path.join(os.tmpdir(), `viento-json-source-query-browser-${Date.now()}`));
await fs.mkdir(output, { recursive: true });
if ((await fs.readdir(output)).length) throw Error('Choose a new empty evidence directory; prior attempts are immutable.');
const sourceNames = ['engine/json-source-query.mjs', 'engine/json-source-query-contract.mjs', 'engine/diagnostic-source-locations.mjs', 'engine/studio-core.mjs', 'engine/world-source-query.mjs',
  'engine/world-query.mjs', 'engine/leselang-control.mjs', 'engine/leselang-control-manifest.mjs',
  'scripts/adapters/node-world-projection.mjs', 'scripts/lib/leselang-service.mjs', 'scripts/world.mjs',
  ...buildSnapshotFiles, 'scripts/adapters/node-execution-backends.mjs', 'scripts/lib/project-build-service.mjs',
  'scripts/tests/json-source-query-smoke.mjs', 'web/modules/app-source-location.js', 'web/modules/app-runtime.js'];
const sourceHashes = async () => Object.fromEntries(await Promise.all(sourceNames.map(async name => [name, buildHash(await fs.readFile(path.join(appRoot, name)))])));
const report = { startedAt: new Date().toISOString(), assertions: 0, errors: [], steps: [], screenshots: [], limitations: [
  'Actual local HTTP editor and Chrome, with the actual native Lese compiler/VM. Installed Tauri IPC, Android, native Studio rendering and GPU performance are outside this check.',
  'The ordinary author action exercised here is a saved-source Plan diagnostic and exact original-token navigation. No build/runtime execution is claimed by this driver.',
  'The fixture includes BOM, CRLF, CJK, emoji, escaped JSON Pointer keys and a large integer token. Read-only source lookup does not interpret or rewrite that numeric token.',
] };
const check = (actual, expected, label) => { assert.deepEqual(actual, expected, label); report.assertions++; };
const wait = async (condition, label, budget = 45000) => { const start = Date.now(); while (Date.now() - start < budget) { if (await condition()) return; await delay(100); } throw Error('Timed out: ' + label); };
const cleanups = [], fixture = { after: callback => cleanups.push(callback) };
let socket, captureFailure;
async function authorTree(root) {
  const hashes = {};
  for (const entry of await fs.readdir(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath || entry.path, entry.name), name = path.relative(root, file);
    if (!name.startsWith('.viento/')) hashes[name] = buildHash(await fs.readFile(file));
  }
  return hashes;
}
try {
  report.sourceBefore = await sourceHashes();
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-json-source-query-'));
  cleanups.push(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  const root = path.join(temporary, 'workspace');
  await fs.cp(path.join(appRoot, 'examples/scene2d'), root, { recursive: true });
  const sourcePath = 'documents/scenes/demo.json', objectId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
  const sourceFile = path.join(root, sourcePath), scene = JSON.parse(await fs.readFile(sourceFile, 'utf8'));
  scene.title = '來源 · source · 原文 😀';
  scene.actors[0].speed = 'invalid speed · 速度 · 速さ 😀';
  scene.sourceProbe = { 'a/b~c': { '文字😀': '保留 / preserve / 保存 🙂' }, huge: '__LARGE_INTEGER__' };
  const huge = '18446744073709551616000009999910000123456789';
  const content = '\uFEFF' + JSON.stringify(scene, null, 2).replace('"__LARGE_INTEGER__"', huge).replaceAll('\n', '\r\n') + '\r\n';
  await fs.writeFile(sourceFile, content);
  const sourceRevision = 'sha256:' + buildHash(Buffer.from(content));
  const pointers = ['/actors/0/speed', '/sourceProbe/a~1b~0c/文字😀', '/sourceProbe/huge'];
  const tokens = [JSON.stringify(scene.actors[0].speed), JSON.stringify(scene.sourceProbe['a/b~c']['文字😀']), huge];
  const ranges = tokens.map((token, index) => ({ start: content.indexOf(token), end: content.indexOf(token) + token.length,
    encoding: 'utf-16', propertyPath: pointers[index], exact: true }));
  for (const range of ranges) assert.ok(range.start > 0);
  const env = { ...process.env, VIENTO_APP_ROOT: appRoot, VIENTO_WORKSPACE_ROOT: root,
    XDG_CACHE_HOME: path.join(temporary, 'cache'), XDG_CONFIG_HOME: path.join(temporary, 'config') };
  delete env.VIENTO_SESSION_TOKEN; delete env.VIENTO_PREFERENCES_PATH;
  if (!env.VIENTO_LESELANG_WORKER || !path.isAbsolute(env.VIENTO_LESELANG_WORKER)) throw Error('Set VIENTO_LESELANG_WORKER to the actual prepared native compiler/VM.');
  report.worker = { sha256: buildHash(await fs.readFile(env.VIENTO_LESELANG_WORKER)) };
  await runCommand(process.execPath, [path.join(appRoot, 'scripts/ops/rebuild.mjs')], { cwd: appRoot, env });
  const initial = await authorTree(root), base = await serve(fixture, appRoot, env);
  const json = async (url, body) => { const response = await fetch(base + url, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const envelope = await response.json(); return { status: response.status, data: envelope.data ?? envelope }; };
  const world = await json('/api/world'); check(world.status, 200);
  const query = async (propertyPath, extra = {}) => json('/api/world?' + new URLSearchParams({ command: 'object.locate', objectId,
    propertyPath, expectedRevision: world.data.revision, ...extra }));
  report.http = [];
  for (let index = 0; index < pointers.length; index++) {
    const result = await query(pointers[index]); check(result.status, 200); check(result.data.location, ranges[index]);
    check(result.data.sourceRevision, sourceRevision); check(result.data.sourcePath, sourcePath);
    check(result.data.objectId, objectId); check(result.data.revision, world.data.revision); report.http.push(result.data);
    check(content.slice(result.data.location.start, result.data.location.end), tokens[index], 'range selects original token without normalization');
  }
  const missing = await query('/sourceProbe/does-not-exist'); check(missing.status, 200); check(missing.data.location.exact, false); check(missing.data.location.propertyPath, '/sourceProbe');
  report.missing = missing.data;
  const stale = await query(pointers[0], { expectedRevision: 'sha256:' + '0'.repeat(64) });
  check(stale.status, 409); check(stale.data.errorCode, 'world_revision_conflict'); report.stale = stale;
  const malformed = await query('/bad~escape'); check(malformed.status, 400); report.malformed = malformed;
  report.cli = [];
  for (const index of [0, 2]) {
    const result = await runCommand(process.execPath, [path.join(appRoot, 'scripts/world.mjs'), '--root', root,
      '--command', 'object.locate', '--object', objectId, '--property-path', pointers[index], '--revision', world.data.revision], { cwd: appRoot, env });
    const value = JSON.parse(result.stdout); check(value, report.http[index]); report.cli.push(value);
  }
  const program = 'fn main(object: string, property: string) = studio.object.source_location(object_id: object, property_path: property)';
  report.vm = [];
  for (let index = 0; index < pointers.length; index++) {
    const result = await json('/api/leselang/run', { source: program, arguments: { object: objectId, property: pointers[index] },
      expectedWorldId: world.data.worldId, expectedRevision: world.data.revision, allowProposals: false });
    check(result.status, 200); check(result.data.status, 'verified'); check(result.data.proposals, []);
    check(JSON.parse(result.data.report.result.value), report.http[index]); report.vm.push(result.data);
  }
  const programPath = path.join(temporary, 'source-location.lese'); await fs.writeFile(programPath, program);
  const nativeCli = await runCommand(process.execPath, [path.join(appRoot, 'scripts/leselang.mjs'), '--root', root, '--source', programPath,
    '--arg', 'object=' + objectId, '--arg', 'property=' + pointers[2]], { cwd: appRoot, env });
  const nativeValue = JSON.parse(nativeCli.stdout); check(nativeValue.status, 'verified'); check(nativeValue.proposals, []);
  check(JSON.parse(nativeValue.report.result.value), report.http[2]); report.vmCli = nativeValue;
  await import('../adapters/node-studio-core.mjs');
  const { captureDiagnosticSourceRanges } = await import('../../engine/diagnostic-source-locations.mjs');
  report.selectedBackend = captureDiagnosticSourceRanges(content, pointers);
  check(report.selectedBackend.backend, 'rust-wasm'); check(report.selectedBackend.locations, ranges);
  report.steps.push('HTTP, ordinary World CLI, HTTP-hosted real Lese VM and Lese CLI return the same saved-source revision and UTF-16 token range. Absent fields return an explicitly approximate nearest-container range; stale revisions and malformed pointers are refused.');
  const profile = path.join(temporary, 'chrome'); await fs.mkdir(profile);
  const chrome = spawn(process.argv[2] || '/usr/bin/google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    `--user-data-dir=${profile}`, '--remote-debugging-port=0', '--window-size=1440,1100', 'about:blank'], { stdio: 'ignore' });
  cleanups.push(async () => { if (chrome.exitCode === null && chrome.signalCode === null) { const exited = once(chrome, 'exit'); chrome.kill(); await exited; } });
  let port;
  await wait(async () => { try { port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; return Boolean(port); } catch { return false; } }, 'Chrome startup');
  const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json());
  socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl); await once(socket, 'open');
  const pending = new Map(); let sequence = 0;
  const call = (method, params = {}) => new Promise((resolve, reject) => { const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
  socket.addEventListener('message', event => { const value = JSON.parse(event.data);
    if (value.id) { const request = pending.get(value.id); pending.delete(value.id); value.error ? request?.reject(Error(value.error.message)) : request?.resolve(value.result); }
    else if (value.method === 'Runtime.exceptionThrown') report.errors.push(value.params.exceptionDetails);
  });
  const evaluate = async expression => { const result = await call('Runtime.evaluate', { expression: `(async () => (${expression}))()`, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails)); return result.result.value; };
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const shot = async name => { const result = await call('Page.captureScreenshot', { format: 'png' }), bytes = Buffer.from(result.data, 'base64');
    await fs.writeFile(path.join(output, name), bytes); report.screenshots.push({ path: name, sha256: buildHash(bytes) }); };
  captureFailure = async () => { await shot('failure.png'); report.pageFailure = await evaluate(`({text:document.body.innerText,source:document.querySelector('#docSourceEditor')?.value,requests:window.__sourceQueryRequests})`); report.serviceFailure = await json('/api/project-build'); };
  await call('Runtime.enable'); await call('Page.enable'); report.browser = (await call('Browser.getVersion')).product;
  await call('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{window.__sourceQueryRequests=[];const original=window.fetch.bind(window);window.fetch=async(input,init)=>{const u=new URL(typeof input==='string'?input:input.url,location.href);if(u.pathname.startsWith('/api/')){let body=null;try{body=JSON.parse(init?.body)}catch{}window.__sourceQueryRequests.push({path:u.pathname,method:init?.method||'GET',readonlyMediaPreview:u.pathname==='/api/assets/insert'&&Array.isArray(body?.assetIds)&&body.assetIds.length===0});}return original(input,init)};})();` });
  await call('Page.navigate', { url: base + '/web/?mode=edit' });
  await wait(() => evaluate(`document.readyState==='complete'&&(await import('/web/modules/app-state.js')).appState.editBackendAvailable&&document.querySelector('#projectBuildBtn')?.hidden===false`), 'build-capable editor');
  await click('#projectBuildBtn');
  await wait(() => evaluate(`document.querySelector('#projectBuildPlan')?.disabled===false`), 'Plan enabled');
  await click('#projectBuildPlan');
  let job;
  await wait(async () => { job = (await json('/api/project-build')).data.job; return job?.kind === 'plan' && job.status !== 'running'; }, 'ordinary invalid saved-source Plan');
  check(job.status, 'failed');
  const diagnostic = job.diagnostics.find(item => item.code === 'build_actor_value' && item.propertyPath === pointers[0]);
  assert.ok(diagnostic, JSON.stringify(job.diagnostics)); report.assertions++;
  check(diagnostic.sourceRange, ranges[0]); check(diagnostic.sourceRevision, sourceRevision); report.diagnostic = diagnostic;
  await wait(() => evaluate(`document.querySelector('#projectBuildDiagnostics button')!==null`), 'source diagnostic link');
  await evaluate(`document.querySelector('#projectBuildProblems').scrollIntoView({block:'center'})`); await shot('plan-source-diagnostic.png');
  await evaluate(`(()=>{const list=document.querySelector('#projectBuildDiagnostics');const button=Array.from(list.querySelectorAll('button')).find(b=>b.textContent.includes('/actors/0/speed'));(button||list.querySelector('button')).click()})()`);
  await wait(() => evaluate(`!document.querySelector('#projectBuildDialog').open&&(await import('/web/modules/app-state.js')).appState.isEditing&&!document.querySelector('#docSourceEditor').readOnly`), 'exact source navigation');
  const expectedEditor = content.replace(/\r\n|\r/g, '\n');
  const selection = await evaluate(`(async()=>{const e=document.querySelector('#docSourceEditor'),s=(await import('/web/modules/app-state.js')).appState;return {value:e.value,start:e.selectionStart,end:e.selectionEnd,selected:e.value.slice(e.selectionStart,e.selectionEnd),dirty:s.editHasUnsavedChanges,activePath:s.activePath,focused:document.activeElement===e}})()`);
  check(selection.value, expectedEditor); check(selection.start, content.slice(0, ranges[0].start).replace(/\r\n|\r/g, '\n').length);
  check(selection.end, content.slice(0, ranges[0].end).replace(/\r\n|\r/g, '\n').length); check(selection.selected, tokens[0]);
  check(selection.dirty, false); check(selection.focused, true); assert.ok(selection.activePath.includes('scenes/demo')); report.assertions++;
  report.selection = { ...selection, value: undefined, originalSourceBytes: Buffer.byteLength(content), originalSourceSha256: buildHash(Buffer.from(content)),
    textareaUtf16: expectedEditor.length, normalizedNewlinesOnly: true };
  await shot('exact-original-token-selection.png');
  check(await fs.readFile(sourceFile, 'utf8'), content); check(await authorTree(root), initial);
  const writes = await evaluate(`window.__sourceQueryRequests.filter(r=>r.method!=='GET'&&r.path!=='/api/project-build'&&!r.readonlyMediaPreview)`); check(writes, []);
  report.requests = await evaluate('window.__sourceQueryRequests');
  report.steps.push('An ordinary built-in Plan reports the invalid actor speed with a native exact range. Clicking its problem row opens the real original source editor, selects precisely the invalid JSON string token after BOM/CRLF normalization, and leaves the author tree byte-identical with no save request or dirty draft.');
  report.sourceAfter = await sourceHashes(); check(report.sourceAfter, report.sourceBefore); check(report.errors, []); report.ok = true;
} catch (error) {
  report.ok = false; report.failure = { message: error.message, stack: error.stack }; process.exitCode = 1;
  try { await captureFailure?.(); } catch (failure) { report.captureFailure = String(failure); }
} finally {
  socket?.close();
  for (const cleanup of cleanups.reverse()) try { await cleanup(); } catch (error) { report.ok = false; (report.cleanupErrors ||= []).push(String(error)); process.exitCode = 1; }
  report.finishedAt = new Date().toISOString(); await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
}
console.log(JSON.stringify({ ok: report.ok, assertions: report.assertions, output, failure: report.failure }, null, 2));
