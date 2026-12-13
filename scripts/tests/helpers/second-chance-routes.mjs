// Run the same keyboard routes and pixel assertions against CLI or Studio launches.
import assert from 'node:assert/strict';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const right = ms => ({ key: 'Right', ms }), jump = ms => ({ chord: ['Right', 'space'], ms });
const centerX = frame => (frame.player[0] + frame.player[2]) / 2;

async function play(output, launch, input) {
  const record = await launch(input);
  assert.equal(record.status, 'succeeded');
  assert.deepEqual(record.diagnostics, []);
  for (const p of record.phases) assert.doesNotMatch(p.stderr, /SCRIPT ERROR|^ERROR:/m);
  const frames = JSON.parse(execFileSync('python3', ['-c', `from PIL import Image, ImageChops
import json,sys
def bounds(img, color):
    r,g,b = img.point([255 if x==c else 0 for c in color for x in range(256)]).split()
    return ImageChops.multiply(ImageChops.multiply(r,g),b).getbbox()
def measure(name):
    with Image.open(sys.argv[1]+'/'+name+'.png') as original:
        assert original.size == (960,540)
        img=original.convert("RGB")
        return dict(player=bounds(img,(162,244,215)),bar=bounds(img,(124,229,186)))
print(json.dumps({name:measure(name) for name in sys.argv[2:]}))`, output, ...input.filter(row => row.capture).map(row => path.basename(row.capture, '.png'))]));
  return { record, frames, actions: input.map(row => row.capture ? path.basename(row.capture) : row) };
}

// Never enter the checkpoint. Retry once, then choose Exit on the second loss.
export async function earlyRetry(output, launch, { level, loss, health }) {
  const capture = name => ({ capture: path.join(output, name + '.png') });
  const cross = [right(340), { key: 'Left', ms: 338 }, right(340), { wait: 420 }];
  const { record, frames, actions } = await play(output, launch, [
    ...cross, { key: 'Return', ms: 100 }, { wait: 820 }, capture('early'),
    ...cross, { key: 'Down', ms: 70 }, capture('exit'), { key: 'Return', ms: 100 }, { finish: true },
  ]);
  const events = record.events;
  const visits = events.filter(e => e.event === 'scene-enter').map(e => e.sceneId);
  const healthLog = events.filter(e => e.event === 'state' && e.key === health.parameters.health_key).map(e => e.value);
  const publications = events.filter(e => e.event === 'event-publish').map(e => e.name);
  assert.deepEqual(visits, [level, loss, level, loss]);
  const damage = ['hazard.entered', 'health.hurt', 'hazard.entered', 'health.hurt', 'health.depleted'];
  assert.deepEqual(publications, [...damage, 'course.respawn', ...damage]);
  assert.deepEqual(healthLog, [2, 1, 0, 2, 1, 0]);
  assert.equal(centerX(frames.early), 120);
  assert.deepEqual(frames.early.bar, [766, 44, 936, 58]);
  assert.equal(events.at(-1).event, 'finished');
  return { sessionId: record.sessionId, input: actions, frames, visits, healthLog, publications };
}

