import { joinSourceParts, sourceFormat } from './source-text.mjs';

const normalizeNewlines = (text) => text.replace(/\r\n|\r/g, '\n');
const linesOf = text => text.match(/[^\r\n]*(?:\r\n|\r|\n|$)/g)?.filter(Boolean) || [];

// A parser can add a comma to a line that now looks like an older row.
// For each exceptional spelling, keep just its breaks in document order.
// The caller verifies both sides of the edit.
export function insertedLineEndings(projected, expected, previous, { before, after, start } = {}) {
  // The older copy may still be in the unchanged prefix at insertion
  // time, so even an exact projection can hide two different endings.
  let duplicate;
  if (after?.[start] === ',' && expected.includes('\r')) {
    const key = after.slice(after.lastIndexOf('\n', start - 1) + 1, after.indexOf('\n', start) + 1);
    if (key && (before.startsWith(key) || before.includes('\n' + key))) duplicate = key;
  }
  if (projected === expected && !duplicate) return previous;
  const hints = new Map(), supplied = linesOf(expected);
  if (projected !== expected) {
    const actual = linesOf(projected);
    for (const [i, line] of supplied.entries()) {
      if (actual[i] === line) continue;
      const key = normalizeNewlines(line);
      if (key.trim() && key.endsWith('\n')) hints.set(key, []);
    }
  }
  const checkDuplicate = duplicate && !hints.has(duplicate);
  if (checkDuplicate) hints.set(duplicate, []);
  for (const line of supplied) {
    const key = normalizeNewlines(line);
    hints.get(key)?.push(line.slice(key.length - 1));
  }
  if (checkDuplicate) {
    const endings = hints.get(duplicate);
    if (endings.every(ending => ending === endings[0])) hints.delete(duplicate);
  }
  if (!hints.size) return previous;
  for (const [key, endings] of previous || []) if (!hints.has(key)) hints.set(key, endings);
  return hints;
}

// An unrelated edit can move a duplicate in or out of the common prefix.
// Count across the entire input and skip hints if the count has changed.
function matchInsertedEndings(edited, start, hints) {
  const matches = new Map();
  if (!hints?.size) return matches;
  for (const [i, line] of edited.entries()) {
    const endings = hints.get(line);
    if (!endings) continue;
    if (!matches.has(line)) matches.set(line, { endings, count: 0, next: 0 });
    const match = matches.get(line);
    match.count++;
    if (i < start) match.next++;
  }
  return matches;
}

// Textarea values always use LF. Keep the source's untouched lines byte-exact.
function serializeSourceDraft(source, value, preferredNewline, inserted) {
  const display = normalizeNewlines(value);
  const newline = source.match(/\r\n|\r|\n/)?.[0] || preferredNewline || '\n';
  if (newline === '\n' && !source.includes('\r')) return display;
  if (display === normalizeNewlines(source)) return source;
  if (!sourceFormat(source).mixed) return display.replace(/\n/g, newline);
  const original = linesOf(source);
  const edited = display.match(/[^\n]*(?:\n|$)/g)?.filter(Boolean) || [];
  let start = 0;
  while (start < original.length && start < edited.length && normalizeNewlines(original[start]) === edited[start]) start += 1;
  let end = 0;
  while (end < original.length - start && end < edited.length - start
    && normalizeNewlines(original[original.length - 1 - end]) === edited[edited.length - 1 - end]) end += 1;
  // Two edits can shift an untouched passage even if the total line count
  // stays the same. Match equal occurrences in order inside the changed
  // range only. An added duplicate must not inherit an arbitrary delimiter.
  const matches = new Map();
  for (let i = start; i < original.length - end; i++) {
    const key = normalizeNewlines(original[i]);
    if (!matches.has(key)) matches.set(key, { indices: [], count: 0, next: 0 });
    matches.get(key).indices.push(i);
  }
  const middle = edited.slice(start, edited.length - end);
  const supplied = matchInsertedEndings(edited, start, inserted);
  for (const line of middle) {
    const match = matches.get(line);
    if (match) match.count++;
  }
  // An extra copy elsewhere changes the count of a repeated line. Restore
  // only intact runs between two unique lines with the same displacement.
  const parts = [], claimed = new Set();
  let anchor;
  for (const [index, line] of middle.entries()) {
    const match = matches.get(line);
    if (match?.count === 1 && match.indices.length === 1) {
      const offset = match.indices[0] - index;
      if (anchor?.offset === offset) {
        for (let i = anchor.index + 1; i < index; i++) {
          parts[i] = original[i + offset];
          claimed.add(i + offset);
        }
      }
      anchor = { index, offset };
    } else if (anchor && normalizeNewlines(original[index + anchor.offset] ?? '') !== line) {
      anchor = null;
    }
  }
  // A reused LF blank (even at the start of the suffix) would merge
  // with a preceding CR. Fix the edited or moved row, never an unchanged CR.
  const keepPart = (index, raw) => {
    parts[index] = raw;
    if (!index || !raw.startsWith('\n') || !parts[index - 1].endsWith('\r')) return;
    const row = start + index - 1;
    if (parts[index - 1] === original[row]) return;
    const keepLF = original.length === edited.length && original[row + 1] === '\n'
      && original[row].endsWith('\n') && !original[row].endsWith('\r\n');
    parts[index - 1] = keepLF ? middle[index - 1] : parts[index - 1] + '\n';
  };
  for (const [index, line] of middle.entries()) {
    const hint = supplied.get(line);
    const ending = hint && hint.count === hint.endings.length ? hint.endings[hint.next++] : newline;
    if (parts[index] !== undefined) continue;
    const match = matches.get(line);
    if (match && match.count === match.indices.length) {
      while (claimed.has(match.indices[match.next])) match.next++;
      keepPart(index, original[match.indices[match.next++]]);
    } else if (original.length === edited.length && !claimed.has(start + index) && normalizeNewlines(original[start + index]) === line) {
      keepPart(index, original[start + index]);
    } else parts[index] = line.replace(/\n$/, ending);
  }
  keepPart(middle.length, original.slice(original.length - end).join(''));
  parts.unshift(original.slice(0, start).join(''));
  return joinSourceParts(parts);
}

