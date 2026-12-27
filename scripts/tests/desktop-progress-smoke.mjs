// Opt-in WebKit and GTK acceptance. A real slot created outside the editor
// supplies the transfer. Only fresh test copies are opened in Studio.
import '../adapters/node-studio-core.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { buildHash as digest } from '../adapters/node-build-snapshot.mjs';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { createGameProgressTransfer, parseGameProgressTransfer, progressTransferFileName } from '../../engine/game-progress-transfer.mjs';
import { withDesktopGame } from './helpers/desktop-game.mjs';
import { desktopProgressFixture } from './helpers/desktop-progress-fixture.mjs';

const profileSource = process.env.VIENTO_TEST_PROFILE_SOURCE ?? 'file';
assert.ok(['file', 'inline'].includes(profileSource));
const worker = process.env.VIENTO_LESELANG_WORKER;
assert.ok(worker && path.isAbsolute(worker));
const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const hash = async file => 'sha256:' + digest(await fs.readFile(file));
const write = (file, value) => fs.writeFile(file, value, { flag: 'wx', mode: 0o600 });

await withDesktopGame(process.env.VIENTO_PLAYER_GAME, fixture, verify);

async function fixture({ at, name, result }) {
  const { archive, profile, entries } = await desktopProgressFixture({ at, name, result });
  const store = createGameProgressStore({ dataRoot: at('origin'), profile });
  const proposal = await store.reviewSave({ expectedRevision: null, entries });
  const saved = await store.applySave({ proposal });
  assert.equal(saved.outcome, 'saved');
  const sender = await createGameProgressTransfer({ profile, snapshot: saved.snapshot }, { digest });
  result.input = sender.summary;
  await write(at('transfer.viento-progress.json'), sender.text);
  return { archive, object: profile.assemblyId, mode: 'progress', env: { VIENTO_TEST_PROFILE_SOURCE: profileSource } };
}

async function verify({ at, file, result }) {
  const profile = await read(at('profile.json'));
  if (profileSource === 'inline') assert.deepEqual(result.desktop.draft, { selected: profile, duplicateBlocked: true });
  else assert.equal(result.desktop.draft, undefined);
  const dataRoot = at('data/io.viento.studio/preview-data');
  const store = createGameProgressStore({ profile, dataRoot });
  const snapshot = await store.read();
  assert.equal(snapshot.generation, 1);
  const exported = await parseGameProgressTransfer(await fs.readFile(file, 'utf8'), { digest });
  assert.deepEqual(await createGameProgressTransfer({ profile, snapshot }, { digest }), exported);
  assert.equal(progressTransferFileName(exported.summary), path.basename(file));
  assert.equal(exported.summary.transferRevision, 'sha256:' + result.desktop.delivery.sha256);
  assert.equal(exported.summary.bytes, result.desktop.delivery.bytes);
  const program = at('review.lese');
  await write(program, 'fn main() = studio.progress.transfer.export_plan()\n');
  result.worker = await hash(worker);
  const reply = JSON.parse(execFileSync(process.execPath, ['scripts/leselang.mjs', '--scope', 'game-progress',
    '--progress-profile', at('profile.json'), '--data-root', dataRoot, '--source', program,
    '--expected-revision', snapshot.revision], { timeout: 30000, encoding: 'utf8',
    env: { ...process.env, HOME: at('home'), XDG_CONFIG_HOME: at('config'),
      XDG_CACHE_HOME: at('cache'), XDG_DATA_HOME: at('data'), TMPDIR: at('tmp') } }));
  assert.equal(reply.status, 'verified');
  assert.equal(reply.report.effects, 1);
  assert.deepEqual(reply.proposals, []);
  result.plan = JSON.parse(reply.report.result.value);
  assert.deepEqual(result.plan, exported.summary);
  assert.deepEqual(await store.read(), snapshot);
  assert.equal(await hash(file), result.plan.transferRevision);
  assert.equal(await hash(worker), result.worker);
}
