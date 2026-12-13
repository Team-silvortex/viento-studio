import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parse } from 'acorn';

const root = new URL('../../../', import.meta.url);
const edges = new Map();

// Walk imports and re-exports, including literal dynamic imports. A utility
// importing an adapter indirectly creates the same dependency as a direct one.
export async function dependencies(file) {
  if (edges.has(file)) return edges.get(file);
  const url = new URL(file, root);
  const ast = parse(await readFile(url, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module' });
  const imports = [];
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration', 'ImportExpression'].includes(node.type)
        && typeof node.source?.value === 'string') {
      const name = node.source.value;
      if (name.startsWith('.')) {
        const target = new URL(name, url);
        assert.ok(target.href.startsWith(root.href), file + ' imports ' + name);
        imports.push(target.href.slice(root.href.length));
      } else imports.push(name);
    }
    for (const child of Object.values(node)) visit(child);
  }
  visit(ast);
  edges.set(file, imports);
  return imports;
}

export async function exclude(entry, forbidden) {
  const paths = new Map([[entry, entry]]);
  for (const [file, via] of paths) {
    if (!/^(engine|web|scripts)\//.test(file)) continue;
    for (const name of await dependencies(file)) {
      const path = via + ' → ' + name;
      assert.doesNotMatch(name, forbidden, path);
      if (!paths.has(name)) paths.set(name, path);
    }
  }
}
