// Run under xvfb-run -a with the real Godot, native core and Lese worker configured.
// A temporary copy of the Blank tutorial prints a paced diagnostic on its title
// screen. The editor reviews, builds and runs the project using the normal UI.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { projectBuildCacheRoot } from '../adapters/node-project-build.mjs';
import { readRegistry } from '../lib/workspace.mjs';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';

assert.ok(process.env.DISPLAY && process.env.VIENTO_GODOT_BIN, 'Use xvfb-run -a and set VIENTO_GODOT_BIN.');
const marker = 'VIENTO-WINDOW-OUTPUT-END-🌙';
const lines = 152, intervalMs = 64, lineBytes = 8192;
const probe = `
var _lines := 0
var _next_log := 0

func _process(_delta: float) -> void:
	var now := Time.get_ticks_msec()
	if now < _next_log:
		return
	_next_log = now + ${intervalMs}
	if _lines < ${lines}:
		print("x".repeat(${lineBytes - 1}))
		_lines += 1
	else:
		set_process(false)
		print("${marker}")
		get_tree().root.propagate_notification(NOTIFICATION_WM_CLOSE_REQUEST)
`;
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-window-output-'));
const author = path.join(temporary, 'workspace');
const cleanup = [], fixture = { after: fn => cleanup.push(fn) };
const report = { errors: [], posts: [], screenshots: [] };
const evidence = { status: 'failed', driver: hash(await fs.readFile(new URL(import.meta.url))),
  lineBytes, lines, intervalMs, bytes: lines * lineBytes, marker };

try {
  await fs.cp(new URL('../../docs/test-results/full-blank-topdown/author-final/', import.meta.url), author, { recursive: true });
  // The menu port only exists for the stock script. Keep its parameter
  // declarations for the bindings and replace its behavior in this copy.
  const script = path.join(author, 'documents/scripts/menu.txt');
  const declarations = (await fs.readFile(script, 'utf8')).split('func _ready()')[0];
  assert.ok(declarations.includes('@export var display_mode'));
  await fs.writeFile(script, declarations + probe);
  const assembly = (await readRegistry(author)).documents.find(d => d.sourcePath === 'documents/projects/game.json');
  const editor = await openBuildEditor({ fixture, temporary, author, output: temporary, report, generate: true });
  const { click, ready, review, select, state, evaluate, lese } = editor;
  async function terminal(kind) {
    for (const until = Date.now() + 120000; Date.now() < until; await delay(300)) {
      const { job } = await state();
      if (job?.kind === kind && !['running', 'queued'].includes(job.status)) return job;
    }
    throw Error('Timeout waiting for ' + kind);
  }
  await click('#worldBrowserBtn');
  const command = await select(assembly.id, assembly.sourcePath, 'project');
  await click(review);
  const planned = await terminal('plan');
  assert.equal(planned.status, 'succeeded', JSON.stringify(planned.diagnostics));
  assert.deepEqual(planned.selection, command.selection);
  await click('#projectBuildReviewContinue');
  await click('#projectBuildGenerate');
  const build = await terminal('build');
  assert.equal(build.status, 'succeeded', JSON.stringify(build.diagnostics));
  await ready('#projectBuildWindow');
  Object.assign(evidence, { browser: report.browser, worker: report.workerSha256,
    godot: hash(await fs.readFile(process.env.VIENTO_GODOT_BIN)), snapshotId: planned.plan.snapshotId });
  const start = Date.now();
  await click('#projectBuildWindow');
  const job = await terminal('run');
  Object.assign(evidence, { elapsedMs: Date.now() - start, result: job.status, retention: job.retention,
    diagnostics: job.diagnostics.map(d => d.code) });
  assert.equal(job.status, 'succeeded', JSON.stringify(job.diagnostics));

  const cache = projectBuildCacheRoot({ XDG_CACHE_HOME: path.join(temporary, 'cache') });
  const sessions = path.join(cache, 'editor', buildHash(author).slice(0, 24), 'org.viento.godot4', build.id, 'sessions');
  const ids = await fs.readdir(sessions);
  assert.equal(ids.length, 1);
  const receipt = JSON.parse(await fs.readFile(path.join(sessions, ids[0], 'session.json'), 'utf8'));
  assert.equal(receipt.sessionId, ids[0]);
  assert.equal(receipt.buildId, job.buildId);
  assert.equal(receipt.mode, 'window-preview');
  assert.equal(receipt.smoke, false);
  assert.equal(receipt.status, 'succeeded');
  assert.deepEqual(receipt.diagnostics, []);
  const run = receipt.phases.find(item => item.phase === 'run');
  const kept = run.outputRetention;
  evidence.outputRetention = kept;
  assert.equal(kept.unit, 'utf8-bytes');
  assert.equal(kept.limit, 1048576);
  assert.equal(kept.bytesPerSecond, 262144);
  assert.ok(kept.total >= evidence.bytes && kept.dropped > 0);
  assert.equal(kept.retained, Buffer.byteLength(run.stdout) + Buffer.byteLength(run.stderr));
  assert.ok(kept.retained <= kept.limit);
  assert.equal(kept.retained + kept.dropped, kept.total);
  assert.equal(run.stdout.split(marker).length, 2);
  evidence.sessionMarkerRetained = true;

  const task = source => lese({ scope: 'host-task', expectedJobId: job.id, arguments: { id: job.id },
    source: 'fn main(id: string) = studio.task.' + source });
  const summary = await task('summary(job_id: id)');
  assert.equal(summary.status, job.status);
  assert.deepEqual(summary.retention, job.retention);
  const { logs } = summary.retention;
  assert.ok(logs.total >= evidence.bytes && logs.dropped > 0);
  assert.equal(logs.retained, logs.limit);
  const first = (await task('logs(job_id: id, offset: 0)')).logs;
  assert.equal(first.gap, logs.dropped);
  await evaluate("document.querySelector('#projectBuildRaw').open = true");
  const raw = () => evaluate("document.querySelector('#projectBuildLogs').textContent");
  await wait(async () => (await raw()).includes(marker), 'final log marker');
  const text = (await raw()).slice(-logs.retained);
  assert.ok(text.includes(marker));
  assert.equal(text.indexOf(marker), text.lastIndexOf(marker));
  const offset = logs.dropped + text.indexOf(marker);
  const last = (await task('logs(job_id: id, offset: ' + offset + ')')).logs;
  assert.ok(last.text.startsWith(marker));
  assert.equal(last.text, text.slice(last.from - logs.dropped, last.next - logs.dropped));
  const counters = await evaluate("document.querySelector('#projectBuildLogRetention').textContent");
  assert.deepEqual(counters.replace('UTF-16', '').match(/[0-9]+/g).map(Number),
    [logs.retained, logs.total, logs.limit, logs.dropped]);
  assert.deepEqual(await editor.authors(), report.before);
  assert.deepEqual(report.errors, []);
  Object.assign(evidence, { status: 'passed', gui: counters, leseGap: first.gap, leseMarkerOffset: offset,
    sourcePreserved: true });
} finally {
  for (const dispose of cleanup.reverse()) await dispose();
  await fs.rm(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  console.log(JSON.stringify(evidence, null, 2));
}
