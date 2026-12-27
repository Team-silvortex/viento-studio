// Each driver owns its own display profile and fixture cleanup stack. Keep
// the UI interactions here and the interpretation of writes in each scenario.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import path from 'node:path';
import { API_PATHS, API_REQUEST_KEYS as keys } from '../../../engine/document-contract.mjs';
import { wait } from './world-build-browser.mjs';

export async function launchEditorBrowser({ fixture, profile, report, height = 1100, request, response }) {
  await fs.mkdir(profile);
  const chrome = spawn(process.argv[2] || process.env.VIENTO_CHROME_BIN || '/usr/bin/google-chrome', [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + profile, '--remote-debugging-port=0', '--window-size=1440,' + height, 'about:blank',
  ], { stdio: 'ignore' });
  await once(chrome, 'spawn');
  fixture.after(async () => {
    if (chrome.exitCode !== null || chrome.signalCode !== null) return;
    const exited = once(chrome, 'exit');
    chrome.kill();
    await exited;
  });
  let port;
  await wait(async () => {
    const file = await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '');
    port = file.split('\n')[0];
    return !!port;
  }, 'Chrome');
  const tabs = await fetch('http://127.0.0.1:' + port + '/json/list').then(r => r.json());
  const socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await once(socket, 'open');
  fixture.after(() => socket.close());
  const pending = new Map(), paused = [];
  let sequence = 0, loads = 0;
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    if (socket.readyState !== WebSocket.OPEN) return reject(Error('Editor browser already closed'));
    const id = ++sequence;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(Error('Timed out waiting for browser response to ' + method));
    }, 30000);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
  socket.addEventListener('close', () => {
    for (const task of pending.values()) {
      clearTimeout(task.timer);
      task.reject(Error('Editor browser closed during a command'));
    }
    pending.clear();
  });
  socket.addEventListener('message', event => {
    const { id, method, params, result, error } = JSON.parse(event.data);
    if (id) {
      const task = pending.get(id);
      if (!task) return;
      pending.delete(id);
      clearTimeout(task.timer);
      if (error) task.reject(Error(error.message));
      else task.resolve(result);
    } else if (method === 'Runtime.exceptionThrown') report.errors.push(params.exceptionDetails);
    else if (method === 'Fetch.requestPaused') paused.push(params);
    else if (method === 'Page.loadEventFired') loads++;
    else if (method === 'Page.javascriptDialogOpening') {
      if (report.dialogs) report.dialogs.push(params.type);
      else report.errors.push('Unexpected dialog: ' + params.type);
      void call('Page.handleJavaScriptDialog', { accept: false }).catch(e => report.errors.push(String(e)));
    } else if (method === 'Network.requestWillBeSent') request?.(params);
    else if (method === 'Network.responseReceived') response?.(params);
  });
  const evaluate = async expression => {
    const reply = await call('Runtime.evaluate', { expression: '(async () => (' + expression + '))()', awaitPromise: true, returnByValue: true });
    if (reply.exceptionDetails) throw Error(JSON.stringify(reply.exceptionDetails));
    return reply.result.value;
  };
  const el = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const ready = selector => wait(() => evaluate(el(selector) + '?.checkVisibility() && !' + el(selector) + '.disabled'), selector);
  const click = async selector => {
    await ready(selector);
    const point = await evaluate('((e) => { e.scrollIntoView({block:"nearest"}); const r=e.getBoundingClientRect();' +
      'const x=r.left+r.width/2, y=r.top+r.height/2; return e.contains(document.elementFromPoint(x,y)) && {x,y}; })(' + el(selector) + ')');
    assert.ok(point, 'Covered control ' + selector);
    for (const type of ['mousePressed', 'mouseReleased']) {
      await call('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
    }
  };
  const key = async (key, code, windowsVirtualKeyCode, modifiers = 0) => {
    for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode, modifiers });
  };
  const value = selector => evaluate(el(selector) + '.value');
  const setField = (selector, text, event = 'input') => evaluate('((e) => {e.value=' + JSON.stringify(text) +
    ';e.dispatchEvent(new Event(' + JSON.stringify(event) + ',{bubbles:true}));})(' + el(selector) + ')');
  const insert = async (selector, text) => {
    await ready(selector);
    await evaluate('((e) => { e.focus(); e.select(); })(' + el(selector) + ')');
    await call('Input.insertText', { text });
  };
  const navigate = async (base, reload = false) => {
    const prior = loads;
    if (reload) await call('Page.reload', { ignoreCache: true });
    else await call('Page.navigate', { url: base + '/web/?mode=edit' });
    await wait(() => loads > prior, 'navigation');
    await wait(() => evaluate("(await import('/web/modules/app-state.js')).appState.editBackendAvailable"), 'editor startup');
  };
  await call('Runtime.enable');
  await call('Page.enable');
  await call('Network.enable');
  report.browser = (await call('Browser.getVersion')).product;
  return { call, evaluate, ready, click, key, navigate, value, insert, setField, paused };
}

export async function openDocumentEditor({ base, fixture, profile, report, writes, intercept, observe }) {
  const posts = new Map();
  const browser = await launchEditorBrowser({ fixture, profile, report,
    request({ request, requestId }) {
      const url = new URL(request.url);
      observe?.(request, url.pathname);
      if (request.method !== 'POST' || url.pathname !== API_PATHS.DOC) return;
      const data = JSON.parse(request.postData);
      const entry = { path: data[keys.path], expectedVersion: data[keys.expectedVersion], force: !!data[keys.force],
        create: !!data[keys.create], documentType: data[keys.documentType] };
      posts.set(requestId, entry);
      writes.push(entry);
    },
    response({ requestId, response }) {
      const entry = posts.get(requestId);
      if (entry) entry.status = response.status;
      posts.delete(requestId);
    },
  });
  if (intercept) await browser.call('Fetch.enable', { patterns: [{ urlPattern: base + intercept }] });
  const navigate = reload => browser.navigate(base, reload);
  await navigate(false);
  return { ...browser, navigate };
}
