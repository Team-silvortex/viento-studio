import test from 'node:test';
import assert from 'node:assert/strict';
import { dependencies, exclude } from './helpers/module-boundaries.mjs';
import { createProjectTaskReader } from '../lib/project-task-reader.mjs';

test('preview, assembly and observation models only depend on portable code', async () => {
  for (const file of ['source-workspace', 'source-language', 'source-declarations', 'source-contract', 'source-folder', 'source-limits', 'source-text', 'leselang-source', 'godot-project-preview', 'leselang-godot-source', 'godot-project-diagnostics', 'leselang-preview-result',
    'scene-preview-model', 'scene3d-preview-model', 'project-assembly-editor', 'project-build-observations',
    'project-playtest', 'project-playtest-reader', 'project-playtest-task',
    'editor-input-map', 'assembly-input-map-return', 'project-assembly-return', 'project-build-assembly-return',
    'project-build-reads', 'project-build-request', 'project-build-run',
    'project-replay-scope', 'project-physics2d-replay-review', 'build-review-session', 'build-report-navigation', 'build-repair-session']) {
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

test('plain data shared by project definitions and portable Lese messages has no imports', async () => {
  assert.deepEqual(await dependencies('engine/plain-data.mjs'), []);
});

test('reading a project or validating a rule declaration does not load a field editor or runtime', async () => {
  for (const entry of ['engine/project.mjs', 'engine/template-rules.mjs']) {
    await exclude(entry, /leselang|template-rule-(?:binding|port|trial)|workload-fields|^(?:scripts|web|node:)\b/);
  }
  for (const entry of ['engine/template-rule-binding.mjs', 'engine/template-rule-port.mjs', 'engine/template-rule-trial.mjs',
    'engine/leselang-field-rule.mjs', 'engine/leselang-workload-inspection.mjs']) {
    await exclude(entry, /^(?!engine\/)|leselang-model|project-build-|\/adapters\//);
  }
});

test('artifact management and Lese task inspection cannot reach the build dispatcher', async () => {
  await exclude('scripts/lib/project-build-artifacts.mjs', /\/(?:project-build-service|node-project-build|node-runtime-case-suite|doc-api-service)\.mjs$/);
  await exclude('scripts/lib/leselang-task-service.mjs', /\/(?:project-build-service|project-build-artifacts|doc-api-service|leselang-service|node-world-commands)\.mjs$/);
  assert.deepEqual(await dependencies('scripts/lib/project-task-reader.mjs'), []);
  await exclude('scripts/lib/project-build-documents.mjs', /project-build-service\.mjs$|node-project-build\.mjs$|leselang/);
  await exclude('engine/project-build-reads.mjs', /project-build-(?:run|request)\.mjs$|leselang/);
});

test('the Lese task bridge selects only reads, limits output and never forwards host commands', () => {
  const calls = [];
  const reads = Object.fromEntries(['currentTask', 'readOutput', 'readPlayer', 'readPlaytest', 'readDiagnostic', 'readDiagnosticChanges',
    'readDiagnosticSources', 'readSceneChanges', 'readDiagnosticIndices'].map(key => [key, (...args) => calls.push([key, ...args])]));
  const read = createProjectTaskReader({ ...reads, get command() { assert.fail('Execution port was requested'); } });
  read({ type: 'current' });
  read({ type: 'summary', jobId: 'A', eventLimit: 100 });
  read({ type: 'logs', jobId: 'A', logLimit: 99999, logAfter: 23 });
  read({ type: 'standalone', jobId: 'A', action: 'cancel' });
  read({ type: 'playtest', jobId: 'A', action: 'run' });
  read({ type: 'diagnostic', jobId: 'A', index: 4 });
  read({ type: 'diagnosticChanges', jobId: 'A', previousJobId: 'B' });
  read({ type: 'diagnosticSources', jobId: 'A', previousJobId: 'B' });
  read({ type: 'sceneChanges', jobId: 'A', previousJobId: 'B', action: 'build' });
  const filters = { previousJobId: 'B', change: 'added', severity: 'warning', sourcePath: 'a.json' };
  read({ type: 'diagnosticIndices', jobId: 'A', ...filters, action: 'cancel' });
  for (const type of ['cancel', 'build', 'run', 'assembly-save', 'select-project']) assert.throws(() => read({ type }), TypeError);
  assert.deepEqual(calls, [
    ['currentTask'],
    ['readOutput', { jobId: 'A', logAfter: 0, eventAfter: 0, logLimit: 0, eventLimit: 0 }],
    ['readOutput', { jobId: 'A', logAfter: 23, eventAfter: 0, logLimit: 256, eventLimit: 0 }],
    ['readPlayer', 'A'], ['readPlaytest', 'A'], ['readDiagnostic', 'A', 4], ['readDiagnosticChanges', 'A', 'B'], ['readDiagnosticSources', 'A', 'B'],
    ['readSceneChanges', 'A', 'B'], ['readDiagnosticIndices', 'A', filters],
  ]);
});

test('run editors can prepare input but cannot import siblings, job transport or the dialog', async () => {
  const panels = ['app-project-control', 'app-project-physics-replay', 'app-project-runtime-case'];
  for (const file of panels) {
    const name = 'web/modules/' + file + '.js';
    await exclude(name, /app-project-(?:build|run-inputs)\.js$|app-(?:doc-service|services)\.js$|^scripts\//);
    const imports = await dependencies(name);
    for (const sibling of panels.filter(other => other !== file)) {
      assert.ok(!imports.includes('web/modules/' + sibling + '.js'), file + ' depends on ' + sibling);
    }
  }
  await exclude('web/modules/app-project-run-inputs.js', /app-project-build\.js$|app-(?:doc-service|services)\.js$|^scripts\//);
});
