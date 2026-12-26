export function node(tag, text, className = '') {
  const result = document.createElement(tag);
  result.className = className;
  result.textContent = text;
  return result;
}

// Highlight only tokens. All authored content, including file names, stays text.
export function renderLine(row, text, links, tokens) {
  if (!tokens || text.length > 2048) { row.textContent = text; return; }
  let cursor = 0;
  for (const part of text.matchAll(tokens)) {
    if (cursor !== part.index) row.append(text.slice(cursor, part.index));
    const value = part[0];
    const quoted = /^["']/.test(value);
    const index = quoted ? links?.get(value.slice(1, -1)) : undefined;
    if (index !== undefined) {
      const button = node('button', value.slice(1, -1), 'reference');
      button.dataset.reference = index;
      row.append(value[0], button, value.at(-1));
    } else {
      row.append(node('span', value, value[0] === '#' || value.startsWith('//') ? 'comment' : quoted ? 'string'
        : /^\d/.test(value) ? 'number' : 'keyword'));
    }
    cursor = part.index + value.length;
  }
  if (cursor < text.length) row.append(text.slice(cursor));
}
