import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createProcessOutputWindow } from '../lib/process-output-window.mjs';
import { runBuildProcess } from '../lib/build-process.mjs';
import { GODOT4_EXECUTION_ADAPTER as adapter } from '../backends/godot4-adapter.mjs';

const policy = { bytesPerSecond: 100, contextLines: 3, preserveLine: line => line.startsWith('ERROR:') };
const plan = { kind: 'project', assembly: { objectId: 'assembly', sourcePath: 'game.json' },
  scenes: [{ schemaVersion: 2, scene: { objectId: 'abc', sourcePath: 'scene.json' }, resources: [], actors: [] }] };
const sceneLine = 'res://scenes/abc/runtime.gd:21\n';
const run = (source, options) => runBuildProcess(process.execPath, ['-e', source],
  { timeoutMs: 5000, maxOutputBytes: 512, outputWindow: policy, ...options });

test('shared byte credit follows elapsed time, is capped, and cannot revive a stopped run', () => {
  let time = 0;
  const log = createProcessOutputWindow(10, policy, () => time);
  assert.equal(log.take(10), 10);
  time = 15;
  assert.equal(log.take(1), 1);
  time = 10;
  assert.equal(log.take(0), 0);
  time = 20;
  assert.equal(log.take(1), 1);
  time += 100000;
  assert.equal(log.take(11), 10);
  time += 100000;
  assert.equal(log.take(1), 0);
  for (const invalid of [{ bytesPerSecond: 0 }, { contextLines: -1 }, { preserveLine: '' }]) {
    assert.throws(() => createProcessOutputWindow(10, { ...policy, ...invalid }), TypeError);
  }
});

test('discarding stored lines and moving the clock backwards grant no extra credit', () => {
  let time = 0;
  const log = createProcessOutputWindow(10, policy, () => time);
  assert.equal(log.take(10), 10);
  log.append('stdout', '123456789\n');
  time = 50;
  assert.equal(log.take(5), 5);
  log.append('stderr', 'abcd\n');
  assert.equal(log.result().outputRetention.dropped, 10);
  time = 0;
  log.take(0);
  time = 50;
  assert.equal(log.take(1), 0);
});

test('repeated compaction bounds both pipes together, preserves split diagnostics and charges complete UTF-8 lines', () => {
  let time = 0, total = 0;
  const log = createProcessOutputWindow(200, policy, () => time);
  function write(pipe, text) {
    time += 1000;
    const count = Buffer.byteLength(text);
    total += count;
    assert.equal(log.take(count), count);
    assert.ok(log.append(pipe, text));
    const { stdout, stderr, outputRetention: kept } = log.result();
    assert.equal(kept.retained, Buffer.byteLength(stdout + stderr));
    assert.ok(kept.retained <= 200);
    assert.equal(kept.total, total);
    assert.equal(kept.dropped, total - kept.retained);
  }
  const line = '场景 🌙\n';
  for (let i = 0; i < 15; i++) write('stdout', line);
  write('stdout', 'ERR');
  write('stderr', line.repeat(5));
  write('stdout', 'OR: bad\nfirst\nsecond\n' + sceneLine);
  for (let i = 0; i < 2000; i++) write(i % 2 ? 'stderr' : 'stdout', line);
  const result = log.result();
  assert.ok(result.stdout.startsWith('ERROR: bad\nfirst\nsecond\n' + sceneLine));
  assert.match(result.stderr, /^(场景 🌙\n)*$/);
  assert.equal(result.outputRetention.dropped % Buffer.byteLength(line), 0);
  assert.equal(adapter.diagnostics({ ...result, status: 'succeeded' }, plan)[0].objectId, 'abc');
});

test('trimming stderr cannot attach its first scene path to an unrelated stdout error', () => {
  const log = createProcessOutputWindow(128, policy);
  log.append('stdout', 'ERROR: unrelated\n');
  const filler = 'f'.repeat(30) + '\n';
  log.append('stderr', filler.repeat(3));
  log.append('stderr', filler + sceneLine);
  const result = log.result();
  assert.ok(result.outputRetention.dropped > 0);
  assert.equal(result.stderr, filler + sceneLine);
  const items = adapter.diagnostics({ ...result, status: 'succeeded' }, plan);
  assert.deepEqual(items.map(item => item.objectId), ['assembly']);
  assert.equal(result.stdout, 'ERROR: unrelated\n');
});

test('an unbroken line or protected diagnostic cannot displace evidence or split a character', () => {
  for (const text of ['太长了🌙', 'ERROR: a\n🌙\n']) {
    const log = createProcessOutputWindow(10, policy);
    assert.equal(log.append('stderr', text), false);
    const result = log.result();
    assert.equal(result.outputRetention.retained, 9);
    assert.equal(result.stderr, text.slice(0, text.indexOf('🌙')));
    assert.equal(log.take(1), 0);
  }
});

