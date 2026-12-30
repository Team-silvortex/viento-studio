import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ProcessOutputBudget, runBuildProcess } from '../lib/build-process.mjs';
import { checkGodotScripts } from '../backends/godot4-script-check.mjs';
import { godotAssemblyDiagnostics } from '../backends/godot4-project.mjs';

const linux = { skip: process.platform !== 'linux' && 'Only Linux uses two checkers' };
const posix = { skip: process.platform === 'win32' && 'The test tool uses a shebang' };
const inventory = Array.from({ length: 16 }, (_, i) => i + '.gd');

// A real child records its arguments and pid. Gates let the test require actual
// overlap without relying on a machine-specific wall time or a fixed ordering.
async function fixture(t, body) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-script-check-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const tool = path.join(dir, 'check tool');
  const file = path.join(dir, 'calls');
  await fs.writeFile(tool, '#!' + process.execPath + '\n' + String.raw`
    const fs = require('node:fs'), args = process.argv.slice(2);
    const i = parseInt(args[4].slice(6), 10);
    const homes = ['DATA','CACHE','CONFIG'].map(k => process.env['XDG_'+k+'_HOME']);
    fs.appendFileSync('calls', JSON.stringify({ i, args, homes, pid: process.pid }) + '\n');
    fs.writeFileSync('started.' + i, '');
    async function wait(index) {
      while (!fs.existsSync('started.' + index)) await new Promise(resolve => setTimeout(resolve, 10));
    }
    (async () => {
  ` + body + '\n})();', { mode: 0o700 });
  return { dir, async calls() {
    return (await fs.readFile(file, 'utf8')).trimEnd().split('\n').map(JSON.parse);
  }, run: (options = {}, files = inventory) => checkGodotScripts(tool, dir, files,
    { cwd: dir, env: { ...process.env }, timeoutMs: 12000, ...options }) };
}

function stopped(calls) {
  for (const { pid } of calls) assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
}

test('a Linux assembly checks every literal path once with two private homes and stable diagnostic output', linux, async t => {
  const f = await fixture(t, String.raw`
    if (i === 0) await wait(2);
    if (i === 1) await wait(0);
    console.log('check ' + i);
    console.error('note ' + i);
  `);
  const original = [...inventory];
  const pending = f.run({}, original);
  original[3] = 'late.gd';
  const result = await pending;
  assert.equal(result.status, 'succeeded');
  assert.equal(result.stdout, inventory.map((_, i) => 'check ' + i + '\n').join(''));
  assert.equal(result.stderr, inventory.map((_, i) => 'note ' + i + '\n').join(''));
  const calls = await f.calls();
  assert.equal(calls.length, inventory.length);
  for (let i = 0; i < inventory.length; i++) {
    const row = calls.find(call => call.i === i);
    assert.deepEqual(row.args, ['--path', f.dir, '--headless', '--script', 'res://' + inventory[i], '--check-only']);
  }
  for (const [index, key] of ['data', 'cache', 'config'].entries()) {
    assert.deepEqual([...new Set(calls.map(r => r.homes[index]))].sort(),
      [0, 1].map(slot => path.join(f.dir, '.host', 'checker-' + slot, key)));
  }
  stopped(calls);
});

test('an engine diagnostic or nonzero exit stops a pending peer and keeps the original failure', linux, async t => {
  for (const exit of [0, 4]) {
    const f = await fixture(t, String.raw`
      if (i === 0) { setInterval(() => {}, 1000); return; }
      await wait(0);
      if (i === 1) {
        console.error('\x1b[31mSCRIPT ERROR:\x1b[0m invalid call\nat: res://1.gd:4');
        process.exitCode = ${exit};
      }
    `);
    const result = await f.run();
    assert.equal(result.status, exit ? 'failed' : 'succeeded');
    assert.equal(result.exitCode, exit);
    assert.match(result.stderr, /invalid call\nat: res:\/\/1\.gd:4/);
    const issues = godotAssemblyDiagnostics(result, {
      assembly: { objectId: 'project', sourcePath: 'game.json' },
      scenes: [{ schemaVersion: 1, scene: { objectId: 'one', sourcePath: 'one.json' }, actors: [], resources: [] }],
    });
    assert.deepEqual(issues.map(r => r.code), exit ? ['godot_error', 'build_process_failed'] : ['godot_error']);
    assert.equal(issues[0].sourcePath, 'game.json');
    const calls = await f.calls();
    assert.equal(calls.length, 2);
    stopped(calls);
  }
});

