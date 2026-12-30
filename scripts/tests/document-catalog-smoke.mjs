// Node 24 and Chrome. Use the real server and editor with two controlled
// indexes so identical type names can be compared independently of parsing.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { serve, write } from './helpers.mjs';
import { wait } from './helpers/world-build-browser.mjs';
import { transactionHash } from '../lib/world-transaction-state.mjs';
import { PROJECT_DEFAULTS } from '../lib/project-layout.mjs';
import { registerWorkspace } from '../lib/workspace.mjs';

const app = fileURLToPath(new URL('../../', import.meta.url));
const output = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-catalog-report-'));
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-catalog-test-'));
const cleanup = [], fixture = { after: action => cleanup.push(action) };
const report = { startedAt: new Date().toISOString(), node: process.version, steps: [], errors: [], writes: [] };
const text = 'A quiet morning.\n';
const character = {
  category: 'hero', path: 'hero/journey', name: 'Journey', fields: { 主属性: '敏捷', 生命: '501' },
  heroSkills: [{ key: '技能1', name: 'Echo', description: 'Testing sound' }], content: text,
};
async function workspace(legacy) {
  const root = path.join(temporary, legacy ? 'classic' : 'typed');
  const docs = [{ ...character, sourcePath: legacy ? 'design-data/heroes/journey.md' : 'documents/heroes/journey.md' }];
  let workspace;
  if (!legacy) {
    const documentTypes = [['hero', 'Leads', 'heroes'], ['item', 'Props', 'items']].map(([id, label, directory]) =>
      ({ id, label, directory, parserProfile: 'structured', template: id + '.md' }));
    workspace = { format: 'viento-workspace', version: 3, id: randomUUID(), createdAt: 0, name: 'Production',
      paths: PROJECT_DEFAULTS.paths, assetStores: PROJECT_DEFAULTS.assetStores, documentTypes };
    await write(root, 'workspace.json', JSON.stringify(workspace));
    for (const type of documentTypes) await write(root, 'templates/' + type.template, '# New\n');
    const child = { category: 'item', path: 'item/note', sourcePath: 'documents/items/note.md', name: 'Letter',
      content: 'A handwritten note.', blocks: [{ type: 'paragraph', text: 'NightTrain 一封信' }],
      owners: [] };
    docs[0].ownedDocuments = [{ path: child.path, title: child.name, slot: 'Prop' }];
    docs[0].group = '海边';
    docs.push(child, { category: 'item', path: 'item/watch', sourcePath: 'documents/items/watch.md', name: 'Clock', group: '太阳',
      content: 'ClockworkBlue', fields: { 价格: '501' } });
    docs.push({ ...character, path: 'hero/chart', sourcePath: 'documents/heroes/chart.md', name: 'Chart', group: '太阳',
      layout: { schemaVersion: 'viento-layout-v1', sections: [{ id: 'map', title: 'Map',
        blocks: [{ type: 'kv', key: 'Regions', value: [{ anchor: 'ReefNorth 海岸' }] }] }] } });
  }
  for (const doc of docs) await write(root, doc.sourcePath, doc.content);
  if (!legacy) await registerWorkspace(root);
  await write(root, legacy ? '.viento/cache/web/data/index.json' : '.viento/cache/indexes/documents.json',
    JSON.stringify({ workspace, docs, count: docs.length }));
  const base = await serve(fixture, app, { VIENTO_APP_ROOT: app, VIENTO_WORKSPACE_ROOT: root,
    XDG_CONFIG_HOME: path.join(root, '.config'), XDG_CACHE_HOME: path.join(root, '.cache'), XDG_DATA_HOME: path.join(root, '.data') });
  return { base, verify: async () => {
    for (const doc of docs) assert.equal(await fs.readFile(path.join(root, doc.sourcePath), 'utf8'), doc.content);
  } };
}