test('a paced child can rotate storage without losing observer data or synthesizing a UTF-8 error', async () => {
  const seen = { stdout: '', stderr: '' };
  const result = await run(`
    const moon = Buffer.from('🌙');
    process.stdout.write(moon.subarray(0, 2));
    process.stderr.write('ERROR: first\\nlocation\\n');
    let i = 0;
    const timer = setInterval(() => {
      if (!i) process.stdout.write(moon.subarray(2));
      console.log('x'.repeat(95));
      if (++i === 12) clearInterval(timer);
    }, 20);
  `, { outputWindow: { ...policy, bytesPerSecond: 65536 }, onOutput: ({ stream, text }) => { seen[stream] += text; } });
  assert.equal(result.status, 'succeeded');
  assert.equal(seen.stdout, '🌙' + ('x'.repeat(95) + '\n').repeat(12));
  assert.equal(result.stderr, seen.stderr);
  assert.ok(seen.stdout.endsWith(result.stdout));
  assert.ok(result.outputRetention.dropped > 0);
  assert.equal(result.outputRetention.total, Buffer.byteLength(seen.stdout + seen.stderr));
});

test('admission stops at the last complete character on a burst, while finite jobs keep a cumulative limit', async () => {
  for (const outputWindow of [policy, undefined]) {
    const stops = [];
    let seen = '';
    const result = await run("console.log('abc🌙')", { outputWindow, maxOutputBytes: 6,
      onStop: reason => stops.push(reason), onOutput: part => { seen += part.text; } });
    assert.equal(result.status, 'output-limit');
    assert.deepEqual(stops, ['output-limit']);
    assert.equal(result.stdout, 'abc');
    assert.equal(seen, 'abc');
    if (outputWindow) assert.equal(result.outputRetention.total, 3);
    else assert.equal(result.outputRetention, undefined);
  }
});

test('cancellation, timeout and observer failure retire effects once and drain the child', async () => {
  const source = "console.log('ready'); setInterval(() => {}, 1000)";
  for (const reason of ['cancelled', 'timeout', 'observer-failed']) {
    const stops = [], control = new AbortController();
    const result = await run(source, { signal: control.signal, timeoutMs: reason === 'timeout' ? 200 : 5000,
      onStop: status => { stops.push(status); control.abort(); },
      onOutput: () => {
        if (reason === 'cancelled') control.abort();
        if (reason === 'observer-failed') throw Error('observer failure');
      } });
    assert.equal(result.status, reason);
    assert.deepEqual(stops, [reason]);
    assert.equal(result.outputRetention.retained, Buffer.byteLength(result.stdout + result.stderr));
  }
});

test('a late successful exit after cancellation drains output without regaining success',
  { skip: process.platform === 'win32' }, async () => {
    const control = new AbortController(), events = [];
    const result = await run(`
      process.on('SIGTERM', () => {
        process.stderr.write('closing', () => process.exit(0));
      });
      console.log('ready');
      setInterval(() => {}, 1000);
    `, { signal: control.signal,
      onStop: reason => events.push(reason),
      onOutput: ({ stream }) => {
        events.push(stream);
        if (stream === 'stdout') control.abort();
      } });
    assert.deepEqual(events, ['stdout', 'cancelled', 'stderr']);
    assert.equal(result.status, 'cancelled');
    assert.equal(result.exitCode, 0);
    assert.equal(result.stderr, 'closing');
  });

test('only interactive Godot project windows roll, and early ANSI errors stay linked after a successful exit',
  { skip: process.platform !== 'linux' }, async t => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-output-'));
    t.after(() => fs.rm(directory, { recursive: true, force: true }));
    const executable = path.join(directory, 'fixture');
    await fs.writeFile(executable, `#!${process.execPath}
      console.log('discard this line');
      console.log('\\x1b[31mSCRIPT ERROR: earlier\\x1b[0m');
      console.log('first\\nsecond\\n${sceneLine.trim()}');
      let i = 0;
      const timer = setInterval(() => {
        console.log('X'.repeat(32767));
        if (++i === 34) {
          clearInterval(timer);
          console.log('end mark');
        }
      }, 25);
    `, { mode: 0o700 });
    const execute = options => adapter.executePhase({ phase: 'run', tool: { executable }, directory,
      targetKind: 'project', mode: 'windowPreview', smoke: false, ...options });
    let observed = 0;
    const result = await execute({ onOutput: ({ text }) => { observed += Buffer.byteLength(text); } });
    assert.equal(result.status, 'succeeded');
    assert.equal(result.outputRetention.total, observed);
    assert.ok(observed > 1048576);
    assert.ok(result.outputRetention.retained <= 1048576);
    assert.equal(result.stdout.includes('discard this line'), false);
    assert.ok(result.stdout.endsWith('end mark\n'));
    const diagnostics = adapter.diagnostics(result, plan);
    assert.deepEqual(diagnostics.map(d => [d.objectId, d.message]), [['abc', 'SCRIPT ERROR: earlier']]);
    for (const options of [{ targetKind: 'scene2d' }, { smoke: true }, { phase: 'import' },
      { mode: 'headlessLogic' }, { mode: 'windowCapture', smoke: true, capturePath: path.join(directory, 'preview.png') }]) {
      const finite = await execute(options);
      assert.equal(finite.status, 'output-limit', JSON.stringify(options));
      assert.equal(finite.outputRetention, undefined);
      assert.equal(Buffer.byteLength(finite.stdout), 1048576);
    }
  });
