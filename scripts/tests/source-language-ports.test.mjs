import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { descriptor } from './helpers/source-language.mjs';
import { sourceFixture } from './helpers/source-folder.mjs';
import { createSourceWorkspace } from '../lib/source-workspace.mjs';
import { folderSourceStore } from '../adapters/node-source-folder.mjs';
import { nodeLanguages } from '../adapters/node-languages.mjs';
import { languageFrames } from '../adapters/lsp-channel.mjs';
import { stdioLanguage } from '../adapters/stdio-language.mjs';

test('LSP frames use byte lengths, fragmented headers, adjacent messages and bounded UTF-8', () => {
  const frames = [];
  const feed = languageFrames(value => frames.push(value));
  const value = { jsonrpc: '2.0', id: 1, result: '部分 🚉' };
  const data = JSON.stringify(value);
  const frame = Buffer.from('Content-Length: ' + Buffer.byteLength(data) + '\r\nContent-Type: application/json\r\n\r\n' + data);
  for (const byte of frame) feed(Buffer.from([byte]));
  feed(Buffer.concat([frame, frame]));
  assert.deepEqual(frames, [value, value, value]);
  for (const input of ['a'.repeat(4096), 'Content-Length: 9999999\r\n\r\n', 'Content-Length: 1\r\nContent-Length: 1\r\n\r\n!',
    'Content-Length: -1\r\n\r\n', 'Content-Length: 2\r\n\r\n{}', 'Content-Length: 1\r\n\r\n\xff']) {
    assert.throws(() => languageFrames(() => {})(Buffer.from(input, 'latin1')));
  }
});

test('only host-configured absolute tool paths enable optional providers', () => {
  const original = nodeLanguages({});
  assert.deepEqual(nodeLanguages({ VIENTO_TYPESCRIPT_LIB: 'typescript', VIENTO_CLANGD: './tool', VIENTO_RUST_ANALYZER: 'tool' })
    .map(tool => tool.id), original.map(tool => tool.id));
  assert.ok(original.every(tool => ['declarations', 'json'].includes(tool.id)));
});

const fixture = fileURLToPath(new URL('./helpers/language-stdio-fixture.mjs', import.meta.url));
async function setup(t, files, languages) {
  const f = await sourceFixture(t);
  for (const [name, text] of Object.entries(files)) await f.write('test/' + name, text);
  const folder = path.join(f.folder, 'test');
  const app = createSourceWorkspace({ store: folderSourceStore(folder), languages });
  t.after(() => app.close());
  const view = await app.inspect();
  const inspect = (name, action, line, column) => descriptor(view, name, action, line, column);
  return { ...f, folder, app, inspect };
}

const stdio = (mode, log) => stdioLanguage({ id: 'fixture', executable: process.execPath,
  args: [fixture, mode, log], languages: { js: 'javascript' }, actions: ['diagnostics', 'definition', 'format'] });

test('a real pipe transports only indexed texts and maps reviewed URIs, never a server command or external target', async t => {
  const f = await sourceFixture(t);
  const log = path.join(f.root, 'receipt');
  const { app, inspect, read } = await setup(t, { 'index.js': '\ufeff"🚉" + score\r\n', 'lib one.js': 'let score = 2',
    'external.json': '{"ignored":true}' }, [stdio('result', log)]);
  const request = inspect('index.js', 'definition', 1, 8);
  request.drafts.push({ index: inspect('lib one.js', 'definition').query.index, content: 'let score = 4' });
  const result = await app.language(request);
  const { cwd, entries, progress, applyEdit, args, text, dependency } = JSON.parse(await fs.readFile(log, 'utf8'));
  assert.deepEqual(entries, ['index.js', 'lib one.js']);
  assert.equal(text, '"🚉" + score\n');
  assert.equal(dependency, 'let score = 4');
  assert.deepEqual(args, { line: 0, character: 7 });
  assert.equal(progress, null);
  assert.equal(applyEdit, -32601);
  await assert.rejects(fs.stat(cwd), { code: 'ENOENT' });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].path, 'lib one.js');
  assert.equal(result.items[0].range.start.column, 5);
  assert.equal(result.items[0].label, 'score');
  assert.ok(!JSON.stringify(result).includes(cwd));
  const diagnostics = await app.language(inspect('index.js', 'diagnostics'));
  assert.equal(diagnostics.items[0].label, 'actual');
  assert.equal(await read('test/lib one.js'), 'let score = 2');
});

