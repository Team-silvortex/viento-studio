import { sourceError, SOURCE_LIMITS } from '../../engine/source-limits.mjs';

// Never serialize the parsed object. Replacing only whitespace keeps duplicate
// keys, order, numeric literals and escaped strings exactly as authored.
function format(text) {
  let output = '', depth = 0, previous = '';
  for (const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\],:]|[^\s{}\[\],:"]+/g)) {
    const open = previous === '{' || previous === '[';
    const close = token === '}' || token === ']';
    if (close) depth--;
    if ((open && !close) || previous === ',' || close && !open) output += '\n' + '  '.repeat(depth);
    else if (previous === ':') output += ' ';
    output += token;
    if (token === '{' || token === '[') depth++;
    if (output.length > SOURCE_LIMITS.sourceBytes) throw sourceError('workspace_language_limit');
    previous = token;
  }
  return output + (text.endsWith('\n') ? '\n' : '');
}

export const jsonLanguage = {
  id: 'json', languages: { json: 'json' }, actions: ['diagnostics', 'format'],
  analyze({ action, document: { index, text } }) {
    try { JSON.parse(text); }
    catch (error) {
      if (action === 'format') throw error;
      const position = / in JSON at position (\d+)/.exec(error.message);
      // V8 can include a source excerpt in its message. Omit that text.
      const label = position ? error.message.slice(0, position.index) : 'Invalid JSON';
      const start = position ? Number(position[1]) : error.message === 'Unexpected end of JSON input' ? text.length : 0;
      const end = Math.min(text.length, start + (text.codePointAt(start) > 0xffff ? 2 : 1));
      return { items: [{ index, start, end, severity: 'error', label }] };
    }
    if (action === 'diagnostics') return { items: [] };
    const formatted = format(text);
    return { edits: formatted === text ? [] : [{ start: 0, end: text.length, text: formatted }] };
  },
};