async function launch() {
  const profile = path.join(temporary, 'profile');
  const chrome = spawn(process.argv[2] || process.env.VIENTO_CHROME_BIN || '/usr/bin/google-chrome', [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + profile, '--remote-debugging-port=0', '--window-size=1440,1080', 'about:blank',
  ], { stdio: 'ignore' });
  await once(chrome, 'spawn');
  fixture.after(async () => {
    if (chrome.exitCode !== null || chrome.signalCode !== null) return;
    const exited = once(chrome, 'exit'); chrome.kill(); await exited;
  });
  let port;
  await wait(async () => {
    port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')[0];
    return !!port;
  }, 'Chrome');
  const pages = await fetch('http://127.0.0.1:' + port + '/json/list').then(r => r.json());
  const socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
  await once(socket, 'open');
  fixture.after(() => socket.close());
  const pending = new Map();
  let next = 0;
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++next;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  socket.addEventListener('message', event => {
    const { id, result, error, method, params } = JSON.parse(event.data);
    if (id) {
      const task = pending.get(id); pending.delete(id);
      if (error) task.reject(Error(error.message)); else task.resolve(result);
    } else if (method === 'Runtime.exceptionThrown') report.errors.push(params.exceptionDetails);
    else if (method === 'Network.requestWillBeSent' && params.request.method === 'POST') report.writes.push(new URL(params.request.url).pathname);
  });
  await call('Page.enable'); await call('Runtime.enable'); await call('Network.enable');
  report.browser = (await call('Browser.getVersion')).product;
  const evaluate = async expression => {
    const reply = await call('Runtime.evaluate', { expression: '(async () => (' + expression + '))()', awaitPromise: true, returnByValue: true });
    if (reply.exceptionDetails) throw Error(JSON.stringify(reply.exceptionDetails));
    return reply.result.value;
  };
  return { call, evaluate };
}

