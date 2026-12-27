import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sourceReferences } from './source-references.mjs';

const root = new URL('../../../', import.meta.url);
const allEdges = new Map(), staticEdges = new Map();

// Walk imports and re-exports, including literal dynamic imports. A utility
// importing an adapter indirectly creates the same dependency as a direct one.
// Use staticOnly solely for startup paths. Default checks also follow lazy loads.
export async function dependencies(file, { staticOnly = false } = {}) {
  const edges = staticOnly ? staticEdges : allEdges;
  if (edges.has(file)) return edges.get(file);
  const url = new URL(file, root);
  const imports = sourceReferences(await readFile(url, 'utf8'), { staticOnly }).map(({ value: name }) => {
    if (!name.startsWith('.')) return name;
    const target = new URL(name, url);
    assert.ok(target.href.startsWith(root.href), file + ' imports ' + name);
    return target.href.slice(root.href.length);
  });
  edges.set(file, imports);
  return imports;
}

export async function exclude(entry, forbidden, options) {
  const paths = new Map([[entry, entry]]);
  for (const [file, via] of paths) {
    if (!/^(engine|web|scripts|mobile|desktop\/ui)\//.test(file)) continue;
    for (const name of await dependencies(file, options)) {
      const path = via + ' → ' + name;
      assert.doesNotMatch(name, forbidden, path);
      if (!paths.has(name)) paths.set(name, path);
    }
  }
}

// Follow both eager and literal deferred imports. Even when an edge is lazy
// it can make a host reachable from its own dependencies.
export function assertAcyclic(graph) {
  const complete = new Set(), stack = [];
  function visit(file) {
    if (complete.has(file) || !graph.has(file)) return;
    const start = stack.indexOf(file);
    if (start !== -1) assert.fail('Module cycle: ' + [...stack.slice(start), file].join(' → '));
    stack.push(file);
    for (const target of graph.get(file)) visit(target);
    stack.pop();
    complete.add(file);
  }
  for (const file of graph.keys()) visit(file);
}
