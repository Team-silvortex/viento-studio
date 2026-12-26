// A literal search works on the original text. Rows and display columns are
// one-based. Both offsets are UTF-16, one in the file and one in the visible
// row, so the host and a native text control can address the same occurrence.
const identifier = '[\\p{L}\\p{N}\\p{M}\\p{Pc}]';
const count = text => {
  let points = 0;
  for (const _ of text) points++;
  return points;
};

export function* literalMatches(content, { text, matchCase, wholeWord }) {
  if (!text || /[\r\n]/.test(text)) throw new RangeError('Expected one nonempty line');
  const literal = text.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g, '\\$&');
  const source = wholeWord ? '(?<!' + identifier + ')' + literal + '(?!' + identifier + ')' : literal;
  const pattern = new RegExp(source, matchCase ? 'gu' : 'giu');
  const newline = /\r\n?|\n/g;
  let base = content.charCodeAt(0) === 0xfeff ? 1 : 0, line = 1;
  let previous = base, column = 1;
  pattern.lastIndex = base;
  let next;
  for (const match of content.matchAll(pattern)) {
    const start = match.index, end = start + match[0].length;
    if (next === undefined) next = newline.exec(content);
    while (next && next.index < start) {
      line++;
      base = previous = newline.lastIndex;
      column = 1;
      next = newline.exec(content);
    }
    column += count(content.slice(previous, start));
    previous = start;
    const rowEnd = next?.index ?? content.length;
    let left = Math.max(base, start - 60), right = Math.min(rowEnd, end + 80);
    if (/[\udc00-\udfff]/.test(content.charAt(left))) left--;
    if (/[\ud800-\udbff]/.test(content.charAt(right - 1))) right++;
    yield { line, column, offset: start - base, start, text: match[0],
      prefix: (left > base ? '…' : '') + content.slice(left, start),
      suffix: content.slice(end, right) + (right < rowEnd ? '…' : '') };
  }
}

// Entries must be in source order, refer to this exact version and never
// overlap. Dollar signs, backslashes and the empty replacement are literal.
export function replaceMatches(content, hits, replacement) {
  const parts = [];
  let cursor = 0;
  for (const { start, text } of hits) {
    if (!Number.isSafeInteger(start) || start < cursor || !text || !content.startsWith(text, start)) {
      throw new RangeError('Source selection changed');
    }
    parts.push(content.slice(cursor, start), replacement);
    cursor = start + text.length;
  }
  parts.push(content.slice(cursor));
  return parts.join('');
}

// Literal replacement preserves row counts. Split distant changed rows
// into navigable runs without guessing alignment after line insertions.
export function changedRuns(diff) {
  if (diff.removed !== diff.added || diff.removed < 3 || diff.removed > 100000
    || diff.before.includes('\r') || diff.after.includes('\r')) return [diff];
  const before = diff.before.split('\n'), after = diff.after.split('\n'), runs = [];
  if (before.length !== diff.removed || after.length !== diff.added) return [diff];
  let start = 0;
  for (let i = 0; i <= before.length; i++) {
    if (before[i] !== after[i]) continue;
    if (start < i) {
      if (runs.length === 500) return [diff];
      runs.push({ line: diff.line + start, removed: i - start, added: i - start,
        before: before.slice(start, i).join('\n'), after: after.slice(start, i).join('\n') });
    }
    start = i + 1;
  }
  return runs.length > 1 ? runs : [diff];
}

// Both lists address the latest disk text. The disk side is the added
// side of an external edit and the removed side of the proposed edit.
export function firstExternalRun(proposed, external = []) {
  const index = proposed.findIndex(run => external.some(change =>
    run.line < change.line + Math.max(1, change.added) && change.line < run.line + Math.max(1, run.removed)));
  return Math.max(0, index);
}

// The owner decides when to confirm and save. Background tabs are kept in
// insertion order and survive a switch to a read-only resource.
export function createDraftSet() {
  const tabs = new Map();
  let serial = 0;
  function put(file) {
    const previous = tabs.get(file.path);
    const affectsSearch = file.text !== file.content || previous?.text !== previous?.content;
    if (affectsSearch && (!previous || previous.text !== file.text || previous.content !== file.content
      || previous.snapshotId !== file.snapshotId)) serial++;
    tabs.set(file.path, file);
  }
  const entries = () => [...tabs.values()];
  return {
    put, entries, get: path => tabs.get(path),
    changes: () => entries().filter(file => file.text !== file.content),
    remove(path) {
      const old = tabs.get(path);
      if (tabs.delete(path) && old.text !== old.content) serial++;
    },
    clear() { if (entries().some(file => file.text !== file.content)) serial++; tabs.clear(); },
    get revision() { return serial; },
  };
}
