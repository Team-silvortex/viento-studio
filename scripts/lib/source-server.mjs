import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { createDesktopSession } from './desktop-session.mjs';
import { readRequestJsonBody } from './http-json.mjs';
import { SOURCE_LIMITS, sourceError } from '../../engine/source-limits.mjs';
import { WORKSPACE_LIMITS, exact } from '../../engine/source-contract.mjs';
import { LESELANG_API_PATHS } from '../../engine/leselang-control.mjs';

// Only packaged views and explicitly registered host commands can be
// requested. The indexed directory is never mounted as web content.
const shared = [
  'modules/app-native-text.js', 'modules/app-keyboard.js', 'modules/app-editor-history.js',
  ...['source-limits', 'source-text', 'source-position', 'source-indentation', 'source-language',
    'source-workspace', 'source-contract'].map(name => 'engine/' + name + '.mjs'),
  ...['view.js', 'language.js', 'edit.js', 'input.js', 'search.js', 'review.js', 'source-control.js', 'syntax.js', 'shell.js',
    'preview.css', 'edit.css', 'workspace.css'].map(name => 'source-workspace/' + name),
  ...['index.js', 'settings.js', 'settings.css', 'languages.js', 'messages.js', 'en.js', 'ja.js'].map(name => 'i18n/' + name),
];
const read = name => fs.readFile(new URL('../../' + name, import.meta.url), 'utf8');
async function page(frame) {
  const [layout, panels, dialogs] = await Promise.all([frame, 'web/source-workspace/panels.html',
    'web/source-workspace/dialogs.html'].map(read));
  return layout.replace('<!-- source-panels -->', () => panels).replace('<!-- source-dialogs -->', () => dialogs);
}
export const sourceGrants = readOnly => ({
  canReadSource: () => true, canProposeSource: () => !readOnly,
  canReadLanguage: () => true, canProposeLanguage: () => !readOnly,
  canReadSearch: () => true, canProposeSearch: () => !readOnly,
});

function send(response, status, body) {
  if (response.destroyed) return;
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(body));
}

export async function startWorkspaceServer({ service, lese, base, frame, files, desktop = false, token = randomUUID(),
  commands = {}, errorCode = code => code }) {
  if (!token) throw sourceError(errorCode('workspace_request_invalid'), 400);
  const authenticate = createDesktopSession(token, { preview: true, desktop });
  const assets = new Map(shared.map(name => ['/' + name, name.startsWith('engine/') ? name : 'web/' + name]));
  for (const [url, source] of Object.entries(files)) assets.set('/' + url, source);
  const catalogs = new Map(lese.scopes.map(scope => [LESELANG_API_PATHS.catalog + '?scope=' + scope, scope]));
  const reads = new Map([['source', 'source'], ['search', 'search'], ['replace', 'replace'],
    ['language', 'language'], ['language/check', 'checkLanguage'],
    ['edit/batch', 'reviewBatch'], ['edit/review', 'reviewEdit']]);
  const edits = new Map([['edit/recovery', 'inspectRecovery'], ['edit/recover', 'recoverBatch'],
    ['edit/apply', 'applyEdit'], ['edit/result', 'editResult'], ['edit/previous', 'previousSource']]);
  let closing;
  const server = createServer(async (req, res) => {
    res.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    const controller = new AbortController();
    res.on('close', () => controller.abort());
    try {
      const url = new URL(req.url, 'http://127.0.0.1/');
      const path = url.pathname;
      if (path.startsWith('/__desktop/') && !path.startsWith('/__desktop/session/')
        && (!desktop || !['/__desktop/library', '/__desktop/preferences', '/__desktop/close-response'].includes(path))) {
        return send(res, 404, { errorCode: 'not_found' });
      }
      if (await authenticate(req, res, path)) return;
      if (closing) throw sourceError('workspace_closed', 409);
      if (req.method === 'GET' && path === '/') {
        const html = await page(frame);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(html);
      }
      if (req.method === 'GET' && assets.has(path)) {
        const file = assets.get(path);
        const type = file.endsWith('.html') ? 'text/html' : file.endsWith('.css') ? 'text/css' : 'text/javascript';
        const bytes = await fs.readFile(new URL('../../' + file, import.meta.url));
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
        return res.end(bytes);
      }
      if (req.method === 'GET' && catalogs.has(req.url)) {
        return send(res, 200, await lese.catalog(catalogs.get(req.url)));
      }
      if (url.search) throw sourceError('workspace_request_invalid', 400);
      const action = path.startsWith(base) ? path.slice(base.length) : null;
      if (req.method === 'GET' && action === 'project') return send(res, 200, { desktop, ...await service.inspect() });
      if (req.method === 'GET' && action === 'status') return send(res, 200, service.status());
      if (req.method !== 'POST') return send(res, 404, { errorCode: 'not_found' });
      if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) throw sourceError('workspace_request_invalid', 415);
      // JSON escaping may cost six bytes per character. The decoded file
      // budget is checked independently before accepting any draft.
      const batch = ['search', 'replace', 'edit/batch', 'language', 'language/check'].includes(action);
      const defaultMaxBytes = batch ? 6 * WORKSPACE_LIMITS.bytes + 65536
        : action === 'edit/review' ? 6 * SOURCE_LIMITS.sourceBytes + 4096 : undefined;
      const options = { signal: controller.signal };
      const body = await readRequestJsonBody(req, { strictUtf8: true, ...options, defaultMaxBytes });
      controller.signal.throwIfAborted();
      if (path === LESELANG_API_PATHS.run) return send(res, 200, await lese.run(body, options));
      if (action === 'review') {
        exact(body, []);
        return send(res, 200, { desktop, ...await service.inspect({ refresh: true }) });
      }
      if (reads.has(action)) return send(res, 200, await service[reads.get(action)](body, options));
      // The owner of an accepted write is the service, independent of HTTP.
      if (edits.has(action)) {
        const result = await service[edits.get(action)](body);
        return send(res, 200, result.project ? { desktop, ...result } : result);
      }
      if (action && Object.hasOwn(commands, action)) {
        const { status, handle } = commands[action];
        return send(res, status, await handle(body));
      }
      return send(res, 404, { errorCode: 'not_found' });
    } catch (error) {
      const status = error instanceof SyntaxError ? 400 : error.statusCode || 500;
      send(res, status, { errorCode: errorCode(error.errorCode || (status === 400 ? 'workspace_request_invalid' : 'workspace_host_failed')) });
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => { server.off('error', reject); resolve(); });
  });
  const port = server.address().port;
  return Object.freeze({
    port, url: 'http://127.0.0.1:' + port + '/__desktop/session/' + token,
    close() {
      if (!closing) {
        const stopped = new Promise(resolve => server.close(resolve));
        server.closeAllConnections();
        closing = Promise.all([stopped, lese.close(), service.close()]);
      }
      return closing;
    },
  });
}
