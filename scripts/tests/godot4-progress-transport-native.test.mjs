import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createGameProgressStore } from '../adapters/node-game-progress.mjs';
import { startGameProgressRuntimeService } from '../lib/game-progress-runtime-service.mjs';
import { runBuildProcess } from '../lib/build-process.mjs';

const executable = process.env.VIENTO_GODOT_BIN;
const values = { empty: '', enabled: true, flag: false, near: 1.0000000000000002, text: '旅人 🌿😀', tiny: 5e-324 };
const profile = { format: 'viento-game-progress-profile', schemaVersion: 1, gameId: '00000000-0000-4000-8000-000000000001',
  assemblyId: '00000000-0000-4000-8000-000000000002', slotId: 'main', contentVersion: 1, keys: Object.keys(values) };
const saved = { requestId: 1, status: 'saved', revision: 'sha256:' + 'a'.repeat(64) };
const replies = [
  { protocol: 1, ok: false, receipt: saved },
  { protocol: 1, ok: true, receipt: { requestId: 1, status: 'rejected', errorCode: 'game_progress_conflict' } },
  { protocol: 1, ok: true, receipt: { ...saved, revision: 'sha256:' + 'x'.repeat(64) } },
  { protocol: 1, ok: true, receipt: { ...saved, requestId: 2 } },
  { protocol: 1, ok: false, receipt: { requestId: 1, status: 'unknown', errorCode: 'game_progress_apply_unknown' } },
];

// Only the reply fixture overrides I/O. The load uses the original transport over HTTP.
const injected = `extends "res://progress-transport.gd"
var reply: Dictionary
var calls := 0
func exchange(_body: Dictionary) -> Dictionary:
\tcalls += 1
\tawait get_tree().process_frame
\treturn reply
`;
const probe = `extends SceneTree
func _initialize() -> void:
\tobserve.call_deferred()

func observe() -> void:
\tvar client = preload("res://progress-transport.gd").new()
\troot.add_child(client)
\tawait client.initialize()
\tvar values := {}
\tfor entry in client.snapshot.get("entries", []):
\t\tvar key = entry["key"]
\t\tvar value = client.read_value(key)
\t\tif typeof(value) == TYPE_FLOAT:
\t\t\tvar bits := PackedByteArray()
\t\t\tbits.resize(8)
\t\t\tbits.encode_double(0, value)
\t\t\tvalue = bits.hex_encode()
\t\tvalues[key] = value
\tprint("LOAD:" + JSON.stringify([client.storage_status, client.revision, values]))
\tvar expected := ${JSON.stringify(profile.keys)}
\tvar shuffled := expected.duplicate()
\tshuffled.reverse()
\tvar repeated := expected.duplicate()
\trepeated[0] = repeated[1]
\tprint("MATCH:" + JSON.stringify([client.matches_profile(1, expected), client.matches_profile(1, shuffled),
\t\tclient.matches_profile(2, expected), client.matches_profile(1, repeated), client.matches_profile(1, expected.slice(1)),
\t\tclient.matches_profile(1, expected + ["extra"]), client.matches_profile(1, [null, "enabled", "flag", "near", "text", "tiny"])]))
\tvar missing := {"status": "missing", "entries": [], "identity": client.snapshot["identity"]}
\tvar probes := [{}, {"keys": []}, {"keys": "a"}, {"keys": ["a", "a"]}, {"keys": ["b", "a"]}, {"keys": [1]},
\t\t{"keys": ["constructor"]}, {"keys": ["invalid key"]}, {"keys": ["a", "b"]}]
\tfor fields in probes:
\t\tvar stub = preload("res://injected.gd").new()
\t\troot.add_child(stub)
\t\tstub.reply = {"protocol": 1, "ok": true, "snapshot": missing}
\t\tstub.reply.merge(fields)
\t\tawait stub.initialize()
\t\tvar keys = fields.get("keys")
\t\tvar requested: Array = keys if typeof(keys) == TYPE_ARRAY else ["a"]
\t\tprint("PROFILE:" + JSON.stringify([stub.storage_status, stub.matches_profile(1, requested), stub.matches_profile(1, ["b", "a"])]))
\t\tstub.queue_free()
\tfor reply in ${JSON.stringify(replies)}:
\t\tvar stub = preload("res://injected.gd").new()
\t\troot.add_child(stub)
\t\tstub.storage_status = "ready"
\t\tstub.revision = client.revision
\t\tstub.reply = reply
\t\tvar id = stub.save_checkpoint({}, 7)
\t\tvar initial = stub.get_receipt(id, 7)
\t\twhile stub.pending:
\t\t\tawait process_frame
\t\tvar next = stub.save_checkpoint({}, 7)
\t\tprint("SAVE:" + JSON.stringify([initial, stub.get_receipt(id, 7), stub.get_receipt(id, 8), stub.poisoned, stub.revision, next, stub.calls]))
\t\tstub.queue_free()
\tquit()
`;

