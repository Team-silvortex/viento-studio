import { createStudioComposition } from '../../engine/studio-composition.mjs';
import { createWorkloadHarness } from '../../engine/leselang-workload.mjs';
import { createRuleTransfer, createTemplateRulePort } from '../../engine/template-rule-port.mjs';
import { createTemplateTrialPort } from '../../engine/template-rule-trial.mjs';
import { createDraftPort, createPropertyDraftPort, createDiscussionPort } from '../../engine/leselang-property-port.mjs';

function capturePorts(ports, name) {
  const captured = { ...ports[name] };
  // These nested adapters have independent authority. Capture their callbacks
  // before awaiting language preferences, preserving the underlying host objects.
  const nested = name === 'scripts' ? ['sceneReturn', 'editStateTable', 'usage'] : name === 'inputMap' ? ['assemblyReturn']
    : name === 'leselang' ? ['discussion', 'workload'] : [];
  for (const key of nested) if (captured[key]) captured[key] = Object.freeze({ ...captured[key] });
  return Object.freeze(captured);
}

// The embedding application owns the once-per-page boot. This factory only
// binds views to the plan for one host. It never imports a concrete view.
export function createStudioAssembly(bindings) {
  const {
    setupInputMap, setupAssemblyInputMapReturn, setupSceneScriptReturn, setupAnimationStateScriptEdit,
    setupScriptUsage, setupSceneAuthorTools,
  } = bindings;
  const views = {
    settings: bindings.setupSettings,
    compositionCreate: bindings.setupSceneCompositionCreate,
    scripts: bindings.setupScriptCreate,
    sceneBehaviors: bindings.setupSceneBehaviors,
    scenePhysics2D: bindings.setupScenePhysics2D,
    sceneAnimation: bindings.setupSceneAnimation,
    sceneAudio: bindings.setupSceneAudio,
    world: bindings.setupWorldBrowser,
    leselang: bindings.setupLeselangControl,
    build: bindings.setupProjectBuild,
    project: bindings.setupProjectSettings,
    export: bindings.setupExport,
    media: bindings.setupMediaEditor,
  };
  const spatialViews = {
    scene3d: bindings.setupScene3DPreview,
    scene3dTransforms: bindings.setupScene3DTransforms,
    scene3dObjects: bindings.setupScene3DObjects,
    scene3dEnvironment: bindings.setupScene3DEnvironment,
    scene3dProperties: bindings.setupScene3DProperties,
    scene3dTranslation: bindings.setupScene3DTranslation,
    scene3dAlignment: bindings.setupScene3DAlignment,
    scene3dDistribution: bindings.setupScene3DDistribution,
    scene3dCopy: bindings.setupScene3DCopy,
    scene3dRemoval: bindings.setupScene3DRemoval,
  };
  const setup = { ...views, ...spatialViews };
  const implementations = Object.keys(setup).filter(key => typeof setup[key] === 'function');

  return async function setupStudioSystem({ settings, features = {}, ports = {} } = {}) {
    const connectedPorts = [...implementations, 'inputMap'].filter(name => ports[name]);
    const composition = createStudioComposition({ features, implementations, connectedPorts });
    const { active } = composition;
    const injected = Object.fromEntries(connectedPorts.filter(name => name !== 'settings')
      .map(name => [name, capturePorts(ports, name)]));
    const controllers = new Map([['document', null]]), disposables = new Set();
    function own(controller) {
      if (typeof controller?.dispose === 'function') disposables.add(controller);
      return controller;
    }
    function mount(name, options = injected[name]) {
      if (!active(name)) return null;
      if (controllers.has(name)) throw new Error('Duplicate Studio mount ' + name);
      const controller = own(setup[name](Object.freeze(options ?? {})));
      controllers.set(name, controller);
      return controller;
    }
    try {
      // Language preferences must finish before any localized view mounts.
      controllers.set('settings', own(await views.settings(settings ?? ports.settings ?? {})));
      const system = mountViews();
      disposables.clear();
      return system;
    } catch (error) {
      // Some legacy panels are boot-only and expose no cleanup. Release the
      // resources we own and preserve the original startup failure.
      for (const controller of [...disposables].reverse()) {
        try { await controller.dispose(); } catch { /* Continue unwinding. */ }
      }
      throw error;
    }

    function mountViews() {
      let behaviorBuild, behaviorEditor, scriptCreation;
      const { assemblyReturn, ...mapPorts } = injected.inputMap ?? {};
      const inputMap = injected.inputMap && own(setupInputMap?.(Object.freeze(mapPorts)));
      mount('compositionCreate');
      const mapReturn = active('build') && inputMap && typeof assemblyReturn?.getContext === 'function'
        ? own(setupAssemblyInputMapReturn?.({
          getContext: assemblyReturn.getContext, openInputMap: request => inputMap.openCreate?.(request) === true,
          suspendAssembly: () => behaviorBuild?.suspendAssemblyForInputMap?.() || false,
          resumeAssembly: (ticket, request) => behaviorBuild?.resumeAssemblyFromInputMap?.(ticket, request) || false,
          discardAssembly: ticket => behaviorBuild?.discardAssemblyInputMap?.(ticket) === true,
        })) : null;
      const { editStateTable, usage, sceneReturn, ...creationPorts } = injected.scripts ?? {};
      const scriptReturn = active('scripts') && active('build') && sceneReturn?.host
        ? own(setupSceneScriptReturn?.({
          host: sceneReturn.host, inspect: sceneReturn.inspect, existing: sceneReturn.existing,
          suspendExistingBehavior: request => behaviorEditor?.suspendForScript?.(request) || false,
          resumeExistingBehavior: (ticket, request) => behaviorEditor?.resumeFromScript?.(ticket, request) || false,
          discardExistingBehavior: ticket => behaviorEditor?.discardSuspended?.(ticket) === true,
          openScript: request => scriptCreation?.open?.(request) === true,
          suspendBehavior: intent => behaviorBuild?.suspendBehaviorCreation?.(intent) || false,
          resumeBehavior: (ticket, request) => behaviorBuild?.resumeBehaviorCreation?.(ticket, request) || false,
          discardBehavior: ticket => behaviorBuild?.discardBehaviorCreation?.(ticket) === true,
        })) : null;
      scriptCreation = mount('scripts', creationPorts);
      const editing = active('scripts') && editStateTable && own(setupAnimationStateScriptEdit?.(editStateTable));
      const usageReader = active('scripts') && usage && own(setupScriptUsage?.(usage));

      // Only declared services cross view boundaries. Never forward a raw sibling controller.
      const behaviorPorts = { ...injected.sceneBehaviors };
      delete behaviorPorts.requestScriptCreation;
      if (scriptReturn && sceneReturn.existing) behaviorPorts.requestScriptCreation = request => scriptReturn.requestExisting(request);
      behaviorEditor = mount('sceneBehaviors', behaviorPorts);
      mount('scenePhysics2D');
      mount('sceneAnimation');
      mount('sceneAudio');
      const sceneAuthorTools = own(setupSceneAuthorTools?.()) ?? null;
      const { requestModel, modelLabel, modelCatalog, discussion: talk, workload: fields, ...controlPorts } = injected.leselang ?? {};
      const model = { getContext: controlPorts.getContext, request: controlPorts.request, requestModel, modelLabel, modelCatalog };
      const propertyDraft = active('leselang') && createPropertyDraftPort({ ...model, enabled: composition.propertyDraftAvailable });
      const rules = active('leselang') && fields ? createTemplateRulePort({ ...fields, enabled: composition.templateRulesAvailable }) : null;
      const transfer = rules && active('project') ? createRuleTransfer() : null;
      const trial = transfer && createTemplateTrialPort({ enabled: composition.templateRulesAvailable,
        getContext: controlPorts.getContext, request: controlPorts.request });
      const discussion = active('leselang') && bindings.setupStudioAssistant
        && createDiscussionPort({ getContext: (talk ?? controlPorts).getContext, request: (talk ?? controlPorts).request,
          requestModel, modelLabel, modelCatalog, enabled: () => composition.discussionAvailable() && (injected.world?.isProjectReady?.() ?? true) });
      const template = discussion && fields && createDraftPort({ ...model, getContext: fields.getContext,
        request: fields.request, enabled: () => composition.workloadAvailable() && !rules?.active(),
        canBindInputs: () => composition.workloadInputsAvailable() && fields.getContext()?.localInputs === true,
      }, createWorkloadHarness);
      let world;
      const assistant = discussion && own(bindings.setupStudioAssistant({
        ...(template ? { template, captureWorkload: fields.capture,
          ruleControl: (command, options) => fields.request({ ...command, action: 'run' }, options) } : {}),
        discussion, canPick: () => world?.canChooseAssistantField?.() === true,
        pick: back => world?.chooseAssistantField?.(back) === true,
      }));
      world = mount('world', { ...injected.world, sceneAuthorTools, ...(propertyDraft ? { propertyDraft } : {}),
        ...(assistant?.attachField ? { attachAssistant: assistant.attachField } : {}) });
      const leselang = mount('leselang', {
        ...controlPorts,
        getContext() {
          const context = injected.leselang?.getContext?.() || {};
          return { ...context, available: context.available === true && composition.leselangAvailable() };
        },
      });
      const buildPorts = { ...injected.build, sceneAuthorTools };
      if (inputMap?.openMissing && mapPorts.suggestMissing && buildPorts.connectRepair) {
        const connect = buildPorts.connectRepair;
        buildPorts.connectRepair = openReview => connect(openReview, Object.freeze({
          suggest: mapPorts.suggestMissing, open: inputMap.openMissing,
          suggestRemoval: mapPorts.suggestRemoval, openRemoval: inputMap.openRemoval,
        }));
      }
      delete buildPorts.requestScriptCreation;
      delete buildPorts.requestInputMapCreation;
      if (mapReturn) buildPorts.requestInputMapCreation = () => mapReturn.request();
      if (scriptReturn) buildPorts.requestScriptCreation = intent => scriptReturn.request(intent);
      behaviorBuild = mount('build', buildPorts);
      mount('project', transfer ? { ...injected.project, ruleTransfer: { read: transfer.read, clear: transfer.clear },
        ruleTrial: { available: trial.available, run: trial.run } } : injected.project);
      const exports = mount('export', { ...injected.export, recoveryReview: world?.recoveryReview });
      if (typeof exports?.exportDocument === 'function') world?.setDocumentExport?.(request => exports.exportDocument(request));
      const mediaPorts = { ...injected.media };
      delete mediaPorts.exportAsset;
      if (typeof exports?.exportAsset === 'function') mediaPorts.exportAsset = (...args) => exports.exportAsset(...args);
      const media = mount('media', mediaPorts);
      const sceneViews = Object.keys(spatialViews).map(name => mount(name));

      const refreshable = [leselang, assistant, scriptReturn, mapReturn, inputMap, controllers.get('compositionCreate'),
        scriptCreation, editing, usageReader, behaviorEditor, controllers.get('sceneAudio'),
        controllers.get('scenePhysics2D'), controllers.get('sceneAnimation'), media, ...sceneViews];
      function refreshMedia() {
        world?.refreshEntry?.();
        for (const view of refreshable) view?.refresh?.();
        // The build view only needs to reconsider access to the open draft.
        behaviorBuild?.refreshEditorAccess?.();
      }

      let delivery = 0;
      function applyCapabilities() {
        const current = ++delivery, grants = composition.availability();
        // A synchronous controller may trigger a newer refresh. Older grants
        // must never reach the remaining views after that update returns.
        leselang?.refresh?.();
        if (delivery === current) controllers.get('compositionCreate')?.setAvailable?.(grants.compositionCreate);
        if (delivery === current) world?.setSceneAuthoring?.(grants.authoring);
        if (delivery === current) world?.setBuildReview?.(grants.build && typeof behaviorBuild?.openReview === 'function'
          ? request => behaviorBuild.openReview(request) : null);
        if (delivery === current) world?.setAvailable?.(grants.world, grants.worldCommands);
        if (delivery === current) behaviorBuild?.setAvailable?.(grants.build, grants.buildCommands, grants.buildOptions);
        if (delivery === current) rules?.refresh();
        if (delivery === current) trial?.refresh();
        if (delivery === current) assistant?.refresh?.();
        return snapshot();
      }
      function updateCapabilities(payload) {
        composition.updateCapabilities(payload, Boolean(sceneAuthorTools));
        return applyCapabilities();
      }
      function updateProject(workspace) {
        transfer?.update(workspace?.id);
        composition.updateProject(workspace);
        return applyCapabilities();
      }
      function snapshot() {
        return composition.snapshot([...controllers.keys()]);
      }
      return Object.freeze({ refreshMedia, updateCapabilities, updateProject, snapshot,
        ...(rules ? { templateRules: Object.freeze({ available: rules.available, prepare: rules.prepare,
          ...(transfer ? { stage: transfer.stage } : {}) }) } : {}),
        ...(assistant?.openWorkload ? { openWorkload: assistant.openWorkload, canFill: assistant.canFill } : {}) });
    }
  };
}
