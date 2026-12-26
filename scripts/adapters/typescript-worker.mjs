import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { parentPort, workerData } from 'node:worker_threads';
import { LANGUAGE_LIMITS } from '../../engine/source-language.mjs';

// No project discovery, configuration, plugins or automatic package loading.
// The compiler can ask for the reviewed buffers and its own standard types.
function query(ts, { index, documents, action, offset }) {
  const root = '/workspace/';
  const files = new Map(documents.map(doc => [root + doc.path, doc]));
  const current = root + documents.find(doc => doc.index === index).path;
  const options = { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, allowJs: true,
    checkJs: true, types: [], lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'], noEmit: true,
    jsx: ts.JsxEmit.Preserve, moduleResolution: ts.ModuleResolutionKind.Bundler, skipLibCheck: true };
  const lib = ts.getDefaultLibFilePath(options), base = path.dirname(lib);
  const builtins = new Map();
  function readFile(name) {
    if (files.has(name)) return files.get(name).text;
    if (path.dirname(name) !== base || !/^lib\.[a-z0-9.]+\.d\.ts$/.test(path.basename(name))) return undefined;
    if (!builtins.has(name)) {
      try { builtins.set(name, fs.readFileSync(name, 'utf8')); }
      catch { builtins.set(name, undefined); }
    }
    return builtins.get(name);
  }
  const service = ts.createLanguageService({
    getCompilationSettings: () => options, getScriptFileNames: () => [...files.keys()],
    getScriptVersion: name => files.get(name)?.version ?? '0', getCurrentDirectory: () => root,
    getDefaultLibFileName: () => lib, readFile, fileExists: name => readFile(name) !== undefined,
    getScriptSnapshot(name) {
      const text = readFile(name);
      return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text);
    },
    useCaseSensitiveFileNames: () => true, getNewLine: () => '\n',
  });
  function location(file, span, label) {
    return { index: files.get(file).index, start: span.start, end: span.start + span.length, label };
  }
  try {
    const items = [];
    if (action === 'symbols') {
      const stack = [...(service.getNavigationTree(current).childItems ?? [])].reverse();
      while (stack.length && items.length <= LANGUAGE_LIMITS.items) {
        const entry = stack.pop();
        items.push(location(current, entry.nameSpan ?? entry.spans[0], entry.kind + ' ' + entry.text));
        if (entry.childItems) for (let i = entry.childItems.length - 1; i >= 0; i--) stack.push(entry.childItems[i]);
      }
      items.sort((a, b) => a.start - b.start);
    } else if (action === 'definition') {
      for (const found of service.getDefinitionAtPosition(current, offset) ?? []) {
        if (files.has(found.fileName)) items.push(location(found.fileName, found.textSpan, found.kind + ' ' + found.name));
      }
    } else if (action === 'diagnostics') {
      for (const entry of [...service.getSyntacticDiagnostics(current), ...service.getSemanticDiagnostics(current)]) {
        if (entry.start === undefined) continue;
        const label = 'TS' + entry.code + ' · ' + ts.flattenDiagnosticMessageText(entry.messageText, ' ');
        items.push({ ...location(current, entry, label), severity: ['warning', 'error', 'hint', 'info'][entry.category] });
        if (items.length > LANGUAGE_LIMITS.items) break;
      }
    } else if (action === 'format') {
      const settings = { ...ts.getDefaultFormatCodeSettings('\n'), indentSize: 2, tabSize: 2, convertTabsToSpaces: true };
      return { edits: service.getFormattingEditsForDocument(current, settings)
        .map(({ span, newText }) => ({ start: span.start, end: span.start + span.length, text: newText })) };
    }
    return { items };
  } finally { service.dispose(); }
}

if (parentPort && workerData?.library) {
  let compiler;
  try { compiler = createRequire(import.meta.url)(workerData.library); } catch {}
  parentPort.postMessage(compiler?.createLanguageService ? query(compiler, workerData) : { unavailable: true });
}
