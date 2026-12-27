// Opt-in Linux test. A disposable copy of the tutorial supplies the probes.
// All runs below use one editor-built, checksum-verified frozen assembly.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as delay } from 'node:timers/promises';
import { buildHash } from '../adapters/node-build-snapshot.mjs';
import { projectBuildCacheRoot } from '../adapters/node-project-build.mjs';
import { readRegistry } from '../lib/workspace.mjs';
import { transactionHash as hash } from '../lib/world-transaction-state.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';
import { openBuildEditor, wait } from './helpers/world-build-browser.mjs';

assert.ok(process.env.DISPLAY && process.env.VIENTO_GODOT_BIN && process.env.VIENTO_LESELANG_WORKER);
const probe = `
var project
var ticks := 0
var delivered := 0
var scenario := OS.get_environment("VIENTO_PLAYTEST_PROBE")

func _ready() -> void:
	project = get_meta("viento_project")
	project.subscribe_event("playtest.sample", _receive)

func _process(_delta: float) -> void:
	set_process(false)
	if scenario == "runaway":
		# Seed after startup. A deferred first delivery from _ready can land
		# after Godot has already advanced its first physics tick.
		print("SEED_TICK:", Engine.get_physics_frames())
		project.publish_event("playtest.sample", 1)

func _receive(value) -> bool:
	delivered += 1
	if scenario == "runaway":
		var accepted: bool = project.publish_event("playtest.sample", value + 1)
		if not accepted:
			print("REJECTED_TICK:", Engine.get_physics_frames())
		return accepted
	return delivered == value

func _physics_process(_delta: float) -> void:
	if scenario == "stall":
		set_physics_process(false)
		OS.delay_msec(26000)
		return
	if scenario != "steady":
		return
	ticks += 1
	for i in range(14):
		if not project.write_state("playtest.frame", ticks * 14 + i):
			return
	for i in range(4):
		var token: int = project.subscribe_event("playtest.temporary", _receive)
		if not project.unsubscribe_event(token):
			push_error("Cannot release a playtest subscription.")
			return
	project.publish_event("playtest.sample", ticks)
	if ticks == 300:
		set_physics_process(false)
		call_deferred("_stop")

func _stop() -> void:
	print("STRESS_COMPLETE:", ticks, ":", delivered)
	get_tree().root.propagate_notification(NOTIFICATION_WM_CLOSE_REQUEST)
`;
const work = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-playtest-probes-'));
const author = path.join(work, 'workspace');
const report = { errors: [], posts: [], screenshots: [] };
const cleanup = [], fixture = { after: fn => cleanup.push(fn) };
const evidence = { driver: hash(await fs.readFile(new URL(import.meta.url))), probe: hash(probe), runs: {} };
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));

