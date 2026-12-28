// Optional, process-owned adapter for one authenticated desktop editor.
// Neither a workspace nor the normal server startup can configure a driver.
import { assistantModelOptions } from '../../engine/assistant-models.mjs';
import { randomUUID } from 'node:crypto';
import { readRequestJsonBody } from './http-json.mjs';
import { captureLeselangRecord } from '../../engine/leselang-values.mjs';
import { assistantModelLabel, captureLeseOutcome } from '../../engine/leselang-model-port.mjs';
import { captureStudioAssistantCard } from '../../engine/leselang-assistant-card.mjs';

const bytes = 160 * 1024;
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
function respond(res, status, body) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

export function createDesktopAssistant(options) {
  const { maxRequests } = options;
  const { modelCatalog, requestModel, modelLabel } = assistantModelOptions(options);
  const label = modelCatalog ? null : assistantModelLabel(modelLabel);
  if ((!modelCatalog && typeof requestModel !== 'function') || !Number.isSafeInteger(maxRequests) || maxRequests < 1 || maxRequests > 10000) {
    throw TypeError('A trusted driver and a finite desktop request limit are required.');
  }
  // Session cookies authenticate the request. This additional identifier keeps
  // an old view from talking to a different driver if a local port is reused.
  const binding = randomUUID(), seen = new Set();
  const lifetime = new AbortController();
  let pending = false;
  function startup(res) {
    if (lifetime.signal.aborted) return respond(res, 410, {});
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
    if (modelCatalog) {
      res.end("import { initApp } from './modules/app-runtime.js';\n"
        + "import { desktopAssistantProviders } from './modules/desktop-assistant-driver.js';\n"
        + 'initApp({ modelProviders: desktopAssistantProviders(' + JSON.stringify(binding)
        + ', ' + JSON.stringify(modelCatalog.providers) + ') });\n');
      return;
    }
    res.end("import { initApp } from './modules/app-runtime.js';\n"
      + "import { desktopAssistantDriver } from './modules/desktop-assistant-driver.js';\n"
      + 'initApp({ modelLabel: ' + JSON.stringify(label) + ', requestModel: desktopAssistantDriver('
      + JSON.stringify(binding) + ') });\n');
  }

  async function reply(req, res, origin) {
    if (req.method !== 'POST') return respond(res, 405, {});
    if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') return respond(res, 403, {});
    const length = Number(req.headers['content-length']);
    if (!Number.isSafeInteger(length) || length < 1 || length > bytes) return respond(res, 413, {});
    if (lifetime.signal.aborted) return respond(res, 410, {});
    if (pending) return respond(res, 409, {});
    if (seen.size >= maxRequests) return respond(res, 429, {});
    const disconnected = new AbortController();
    const stop = () => disconnected.abort();
    res.once('close', stop);
    const signal = AbortSignal.any([lifetime.signal, disconnected.signal, AbortSignal.timeout(120000)]);
    // Keep the physical slot occupied until this driver actually returns,
    // including after its browser has stopped listening.
    pending = true;
    try {
      let card, id, driver = requestModel;
      try {
        const body = captureLeselangRecord(await readRequestJsonBody(req, { strictUtf8: true, defaultMaxBytes: bytes, signal }),
          modelCatalog ? ['binding', 'id', 'card', 'model'] : ['binding', 'id', 'card']);
        if (body.binding !== binding) return respond(res, 409, {});
        id = body.id;
        if (typeof id !== 'string' || !idPattern.test(id)) return respond(res, 400, {});
        if (seen.has(id)) return respond(res, 409, {});
        if (modelCatalog) driver = modelCatalog.resolve(body.model).requestModel;
        card = captureStudioAssistantCard(body.card);
      } catch { return respond(res, 400, {}); }
      if (signal.aborted || res.destroyed) return respond(res, 410, {});
      // Reserve before invoking the adapter. A lost or failed result is spent.
      seen.add(id);
      const raw = await driver(card, { signal, onProgress() {} });
      if (signal.aborted) return respond(res, 410, {});
      const outcome = captureLeseOutcome(raw, card.maxOutputBytes);
      respond(res, 200, outcome);
    } catch { respond(res, 502, {}); }
    finally { pending = false; res.off('close', stop); }
  }
  return Object.freeze({ startup, reply, close() { lifetime.abort(); } });
}