test('one checker cannot hide a zero-exit error behind another script’s unterminated line', posix, async t => {
  const f = await fixture(t, `
    if (i === 0) process.stdout.write('partial line');
    if (i === 1) console.log('ERROR: problem in the next script');
  `);
  const seen = [];
  const result = await f.run({ onOutput: part => seen.push(part.text) }, inventory.slice(0, 3));
  assert.equal(result.exitCode, 0);
  assert.deepEqual(seen, ['partial line', 'ERROR: problem in the next script\n']);
  assert.match(result.stdout, /^ERROR: problem in the next script/m);
  assert.deepEqual((await f.calls()).map(row => row.i), [0, 1]);
});

test('the shared byte cap covers simultaneous stdout and stderr, including incomplete UTF-8', linux, async t => {
  const f = await fixture(t, String.raw`
    await wait(1 - i);
    (i === 0 ? process.stdout : process.stderr).write('a'.repeat(610000));
    setInterval(() => {}, 1000);
  `);
  let seen = 0;
  const reasons = [];
  const result = await f.run({ onOutput: part => { seen += Buffer.byteLength(part.text); }, onStop: r => reasons.push(r) });
  assert.equal(seen, 1024 * 1024);
  assert.equal(result.status, 'output-limit');
  assert.deepEqual(reasons, ['output-limit']);
  const calls = await f.calls();
  assert.equal(calls.length, 2);
  stopped(calls);
  const budget = new ProcessOutputBudget(4);
  const run = text => runBuildProcess(process.execPath, ['-e', 'process.stdout.write(' + JSON.stringify(text) + ')'],
    { sharedBudget: budget });
  assert.equal((await run('甲')).stdout, '甲');
  const cut = await run('乙');
  assert.equal(cut.status, 'output-limit');
  assert.equal(cut.stdout, '');
  assert.equal(budget.remaining, 0);
});

test('cancellation, timeout and output observer failure each retire both checks before resolving', linux, async t => {
  for (const reason of ['cancelled', 'timeout', 'observer-failed']) {
    const controller = new AbortController(), reasons = [];
    const f = await fixture(t, String.raw`
      await wait(1 - i);
      console.log('both running');
      setInterval(() => {}, 1000);
    `);
    const result = await f.run({ signal: controller.signal, timeoutMs: reason === 'timeout' ? 2000 : 12000,
      onStop: value => reasons.push(value), onOutput() {
        if (reason === 'cancelled') controller.abort();
        if (reason === 'observer-failed') throw Error('panel closed');
      } });
    assert.equal(result.status, reason);
    assert.deepEqual(reasons, [reason]);
    const calls = await f.calls();
    assert.equal(calls.length, 2);
    stopped(calls);
  }
});

test('a failed output observer cannot receive the other checker’s shutdown messages', linux, async t => {
  const f = await fixture(t, String.raw`
    if (i === 0) {
      process.on('SIGTERM', () => { console.log('drained'); process.exitCode = 1; clearInterval(hold); });
      const hold = setInterval(() => {}, 1000);
      fs.writeFileSync('started.listener', '');
    } else {
      await wait('listener');
      console.log('ready');
      setInterval(() => {}, 1000);
    }
  `);
  const seen = [];
  const result = await f.run({ onOutput({ text }) {
    seen.push(text);
    throw Error('view failed');
  } });
  assert.equal(result.status, 'observer-failed');
  assert.deepEqual(seen, ['ready\n']);
  stopped(await f.calls());
});

test('a cancelled inventory cannot dispatch and smaller checks stay serial', posix, async t => {
  const f = await fixture(t, 'console.log(i);');
  const controller = new AbortController();
  controller.abort();
  assert.equal((await f.run({ signal: controller.signal })).status, 'cancelled');
  const files = inventory.slice(0, 3);
  const result = await f.run({}, files);
  assert.equal(result.status, 'succeeded');
  assert.deepEqual((await f.calls()).map(row => row.i), [0, 1, 2]);
});
