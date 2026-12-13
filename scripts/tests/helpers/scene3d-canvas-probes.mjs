import assert from 'node:assert/strict';

// WebGL only contains the scene. The screenshot also includes a DOM orientation
// badge. Exclude its measured rectangle plus two edge pixels before comparing.
export function visibleCanvasSamples(samples, badge) {
  return samples.filter(({ x, y }) => !badge.width || !badge.height
    || x < badge.left - 2 || x > badge.right + 2 || y < badge.top - 2 || y > badge.bottom + 2);
}

export async function assertScene3DCanvasPixels({ evaluate, screenshot, report }, file) {
  const probes = await evaluate(`(() => {
    const c = document.querySelector('#scene3dCanvas'), g = c.getContext('webgl2');
    const r = c.getBoundingClientRect(), footer = document.querySelector('.scene3d-footer').getBoundingClientRect();
    const badge = document.querySelector('#scene3dOrientation').getBoundingClientRect().toJSON();
    const bottom = Math.min(r.bottom - 10, footer.top - 10, innerHeight - 10);
    const samples = [], p = new Uint8Array(4);
    for (let y = Math.ceil(Math.max(r.top + 10, 10)); y < bottom; y += 23) {
      for (let x = Math.ceil(r.left + 10); x < r.right - 10; x += 23) {
        const cx = Math.floor((x + 0.5 - r.left) * c.width / r.width);
        const cy = c.height - 1 - Math.floor((y + 0.5 - r.top) * c.height / r.height);
        g.readPixels(cx, cy, 1, 1, g.RGBA, g.UNSIGNED_BYTE, p);
        samples.push({ x, y, rgba: Array.from(p) });
      }
    }
    return { rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      width: c.width, height: c.height, error: g.getError(), badge, samples };
  })()`);
  assert.equal(probes.error, 0);
  const samples = visibleCanvasSamples(probes.samples, probes.badge);
  assert.ok(samples.length > 30);
  (report.compositingProbes ||= []).push({ file, ...probes, samples, excluded: probes.samples.length - samples.length });
  const image = await screenshot(file);
  const composited = await evaluate(`(async () => {
    const bytes = Uint8Array.from(atob(${JSON.stringify(image)}), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const surface = new OffscreenCanvas(bitmap.width, bitmap.height), ctx = surface.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return ${JSON.stringify(samples)}.map(({ x, y }) => Array.from(ctx.getImageData(x, y, 1, 1).data));
  })()`);
  const tolerance = 3;
  assert.equal(composited.length, samples.length);
  const mismatches = samples.filter(({ rgba }, i) => rgba.some((value, channel) =>
    !Number.isFinite(composited[i][channel]) || Math.abs(value - composited[i][channel]) > tolerance));
  (report.compositingChecks ||= []).push({ file, samples: samples.length, tolerance, mismatches: mismatches.length });
  assert.deepEqual(mismatches, [], 'Screenshot must match the actual GPU pixels after scrolling');
}
