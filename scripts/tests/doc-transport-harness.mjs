import { parseStatusCodeAsNumber, requestAttempt } from '../../engine/editor-request-errors.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

// Keep the two production modules in separate scopes, with the same test
// window. This also lets dialog tests supply their real HTTP adapter.
export async function loadDocTransport(transport) {
  const [auth, service] = await Promise.all(['app-api-auth.js', 'app-doc-service.js'].map(name =>
    readFile(new URL('../../web/modules/' + name, import.meta.url), 'utf8')));
  const browser = vm.createContext({ window: transport.window, localStorage: transport.localStorage });
  vm.runInContext(auth.replace(/^export /gm, ''), browser, { filename: 'app-api-auth.js' });
  transport.withAuthHeaders = browser.withAuthHeaders;
  transport.normalizeStatusCode = parseStatusCodeAsNumber;
  transport.toAttemptRecord = requestAttempt;
  const source = service.replace(/^import[\s\S]*?from ['"][^'"]+['"];\r?\n/gm, '').replace(/^export /gm, '');
  vm.runInContext(source, transport, { filename: 'app-doc-service.js' });
}

// Keep browser storage isolated per test. Capture the request before the
// network adapter replaces the caller's signal and consumes its deadline.
export async function docTransportHarness({ getToken, payload, ...bindings }) {
  const localStorage = { getItem(key) { assert.equal(key, 'doc-api-token'); return getToken(); } };
  const calls = [];
  const transport = vm.createContext({
    ...bindings, window: { localStorage }, localStorage, t: key => key,
    fetchJsonApiRequest: async (...args) => { calls.push(args); return { payload }; },
  });
  await loadDocTransport(transport);
  return { calls, transport };
}
