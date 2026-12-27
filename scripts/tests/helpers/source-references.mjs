import { parse } from 'acorn';

function literal(node) {
  if (typeof node?.value === 'string') return node.value;
  if (node?.type === 'TemplateLiteral' && !node.expressions.length) return node.quasis[0].value.cooked;
}

// Reuse the same syntax walk for strict architecture rules and optional test
// discovery. Only the latter follows fixtures and UI harness names.
export function sourceReferences(source, { tests = false, staticOnly = false } = {}) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', allowHashBang: true });
  const references = [];
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration', 'ImportExpression'].includes(node.type)) {
      const value = literal(node.source);
      if (value && !(staticOnly && node.type === 'ImportExpression')) references.push({ kind: 'import', value });
    } else if (tests && node.type === 'NewExpression' && node.callee.name === 'URL') {
      const [name, base] = node.arguments;
      const value = literal(name);
      if (value?.startsWith('.') && base?.object?.type === 'MetaProperty' && base.property?.name === 'url') {
        references.push({ kind: 'fixture', value });
      }
    } else if (tests && node.type === 'CallExpression' && node.callee.name === 'dialogHarness') {
      const name = literal(node.arguments[0]);
      if (/^app-[a-z0-9-]+$/.test(name)) references.push({ kind: 'dialog', value: 'web/modules/' + name + '.js' });
    }
    for (const child of Object.values(node)) visit(child);
  }
  visit(ast);
  return references;
}
