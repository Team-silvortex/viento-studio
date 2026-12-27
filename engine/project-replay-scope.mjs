// The caller supplies the currently matched build. Only the active scene's
// reviewed plan may provide a fallback budget before a build exists.
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);

function projectEntry(build, capabilities) {
  const source = build?.controlSourcePath;
  return Boolean(capabilities?.includes('project.control-replay') && build?.controlReplayAvailable === true
    && build.controlSceneId === build.entrySceneId && uuid(build.controlSceneId)
    && typeof source === 'string' && source.length > 0 && source.length <= 4096
    && !/[\\\0]/.test(source) && !source.startsWith('/') && !/^[A-Za-z]:\//.test(source)
    && !source.split('/').includes('..') && source.split('/').some(part => part && part !== '.')
    && !source.split('/').filter(part => part && part !== '.').join('/').startsWith('.')
    && Number.isSafeInteger(build.controlActorCount) && build.controlActorCount >= 1 && build.controlActorCount <= 128
    && [1, 2].includes(build.controlPlanSchemaVersion));
}

function readTargets(build, actorCount) {
  if (!Array.isArray(build?.controlTargets)
    || build.controlTargets.length < 1 || build.controlTargets.length > 128
    || Number.isSafeInteger(actorCount) && build.controlTargets.length !== actorCount) return [];
  const seen = new Set(), targets = [];
  for (const target of build.controlTargets) {
    if (!target || typeof target !== 'object' || Array.isArray(target) || !uuid(target.instanceId) || !uuid(target.objectId)
      || typeof target.name !== 'string' || seen.has(target.instanceId)) return [];
    seen.add(target.instanceId); targets.push(target);
  }
  return targets;
}

export function projectReplayScope({ backend, headless, project, build, targetId, scene, plan }) {
  const capabilities = backend?.capabilities;
  const control = Boolean(headless && capabilities?.includes('runtime.control-replay')
    && (!project || projectEntry(build, capabilities)));
  const instances = control && Boolean(capabilities?.includes('runtime.control-replay.instances'));
  const version = project ? build?.controlPlanSchemaVersion : build?.planSchemaVersion;
  const count = project ? build?.controlActorCount : build?.actorCount;
  const sceneSupported = !project && version === undefined
    ? !Number.isSafeInteger(plan?.behaviorBindingCount)
    : (!project || build?.controlReplayAvailable === true) && [1, 2].includes(version);
  // A global program can check individual actors even when per-instance *input*
  // is unsupported. Both modes still need a complete, unique target inventory.
  const targets = control && version === 2 ? readTargets(build, count) : [];
  const frozen = targets.length ? { format: 'viento-build-plan', kind: 'scene2d', schemaVersion: 2,
    scene: { objectId: project ? build.controlSceneId : targetId, sourcePath: project ? build.controlSourcePath : scene?.sourcePath },
    actors: targets.map(({ instanceId, objectId }) => ({ instanceId, objectId })) } : null;
  const cases = control && (!project || build?.planSchemaVersion === 1 && Boolean(capabilities?.includes('project.runtime-case')));
  return { control, instances, sceneSupported, cases,
    actorCount: count ?? (project ? undefined : plan?.actorCount),
    controlTargets: instances ? targets : [], controlPlan: instances ? frozen : null, casePlan: cases ? frozen : null };
}

export function physicsReplayScope({ backend, headless, project, build }) {
  const available = project && backend?.id === 'org.viento.godot4' && headless
    && Boolean(backend?.capabilities?.includes('physics.observe2d') && build?.physicsReplayAvailable === true);
  return { available, supported: available && build?.targetKind === 'project' && build?.sceneCount === 1,
    instances: available && build?.physicsReplayInstancesAvailable === true
      && Boolean(backend.capabilities.includes('physics.input-replay-instances2d')) };
}

// Project drafts belong to one frozen entry. The document manager owns the
// scene draft and handles switching its source document separately.
export function runtimeCaseBinding({ project, backendIdentity, targetId, build, scene }) {
  if (!project) return { project: false, sceneId: scene?.id || '', contextKey: 'scene', frozenSceneVersion: '' };
  const sceneId = build?.controlSceneId || '';
  return { project: true, sceneId,
    contextKey: JSON.stringify(['project', backendIdentity, targetId, build?.id || '', build?.snapshotId || '', sceneId]),
    frozenSceneVersion: build?.scenes?.find(item => item.sceneId === sceneId)?.sourceRevision || '' };
}
