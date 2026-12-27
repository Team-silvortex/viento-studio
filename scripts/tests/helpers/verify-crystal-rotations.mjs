import assert from 'node:assert/strict';

// Read independent frame observations. The game receives no new controls and
// the observer never calls the animation sampler or reads its track values.
export function verifyCrystalRotations(samples, { identities, game, positions }) {
  const crystals = [302, 303, 304];
  const rows = samples.filter(row => row.sceneId === game && row.visit === 2 &&
    row.elapsedSeconds > 0 && row.elapsedSeconds <= 2.25 && row.pausePhase === 'running');
  assert.ok(rows.length >= 8, 'Observe at least eight live frames before the first pickup.');
  const first = rows[0], last = rows.at(-1);
  assert.ok(last.elapsedSeconds - first.elapsedSeconds >= 2, 'Observe a full two-second revolution.');
  const quadrants = new Set();
  let wraps = 0, previous = null, maxError = 0;
  const visualIds = new Set();
  for (const row of rows) {
    const expected = (row.elapsedSeconds % 2) * 180;
    const actual = crystals.map(number => {
      const actor = row.actors[identities[number]];
      assert.deepEqual(actor.position, positions[number - 301], 'Rotation must leave each collision body in place.');
      assert.ok(actor.visible && actor.visual?.visible && actor.visual.drawable, 'Observe a visible crystal artwork.');
      assert.ok(Number.isFinite(actor.visual.degrees));
      assert.ok(typeof actor.visual.id === 'string' && actor.visual.id.length > 0);
      visualIds.add(actor.visual.id);
      const degrees = (actor.visual.degrees % 360 + 360) % 360;
      const distance = Math.abs(degrees - expected);
      const error = Math.min(distance, 360 - distance);
      assert.ok(error <= 0.01, 'Observed rotation follows the project clock within 0.01 degrees: ' + JSON.stringify({ number, degrees, expected }));
      maxError = Math.max(maxError, error);
      return degrees;
    });
    assert.equal(new Set(crystals.map(number => row.actors[identities[number]].visual.id)).size, 3);
    quadrants.add(Math.floor(actual[0] / 90));
    if (previous !== null && previous - actual[0] > 180) wraps++;
    previous = actual[0];
  }
  assert.equal(visualIds.size, 3, 'Three distinct visual nodes persist across the loop.');
  assert.equal(quadrants.size, 4);
  assert.equal(wraps, 1, 'One loop boundary observed.');
  return { targets: crystals.map(number => identities[number]), samples: rows.length, firstSeconds: first.elapsedSeconds,
    lastSeconds: last.elapsedSeconds, visualNodes: visualIds.size, quadrants: quadrants.size, wraps, maxErrorDegrees: maxError };
}
