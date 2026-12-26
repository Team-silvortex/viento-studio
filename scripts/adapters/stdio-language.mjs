import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { sourceError } from '../../engine/source-limits.mjs';
import { languageCoordinates, invalidLanguageResult, LANGUAGE_LIMITS } from '../../engine/source-language.mjs';
import { openLanguageChannel } from './lsp-channel.mjs';

const unavailable = () => sourceError('workspace_language_unavailable');
const methods = {
  symbols: ['documentSymbol', 'documentSymbolProvider'], definition: ['definition', 'definitionProvider'],
  format: ['formatting', 'documentFormattingProvider'],
};
const uri = name => pathToFileURL(name).href;

function response(action, value, document, files, root) {
  const indexes = new Map();
  function span(doc, range) {
    if (!indexes.has(doc)) indexes.set(doc, languageCoordinates(doc.text));
    const { offset } = indexes.get(doc);
    const read = point => {
      if (!Number.isInteger(point?.line) || !Number.isInteger(point.character)) throw invalidLanguageResult();
      try { return offset({ line: point.line + 1, column: point.character + 1 }); }
      catch { throw invalidLanguageResult(); }
    };
    return { start: read(range?.start), end: read(range?.end) };
  }
  if (action === 'format') {
    return { edits: (value ?? []).map(edit => ({ ...span(document, edit.range), text: edit.newText })) };
  }
  const items = [];
  const pending = Array.isArray(value) ? [...value].reverse() : value ? [value] : [];
  while (pending.length && items.length <= LANGUAGE_LIMITS.items) {
    const row = pending.pop();
    if (action === 'diagnostics') {
      const severity = ['info', 'error', 'warning', 'info', 'hint'][row.severity ?? 0];
      const label = row.message.replaceAll(uri(root), '').replaceAll(root, '');
      items.push({ index: document.index, ...span(document, row.range), severity, label });
    } else if (action === 'symbols') {
      const location = row.location;
      if (location && files.get(location.uri) !== document) continue;
      items.push({ index: document.index, ...span(document, location?.range ?? row.selectionRange ?? row.range), label: row.name });
      if (Array.isArray(row.children)) for (let i = row.children.length - 1; i >= 0; i--) pending.push(row.children[i]);
    } else {
      const target = files.get(row.targetUri ?? row.uri);
      if (!target) continue; // No external file, workspace URI or library navigation.
      const range = span(target, row.targetSelectionRange ?? row.range);
      const label = target.text.slice(range.start, Math.min(range.start + 160, range.end)).trim().replace(/[\ud800-\udbff]$/, '');
      items.push({ index: target.index, ...range, label: label || target.path });
    }
  }
  return { items };
}

// Only trusted host configuration selects a server. Each query uses a new
// source-only mirror. No project database, build hooks, installed extensions,
// environment secrets, project configuration or compiler arguments are copied.
export function stdioLanguage({ id, executable, args = [], languages, options, waitForIndex = false, actions }) {
  if (!executable || !path.isAbsolute(executable)) return null;
  return { id, languages, actions, related: ['definition', 'diagnostics', 'symbols', 'format'],
    async analyze({ document, documents, action, offset, signal }) {
      const home = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-lsp-'));
      const root = path.join(home, 'source');
      const current = uri(path.join(root, document.path));
      const files = new Map();
      let channel, opened = false;
      try {
        for (const doc of documents) {
          signal.throwIfAborted();
          const name = path.resolve(root, doc.path);
          if (!name.startsWith(root + path.sep)) throw invalidLanguageResult();
          await fs.mkdir(path.dirname(name), { recursive: true });
          await fs.writeFile(name, doc.text, { signal, mode: 0o600, flag: 'wx' });
          files.set(uri(name), doc);
        }
        const ready = Promise.withResolvers(), published = Promise.withResolvers();
        channel = openLanguageChannel({ executable, args, cwd: root, signal,
          env: { HOME: home, TMPDIR: home, PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', RAYON_NUM_THREADS: '2' },
          notification(method, params) {
            if (method === 'experimental/serverStatus' && params.quiescent) ready.resolve();
            if (opened && method === 'textDocument/publishDiagnostics' && params.uri === current
              && (params.version == null || params.version === 1) && Array.isArray(params.diagnostics)) {
              published.resolve(params.diagnostics);
            }
          },
        });
        const initializationOptions = options?.({ root, documents, document }) ?? {};
        const { capabilities } = await channel.request('initialize', {
          processId: process.pid, rootUri: uri(root), workspaceFolders: [{ uri: uri(root), name: 'source' }],
          clientInfo: { name: 'Viento Studio' }, initializationOptions,
          capabilities: {
            general: { positionEncodings: ['utf-16'] }, window: { workDoneProgress: true },
            experimental: { serverStatusNotification: true },
            textDocument: { diagnostic: {}, documentSymbol: { hierarchicalDocumentSymbolSupport: true },
              publishDiagnostics: { versionSupport: true }, definition: { linkSupport: true } },
          },
        });
        if (capabilities.positionEncoding && capabilities.positionEncoding !== 'utf-16') throw unavailable();
        channel.notify('initialized', {});
        const textDocument = { uri: current };
        opened = true;
        channel.notify('textDocument/didOpen', { textDocument: { ...textDocument, languageId: document.languageId,
          version: 1, text: document.text } });
        if (waitForIndex) await channel.wait(ready.promise);
        let value;
        if (action === 'diagnostics' && capabilities.diagnosticProvider) {
          // An initial empty push can precede semantic analysis. Request a
          // full report after indexing when the server supports pull.
          const report = await channel.request('textDocument/diagnostic', { textDocument });
          if (report?.kind !== 'full' || !Array.isArray(report.items)) throw invalidLanguageResult();
          value = report.items;
        } else if (action === 'diagnostics') {
          if (waitForIndex) throw unavailable();
          value = await channel.wait(published.promise);
        } else {
          const [method, feature] = methods[action];
          if (!capabilities[feature]) throw unavailable();
          const params = { textDocument };
          if (action === 'definition') {
            const { line, column } = languageCoordinates(document.text).position(offset);
            params.position = { line: line - 1, character: column - 1 };
          }
          if (action === 'format') params.options = { tabSize: 2, insertSpaces: true };
          value = await channel.request('textDocument/' + method, params);
        }
        channel.notify('textDocument/didClose', { textDocument });
        return response(action, value, document, files, root);
      } finally {
        try { await channel?.close(); }
        finally { await fs.rm(home, { recursive: true, force: true }); }
      }
    },
  };
}

export const clangdLanguage = executable => stdioLanguage({
  id: 'clangd', executable, args: ['--background-index=0', '--enable-config=0', '--clang-tidy=0', '-j=2', '--log=error'],
  actions: ['symbols', 'definition', 'diagnostics', 'format'], languages: { c: 'c', h: 'cpp', cc: 'cpp', cpp: 'cpp', hpp: 'cpp' },
});

export const rustLanguage = executable => stdioLanguage({
  id: 'rust-analyzer', executable, languages: { rs: 'rust' }, actions: ['symbols', 'definition', 'diagnostics'],
  waitForIndex: true,
  options({ root, documents, document }) {
    const paths = new Set(documents.map(doc => doc.path));
    const primary = ['src/lib.rs', 'src/main.rs', 'lib.rs', 'main.rs'].find(name => paths.has(name)) ?? document.path;
    return { linkedProjects: [{ crates: [{ root_module: path.join(root, primary), edition: '2021', deps: [] }] }],
      cargo: { buildScripts: { enable: false } }, checkOnSave: false, procMacro: { enable: false }, numThreads: 2 };
  },
});
