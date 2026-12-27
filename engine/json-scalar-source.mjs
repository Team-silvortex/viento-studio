// UTF-16 splice plans for an already admitted JSON object. Callers validate
// their own keys, value types, byte limits and the result after editing.
import { parseJsonSource, locateJsonSource } from './json-source.mjs';

const whitespace = value => value === ' ' || value === '\t' || value === '\r' || value === '\n';
const pointer = name => '/' + name.replaceAll('~', '~0').replaceAll('/', '~1');
export function scalarObjectSource(content, validName, invalid) {
  const { root, rows } = objectMemberSource(content,
    (name, value) => validName(name) && ['boolean', 'number', 'string'].includes(typeof value), invalid);
  return { content, root, rows };
}

// Index top-level object members. The value spans also delimit complete
// arrays and objects, so nested punctuation need never be scanned here.
export function objectMemberSource(content, accept, invalid) {
  const parsed = parseJsonSource(content), root = locateJsonSource(parsed, '');
  if (!parsed.ok || !parsed.value || typeof parsed.value !== 'object' || Array.isArray(parsed.value) || !root?.exact || root.encoding !== 'utf-16') invalid();
  const rows = Object.entries(parsed.value).map(([name, value]) => {
    if (!accept(name, value)) invalid();
    const range = locateJsonSource(parsed, pointer(name));
    if (!range?.exact || range.encoding !== 'utf-16') invalid();
    return { name, type: typeof value, value, range };
  }).sort((left, right) => left.range.start - right.range.start);
  // JSON syntax/decoded keys have already been validated. Derive only member
  // starts between indexed values for comma-safe local deletion.
  let cursor = root.start + 1;
  for (const [index, row] of rows.entries()) {
    while (whitespace(content[cursor])) cursor++;
    if (index) {
      if (content[cursor++] !== ',') invalid();
      while (whitespace(content[cursor])) cursor++;
    }
    row.keyStart = cursor;
    if (content[cursor++] !== '"') invalid();
    while (cursor < row.range.start) {
      const character = content[cursor++];
      if (character === '\\') cursor++;
      else if (character === '"') break;
    }
    while (whitespace(content[cursor])) cursor++;
    if (content[cursor++] !== ':') invalid();
    while (whitespace(content[cursor])) cursor++;
    if (cursor !== row.range.start) invalid();
    cursor = row.range.end;
  }
  return { content, root, rows, parsed };
}
export function planScalarInsert(source, name, token) {
  const { content } = source;
  const last = source.rows.at(-1), at = last?.range.end ?? source.root.start + 1;
  const body = content.slice(source.root.start, source.root.end), multiline = /[\r\n]/.test(body);
  const eol = body.match(/\r\n|\r|\n/)?.[0] || '\n';
  const indent = source.rows.length ? content.slice(source.root.start + 1, source.rows[0].keyStart).match(/(?:\r\n|\r|\n)([\t ]*)$/)?.[1] ?? '  ' : '  ';
  const addition = (last ? ',' : '') + (multiline ? eol + indent : ' ') + JSON.stringify(name) + ': ' + token;
  return { start: at, end: at, insert: addition };
}

export function planScalarRemoval(source, index) {
  const row = source.rows[index], previous = source.rows[index - 1], following = source.rows[index + 1];
  const start = previous ? previous.range.end : row.keyStart;
  const end = previous || !following ? row.range.end : following.keyStart;
  return { start, end, insert: '' };
}

export function jsonStringOffsets(content, path, offsets, invalid) {
  const range = locateJsonSource(parseJsonSource(content), path);
  if (!range?.exact || range.encoding !== 'utf-16' || content[range.start] !== '"') invalid();
  // Each JSON escape in this already-validated string decodes to one UTF-16
  // code unit. Preserve alternative outer spellings (e.g. \u0022 vs \").
  let cursor = range.start + 1, decoded = 0;
  return offsets.map(offset => {
    if (!Number.isSafeInteger(offset) || offset < decoded) invalid();
    while (decoded < offset) {
      if (cursor >= range.end - 1) invalid();
      cursor += content[cursor] !== '\\' ? 1 : content[cursor + 1] === 'u' ? 6 : 2;
      decoded++;
    }
    return cursor;
  });
}
