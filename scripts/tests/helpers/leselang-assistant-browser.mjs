import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { getLeselangTool, leselangCacheRoot, leselangInstallRoot, LESELANG_SOURCE_REVISION, LESELANG_WORKER_NAME } from '../../lib/leselang-tool.mjs';
import { runCommand } from '../../lib/process.mjs';
import { previewEnvironment, serve } from '../helpers.mjs';
import { appTestSource } from './app-test-source.mjs';
import { launchEditorBrowser } from './editor-browser.mjs';
import { wait } from './world-build-browser.mjs';
import { propertyFixture } from './leselang-property-fixture.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));

export async function startAssistantBrowser(fixture, report, output, start = serve, prepare) {
  report.source = appTestSource(root);
  const verifySource = () => assert.equal(appTestSource(root), report.source, 'The tested sources changed during this run.');
  const tool = await getLeselangTool();
  assert.ok(tool.available, 'Prepare the local Lese worker first.');
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-assistant-ui-'));
  fixture.after(() => fs.rm(temporary, { recursive: true, force: true, maxRetries: 8 }));
  const f = await propertyFixture(fixture);
  await prepare?.(f);
  const pinned = tool.sourceRevision === LESELANG_SOURCE_REVISION;
  report.runtime = { pinned, protocolVersion: tool.protocolVersion };
  const env = { ...previewEnvironment({ appRoot: root, root: f.root, temporary }),
    XDG_DATA_HOME: path.join(temporary, 'data'), VIENTO_LESELANG_WORKER: pinned ? undefined : tool.executable };
  if (pinned) {
    const dest = leselangInstallRoot({ cacheRoot: leselangCacheRoot({ env }) });
    await fs.mkdir(dest, { recursive: true });
    await fs.copyFile(tool.executable, path.join(dest, LESELANG_WORKER_NAME));
  }
  await runCommand(process.execPath, [path.join(root, 'scripts/ops/rebuild.mjs')], { cwd: root, env });
  const base = await start(fixture, root, env);
  const browser = await launchEditorBrowser({ fixture, profile: path.join(temporary, 'chrome'), report,
    request({ request }) {
      const url = new URL(request.url);
      if (url.origin !== base || request.method !== 'POST') return;
      const body = JSON.parse(request.postData || '{}');
      report.posts.push([url.pathname, body.scope || body.command || null, body.step || body.mode || null]);
    },
  });
  const { evaluate, call, paused, navigate } = browser;
  const el = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const text = selector => evaluate(el(selector) + '.textContent');
  const focused = () => evaluate('document.activeElement.id');
  const locale = language => evaluate("(await import('/web/i18n/index.js')).applyLanguage(" + JSON.stringify(language) + ')');
  const resize = (width, height) => call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  async function shot(name) {
    const { data } = await call('Page.captureScreenshot', { format: 'png' });
    await fs.writeFile(path.join(output, name + '.png'), Buffer.from(data, 'base64'));
  }
  async function fits(name) {
    const layout = await evaluate("Array.from(document.querySelectorAll('.studio-assistant, .studio-assistant *')," +
      "e => e.checkVisibility() && !e.classList.contains('assistant-sr') && e.clientWidth && !['TEXTAREA','INPUT'].includes(e.tagName) && e.scrollWidth > e.clientWidth + 1" +
      " ? [e.id || e.className, e.clientWidth, e.scrollWidth] : null).filter(Boolean)");
    await shot(name);
    assert.deepEqual(layout, [], name + ' has horizontal overflow ' + JSON.stringify(layout));
  }
  async function loadTestDriver() {
    const startup = await fs.readFile(new URL('../fixtures/leselang-assistant-driver.js', import.meta.url), 'base64');
    paused.length = 0;
    await call('Fetch.enable', { patterns: [{ urlPattern: base + '/web/app.js', requestStage: 'Request' }] });
    await Promise.all([navigate(base, true), (async () => {
      await wait(() => paused.length === 1, 'fixture startup');
      await call('Fetch.fulfillRequest', { requestId: paused[0].requestId, responseCode: 200,
        responseHeaders: [{ name: 'Content-Type', value: 'text/javascript' }, { name: 'Cache-Control', value: 'no-store' }],
        body: startup });
      await call('Fetch.disable');
    })()]);
  }
  return { f, base, ...browser, el, text, focused, locale, resize, shot, fits, loadTestDriver, verifySource };
}
