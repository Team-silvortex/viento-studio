import { SOURCE_LIMITS, sourceError } from './source-limits.mjs';

const encoding = new TextEncoder();
const bom = '\ufeff';
const withoutBom = text => text.startsWith(bom) ? text.slice(1) : text;
const separators = /\r\n|\r|\n/g;

export function checkSourceText(text) {
  if (typeof text !== 'string' || text.includes('\0') || /[\ud800-\udfff]/u.test(text)) {
    throw sourceError('workspace_source_encoding');
  }
  if (text.length > SOURCE_LIMITS.sourceBytes || encoding.encode(text).byteLength > SOURCE_LIMITS.sourceBytes) {
    throw sourceError('workspace_project_limit');
  }
  return text;
}

export function sourceFormat(text) {
  const first = text.match(/\r\n|\r|\n/)?.[0] || '\n';
  const endings = [];
  if (text.includes('\r\n')) endings.push('CRLF');
  if (/(?:^|[^\r])\n/.test(text)) endings.push('LF');
  if (/\r(?!\n)/.test(text)) endings.push('CR');
  return { bom: text.startsWith(bom), first, mixed: endings.length > 1, label: (text.startsWith(bom) ? 'UTF-8 BOM' : 'UTF-8')
    + ' · ' + (endings.join(' / ') || 'LF') };
}

// A text diff normalizes newlines. Two files can also have the same format
// label while different rows use CRLF. Compare breaks at shared row numbers,
// independently of the visible text range. Keep only the first example.
export function sourceReviewFormat(before, after) {
  const original = sourceFormat(before), candidate = sourceFormat(after);
  const result = { originalFormat: original.label, candidateFormat: candidate.label };
  if (before === after || !original.mixed && !candidate.mixed && original.first === candidate.first) return result;
  const left = before.matchAll(separators), right = after.matchAll(separators);
  const label = value => value === '\n' ? 'LF' : value === '\r' ? 'CR' : 'CRLF';
  for (let line = 1; ; line++) {
    const a = left.next().value, b = right.next().value;
    if (!a || !b) break;
    if (a[0] === b[0]) continue;
    result.lineEndings ??= { count: 0, line, before: label(a[0]), after: label(b[0]) };
    result.lineEndings.count++;
  }
  return result;
}

// Text areas use LF and omit a leading signature. Keep the exact file in the
// draft. Reapply only the edited lines, keeping both untouched runs intact.
export const displaySource = text => withoutBom(text).replace(/\r\n?/g, '\n');

// Each part ends at a complete character or newline. If an edit leaves a
// CR next to an independent LF, encode the two breaks as CR followed by CRLF.
export function joinSourceParts(parts) {
  let output = '', afterCR = false;
  for (const part of parts) {
    if (!part) continue;
    if (afterCR && part.startsWith('\n')) output += '\r';
    output += part;
    afterCR = part.endsWith('\r');
  }
  return output;
}

function ranges(before, after) {
  const old = before.split('\n'), next = after.split('\n');
  let start = 0, end = old.length, stop = next.length;
  while (start < end && start < stop && old[start] === next[start]) start++;
  while (end > start && stop > start && old[end - 1] === next[stop - 1]) { end--; stop--; }
  return { old, next, start, end, stop };
}

export function sourceFromInput(current, input, baseline = current) {
  const format = sourceFormat(current);
  const prefix = format.bom ? bom : '';
  const text = input.replace(/\r\n?/g, '\n');
  if (!format.mixed) return prefix + (format.first === '\n' ? text : text.replace(/\n/g, format.first));
  const previous = displaySource(current);
  if (previous === text) return current;
  const { old, next, start, end, stop } = ranges(previous, text);
  let endings = current.match(separators);
  // A draft can temporarily need CR + CRLF to represent an empty row.
  // Reuse the saved LF when filling it, only if every break still aligns
  // and the only differences are these protected empty rows.
  if (end === stop && current !== baseline && current.includes('\r\r\n')) {
    const saved = baseline.match(separators);
    if (saved?.length === endings.length && saved.every((ending, i) => ending === endings[i]
      || old[i] === '' && saved[i - 1] === '\r' && ending === '\n' && endings[i] === '\r\n')) endings = saved;
  }
  const fallback = endings[start] ?? endings[start - 1] ?? format.first;
  return prefix + joinSourceParts(next.map((line, i) => {
    if (i === next.length - 1) return line;
    const original = i < start ? i : i >= stop ? end + i - stop : i === stop - 1 && end > start ? end - 1 : i < end ? i : -1;
    return line + (endings[original] ?? fallback);
  }));
}

export function changeRegion(before, after) {
  const { old, next, start, end, stop } = ranges(displaySource(before), displaySource(after));
  if (before !== after && start === end && start === stop) {
    // Make a pure encoding or line-ending change visible in review JSON.
    return { line: 1, removed: old.length, added: next.length, before, after };
  }
  return { line: start + 1, removed: end - start, added: stop - start,
    before: old.slice(start, end).join('\n'), after: next.slice(start, stop).join('\n') };
}

// A line proposal never normalizes other lines, the BOM or the final newline.
export function replaceSourceLine(content, line, expected, replacement) {
  checkSourceText(content);
  if (!Number.isSafeInteger(line) || line < 1 || typeof expected !== 'string' || typeof replacement !== 'string'
    || /[\r\n]/.test(expected) || /[\r\n]/.test(replacement)) throw sourceError('workspace_request_invalid', 400);
  let offset = content.startsWith(bom) ? 1 : 0;
  let index = 1;
  for (const match of content.matchAll(separators)) {
    if (line === index) break;
    offset = match.index + match[0].length;
    index++;
  }
  if (line !== index || !content.startsWith(expected, offset)
    || !['', '\r', '\n'].includes(content.charAt(offset + expected.length))) throw sourceError('workspace_source_changed', 409);
  if (expected === replacement) throw sourceError('workspace_edit_unchanged', 409);
  return checkSourceText(joinSourceParts([content.slice(0, offset), replacement, content.slice(offset + expected.length)]));
}
