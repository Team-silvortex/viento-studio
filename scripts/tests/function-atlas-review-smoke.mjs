// Exercise the generated review through file:// with a disposable browser profile.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { viewer, wait } from './helpers/source-browser.mjs';

const url = new URL('../../docs/function-atlas-review.html', import.meta.url);
const data = JSON.parse(await fs.readFile(new URL('function-atlas-review.json', url), 'utf8'));
const orphan = data.observations.find(item => ![...data.gates, ...data.sourceMembership].some(row => row.observations.includes(item.id)));
const sample = data.verifications.find(item => item.bindings.includes('b968')) ?? data.verifications[0];
const binding = sample.bindings[0];
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-atlas-review-browser-'));
const cleanup = [], errors = [];
try {
  const { evaluate, call, click, ready, text } = await viewer(temporary, url.href + '#observation-' + orphan.id, cleanup, errors, '#search');
  const inspect = async () => evaluate('({ width: innerWidth, available: document.documentElement.clientWidth, content: document.documentElement.scrollWidth, gates: document.querySelectorAll("[data-gate]").length, observations: document.querySelector("#observations").childElementCount })');
  const layout = [];
  async function checkWidth(width) {
    await call('Emulation.setDeviceMetricsOverride', { width, height: 780, deviceScaleFactor: 1, mobile: false });
    const result = await inspect();
    assert.equal(result.width, width);
    assert.equal(result.content, result.available, JSON.stringify(result));
    layout.push(result);
  }
  const card = '[id="observation-' + orphan.id + '"]';
  await ready(card + ' .observation');
  assert.ok((await text(card)).includes(orphan.scope));
  assert.equal(await evaluate('document.activeElement.id'), 'observation-' + orphan.id);
  await checkWidth(1100);
  await click('#show-independent');
  const independent = data.observations.filter(item => ![...data.gates, ...data.sourceMembership].some(row => row.observations.includes(item.id)));
  assert.equal((await inspect()).observations, independent.length);
  assert.equal((await inspect()).gates, 0);
  await click('#reset');
  assert.equal((await inspect()).observations, data.observations.length);
  assert.equal((await inspect()).gates, data.gates.length);
  await checkWidth(390);
  await click('#survey > summary');
  await click('#survey details:has(a[href*="workflow="]) > summary');
  await ready('#survey a[href*="workflow="]');
  await checkWidth(320);
  await click('#survey > summary');
  await evaluate('document.querySelector("#search").focus()');
  await call('Input.insertText', { text: binding });
  const selector = '#gates a[href$="&binding=' + binding + '"]';
  await ready(selector);
  assert.ok((await text(selector)).includes('→ ' + sample.level));
  assert.ok(await evaluate('document.getElementById(' + JSON.stringify('observation-' + sample.observation) + ') !== null'));
  await checkWidth(390);
  await click(selector);
  await ready('#list [data-binding="' + binding + '"][aria-pressed="true"]');
  const feature = await evaluate('document.querySelector("#feature").value');
  assert.ok(data.gates.find(row => row.id === sample.gate).functions.includes(feature));
  await click('#detail a[href$="#feature-' + feature + '"]');
  await ready('[data-gate="' + sample.gate + '"]');
  assert.equal(await evaluate('document.querySelector("#search").value'), feature);
  assert.ok((await text('#context-detail')).includes(data.baseline.sourceVersion));
  await checkWidth(320);
  const failed = data.gates.find(row => row.state === 'failed');
  if (failed) {
    await click('#reset');
    await evaluate('Object.assign(document.querySelector("#state"), { value: "failed" }).dispatchEvent(new Event("change"))');
    assert.equal((await inspect()).gates, data.gates.filter(row => row.state === 'failed').length);
    await click('#gates a[href^="#observation-"], #gates details > summary');
    await checkWidth(320);
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ browser: (await call('Browser.getVersion')).product, evidence: orphan.id, binding, feature, layout, errors }));
} finally {
  for (const close of cleanup.reverse()) await close();
  await fs.rm(temporary, { recursive: true, force: true, maxRetries: 4 });
}