export async function windowRun(output, launch, fixture) {
  const capture = name => ({ capture: path.join(output, name + '.png') });
  const { level, loss, player, health, course, sensor, reaction, sound, navigation, track, clip } = fixture;
  const params = course.parameters;
  const input = [
    capture('start'), right(340), capture('hit'), { wait: 815 }, capture('standing'), right(462), capture('active'),
    { key: 'Left', ms: 466 }, { wait: 420 }, capture('failure'), { key: 'Return', ms: 100 }, { wait: 820 },
    capture('retry'), right(530), { wait: 850 }, capture('after'),
    { wait: 340 }, right(255), jump(1160), capture('jump'), jump(910), capture('finish'),
    { key: 'Escape', ms: 75 }, { finish: true },
  ];
  const { record, frames, actions } = await play(output, launch, input);
  const events = record.events, publications = events.filter(e => e.event === 'event-publish');
  const ofKind = kind => events.filter(e => e.event === kind);
  const healthLog = ofKind('state').filter(e => e.key === health.parameters.health_key).map(e => [e.visitIndex, e.value]);
  assert.deepEqual(healthLog, [[1, 2], [1, 1], [1, 0], [2, 2]]);
  assert.deepEqual(ofKind('scene-enter').map(e => e.sceneId), [level, loss, level, level]);
  assert.deepEqual(publications.map(e => [e.visitIndex, e.name]), [
    [1, 'hazard.entered'], [1, 'health.hurt'], [1, 'course.checkpoint'],
    [1, 'hazard.entered'], [1, 'health.hurt'], [1, 'health.depleted'],
    [3, 'course.respawn'], [3, 'course.death'], [4, 'course.respawn'], [4, 'course.complete'],
  ]);
  for (const event of publications) {
    const owner = event.name === 'hazard.entered' ? sensor : event.name.startsWith('health.') ? health : course;
    assert.equal(event.value, player);
    assert.equal(event.instanceId, owner.instanceId);
    assert.equal(event.bindingId, owner.bindingId);
    assert.equal(event.sceneId, level);
    if (event.name === 'health.depleted') assert.deepEqual(event.recipients.map(r => r.bindingId), [navigation.bindingId]);
  }
  assert.equal(record.eventPositions.counts.settled, 10);
  assert.equal(record.eventPositions.counts.handled, 7);
  const audio = ofKind('audio-command'), animations = ofKind('animation-command'), completed = ofKind('animation-completed');
  assert.deepEqual(audio.map(e => [e.action, e.trackId, e.bindingId, e.instanceId, e.visitIndex]),
    Array(2).fill(['play', track, sound.bindingId, player, 1]));
  assert.deepEqual(animations.map(e => e.command), Array(2).fill([{ action: 'select', clipId: clip }, { action: 'play' }]).flat());
  assert.ok(animations.every(e => e.bindingId === reaction.bindingId && e.instanceId === player && e.visitIndex === 1));
  // The second play is interrupted by the loss transition.
  assert.deepEqual(completed.map(e => [e.target.instanceId, e.state.clipId, e.state.phase]), [[player, clip, 'finished']]);
  const exits = ofKind('scene-exit');
  assert.deepEqual(exits.map(e => e.reason), ['switch', 'switch', 'switch', 'finished']);
  const positions = exits.flatMap(e => e.actors.filter(actor => actor.instanceId === player).map(actor => actor.position));
  assert.ok(positions[0][1] < params.fall_y && positions[1][1] >= params.fall_y);
  assert.ok(Math.abs(positions[2][0] - params.finish_x) <= params.zone_width / 2);
  assert.ok(Math.abs(positions[2][1] - params.finish_y) <= params.zone_height / 2);
  assert.deepEqual(record.pause.transitions.map(t => [t.visitIndex, t.phase]), [[4, 'paused']]);
  assert.equal(events.at(-1).event, 'finished');
  const state = Object.fromEntries(record.runtime.project.sharedState.entries.map(row => [row.key, row.value]));
  const prefix = 'course.' + course.bindingId + '.';
  assert.deepEqual(state, { health: 2, [prefix + 'complete']: true, [prefix + 'checkpoint']: true, [prefix + 'deaths']: 1 });
  assert.equal(centerX(frames.start), 120);
  assert.equal(centerX(frames.retry), params.spawn_x);
  assert.deepEqual(frames.after.player, frames.retry.player);
  for (const name of ['start', 'retry', 'after', 'jump']) assert.deepEqual(frames[name].bar, [766, 44, 936, 58]);
  for (const name of ['hit', 'standing', 'active']) assert.deepEqual(frames[name].bar, [766, 44, 851, 58]);
  for (const name of ['failure', 'finish']) assert.deepEqual(frames[name], { player: null, bar: null });
  return { sessionId: record.sessionId, input: actions, frames,
    publications, positions, healthLog, state, audio, animations, completed,
    pause: record.pause.transitions, visits: record.runtime.project.visits };
}