try {
  await fs.cp(new URL('../../docs/test-results/full-blank-topdown/author-final/', import.meta.url), author, { recursive: true });
  const file = path.join(author, 'documents/scripts/menu.txt');
  const header = (await fs.readFile(file, 'utf8')).split('func _ready()')[0];
  assert.ok(header.includes('@export var display_mode'));
  await fs.writeFile(file, header + probe);
  const assembly = (await readRegistry(author)).documents.find(row => row.sourcePath === 'documents/projects/game.json');
  process.env.VIENTO_PLAYTEST_PROBE = 'hold';
  const { click, select, review, state, ready, evaluate, lese, authors } =
    await openBuildEditor({ fixture, temporary: work, author, output: work, report, generate: true });
  const terminal = async (kind, status) => {
    for (const until = Date.now() + 120000; Date.now() < until; await delay(250)) {
      const { job } = await state();
      if (job?.kind !== kind || ['running', 'queued'].includes(job.status)) continue;
      assert.equal(job.status, status, JSON.stringify(job.diagnostics));
      return job;
    }
    throw Error('Timed out waiting for ' + kind);
  };
  await click('#worldBrowserBtn');
  await select(assembly.id, assembly.sourcePath, 'project');
  await click(review);
  const plan = await terminal('plan', 'succeeded');
  await click('#projectBuildReviewContinue');
  await click('#projectBuildGenerate');
  const build = await terminal('build', 'succeeded');
  await ready('#projectBuildPlaytest');
  const cache = projectBuildCacheRoot({ XDG_CACHE_HOME: path.join(work, 'cache') });
  const directory = path.join(cache, 'editor', buildHash(author).slice(0, 24), 'org.viento.godot4', build.id);
  const frozen = await fingerprint(path.join(directory, 'project'));
  evidence.snapshotId = plan.plan.snapshotId;
  await click('#projectBuildPlaytest');
  await wait(async () => (await state()).job?.playtest?.latest?.kind === 'sample', 'live playtest');
  const active = (await state()).job;
  await ready('#projectBuildPlaytestPanel');
  assert.ok(await evaluate("document.querySelector('#projectBuildPlaytest').disabled"));
  await click('#projectBuildCancel');
  const cancelled = await terminal('run', 'cancelled');
  assert.equal(cancelled.id, active.id);
  assert.equal(cancelled.playtest.phase, 'incomplete');
  assert.equal(cancelled.playtest.sessionId, active.playtest.sessionId);
  const receipt = await read(path.join(directory, 'sessions', cancelled.playtest.sessionId, 'session.json'));
  assert.equal(receipt.status, 'cancelled');
  assert.equal(receipt.lifecycle.completed, false);
  const cancellation = await lese({ scope: 'host-task', expectedJobId: cancelled.id, arguments: { job: cancelled.id },
    source: 'fn main(job: string) = studio.task.playtest(job_id: job)' });
  assert.equal(cancellation.status, 'cancelled');
  assert.equal(cancellation.phase, 'incomplete');
  assert.equal(cancellation.sessionId, active.playtest.sessionId);
  assert.equal(report.posts.filter(row => row.payload.action === 'cancel').length, 1);
  evidence.runs.cancel = { status: cancelled.status, phase: cancellation.phase, sessionId: cancellation.sessionId };
  console.log('Editor cancelled', cancellation.phase);

  async function cli(scenario, expected, playtest = true) {
    const args = ['scripts/project-build.mjs', '--command', 'run', '--build', directory, '--godot', process.env.VIENTO_GODOT_BIN,
      '--timeout-ms', '34000', ...(playtest ? ['--playtest'] : ['--window', '--interactive'])];
    let response;
    try {
      response = await promisify(execFile)(process.execPath, args, { timeout: 75000, maxBuffer: 8 * 1024 * 1024,
        env: { ...process.env, VIENTO_PLAYTEST_PROBE: scenario } });
    } catch (error) {
      if (error.code !== 1 || !error.stdout) throw error;
      response = error;
    }
    const outcome = JSON.parse(response.stdout);
    const record = outcome.record;
    assert.ok(record, JSON.stringify(outcome.diagnostics ?? outcome.error));
    const codes = record.diagnostics.map(row => row.code);
    const frame = record.playtest?.latest;
    const label = playtest ? scenario : 'finite';
    console.log(label, outcome.status, codes, frame?.totals.eventPublishes, frame?.counts.stateRevision);
    assert.equal(outcome.status, expected, JSON.stringify(record.diagnostics).slice(0, 900));
    assert.equal(outcome.ok, expected === 'succeeded');
    assert.equal(record.snapshotId, plan.plan.snapshotId);
    assert.equal(record.mode, playtest ? 'playtest' : 'window-preview');
    assert.equal(record.progress, undefined);
    assert.deepEqual(await read(path.join(outcome.sessionDirectory, 'session.json')), record);
    assert.ok(!(await fs.readdir(outcome.sessionDirectory)).includes('project'));
    if (playtest) {
      assert.equal(record.playtest.phase, outcome.ok ? 'finished' : 'incomplete');
      assert.equal(record.lifecycle.completed, outcome.ok);
      assert.deepEqual(record.events, []);
      assert.equal(record.runtime, null);
    } else {
      assert.equal(record.playtest, undefined);
      assert.equal(record.playtestOverlay, undefined);
    }
    evidence.runs[label] = { status: outcome.status, codes, durationMs: record.phases.at(-1).durationMs,
      sessionId: record.sessionId, phase: record.playtest?.phase, rejected: frame?.rejected,
      events: frame?.totals.eventPublishes, states: frame?.counts.stateRevision, handled: frame?.counts.handled,
      registrations: frame?.totals.eventRegistrations };
    return record;
  }
  const steady = await cli('steady', 'succeeded');
  assert.match(steady.phases.at(-1).stdout, /STRESS_COMPLETE:300:300/);
  assert.equal(steady.playtest.latest.counts.stateRevision, 4200);
  assert.equal(steady.playtest.latest.totals.eventRegistrations, 1201);
  assert.equal(steady.playtest.latest.counts.handled, 300);
  const runaway = await cli('runaway', 'failed');
  assert.equal(runaway.playtest.latest.rejected, 'eventPublishes');
  const log = runaway.phases.at(-1).stdout;
  const seed = /SEED_TICK:(\d+)/.exec(log)?.[1];
  assert.ok(seed);
  assert.equal(/REJECTED_TICK:(\d+)/.exec(log)?.[1], seed);
  evidence.runs.runaway.samePhysicsTick = true;
  assert.equal(runaway.playtest.latest.totals.eventPublishes, 128);
  assert.ok(runaway.diagnostics.some(row => row.code === 'runtime_behavior_event_limit' && row.sourcePath === 'documents/scripts/menu.txt'));
  const finite = await cli('steady', 'failed', false);
  assert.ok(finite.diagnostics.some(row => row.code.includes('state_limit')));
  const stalled = await cli('stall', 'timeout');
  assert.ok(stalled.diagnostics.some(row => row.code === 'runtime_playtest_stalled'));
  assert.deepEqual(await authors(), report.before);
  assert.deepEqual(await fingerprint(path.join(directory, 'project')), frozen);
  assert.deepEqual(report.errors, []);
  const sessions = await fs.readdir(path.join(directory, 'sessions'));
  assert.equal(sessions.length, 5);
  assert.equal(new Set(Object.values(evidence.runs).map(row => row.sessionId)).size, 5);
  console.log(JSON.stringify(evidence));
} finally {
  for (const fn of cleanup.reverse()) await fn();
  await fs.rm(work, { recursive: true, force: true });
}
