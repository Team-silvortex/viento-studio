// These harnesses supply bindings explicitly. Remove static imports and
// forwarding exports in the project's ESM style, leaving local declarations
// for each harness to expose. Test production imports separately with Node.
export function injectedModuleBody(source) {
  return source.replace(/^import [\s\S]*?from ['"][^'"]+['"];\r?\n/gm, '')
    .replace(/^export (?:\*|\{[^}]*\}) from ['"][^'"]+['"];\r?\n/gm, '');
}
