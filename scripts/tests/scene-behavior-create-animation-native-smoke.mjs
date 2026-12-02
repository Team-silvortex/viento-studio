// Read-only observation of the seven-document first-behavior animation slice.
// The observer neither publishes events nor invokes an animation gameplay port.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import '../adapters/node-studio-core.mjs';
import { buildProject } from '../adapters/node-project-build.mjs';
import { GODOT4_EXECUTION_ADAPTER as adapter } from '../backends/godot4-adapter.mjs';
import { runBuildProcess } from '../lib/build-process.mjs';
import { readRegistry } from '../lib/workspace.mjs';
import { listScriptStarters } from '../../engine/script-authoring.mjs';

const [authorArgument, outputArgument] = process.argv.slice(2);
const executable = process.env.VIENTO_GODOT_BIN;
assert.ok(authorArgument && outputArgument && executable && path.isAbsolute(executable), 'Supply author root, new output folder and absolute VIENTO_GODOT_BIN.');
const author = path.resolve(authorArgument), output = path.resolve(outputArgument);
assert.ok(output.startsWith('/tmp/') && output !== author && !output.startsWith(author + path.sep), 'Use an independent disposable output directory beneath /tmp.');
await fs.mkdir(output, { recursive: true }); assert.deepEqual(await fs.readdir(output), [], 'Previous evidence is immutable; choose an empty output.');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const writeJSON = (name, value) => fs.writeFile(path.join(output, name), JSON.stringify(value, null, 2) + '\n');
async function tree(root) {
  const result = {};
  for (const row of await fs.readdir(root, { recursive: true, withFileTypes: true })) {
    assert.equal(row.isSymbolicLink(), false, 'Consume a portable author tree without symlinks.');
    if (!row.isFile()) continue;
    const file = path.join(row.parentPath || row.path, row.name); result[path.relative(root, file)] = sha(await fs.readFile(file));
  }
  return Object.fromEntries(Object.entries(result).sort(([a], [b]) => a.localeCompare(b)));
}
const before = await tree(author), registry = await readRegistry(author);
assert.equal(registry.documents.length, 7, 'Consume the seven saved author documents, including both unchanged official scripts.');
assert.equal(registry.assets.length, 0, 'The native animation slice has no resource dependency.');
const documents = [];
for (const record of registry.documents) {
  const content = await fs.readFile(path.join(author, record.sourcePath), 'utf8');
  documents.push({ record, content, value: record.sourcePath.endsWith('.json') ? JSON.parse(content.replace(/^\uFEFF/, '')) : null });
}
const only = format => { const rows = documents.filter(row => row.value?.format === format); assert.equal(rows.length, 1, format); return rows[0]; };
const assembly = only('viento-project-assembly'), scene = only('viento-scene2d'), animation = only('viento-scene-animation'), behavior = only('viento-scene-behaviors');
assert.deepEqual(assembly.value.sceneIds, [scene.record.id]); assert.equal(assembly.value.entrySceneId, scene.record.id);
assert.equal(scene.value.actors.length, 1); const instanceId = scene.value.actors[0].instanceId;
assert.equal(animation.value.sceneObjectId, scene.record.id); assert.equal(animation.value.schemaVersion, 3); assert.equal(animation.value.durationSeconds, 2);
assert.equal(animation.value.tracks.length, 1); assert.equal(animation.value.clips.length, 2);
const track = animation.value.tracks[0], [unselectedClip, selectedClip] = animation.value.clips;
assert.deepEqual([track.instanceId, track.property, track.interpolation], [instanceId, 'offset2d', 'linear']);
assert.deepEqual(track.keyframes, [{ atSeconds: 0, value: [0, 0] }, { atSeconds: 2, value: [100, 0] }]);
assert.equal(unselectedClip.name, selectedClip.name, 'The picker distinguishes identically named clips by identity.');
assert.deepEqual([unselectedClip.startSeconds, unselectedClip.endSeconds], [0, .5]);
assert.deepEqual([selectedClip.startSeconds, selectedClip.endSeconds, selectedClip.loop], [1, 2, false]);
assert.notEqual(selectedClip.id, unselectedClip.id);
const sources = {}, starters = listScriptStarters();
for (const id of ['godot-project-animation-event', 'godot-project-events']) {
  const starter = starters.find(row => row.id === id); assert.ok(starter);
  const rows = documents.filter(row => row.content === starter.content); assert.equal(rows.length, 1, 'Keep the exact official author script: ' + id); sources[id] = rows[0];
}
assert.equal(behavior.value.sceneObjectId, scene.record.id); assert.equal(behavior.value.bindings.length, 2);
const bindingFor = id => { const rows = behavior.value.bindings.filter(row => row.implementation.sourceObjectId === sources[id].record.id);
  assert.equal(rows.length, 1, id); assert.equal(rows[0].implementation.backendId, 'org.viento.godot4'); assert.equal(rows[0].implementation.language, 'gdscript'); assert.equal(rows[0].instanceId, instanceId); return rows[0]; };
