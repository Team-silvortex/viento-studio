import fs from 'node:fs/promises';
import vm from 'node:vm';

// Share compiled code only. Every harness still has its own global object,
// closures, DOM, timers and injected collaborators.
const programs = new Map();
export async function loadDialogModule(runtime, url, names) {
  const key = JSON.stringify([url.href, names]);
  if (!programs.has(key)) {
    const source = (await fs.readFile(url, 'utf8'))
      .replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replace(/^export /gm, '');
    programs.set(key, new vm.Script(`(() => { ${source}\nObject.assign(globalThis, { ${names.join(', ')} }); })()`,
      { filename: url.pathname }));
  }
  programs.get(key).runInContext(runtime);
}
