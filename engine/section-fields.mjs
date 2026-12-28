// A second editor projection when a text template has no scalar fields.
// Reuse parser boundaries so code, tables, nested sections and media stay
// opaque. The title is never a slot name, including on a title-only page.
export function sectionFields(source, blocks, add) {
  const heads = [];
  for (const [index, block] of blocks.entries()) {
    if (block.type === 'heading' && block.sourceRange) heads.push({ index, block });
  }
  const defaultNewline = source.match(/\r\n|\r|\n/)?.[0] || '\n';
  for (const [ordinal, { index, block }] of heads.entries()) {
    const next = heads[ordinal + 1];
    if (!block.title || next && next.block.level > block.level) continue;
    const body = block.level === 1;
    if (body && heads.length !== 1) continue;
    const count = (next?.index ?? blocks.length) - index - 1;
    const paragraph = blocks[index + 1];
    if (count > 1 || count === 1 && paragraph.type !== 'paragraph') continue;
    const [from, after] = block.sourceRange;
    const raw = source.slice(after, next?.block.sourceRange[0] ?? source.length);
    const trimmed = raw.trim(), value = trimmed.replace(/\r\n|\r/g, '\n');
    // Screenplays can put several dialogue cues or a cast list in one
    // paragraph. Never offer to replace those as a single-line slot.
    if (value.includes('\n') || value !== (count ? paragraph.text : '')) continue;
    const start = after + (trimmed ? raw.indexOf(trimmed) : 0);
    const label = body ? 'Body' : block.title;
    const field = { key: 'section/' + ordinal + '/' + block.level, group: '', label,
      kind: 'string', value, start, end: start + trimmed.length };
    if (!trimmed) {
      // Insert before the old separator. Preserve its whitespace and the
      // original final-newline convention even for adjacent headings.
      const ending = source.slice(from, after).match(/(?:\r\n|\r|\n)$/)?.[0];
      const nl = ending || defaultNewline;
      field.prefix = ending ? nl : nl + nl;
      field.suffix = next && !raw ? nl + nl : ending ? nl : '';
    }
    add(field, body);
  }
}