const animationBinding = bindingFor('godot-project-animation-event'), publisherBinding = bindingFor('godot-project-events');
assert.deepEqual(animationBinding.parameters, { event_name: 'checkpoint', clip_id: selectedClip.id }); assert.deepEqual(publisherBinding.parameters, {});
await writeJSON('author-before.json', before);
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-create-animation-native-build-'));
const env = { ...process.env, GODOT_SILENCE_ROOT_WARNING: '1', LIBGL_ALWAYS_SOFTWARE: '1', XDG_DATA_HOME: path.join(temporary, 'data'), XDG_CONFIG_HOME: path.join(temporary, 'config'), XDG_CACHE_HOME: path.join(temporary, 'cache') };
const phases = [];
try {
  const built = await buildProject({ root: author, targetId: assembly.record.id, tool: executable, output: path.join(temporary, 'build'), timeoutMs: 90000 });
  await writeJSON('build-result.json', built); assert.equal(built.ok, true, JSON.stringify(built.diagnostics || built.record?.diagnostics || built));
  const snapshotBytes = await fs.readFile(path.join(temporary, 'build/snapshot.json')), snapshot = JSON.parse(snapshotBytes);
  const generated = await adapter.generate(snapshot.plan), directory = path.join(temporary, 'build/project'), tool = await adapter.identify(executable);
  assert.equal(generated.resourceFiles.size, 0);
  const generatedBefore = {};
  for (const [name, bytes] of generated.files) { assert.deepEqual(await fs.readFile(path.join(directory, name)), bytes, name); generatedBefore[name] = sha(bytes); }
  const mainScript = generated.files.get('project.tscn').toString('utf8').match(/\[ext_resource type="Script" path="(res:\/\/[^"\r\n]+)" id="1"\]/);
  assert.ok(mainScript, 'Find the canonical root script without editing generated files.');
  const observer = `extends ${JSON.stringify(mainScript[1])}

# Test-only reader. It does not publish, select, play, pause, seek or step.
var animation_observer
class AnimationObserver extends Node:
\tvar project_ref: WeakRef
\tvar started_msec := 0
\tvar sampled_msec := -50
\tvar finished_msec := -1
\tvar done := false
\tfunc _ready() -> void:
\t\tstarted_msec = Time.get_ticks_msec()
\tfunc _process(_delta: float) -> void:
\t\tif done:
\t\t\treturn
\t\tvar project = project_ref.get_ref()
\t\tif project == null:
\t\t\treturn
\t\tvar now := Time.get_ticks_msec()
\t\tvar sample: Dictionary = project.animation_observer_snapshot()
\t\tif now - sampled_msec >= 20:
\t\t\tsampled_msec = now
\t\t\tprint("FIRST_ANIMATION_SAMPLE:" + JSON.stringify(sample, "", true, true))
\t\tif sample.get("clipId") == ${JSON.stringify(selectedClip.id)} and sample.get("phase") == "finished" and sample.get("state", {}).get("last_event") == "hello":
\t\t\tif finished_msec < 0:
\t\t\t\tfinished_msec = now
\t\t\tif now - finished_msec >= 150:
\t\t\t\tdone = true
\t\t\t\tsample["observedFinishedMilliseconds"] = now - finished_msec
\t\t\t\tprint("FIRST_ANIMATION_FINAL:" + JSON.stringify(sample, "", true, true))
\t\t\t\tget_tree().root.propagate_notification(NOTIFICATION_WM_CLOSE_REQUEST)
\t\t\t\treturn
\t\tif now - started_msec > 10000:
\t\t\tdone = true
\t\t\tprint("FIRST_ANIMATION_OBSERVER_ERROR:No event-driven selected clip completion within ten seconds.")
\t\t\tget_tree().quit(1)

func _ready() -> void:
\tsuper._ready()
\tanimation_observer = AnimationObserver.new()
\tanimation_observer.project_ref = weakref(self)
\tadd_child(animation_observer)

func animation_observer_snapshot() -> Dictionary:
\tvar sample: Dictionary = {"sceneId": current_scene, "visitIndex": visit_index, "state": shared_state.duplicate(true), "stateRevision": state_revision,
\t\t"failed": failed, "finished": finished, "elapsedSeconds": elapsed_seconds, "clipId": null, "phase": "unavailable", "positionSeconds": -1.0, "documentSeconds": -1.0, "visualClass": "", "visualX": -1.0, "visualY": -1.0}
\tvar scene = current
\tif is_instance_valid(scene):
\t\tsample["clipId"] = scene.get("project_animation_clip")
\t\tsample["phase"] = scene.get("project_animation_phase")
\t\tsample["positionSeconds"] = scene.get("project_animation_position")
\t\tsample["documentSeconds"] = scene.get("animation_time")
\t\tvar visuals: Variant = scene.get("animation_visuals")
\t\tif visuals is Dictionary:
\t\t\tvar visual = visuals.get(${JSON.stringify(instanceId)})
\t\t\tif is_instance_valid(visual) and visual is Node2D:
\t\t\t\tsample["visualClass"] = visual.get_class()
\t\t\t\tsample["visualX"] = visual.position.x
\t\t\t\tsample["visualY"] = visual.position.y
\treturn sample
`;
  const wrapper = '[gd_scene load_steps=2 format=3]\n\n[ext_resource type="Script" path="res://first-animation-observer.gd" id="1"]\n\n[node name="VientoProject" type="Node2D"]\nscript = ExtResource("1")\n';
  for (const name of ['first-animation-observer.gd', 'first-animation-observer.tscn']) assert.equal(generated.files.has(name), false, name);
  await fs.writeFile(path.join(directory, 'first-animation-observer.gd'), observer); await fs.writeFile(path.join(directory, 'first-animation-observer.tscn'), wrapper);
  await fs.writeFile(path.join(output, 'observer.gd'), observer); await fs.writeFile(path.join(output, 'observer.tscn'), wrapper); await fs.writeFile(path.join(output, 'snapshot.json'), snapshotBytes);
  const check = (result, name) => { assert.equal(result.status, 'succeeded', name + '\n' + result.stdout + result.stderr); assert.doesNotMatch(result.stdout + result.stderr, /(?:SCRIPT ERROR:|ERROR:|FIRST_ANIMATION_OBSERVER_ERROR:)/, name); };
  for (const phase of adapter.buildPhases) { const result = await adapter.executePhase({ phase, directory, tool, timeoutMs: 90000 }); phases.push({ phase, ...result }); await writeJSON('phases.json', phases); check(result, phase); }
  const args = ['--headless', '--path', directory, 'res://first-animation-observer.tscn'];
  const result = await runBuildProcess(executable, args, { cwd: directory, env, timeoutMs: 30000 });
  await fs.writeFile(path.join(output, 'native-output.log'), result.stdout + result.stderr); await writeJSON('native-process.json', { ...result, stdout: undefined, stderr: undefined, arguments: args }); check(result, 'native read-only observer');
  const reader = adapter.createEventReader(snapshot.plan, { capabilities: generated.backend.capabilities }); reader.push(result.stdout); const received = reader.finish(); assert.deepEqual(received.diagnostics, []);
  const events = received.events, publications = events.filter(row => row.event === 'event-publish'), commands = events.filter(row => row.event === 'animation-command'), completions = events.filter(row => row.event === 'animation-completed');
  assert.equal(publications.length, 1); assert.deepEqual([publications[0].name, publications[0].value, publications[0].bindingId], ['checkpoint', 'hello', publisherBinding.bindingId]);
  assert.equal(events.filter(row => row.event === 'event-delivery' && row.status === 'handled').length, 2);
  assert.equal(commands.length, 2, 'Only the official event callback selects and plays once.');
  assert.deepEqual(commands.map(row => [row.command.action, row.state.clipId, row.state.positionSeconds, row.state.phase]), [['select', selectedClip.id, 0, 'paused'], ['play', selectedClip.id, 0, 'playing']]);
  assert.ok(commands.every(row => row.bindingId === animationBinding.bindingId && row.instanceId === instanceId));
  assert.equal(events.filter(row => row.event === 'scene-enter').length, 1); assert.ok(events.some(row => row.event === 'state' && row.key === 'last_event' && row.value === 'hello' && row.bindingId === publisherBinding.bindingId));
  assert.equal(completions.length, 1); assert.equal(completions[0].state.clipId, selectedClip.id); assert.equal(completions[0].state.phase, 'finished'); assert.equal(completions[0].state.positionSeconds, 1);
  assert.equal(events.at(-1).event, 'finished'); assert.equal(events.at(-1).eventSequence, 1); assert.equal(events.at(-1).animationCommandSequence, 2);
  const printed = prefix => result.stdout.split('\n').filter(line => line.startsWith(prefix)).map(line => JSON.parse(line.slice(prefix.length)));
  const samples = printed('FIRST_ANIMATION_SAMPLE:'), finals = printed('FIRST_ANIMATION_FINAL:'), selected = samples.filter(row => row.clipId === selectedClip.id);
  assert.ok(samples.length > 10); assert.equal(finals.length, 1); assert.ok(selected.length > 10);
  const observed = finals[0]; assert.equal(observed.sceneId, scene.record.id); assert.equal(observed.visitIndex, 1); assert.deepEqual(observed.state, { last_event: 'hello' }); assert.equal(observed.stateRevision, 1);
  assert.equal(observed.failed, false); assert.equal(observed.finished, false); assert.equal(observed.phase, 'finished'); assert.equal(observed.visualClass, 'Node2D'); assert.equal(observed.clipId, selectedClip.id);
  assert.equal(observed.positionSeconds, 1); assert.equal(observed.documentSeconds, 2); assert.equal(observed.visualX, 100); assert.equal(observed.visualY, 0); assert.ok(observed.observedFinishedMilliseconds >= 150);
  assert.ok(selected[0].visualX >= 49.999 && selected[0].visualX <= 57.5, 'Read the selected range near its 50-unit start.');
  assert.ok(selected.some(row => row.phase === 'playing' && row.visualX > 60 && row.visualX < 90), 'Read a real intermediate native offset.');
  let lastPosition = 0;
  for (const row of selected) { assert.equal(row.visualClass, 'Node2D'); assert.ok(row.positionSeconds >= lastPosition); lastPosition = row.positionSeconds; assert.ok(Math.abs(row.documentSeconds - (1 + row.positionSeconds)) < 1e-9); assert.ok(Math.abs(row.visualX - (50 + 50 * row.positionSeconds)) < 0.00005); assert.equal(row.visualY, 0); }
  const generatedAfter = {};
  for (const [name, bytes] of generated.files) { const current = await fs.readFile(path.join(directory, name)); assert.deepEqual(current, bytes, name); generatedAfter[name] = sha(current); }
  const after = await tree(author); assert.deepEqual(after, before); await writeJSON('author-after.json', after); await writeJSON('events.json', received); await writeJSON('observer-result.json', { samples, final: observed });
  await writeJSON('verification.json', { ok: true, tool, driver: { path: 'scripts/tests/scene-behavior-create-animation-native-smoke.mjs', sha256: sha(await fs.readFile(fileURLToPath(import.meta.url))) },
    author: { root: author, documents: registry.documents.length, assets: registry.assets.length, fileCount: Object.keys(before).length, unchanged: true, before: 'author-before.json', after: 'author-after.json' },
    identities: { assemblyId: assembly.record.id, sceneId: scene.record.id, animationId: animation.record.id, behaviorId: behavior.record.id, animationBindingId: animationBinding.bindingId, publisherBindingId: publisherBinding.bindingId, instanceId, selectedClipId: selectedClip.id, unselectedClipId: unselectedClip.id },
    officialScripts: Object.fromEntries(Object.entries(sources).map(([id, row]) => [id, { objectId: row.record.id, sourcePath: row.record.sourcePath, sha256: sha(row.content) }])),
    generatedBefore, generatedAfter, generatedFilesUnchanged: true, generatedResourceCount: generated.resourceFiles.size, events: events.length, samples: samples.length, observation: observed,
    checks: ['Two identically named saved clips retain distinct identities; the official receiver uses the second clip.', 'The unchanged official publisher emits checkpoint/hello; real delivery writes last_event and queues exactly select then play from the receiver binding.', 'An independent read-only child samples native Node2D offsets near 50 through intermediate positions to exactly 100, reaches the selected local duration of one second, and observes stable natural completion.', 'The observer never publishes, selects, plays, seeks or advances a gameplay clock; ordinary project close produces a validated finished event.', 'All author files and canonical generated files remain byte-for-byte unchanged; only separate observer scripts, import caches and evidence are added outside the author.'],
    limitations: ['Headless Godot proves actual native transforms, selected playback and event provenance. It does not prove a visible window, human visual inspection of animation, GPU output or an installed Studio application.', 'This seven-document slice is not the complete topdown game or the 0.5.0 milestone.'] });
  console.log(JSON.stringify({ ok: true, events: events.length, samples: samples.length, generatedFiles: generated.files.size, authorFiles: Object.keys(before).length, authorDocuments: registry.documents.length, assets: registry.assets.length }));
} catch (error) {
  const after = await tree(author); await writeJSON('author-after.json', after); await writeJSON('failure.json', { ok: false, message: error.message, stack: error.stack, authorUnchanged: JSON.stringify(after) === JSON.stringify(before), phases: phases.map(({ phase, status }) => ({ phase, status })) }); throw error;
} finally { await fs.rm(temporary, { recursive: true, force: true }); }
