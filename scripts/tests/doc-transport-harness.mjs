import { parseStatusCodeAsNumber, requestAttempt } from '../../engine/editor-request-errors.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { injectedModuleBody } from './helpers/injected-module.mjs';

let programs;
async function compileTransport() {
  const compile = async url => {
    const source = injectedModuleBody(await readFile(url, 'utf8')).replace(/^export /gm, '');
    return new vm.Script(source, { filename: url.pathname });
  };
  const [auth, inspections, service] = await Promise.all([
    compile(new URL('../../web/modules/app-api-auth.js', import.meta.url)),
    compile(new URL('../../web/modules/app-scene-inspection.js', import.meta.url)),
    compile(new URL('../../web/modules/app-doc-service.js', import.meta.url)),
  ]);
  return { auth, inspections, service };
}

// Bind the real inspection functions to the same test window as the document
// service. The authentication helper retains its own lexical scope.
export async function loadDocTransport(transport) {
  const { auth, inspections, service } = await (programs ??= compileTransport());
  const browser = vm.createContext({ window: transport.window, localStorage: transport.localStorage });
  auth.runInContext(browser);
  transport.withAuthHeaders = browser.withAuthHeaders;
  transport.normalizeStatusCode = parseStatusCodeAsNumber;
  transport.toAttemptRecord = requestAttempt;
  inspections.runInContext(transport);
  service.runInContext(transport);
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
