// Drive only the disposable browser profile launched by the local smoke test.
import fs from 'node:fs/promises';
import path from 'node:path';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

export async function wait(check, name, ms = 30000) {
  for (const until = Date.now() + ms; Date.now() < until; await delay(60)) if (await check()) return;
  throw Error('Timed out waiting for ' + name);
}

export async function viewer(profile, url, cleanup, errors, readySelector) {
  const chrome = spawn(process.argv[2] || '/usr/bin/google-chrome', ['--headless=new', '--no-sandbox',
    '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + profile,
    '--remote-debugging-port=0', '--window-size=1100,780', 'about:blank'], { stdio: 'ignore' });
  await once(chrome, 'spawn');
  cleanup.push(async () => {
    if (chrome.exitCode !== null || chrome.signalCode !== null) return;
    const done = once(chrome, 'exit');
    chrome.kill();
    await done;
  });
  let port;
  await wait(async () => {
    try { port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]; return !!port; }
    catch { return false; }
  }, 'Chrome startup');
  const pages = await fetch('http://127.0.0.1:' + port + '/json/list').then(r => r.json());
  const socket = new WebSocket(pages.find(item => item.type === 'page').webSocketDebuggerUrl);
  await once(socket, 'open');
  cleanup.push(() => socket.close());
  let sequence = 0, loads = 0;
  const pending = new Map();
  socket.addEventListener('message', event => {
    const { id, method, error, result } = JSON.parse(event.data);
    if (method === 'Runtime.exceptionThrown') errors.push(method);
    if (method === 'Page.loadEventFired') loads++;
    if (!pending.has(id)) return;
    const entry = pending.get(id);
    pending.delete(id);
    if (error) entry.reject(Error(error.message));
    else entry.resolve(result);
  });
  socket.addEventListener('close', () => { for (const entry of pending.values()) entry.reject(Error('Chrome closed')); });
  function call(method, params = {}) {
    const id = ++sequence;
    const entry = Promise.withResolvers();
    pending.set(id, entry);
    socket.send(JSON.stringify({ id, method, params }));
    return entry.promise;
  }
  const evaluate = async expression => {
    const reply = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (reply.exceptionDetails) throw Error(reply.exceptionDetails.text);
    return reply.result.value;
  };
  const select = name => 'document.querySelector(' + JSON.stringify(name) + ')';
  const ready = name => wait(() => evaluate(select(name) + '?.checkVisibility() && !' + select(name) + '.disabled'), name);
  const click = async name => { await ready(name); await evaluate(select(name) + '.click()'); };
  const text = name => evaluate(select(name) + '.textContent');
  const state = async name => {
    try {
      await wait(() => evaluate(select('#status') + '.dataset.state === ' + JSON.stringify(name)), name, 60000);
    } catch (error) {
      const last = await evaluate(`({
        state: document.querySelector('#status')?.dataset.state,
        error: document.querySelector('#error')?.textContent?.slice(0, 256),
        output: document.querySelector('#logs')?.textContent?.slice(-600)
      })`).catch(() => null);
      throw Error(error.message + '. Last preview state ' + JSON.stringify(last), { cause: error });
    }
  };
  cleanup.push(async () => {
    if (socket.readyState === WebSocket.OPEN) await call('Browser.close').catch(() => {});
  });
  await call('Runtime.enable');
  await call('Page.enable');
  // The previous document can still match a selector after Page.reload
  // has returned. Require a new document before checking its controls.
  const navigate = async (method, params, selector) => {
    const previous = loads;
    await call(method, params);
    await wait(() => loads > previous, method);
    await ready(selector);
  };
  const open = (url, selector) => navigate('Page.navigate', { url }, selector);
  const reload = selector => navigate('Page.reload', {}, selector);
  await open(url, readySelector);
  return { click, ready, text, state, evaluate, call, open, reload };
}
