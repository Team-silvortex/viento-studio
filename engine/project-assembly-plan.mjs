import { inspectProjectCharacterHealthReferences } from './project-character-health-diagnostics.mjs';
import { inspectProjectPlatformerCourseReferences } from './project-platformer-course-diagnostics.mjs';
import { inspectProjectMenuReferences } from './project-menu-diagnostics.mjs';
import { inspectProjectPauseReferences } from './project-pause-diagnostics.mjs';
import { inspectProjectSceneNavigationReferences } from './project-scene-navigation-diagnostics.mjs';
import { inspectProjectSceneRestartReferences } from './project-scene-restart-diagnostics.mjs';
import { inspectProjectSceneRetryReferences } from './project-scene-retry-diagnostics.mjs';
// Assemble complete existing scene plans without flattening scene-local state.
import { inspectProjectAssembly, validateProjectAssemblyDependencies } from './project-assembly.mjs';
import { createScene2DPlan } from './build-plan.mjs';
import { parseJsonSource, locateJsonSource } from './json-source.mjs';
import { canonicalJson } from './canonical-json.mjs';
import { inspectProjectInputMap } from './project-input-map.mjs';
import { inspectProjectInputActionReferences } from './project-input-action-diagnostics.mjs';

export function createProjectAssemblyPlan(observed, targetRef) {
  const { source, projection } = observed;
  const document = source.documents.find(item => item.record?.id === targetRef || item.sourcePath === targetRef);
  const parsed = document && parseJsonSource(document.content);
  const location = propertyPath => {
    const range = parsed?.ok && locateJsonSource(parsed, propertyPath, { nearest: true });
    return { objectId: document?.record?.id || null, sourcePath: document?.sourcePath || '',
      sourceRevision: document?.sourceRevision ?? null, propertyPath, ...(range ? { sourceRange: range } : {}) };
  };
  const fail = diagnostics => ({ ok: false, plan: null, diagnostics: diagnostics.map(item => ({ ...location(item.propertyPath || ''), ...item })) });
  if (!document?.record?.id || !document.sourcePath?.toLowerCase().endsWith('.json')) return fail([{
    severity: 'error', code: 'build_assembly_required', message: 'Select a registered JSON project assembly.', propertyPath: '',
  }]);
  const checked = inspectProjectAssembly(document.content);
  if (!checked.recognized || !checked.ok) return fail(checked.recognized ? checked.diagnostics : [{
    severity: 'error', code: 'build_assembly_invalid', message: 'Expected a project assembly declaration.', propertyPath: '',
  }]);
  const dependencies = validateProjectAssemblyDependencies(checked.value, document.record, source);
  if (dependencies.length) return fail(dependencies);
  const scenes = [], diagnostics = [], resources = new Map(), capabilities = new Set(['project.scenes']);
  for (const id of checked.value.sceneIds) {
    const result = createScene2DPlan(observed, id);
    if (!result.ok) { diagnostics.push(...result.diagnostics); continue; }
    scenes.push(result.plan);
    for (const capability of result.plan.requiredCapabilities) capabilities.add(capability);
    for (const resource of result.plan.resources) {
      const previous = resources.get(resource.id);
      if (previous && canonicalJson(previous) !== canonicalJson(resource)) diagnostics.push({
        severity: 'error', code: 'build_assembly_resource_conflict', message: 'A shared resource has inconsistent scene descriptors.',
        ...location('/sceneIds'), resourceId: resource.id,
      });
      else resources.set(resource.id, resource);
    }
  }
  if (resources.size > 128) diagnostics.push({ severity: 'error', code: 'build_assembly_limit',
    message: 'A project assembly can include at most 128 distinct resources.', ...location('/sceneIds') });
  if (diagnostics.length) return { ok: false, plan: null, diagnostics };
  const navigationDiagnostics = inspectProjectSceneNavigationReferences(scenes, source.documents);
  if (navigationDiagnostics.length) return { ok: false, plan: null, diagnostics: navigationDiagnostics };
  const retryDiagnostics = inspectProjectSceneRetryReferences(scenes, source.documents);
  if (retryDiagnostics.length) return { ok: false, plan: null, diagnostics: retryDiagnostics };
  const restartDiagnostics = inspectProjectSceneRestartReferences(scenes, source.documents);
  if (restartDiagnostics.length) return { ok: false, plan: null, diagnostics: restartDiagnostics };
  const courseDiagnostics = inspectProjectPlatformerCourseReferences(scenes, source.documents);
  if (courseDiagnostics.length) return { ok: false, plan: null, diagnostics: courseDiagnostics };
  const healthDiagnostics = inspectProjectCharacterHealthReferences(scenes, source.documents);
  if (healthDiagnostics.length) return { ok: false, plan: null, diagnostics: healthDiagnostics };
  const menuDiagnostics = inspectProjectMenuReferences(scenes, source.documents);
  if (menuDiagnostics.length) return { ok: false, plan: null, diagnostics: menuDiagnostics };
  const pauseDiagnostics = inspectProjectPauseReferences(scenes, source.documents);
  if (pauseDiagnostics.length) return { ok: false, plan: null, diagnostics: pauseDiagnostics };
  const input = checked.value.schemaVersion === 2 ? source.documents.find(item => item.record?.id === checked.value.inputMapId) : null;
  if (input) capabilities.add('project.input-map');
  const inputDocument = input ? inspectProjectInputMap(input.content) : null;
  const suggestions = inspectProjectInputActionReferences(scenes, inputDocument, source.documents, input);
  return { ok: true, plan: { format: 'viento-build-plan', schemaVersion: input ? 2 : 1, kind: 'project',
    projectId: source.workspace.id, worldId: projection.world.id, worldRevision: projection.world.revision,
    assembly: { objectId: document.record.id, sourcePath: document.sourcePath, sourceRevision: document.sourceRevision, title: checked.value.title },
    entrySceneId: checked.value.entrySceneId, scenes,
    ...(input ? { inputMap: { objectId: input.record.id, sourcePath: input.sourcePath, sourceRevision: input.sourceRevision, document: inputDocument } } : {}),
    resources: [...resources.values()].sort((a, b) => a.id.localeCompare(b.id)),
    requiredCapabilities: [...capabilities].sort(),
  }, diagnostics: suggestions };
}

export { validateProjectAssemblyPlan } from './project-assembly-plan-contract.mjs';
