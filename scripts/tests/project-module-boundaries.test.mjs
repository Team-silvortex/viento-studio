import test from 'node:test';
import assert from 'node:assert/strict';
import { dependencies, exclude } from './helpers/module-boundaries.mjs';
import { createProjectTaskReader } from '../lib/project-task-reader.mjs';

test('preview, assembly and observation models only depend on portable code', async () => {
  for (const file of ['source-workspace', 'source-language', 'source-declarations', 'source-contract', 'source-folder', 'source-limits', 'source-text', 'leselang-source', 'godot-project-preview', 'leselang-godot-source', 'godot-project-diagnostics', 'leselang-preview-result',
    'scene-preview-model', 'scene3d-preview-model', 'project-assembly-editor', 'project-build-observations',
    'editor-input-map', 'assembly-input-map-return', 'project-assembly-return', 'project-build-assembly-return',
    'build-review-session', 'build-report-navigation', 'build-repair-session']) {
    await exclude('engine/' + file + '.mjs', /^(?!engine\/|\.\.\/node_modules\/yaml\/|node_modules\/yaml\/|yaml$)/);
  }
  await exclude('engine/source-workspace.mjs', /godot|bevy|project-build|scene-|leselang/);
  await exclude('engine/scene-preview-model.mjs', /scene3d-|project-build-/);
  await exclude('engine/scene3d-preview-model.mjs', /scene-preview-model|project-build-/);
  await exclude('engine/project-assembly-editor.mjs', /project-build-|project-runtime-|backend-|scene3d-/);
  for (const name of ['assembly-input-map-return', 'project-build-assembly-return']) {
    await exclude('engine/' + name + '.mjs', /\/(?:editor-|project-assembly-|project-input-map|project-runtime-|backend-)/);
  }
  await exclude('engine/project-assembly-return.mjs', /\/(?:editor-|project-build-|project-runtime-|backend-)/);
  await exclude('engine/editor-input-map.mjs', /\/(?:project-assembly-|project-build-|editor-save|document-store)/);
  for (const name of ['build-review-session', 'build-report-navigation', 'build-repair-session']) {
    await exclude('engine/' + name + '.mjs', /\/(?:editor-|project-assembly-|project-runtime-|backend-|project-build-observations|document-store)/);
  }
  await exclude('engine/project-build-observations.mjs', /-preview-model|assembly-editor/);
});

test('source sessions, folder tools and the shared editor have no engine or build dependency', async () => {
  for (const entry of ['scripts/source-folder.mjs', 'scripts/lib/source-workspace.mjs',
    'scripts/lib/leselang-source-control.mjs', 'web/source-workspace/folder.js']) {
    await exclude(entry, /godot|bevy|project-build|scene-|project-task|\/backends\//);
  }
  await exclude('scripts/lib/source-workspace.mjs', /\/adapters\/|node:fs|node:path|node:child_process|leselang/);
  await exclude('scripts/lib/source-language.mjs', /\/adapters\/|node:fs|node:path|node:child_process|leselang|godot|bevy/);
  await exclude('web/source-workspace/shell.js', /^(?:scripts|node:)|\/adapters\//);
  const engineView = await dependencies('web/godot-preview/app.js');
  assert.ok(engineView.includes('web/source-workspace/shell.js'));
  assert.ok((await dependencies('scripts/lib/godot-preview-service.mjs')).includes('scripts/lib/source-workspace.mjs'));
});

test('assembly and preview panels never load the build dialog or a backend adapter', async () => {
  for (const file of ['app-project-assembly', 'app-assembly-input-map-return', 'app-input-map', 'app-scene-preview', 'app-scene3d-preview']) {
    await exclude('web/modules/' + file + '.js', /app-project-build\.js$|^scripts\/(?:adapters|backends)\//);
  }
});

test('artifact management and Lese task inspection cannot reach the build dispatcher', async () => {
  await exclude('scripts/lib/project-build-artifacts.mjs', /\/(?:project-build-service|node-project-build|node-runtime-case-suite|doc-api-service)\.mjs$/);
  await exclude('scripts/lib/leselang-task-service.mjs', /\/(?:project-build-service|project-build-artifacts|doc-api-service|leselang-service|node-world-commands)\.mjs$/);
  assert.deepEqual(await dependencies('scripts/lib/project-task-reader.mjs'), []);
});

test('the Lese task bridge selects only reads, limits output and never forwards host commands', () => {
  const calls = [];
  const reads = Object.fromEntries(['currentTask', 'readOutput', 'readDiagnostic', 'readDiagnosticChanges',
    'readDiagnosticSources', 'readDiagnosticIndices'].map(key => [key, (...args) => calls.push([key, ...args])]));
  const read = createProjectTaskReader({ ...reads, get command() { assert.fail('Execution port was requested'); } });
  read({ type: 'current' });
  read({ type: 'summary', jobId: 'A', eventLimit: 100 });
  read({ type: 'logs', jobId: 'A', logLimit: 99999, logAfter: 23 });
  read({ type: 'diagnostic', jobId: 'A', index: 4 });
  read({ type: 'diagnosticChanges', jobId: 'A', previousJobId: 'B' });
  read({ type: 'diagnosticSources', jobId: 'A', previousJobId: 'B' });
  const filters = { previousJobId: 'B', change: 'added', severity: 'warning', sourcePath: 'a.json' };
  read({ type: 'diagnosticIndices', jobId: 'A', ...filters, action: 'cancel' });
  for (const type of ['cancel', 'build', 'run', 'assembly-save', 'select-project']) assert.throws(() => read({ type }), TypeError);
  assert.deepEqual(calls, [
    ['currentTask'],
    ['readOutput', { jobId: 'A', logAfter: 0, eventAfter: 0, logLimit: 0, eventLimit: 0 }],
    ['readOutput', { jobId: 'A', logAfter: 23, eventAfter: 0, logLimit: 256, eventLimit: 0 }],
    ['readDiagnostic', 'A', 4], ['readDiagnosticChanges', 'A', 'B'], ['readDiagnosticSources', 'A', 'B'],
    ['readDiagnosticIndices', 'A', filters],
  ]);
});