export function draftBlockType(value) {
  // Live controls can still contain boundary rows. The splitter moves
  // them outside the block when the document is reopened.
  const text = value.replace(/^(?:[ \t]*\n)+/, '');
  if (/^\s*(`{3,}|~{3,})/.test(text)) return 'code';
  if (/^\s*(?:!audio|!video|!)\[/.test(text)) return 'media';
  if (/^#{1,6}[^\S\n]/.test(text)) return 'heading';
  if (/^\s*(?:[-*+] |\d+[.)] )/.test(text)) return 'list';
  if (/^\s*\|/.test(text)) return 'table';
  if (!text.trimEnd().includes('\n') && /^[^：:]+[：:]/.test(text)) return 'kv';
  return 'text';
}

// Editing must use the current source, never the lossy display/index parser.
function createBlockDraft(source = '') {
  const blocks = [];
  // Keep the file signature outside the first editable block and its fence.
  // Any further U+FEFF belongs to the author's text.
  const signature = source.startsWith('\uFEFF') ? '\uFEFF' : '';
  let prefix = signature;
  let body = '';
  let fence = null;
  const flush = () => {
    if (!body) return;
    const ending = body.match(/(?:\r\n|\r|\n)$/)?.[0] || '';
    const original = ending ? body.slice(0, -ending.length) : body;
    const value = normalizeNewlines(original);
    blocks.push({ type: draftBlockType(value), prefix, original, value, ending });
    prefix = '';
    body = '';
  };
  for (const line of source.slice(signature.length).match(/[^\r\n]*(?:\r\n|\r|\n|$)/g) || []) {
    if (!line) continue;
    if (!fence && /^[\t ]*(?:\r\n|\r|\n)$/.test(line)) {
      flush();
      prefix += line;
      continue;
    }
    body += line;
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})([^\r\n]*)/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = null;
    }
  }
  flush();
  if (!blocks.length) {
    blocks.push({ type: 'text', prefix, original: '', value: '', ending: '' });
    prefix = '';
  }
  return {
    blocks,
    trailing: prefix,
    newline: source.match(/\r\n|\r|\n/)?.[0] || '\n',
  };
}

function serializeBlockDraft(draft, values = draft.blocks.map((block) => block.value)) {
  const parts = [];
  draft.blocks.forEach((block, index) => {
    const value = values[index] ?? block.value;
    const content = value === block.value ? block.original : serializeSourceDraft(block.original, value, draft.newline);
    parts.push(block.prefix, content, block.ending);
  });
  parts.push(draft.trailing);
  return joinSourceParts(parts);
}

export { createBlockDraft, serializeBlockDraft, serializeSourceDraft };
