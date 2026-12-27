import assert from 'node:assert/strict';
import test from 'node:test';
import { verifyCrystalRotations } from './helpers/verify-crystal-rotations.mjs';

const contract = { game: 'level', identities: { 302: 'a', 303: 'b', 304: 'c' }, positions: [[0, 0], [1, 1], [2, 2], [3, 3]] };
function samples() {
  return Array.from({ length: 34 }, (_, i) => {
    const elapsedSeconds = (i + 1) / 16;
    return { sceneId: 'level', pausePhase: 'running', visit: 2, elapsedSeconds,
      actors: Object.fromEntries(['a', 'b', 'c'].map((id, index) => [id, {
        visible: true, position: contract.positions[index + 1].slice(),
        visual: { id, degrees: (elapsedSeconds * 180 + 180) % 360 - 180, drawable: true, visible: true },
      }])) };
  });
}

test('three live visual rotations can report signed angles across the wrap', () => {
  const result = verifyCrystalRotations(samples(), contract);
  assert.equal(result.visualNodes, 3);
  assert.equal(result.wraps, 1);
  assert.equal(result.maxErrorDegrees, 0);
});

for (const [name, change] of [
  ['stalled rotation', rows => { rows[17].actors.b.visual.degrees = 0; }],
  ['reused visual', rows => { rows[7].actors.a.visual.id = 'b'; }],
  ['recreated visual', rows => { rows[13].actors.c.visual.id = 'd'; }],
  ['missing artwork', rows => { rows[28].actors.c.visual.drawable = false; }],
  ['body drift', rows => { rows[20].actors.a.position[0] += 0.1; }],
  ['truncated samples', rows => { rows.splice(30); }],
  ['different visits spliced together', rows => { rows.at(-1).visit = rows.at(-2).visit = 3; }],
  ['paused footage', rows => { for (const row of rows) row.pausePhase = 'paused'; }],
]) test('crystal observation rejects ' + name, () => {
  const rows = samples();
  change(rows);
  assert.throws(() => verifyCrystalRotations(rows, contract), assert.AssertionError);
});
