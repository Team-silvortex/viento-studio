import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { isBuiltin } from 'node:module';
import { copyRuntimeInputs, isRuntimeInput, runtimeInputFiles } from '../../desktop/runtime-files.mjs';
import { assertAcyclic, dependencies } from './helpers/module-boundaries.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = file => fs.readFile(path.join(root, file), 'utf8');

test('desktop preparation includes host entry points, separate workers and public author commands', async () => {
  const host = await read('src-tauri/src/desktop_host.rs');
  const rust = [...host.matchAll(/runtime\.join\("(scripts\/[^"]+\.mjs)"\)/g)].map(match => match[1]);
  assert.ok(rust.length >= 3);
  const manifest = JSON.parse(await read('package.json'));
  const publicCommands = ['start', 'browse', 'rebuild', 'workspace', 'world', 'project:build',
    'scene:compose', 'scene:3d', 'film:render', 'film:delivery', 'leselang'];
  const cli = publicCommands.map(command => {
    const match = /^node (scripts\/\S+\.mjs)/.exec(manifest.scripts[command]);
    assert.ok(match, command);
    return match[1];
  });
  for (const file of [...rust, ...cli, 'scripts/game-progress.mjs', 'scripts/adapters/typescript-worker.mjs',
    'scripts/doc-site-server.mjs', 'scripts/browse-server.mjs', 'scripts/build-static-doc-site.mjs',
    'scripts/standardize-docs.mjs', 'scripts/vendor/leselang/LICENSE', 'scripts/lib/workspace-layout.json',
    'scripts/lib/project-templates.json', 'scripts/lib/media-format.mjs', 'scripts/lib/document-values.mjs']) {
    assert.ok(isRuntimeInput(file), file);
    await fs.access(path.join(root, file));
  }
});

async function runtimeGraph() {
  const graph = new Map();
  for (const file of await runtimeInputFiles(root)) {
    if (!/\.[cm]?js$/.test(file)) continue;
    const imports = await dependencies(file);
    graph.set(file, imports.map(name => name.startsWith('/i18n/') ? 'web' + name : name));
  }
  return graph;
}

test('all literal imports in shipped code resolve inside the runtime or its production dependencies', async () => {
  const { dependencies: production } = JSON.parse(await read('package.json'));
  for (const [file, imports] of await runtimeGraph()) {
    for (const name of imports) {
      if (isBuiltin(name) || Object.hasOwn(production, name)) continue;
      assert.ok(isRuntimeInput(name), file + ' imports an excluded module ' + name);
      await fs.access(path.join(root, name));
    }
  }
});

test('editor, shared engine and host keep the same dependency direction for eager and deferred imports', async () => {
  const graph = await runtimeGraph();
  for (const [file, imports] of graph) {
    for (const target of imports) {
      const edge = file + ' → ' + target;
      if (file.startsWith('engine/')) {
        assert.doesNotMatch(target, /^(web|scripts)\//, edge);
        assert.ok(!isBuiltin(target), edge);
      }
      if (file.startsWith('web/')) {
        assert.ok(!isBuiltin(target), edge);
        assert.doesNotMatch(target, /^scripts\//, edge);
      }
      // Desktop preferences and export share translations, never UI widgets.
      if (file.startsWith('scripts/') && target.startsWith('web/')) {
        assert.match(target, /^web\/i18n\/(messages|languages)\.js$/, edge);
      }
    }
  }
  assertAcyclic(graph);
});

test('an import loop reports the loop itself, ignoring shared leaves and unrelated callers', () => {
  const graph = new Map([['entry', ['a', 'b']], ['a', ['b', 'leaf']], ['b', ['leaf']], ['leaf', []]]);
  assertAcyclic(graph);
  graph.get('b').push('a');
  assert.throws(() => assertAcyclic(graph), { message: 'Module cycle: a → b → a' });
  assert.throws(() => assertAcyclic(new Map([['one', ['one']]])), { message: 'Module cycle: one → one' });
});

test('copying runtime inputs keeps project data, generated builds and maintenance scripts out', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-runtime-inputs-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const source = path.join(dir, 'source'), output = path.join(dir, 'out');
  const included = ['engine/studio-core.wasm', 'web/app.js', 'schemas/scene.json',
    'scripts/lib/next-inspection.mjs', 'scripts/backends/bevy-rust/src/lib.rs', 'scripts/desktop-server.mjs'];
  const excluded = ['web/data/story.json', 'engine/.cache/old.js', 'scripts/check-project.mjs',
    'scripts/tests/helpers/run-app-tests.mjs', 'scripts/next-maintenance-tool.mjs',
    'scripts/backends/bevy-rust/target/release/demo', 'scripts/lib/node_modules/vendor/index.js'];
  for (const file of [...included, ...excluded]) {
    await fs.mkdir(path.dirname(path.join(source, file)), { recursive: true });
    await fs.writeFile(path.join(source, file), file);
  }
  await copyRuntimeInputs(source, output);
  for (const file of included) assert.equal(await fs.readFile(path.join(output, file), 'utf8'), file);
  for (const file of excluded) await assert.rejects(fs.access(path.join(output, file)), { code: 'ENOENT' });
});