test('Godot loads pinned binary64 and text exactly and stops after uncertain save receipts',
  { skip: !executable && 'Set VIENTO_GODOT_BIN for native progress checks', timeout: 30000 }, async t => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-progress-transport-'));
    t.after(() => fs.rm(root, { recursive: true, force: true }));
    const directory = path.join(root, 'project'), options = { profile, dataRoot: path.join(root, 'player') };
    await fs.mkdir(directory);
    await fs.copyFile(new URL('../backends/godot4/progress-transport.gd', import.meta.url), path.join(directory, 'progress-transport.gd'));
    await fs.writeFile(path.join(directory, 'project.godot'), 'config_version=5\n');
    await fs.writeFile(path.join(directory, 'progress-runtime.json'), JSON.stringify({ gameId: profile.gameId, assemblyId: profile.assemblyId }));
    await fs.writeFile(path.join(directory, 'injected.gd'), injected);
    await fs.writeFile(path.join(directory, 'probe.gd'), probe);
    const store = createGameProgressStore(options);
    const entries = Object.entries(values).map(([key, value]) => ({ key, value }));
    const first = await store.applySave({ proposal: await store.reviewSave({ expectedRevision: null, entries }) });
    const revision = first.snapshot.revision;
    const service = await startGameProgressRuntimeService(options);
    try {
      // A competing writer lands after startup but before Godot connects.
      const later = await store.applySave({ proposal: await store.reviewSave({ expectedRevision: revision, entries: [] }) });
      assert.notEqual(later.snapshot.revision, revision);
      const result = await runBuildProcess(executable, ['--headless', '--path', directory, '--script', 'res://probe.gd'], {
        cwd: directory, env: { ...process.env, ...service.environment, GODOT_SILENCE_ROOT_WARNING: '1' }, timeoutMs: 15000, signal: t.signal,
      });
      assert.equal(result.status, 'succeeded', result.stdout + result.stderr);
      assert.doesNotMatch(result.stdout + result.stderr, /ERROR:/);
      const rows = prefix => result.stdout.split('\n').filter(line => line.startsWith(prefix)).map(line => JSON.parse(line.slice(prefix.length)));
      const bits = number => { const bytes = Buffer.alloc(8); bytes.writeDoubleLE(number); return bytes.toString('hex'); };
      assert.deepEqual(rows('LOAD:'), [['ready', revision, { ...values, tiny: bits(values.tiny), near: bits(values.near) }]]);
      assert.deepEqual(rows('MATCH:'), [[true, true, false, false, false, false, false]]);
      assert.deepEqual(rows('PROFILE:'), [...Array(8).fill(['missing', false, false]), ['missing', true, true]]);
      assert.deepEqual(rows('SAVE:'), replies.map(({ receipt }) => [
        { requestId: 1, status: 'pending' },
        { requestId: 1, status: 'unknown', errorCode: receipt.status === 'unknown' ? receipt.errorCode : 'game_progress_runtime_response_unknown' },
        {}, true, revision, 0, 1,
      ]));
      assert.deepEqual(service.receipts(), []);
      assert.equal((await store.read()).revision, later.snapshot.revision);
    } finally { await service.close(); }
  });
