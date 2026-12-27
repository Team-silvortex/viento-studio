// Compile once per query. Dialogs mutate during tests, so search the current
// tree in document order and never retain matches between interactions.
function compilePart(selector) {
  const tag = selector.match(/^[\w-]+/)?.[0].toUpperCase();
  const id = selector.match(/#([\w-]+)/)?.[1];
  const classes = [...selector.matchAll(/\.([\w-]+)/g)].map(match => match[1]);
  const checked = selector.includes(':checked');
  const attributes = [...selector.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)];
  return node => (!tag || node.tagName === tag) && (!id || node.id === id)
    && classes.every(name => node.classList.contains(name))
    && (!checked || node.checked)
    && attributes.every(([, name, value]) => value === undefined ? node.getAttribute(name) !== null : node.getAttribute(name) === value);
}

export function compileSelector(selector) {
  const id = /^#([\w-]+)$/.exec(selector)?.[1];
  if (id) return node => node.id === id;
  const parts = selector.split(',').map(part => compilePart(part.trim()));
  return parts.length === 1 ? parts[0] : node => parts.some(matches => matches(node));
}

export function firstDescendant(root, matches) {
  for (const child of root.children) {
    if (matches(child)) return child;
    const found = firstDescendant(child, matches);
    if (found) return found;
  }
  return null;
}

export function allDescendants(root, matches, result = []) {
  for (const child of root.children) {
    if (matches(child)) result.push(child);
    allDescendants(child, matches, result);
  }
  return result;
}