async function exercise({ call, evaluate }, legacy, generic) {
  const el = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const click = async selector => {
    await wait(() => evaluate(el(selector) + '?.checkVisibility() && !' + el(selector) + '.disabled'), selector);
    await evaluate(el(selector) + '.click()');
  };
  const rows = (...paths) => wait(() => evaluate(
    'JSON.stringify([...document.querySelectorAll("#docList button[data-path]")].map(b=>b.dataset.path).sort())===' +
    JSON.stringify(JSON.stringify(paths.sort()))), 'catalog rows ' + paths.join(', '));
  const active = name => wait(() => evaluate(el('#docTitle') + '.textContent===' + JSON.stringify(name)), name);
  const filter = value => evaluate('((e)=>{e.value=' + JSON.stringify(value) + ';e.dispatchEvent(new Event("input",{bubbles:true}));})(' + el('#searchInput') + ')');
  const special = () => evaluate('document.querySelectorAll(".hero-skill-row,.hero-attr-agility,.metrics-card").length');
  const { steps } = report;
  await call('Page.navigate', { url: legacy.base + '/web/?mode=edit' });
  await rows(character.path); await active(character.name);
  assert.deepEqual(await evaluate('[...document.querySelectorAll(".hero-skill-row")].map(e=>e.textContent.includes("Echo"))'), [true]);
  steps.push('The legacy hero retained exactly one authored skill card row.');

  await call('Page.navigate', { url: generic.base + '/web/?mode=edit' });
  await rows(character.path, 'hero/chart', 'item/watch');
  await click('#docList [data-path="hero/journey"]'); await active(character.name);
  assert.equal(await special(), 0);
  assert.match(await evaluate(el('#docTypeChip') + '.textContent'), /Leads/);
  assert.match(await evaluate(el('#docContent') + '.textContent'), /quiet morning/);
  steps.push('The v3 hero type used the project label and displayed prose without legacy skills, attribute chips or metrics.');
  await click('#categoryTabs button:nth-child(3)'); await rows('item/watch'); await active('Clock');
  assert.equal(await special(), 0);
  assert.match(await evaluate(el('#docTypeChip') + '.textContent'), /Props/);
  await click('#categoryTabs button:first-child'); await rows(character.path, 'hero/chart', 'item/watch');
  steps.push('The Props tab showed only the independent item. Its price field did not trigger the legacy item renderer.');

  await filter('clockworkBLUE'); await rows('item/watch');
  await filter('reefnORTH'); await rows('hero/chart'); await active('Chart');
  assert.equal(await special(), 0);
  assert.equal(await evaluate(el('#sectionCards .document-section .document-value-text') + '.textContent'), 'ReefNorth 海岸');
  steps.push('A nested field in a typed layout matched the search and rendered as an authored value even for a type named hero.');
  await filter('nightTRAIN'); await rows(character.path);
  await click('#docList [data-owned-path="item/note"]'); await active('Letter');
  assert.match(await evaluate(el('#docContent') + '.textContent'), /NightTrain 一封信/);
  await click('#sectionCards [data-owned-path="hero/journey"]'); await active(character.name);
  steps.push('Search matched plain content and child paragraph text with mixed case. One declared link supported both the child and return routes.');
  await click('#searchClear'); await rows(character.path, 'hero/chart', 'item/watch');
  await click('#docEditBtn'); await click('#docEditSourceModeBtn');
  const source = el('#docSourceEditor');
  await wait(() => evaluate(source + '.value===' + JSON.stringify(text) + ' && !' + source + '.readOnly'), 'original text');
  await evaluate('((e)=>{e.focus();e.setSelectionRange(0,1)})(' + source + ')');
  await call('Input.insertText', { text: 'My' });
  await evaluate(source + '.setSelectionRange(3,8)');
  const verify = async () => assert.deepEqual(await evaluate('((s,e)=>[s.activePath,s.isEditing,s.editHasUnsavedChanges,e.value,e.selectionStart,e.selectionEnd])' +
    '((await import("/web/modules/app-state.js")).appState,' + source + ')'), [character.path, true, true, 'My quiet morning.\n', 3, 8]);
  await verify(); await filter('absent-results'); await rows(); await verify();
  await click('#searchClear'); await rows(character.path, 'hero/chart', 'item/watch'); await verify();
  assert.equal(await evaluate(el('#docList .active') + '.dataset.path'), character.path);
  steps.push('An empty result list and clearing the filter preserved the dirty source, its exact selection and the active marker.');
  const press = async (key, windowsVirtualKeyCode) => {
    for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', {
      type, key, code: key, windowsVirtualKeyCode, text: type === 'keyDown' && key === 'Enter' ? '\r' : '',
    });
  };
  const focus = () => evaluate('document.activeElement.id || document.activeElement.parentElement?.id');
  await evaluate(el('#searchInput') + '.focus()');
  await press('Tab', 9);
  assert.equal(await focus(), 'categoryTabs');
  await evaluate(el('#searchInput') + '.focus()');
  await call('Input.insertText', { text: 'clockwork' });
  await rows('item/watch');
  await press('Tab', 9);
  assert.equal(await focus(), 'searchClear');
  await press('Enter', 13);
  assert.equal(await focus(), 'searchInput');
  await rows(character.path, 'hero/chart', 'item/watch'); await verify();
  await press('Tab', 9);
  assert.equal(await focus(), 'categoryTabs');
  steps.push('Tab skipped the invisible Clear button, then reached it with a query. Enter returned to search without touching the draft.');
  const visible = () => evaluate('[...document.querySelectorAll("#docList button[data-path]")].filter(e=>e.checkVisibility()).map(e=>e.dataset.path)');
  const order = () => evaluate('[...document.querySelectorAll("#docList button[data-path]")].map(e=>e.dataset.path)');
  const before = await order();
  await evaluate(el('#docList [data-path="hero/chart"]') + '.closest("details").querySelector("summary").click()');
  assert.deepEqual(await visible(), [character.path, 'item/watch']);
  for (const language of ['en', 'ja', 'zh-CN']) {
    await evaluate(`(await import('/web/i18n/index.js')).applyLanguage('${language}')`);
    if (language === 'en') assert.notDeepEqual(await order(), before);
    assert.deepEqual(await visible(), [character.path, 'item/watch']);
    await verify();
    if (language === 'en') {
      const image = await call('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(output, 'language-groups.png'), Buffer.from(image.data, 'base64'));
    }
    const labels = await evaluate(`[...document.querySelectorAll('details.doc-group>summary')].map(s=>({
      correct: getComputedStyle(s,'::after').content===JSON.stringify(s.parentElement.open?s.dataset.collapseLabel:s.dataset.expandLabel),
      open:s.parentElement.open
    }))`);
    assert.ok(labels.some(group => !group.open));
    assert.deepEqual({
      wrongActions: labels.filter(group => !group.correct).length,
      phantomDate: await evaluate("/静态生成|Generated|生成日時/.test(document.querySelector('#status').textContent)"),
    }, { wrongActions: 0, phantomDate: false });
  }
  steps.push('Changing language reordered the groups while the active document and selection stayed visible. Only the original category kept its same-named group folded.');
  report.viewports = [];
  for (const [width, height] of [[320, 480], [360, 640], [667, 350], [768, 500], [1024, 480], [1280, 720]]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await evaluate("new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))");
    await evaluate(source + '.focus()');
    const measure = await evaluate(`((area) => {
      const css = getComputedStyle(area);
      const reachable = el => {
        el.scrollIntoView({block:'nearest', inline:'nearest'});
        const box = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(box.x + box.width/2, box.y + box.height/2));
      };
      const lines = Math.floor((area.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom))/parseFloat(css.lineHeight));
      return { lines, save:reachable(document.querySelector('#docSaveBtn')), draft:reachable(document.querySelector('#docEditDirtyIndicator')),
        source:reachable(area), overflow:document.documentElement.scrollWidth>innerWidth };
    })(${source})`);
    report.viewports.push({ width, height, ...measure });
    if (width === 360 || measure.lines < 2 || !measure.source) {
      const image = await call('Page.captureScreenshot', { format: 'png' });
      await fs.writeFile(path.join(output, 'source-' + width + '.png'), Buffer.from(image.data, 'base64'));
    }
    await verify();
  }
  await call('Emulation.clearDeviceMetricsOverride');
  assert.deepEqual(report.viewports.filter(v => v.lines < 2 || !v.save || !v.draft || !v.source || v.overflow), []);
  steps.push('The two-line draft, save button and dirty state remained reachable in narrow and short windows.');
  await legacy.verify(); await generic.verify();
  assert.deepEqual(report.writes, []); assert.deepEqual(report.errors, []);
  steps.push('All fixture source bytes stayed unchanged. The editor made no POST requests and raised no uncaught exception.');
}

