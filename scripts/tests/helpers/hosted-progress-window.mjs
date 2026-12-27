// The public interactive CLI owns runtime and grants. The driver opens
// one private X display and never sends input to a user's desktop.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';

export const progressDriver = 'scripts/tests/helpers/topdown-progress-input.py';

export async function runHostedWindow({ root, env, build, tool, grant, dataRoot, actions, beforeInput }) {
  const args = ['scripts/project-build.mjs', '--command', 'run', '--build', build, '--tool', tool,
    '--window', '--interactive', '--timeout-ms', '45000'];
  if (grant) args.push('--progress-profile', grant, '--progress-data-root', dataRoot);
  const child = spawn('python3', ['-B', progressDriver, process.execPath, ...args], { cwd: root, env, stdio: ['pipe', 'pipe', 'pipe'] });
  const closed = once(child, 'close');
  const lines = createInterface({ input: child.stdout });
  let errors = '', finished, ready = false, done = 0;
  child.stderr.on('data', bytes => { errors += bytes.toString(); });
  const input = [{ wait: 500 }, ...actions, { key: 'Escape', ms: 110 }, { finish: true }];
  try {
    for await (const line of lines) {
      const event = JSON.parse(line);
      if (event.ready) {
        ready = true;
        child.stdin.write(JSON.stringify(input[0]) + '\n');
      } else if (event.done) {
        if (++done === 1 && beforeInput) await beforeInput();
        child.stdin.write(JSON.stringify(input[done]) + '\n');
      } else if ('exit' in event) finished = event;
    }
    const [code] = await closed;
    assert.equal(code, 0, errors.slice(-1600));
    assert.equal(finished?.exit, 0, (finished?.stderr || finished?.stdout || errors).slice(-1600));
    assert.ok(ready && done === input.length - 1);
    const { record, ok } = JSON.parse(finished.stdout);
    assert.ok(ok && record.status === 'succeeded', JSON.stringify(record.diagnostics).slice(0, 1200));
    assert.deepEqual(record.diagnostics, []);
    for (const p of record.phases) assert.doesNotMatch(p.stderr, /SCRIPT ERROR|^ERROR:/m);
    assert.equal(record.events.find(e => e.event === 'ready').stateRevision, 0);
    assert.equal(record.events.at(-1).event, 'finished');
    return { record, input };
  } finally {
    child.stdin.end();
    if (child.exitCode === null && !child.signalCode) child.kill('SIGTERM');
    await closed;
  }
}
