// A tiny deterministic server used only by the transport tests.
import fs from 'node:fs';
import { languageFrames } from '../../adapters/lsp-channel.mjs';

const [, , mode, log] = process.argv;
// Some restricted Node hosts expose empty process streams for inherited
// pipes. Read and write the same child descriptors directly.
const input = fs.createReadStream(null, { fd: 0, autoClose: false });
const output = fs.createWriteStream(null, { fd: 1, autoClose: false });
const cwd = process.cwd();
const receipt = { cwd, entries: fs.readdirSync('.').sort() };
const record = () => fs.writeFileSync(log, JSON.stringify(receipt));
const send = payload => {
  const json = JSON.stringify({ jsonrpc: '2.0', ...payload });
  output.write('Content-Length: ' + Buffer.byteLength(json) + '\r\n\r\n' + json);
};
const range = (a, b) => ({ start: { line: 0, character: a }, end: { line: 0, character: b } });
let uri;
input.on('data', languageFrames(({ method, id, result, error, params }) => {
  if (method === 'initialize') {
    record();
    if (mode === 'exit') return process.exit(0);
    if (mode === 'cancel') return;
    if (mode === 'invalid-frame') return output.write('Content-Length: 1\r\n\r\n!');
    send({ id, result: { capabilities: { definitionProvider: true, documentFormattingProvider: true,
      positionEncoding: mode === 'encoding' ? 'utf-8' : 'utf-16' } } });
  } else if (method === 'textDocument/didOpen') {
    uri = params.textDocument.uri;
    if (mode !== 'result') return;
    receipt.text = params.textDocument.text;
    receipt.dependency = fs.readFileSync('lib one.js', 'utf8');
    for (const [version, message] of [[0, 'stale'], [1, 'actual']]) send({ method: 'textDocument/publishDiagnostics',
      params: { uri, version, diagnostics: [{ message, range: range(0, 1) }] } });
    send({ id: 'progress', method: 'window/workDoneProgress/create', params: {} });
    send({ id: 'applyEdit', method: 'workspace/applyEdit', params: { edit: {} } });
  } else if (method === 'textDocument/definition') {
    receipt.args = params.position;
    send({ id, result: [{ uri: 'file:///outside.js', range: range(0, 1) },
      { targetUri: new URL('lib%20one.js', uri).href, targetSelectionRange: range(4, 9) }] });
  } else if (method === 'textDocument/formatting') {
    const edit = { range: range(1, mode === 'invalid-range' ? 3000 : 5), newText: 'ignored' };
    send({ id, result: mode === 'overlap' ? [edit, edit] : [edit] });
  } else if (method === 'shutdown') send({ id, result: null });
  else if (method === 'exit') process.exit(0);
  else if (id === 'applyEdit' || id === 'progress') { receipt[id] = error ? error.code : result; record(); }
}));
