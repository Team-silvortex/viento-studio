import test from 'node:test';
import assert from 'node:assert/strict';
import { assertScene3DCanvasPixels, visibleCanvasSamples } from './helpers/scene3d-canvas-probes.mjs';

const badge = { left: 20, right: 30, top: 30, bottom: 40, width: 10, height: 10 };
test('canvas probes exclude only the measured orientation badge and its two-pixel edge', () => {
  const visible = [{ x: 17, y: 30 }, { x: 33, y: 30 }, { x: 25, y: 27 }, { x: 25, y: 43 }];
  const samples = [...visible, { x: 25, y: 35 }, { x: 18, y: 28 }, { x: 32, y: 42 }];
  assert.deepEqual(visibleCanvasSamples(samples, badge), visible);
  assert.deepEqual(visibleCanvasSamples(samples, { ...badge, width: 0 }), samples);
});

function probe(count, delta, error = 0) {
  const samples = Array.from({ length: count }, (_, x) => ({ x, y: 0, rgba: [0, 0, 0, 255] }));
  const pixels = samples.map(({ rgba }) => [...rgba]);
  pixels[0][2] = delta;
  const values = [{ samples, badge, error }, pixels];
  return assertScene3DCanvasPixels({ evaluate: () => values.shift(), screenshot: () => '', report: {} }, 'test.png');
}

test('canvas comparison still rejects insufficient coverage, graphics errors and channel differences above three', async () => {
  await probe(31, 3);
  await assert.rejects(probe(31, 4), /Screenshot must match/);
  await assert.rejects(probe(30, 0), assert.AssertionError);
  await assert.rejects(probe(31, 0, 1), assert.AssertionError);
});
