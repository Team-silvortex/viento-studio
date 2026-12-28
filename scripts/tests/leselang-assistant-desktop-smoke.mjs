// Actual private HTTP session + Studio startup, without replacing the page,
// injecting a browser function, or connecting to an external model.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { serve } from './helpers.mjs';
import { startAssistantBrowser } from './helpers/leselang-assistant-browser.mjs';
import { wait } from './helpers/world-build-browser.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';

const output = path.resolve(process.env.VIENTO_ASSISTANT_OUTPUT || '/tmp/viento-assistant-desktop-' + Date.now());
assert.ok(output.startsWith('/tmp/') && (await fs.realpath(path.dirname(output))) === path.dirname(output));
await fs.mkdir(output, { mode: 0o700 });
const report = { status: 'running', steps: [], errors: [], posts: [] }, after = [];
const fixture = { after: fn => after.push(fn) };
const token = randomUUID(), count = () => report.posts.filter(row => row[0] === '/__desktop/assistant/reply').length;
let ui;
try {
  ui = await startAssistantBrowser(fixture, report, output, (t, root, env) =>
    serve(t, root, { ...env, VIENTO_SESSION_TOKEN: token }, 'tests/fixtures/leselang-assistant-host.mjs'));
  const { call, f, base, click, text, insert, value, ready, fits, navigate } = ui;
  const before = await fingerprint(f.root);
  await call('Page.navigate', { url: base + '/__desktop/session/' + token });
  await click('#studioAssistantBtn');
  assert.equal(await text('#studioAssistantModel'), '发送至 Fixture · Desktop');
  assert.equal(count(), 0);
  const send = async goal => { await insert('#studioAssistantGoal', goal); await click('#studioAssistantSend'); };
  await send('Think');
  await ready('[data-action="quote"]');
  assert.match(await text('#studioAssistantLog'), /The last ferry/);
  await click('[data-action="quote"]');
  await send('Name');
  await wait(async () => (await text('#studioAssistantLog')).includes('Lantern'), 'quoted answer');
  await fits('private-discussion');
  assert.equal(count(), 2);
  report.steps.push('A private desktop startup received no request until Send, then one goal and one quoted follow-up.');
  await click('#studioAssistantPick');
  await insert('#worldSearch', 'traveler.md');
  await click('#worldObjects .world-object');
  await click('#worldInspector button[aria-label*="在助手中打开"][aria-label*="生命"]');
  await click('#studioAssistantObserve');
  await send('Read');
  await ready('#studioAssistantTake');
  assert.equal(await value('#worldPropertyValue'), '100');
  await fits('private-review');
  assert.equal(count(), 4);
  await click('#studioAssistantTake');
  await ready('#worldPropertyPreview');
  assert.equal(await value('#worldPropertyValue'), '125');
  assert.equal(await f.read(), f.original);
  report.steps.push('A separate two-request field visit used one approved read and handed text only to the editor.');
  await click('#worldPropertyReset');
  assert.equal(await value('#worldPropertyValue'), '100');
  await click('#worldPropertyCancel');
  await click('#worldClose');
  await navigate(base, true);
  await click('#studioAssistantBtn');
  await send('Another');
  await ready('[data-phase="failed"]');
  assert.match(await text('#studioAssistantLog'), /用量或速率限制/);
  assert.equal(count(), 5);
  assert.deepEqual(report.posts.filter(row => row[1] === 'assistant-reply').map(row => row[2]),
    ['inspect', 'check', 'inspect', 'check', 'inspect']);
  assert.deepEqual(await fingerprint(f.root), before);
  assert.deepEqual(report.errors, []);
  report.steps.push('A reload cleared the UI, retained the four-request ceiling and refused a fifth request before the driver.');
  ui.verifySource();
  report.status = 'passed';
  console.log('Desktop assistant verified', output);
} catch (error) {
  report.status = 'failed';
  report.failure = error.message;
  await ui?.shot('failure').catch(() => {});
  throw error;
} finally {
  await fs.writeFile(path.join(output, 'assistant.json'), JSON.stringify(report, null, 2) + '\n');
  for (const cleanup of after.reverse()) await cleanup();
}
