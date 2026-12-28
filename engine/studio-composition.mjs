// Portable decisions for a single Studio boot. The host supplies only names
// here. Factories, callbacks and source text stay with the invoking adapter.
import { createStudioModuleRegistry, STUDIO_MODULE_IDS } from './studio-modules.mjs';
import { sceneAuthoringAvailability } from './scene-authoring-availability.mjs';

const standalone = new Set(['project', 'export', 'media', 'build']);
const copy = value => JSON.parse(JSON.stringify(value));

function offers(payload, sceneTools) {
  const result = {
    leselangControl: payload?.leselangControl === true,
    ...(payload?.leselangWorkloadInputs === true ? { leselangWorkloadInputs: true } : {}),
    ...(payload?.leselangWorkload === true ? { leselangWorkload: true } : {}),
    ...(payload?.leselangAssistant === true ? { leselangAssistant: true } : {}),
    ...(payload?.leselangPropertyDraft === true ? { leselangPropertyDraft: true } : {}),
    semanticProjection: payload?.semanticProjection === true,
    semanticCommands: Array.isArray(payload?.semanticCommands) ? payload.semanticCommands.filter(command => typeof command === 'string') : [],
    projectBuild: payload?.projectBuild === true,
    scenePreview: payload?.scenePreview === true,
    sceneAnimationPreview: payload?.sceneAnimationPreview === true,
    sceneBehaviorDirectory: payload?.sceneBehaviorDirectory === true,
  };
  if (sceneTools) result.sceneAuthoring = sceneAuthoringAvailability(payload);
  return result;
}

export function createStudioComposition({ features = {}, implementations = [], connectedPorts = [] } = {}) {
  const registry = createStudioModuleRegistry();
  const installed = new Set(implementations), connected = new Set(connectedPorts);
  const enabledModules = {};
  for (const [name, id] of Object.entries(STUDIO_MODULE_IDS)) {
    // The document editor belongs to the host. Settings and World are core
    // services. Legacy standalone tools can operate without an injected port.
    if (name === 'document') continue;
    if (name === 'settings' || name === 'world') {
      if (!installed.has(name)) throw new TypeError('Missing required Studio implementation ' + name);
      continue;
    }
    enabledModules[id] = installed.has(name) && features[name] !== false && (standalone.has(name) || connected.has(name));
  }
  let plan = registry.plan(null, { enabledModules });
  // Profiles only report compatibility. The active set never changes at runtime.
  const activeIds = new Set(plan.modules.filter(module => module.active).map(module => module.id));
  const active = name => activeIds.has(STUDIO_MODULE_IDS[name]);
  let host = offers(null, false);
  const leselangAvailable = () => active('leselang') && host.leselangControl;

  const discussionAvailable = () => leselangAvailable() && host.leselangAssistant === true;
  const workloadAvailable = () => discussionAvailable() && host.leselangWorkload === true;
  const workloadInputsAvailable = () => workloadAvailable() && host.leselangWorkloadInputs === true;
  const templateRulesAvailable = () => leselangAvailable() && host.leselangWorkload === true && host.leselangWorkloadInputs === true;
  const propertyDraftAvailable = () => leselangAvailable() && host.leselangPropertyDraft === true
    && host.semanticProjection && host.semanticCommands.includes('property.set');

  function updateProject(workspace) {
    // An explicit null profile is invalid, while an absent profile is supported.
    const profile = workspace && Object.hasOwn(workspace, 'studioProfile') ? workspace.studioProfile ?? {} : null;
    plan = registry.plan(profile, { enabledModules });
  }
  function updateCapabilities(payload, sceneTools = false) {
    host = offers(payload, sceneTools);
  }

  // Return a fresh set of arguments for each delivery. The host can retain
  // and mutate these without changing a sibling's grants or the next update.
  function availability() {
    const authoring = host.sceneAuthoring || [];
    const blocked = new Set(authoring.filter(row => row.reason).map(row => row.command));
    const preview = active('build') && host.scenePreview;
    return {
      compositionCreate: active('compositionCreate') && host.semanticProjection,
      world: active('world') && host.semanticProjection,
      worldCommands: [...host.semanticCommands],
      authoring: copy(authoring),
      build: active('build') && host.projectBuild,
      buildCommands: host.semanticCommands.filter(command => !blocked.has(command)),
      buildOptions: {
        scenePreview: preview,
        sceneAnimationPreview: preview && active('sceneAnimation') && host.sceneAnimationPreview,
        sceneBehaviorDirectory: active('build') && host.sceneBehaviorDirectory,
      },
    };
  }
  function snapshot(initialized) {
    return copy({ format: 'viento-studio-system', schemaVersion: 1, lifecycle: 'boot-only', hotReload: false,
      initializedModules: initialized.map(name => STUDIO_MODULE_IDS[name]), plan, hostCapabilities: host });
  }

  return Object.freeze({ active, leselangAvailable, discussionAvailable, workloadAvailable, workloadInputsAvailable, templateRulesAvailable,
    propertyDraftAvailable, availability, updateProject, updateCapabilities, snapshot });
}