async function inputs() {
  const sources = ['scripts/tests/document-catalog-smoke.mjs', 'scripts/tests/helpers.mjs',
    'scripts/tests/helpers/world-build-browser.mjs', 'web/index.html', 'web/app.js', 'web/styles.css', 'web/editor-layout.css', 'web/modules/app-keyboard.js'];
  for (const dir of ['web/modules', 'engine']) {
    for (const file of (await fs.readdir(path.join(app, dir))).sort()) {
      if (/^(?:app-)?(?:document-|editor-|viento-|helpers\.|state\.|render\.|structured\.|runtime\.)/.test(file)) sources.push(dir + '/' + file);
    }
  }
  return Object.fromEntries(await Promise.all(sources.map(async file => [file, transactionHash(await fs.readFile(path.join(app, file)))])));
}

try {
  report.sources = await inputs();
  const legacy = await workspace(true), generic = await workspace(false);
  await exercise(await launch(), legacy, generic);
  assert.deepEqual(await inputs(), report.sources);
  report.sourceSnapshotUnchanged = true;
} catch (error) {
  report.failure = error.stack || String(error);
  process.exitCode = 1;
} finally {
  for (const action of cleanup.reverse()) {
    try { await action(); } catch (error) { report.errors.push(String(error)); process.exitCode = 1; }
  }
  await fs.rm(temporary, { recursive: true, force: true, maxRetries: 6 });
  report.finishedAt = new Date().toISOString();
  report.ok = !report.failure && !report.errors.length;
  await fs.writeFile(path.join(output, 'browser.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ ok: report.ok, output, steps: report.steps.length, failure: report.failure }));
}