for (const mode of ['encoding', 'invalid-range', 'exit', 'invalid-frame', 'overlap', 'cancel']) {
  test('stdio adapter closes and removes the private mirror after ' + mode, async t => {
    const f = await sourceFixture(t);
    const log = path.join(f.root, 'receipt');
    const { app, inspect } = await setup(t, { 'file.js': 'let x = 1' }, [stdio(mode, log)]);
    const controller = new AbortController();
    const task = app.language(inspect('file.js', 'format'), { signal: controller.signal });
    const rejected = assert.rejects(task, mode === 'cancel' ? { name: 'AbortError' }
      : { errorCode: mode === 'encoding' ? 'workspace_language_unavailable' : mode === 'exit'
        ? 'workspace_language_failed' : 'workspace_language_invalid' });
    if (mode === 'cancel') {
      for (let i = 0; i < 200 && !await fs.stat(log).then(() => true, () => false); i++) await delay(10);
      controller.abort();
    }
    await rejected;
    await app.close();
    const { cwd } = JSON.parse(await fs.readFile(log, 'utf8'));
    await assert.rejects(fs.stat(cwd), { code: 'ENOENT' });
  });
}

const env = process.env;
const available = tool => ({ skip: !tool || !path.isAbsolute(tool) ? 'Set the corresponding VIENTO_TEST_* tool path' : false });
test('real TypeScript checks an imported dirty source, returns UTF-16 locations and formats into a BOM/CRLF draft',
  available(env.VIENTO_TEST_TYPESCRIPT), async t => {
    const original = '\ufeffimport {score} from "./logic"\r\nconst x:string=score("🚉")\r\n';
    const dependency = 'export function score(n:string){return n.length}\n';
    const { app, read, inspect } = await setup(t, { 'index.ts': original, 'logic.ts': dependency },
      nodeLanguages({ VIENTO_TYPESCRIPT_LIB: env.VIENTO_TEST_TYPESCRIPT }));
    const request = inspect('index.ts', 'diagnostics');
    const result = await app.language(request);
    assert.equal(result.provider, 'typescript');
    assert.deepEqual(result.items.map(row => row.range.start), [{ line: 2, column: 7 }]);
    assert.match(result.items[0].label, /TS2322/);
    const index = inspect('logic.ts', 'symbols').query.index;
    const drafts = [{ index, content: 'export function score(n:string){ return n }' }];
    assert.deepEqual((await app.language({ ...request, drafts })).items, []);
    const symbol = await app.language(inspect('index.ts', 'definition', 2, 17));
    assert.equal(symbol.items[0].path, 'logic.ts');
    const format = await app.language(inspect('index.ts', 'format'));
    assert.equal(format.edits[0].content, '\ufeffimport { score } from "./logic"\r\nconst x: string = score("🚉")\r\n');
    assert.equal(await read('test/index.ts'), original);
  });

for (const [name, tool, settings, files, main, other, line, col] of [
  ['rust-analyzer', env.VIENTO_TEST_RUST_ANALYZER, 'VIENTO_RUST_ANALYZER', {
    'src/main.rs': 'mod score;\nfn main(){ let _n = score::twice("bad"); }\n',
    'src/score.rs': 'pub fn twice(n:i32)->i32 { 2 * n }',
  }, 'src/main.rs', 'src/score.rs', 2, 30],
  ['clangd', env.VIENTO_TEST_CLANGD, 'VIENTO_CLANGD', {
    'main.cpp': '#include "score.hpp"\nint main(){return twice("bad");}\n',
    'score.hpp': 'inline int twice(int n) { return 2 * n; }',
  }, 'main.cpp', 'score.hpp', 2, 21],
]) {
  test('real ' + name + ' returns symbols, diagnostics and cross-file definition from the private mirror', available(tool), async t => {
    const { app, inspect, folder } = await setup(t, files, nodeLanguages({ [settings]: tool }));
    const symbols = await app.language(inspect(main, 'symbols'));
    assert.equal(symbols.provider, name);
    assert.ok(symbols.items.some(row => row.label === 'main'));
    const diagnostics = await app.language(inspect(main, 'diagnostics'));
    assert.ok(diagnostics.items.some(row => row.severity === 'error' && row.range.start.line === 2));
    assert.ok(!JSON.stringify(diagnostics).includes('viento-lsp-'));
    const request = inspect(main, 'definition', line, col);
    request.drafts = [{ index: request.query.index, content: files[main].replace('"bad"', '3') }];
    const found = await app.language(request);
    assert.equal(found.items[0].path, other);
    assert.equal(found.items[0].label, 'twice');
    if (name === 'clangd') {
      const result = await app.language(inspect(main, 'format'));
      assert.equal(result.edits.length, 1);
      assert.ok(result.edits[0].content.includes('main() {'));
    }
    assert.deepEqual((await fs.readdir(folder)).sort(), name === 'clangd' ? ['main.cpp', 'score.hpp'] : ['src']);
  });
}
