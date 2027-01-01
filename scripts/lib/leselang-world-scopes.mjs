// Saved-World composition root. Resolve host dependencies once per request.
// Neither the CLI nor the editor supplies handlers or grants. The runtime
// always asks for the current authority again, including after a preview.
import { projectRuntimeUuid } from '../../engine/project-runtime-contracts.mjs';
import { leselangError } from '../../engine/leselang-control.mjs';
import { leselangWorldScope } from '../../engine/leselang-scopes.mjs';
import * as op from '../../engine/leselang-operations.mjs';
import { describeLeselangControl, describeLeselangActionControl, describeLeselangAnimationControl,
  describeLeselangAssemblyInputControl, describeLeselangFilmControl, describeLeselangInputControl,
  describeLeselangMenuControl, describeLeselangProfileDraftControl, describeLeselangStateControl,
} from '../../engine/leselang-control-manifest.mjs';
import { copy } from './leselang-execution.mjs';
import { createLeselangSceneQueries } from './leselang-scene-queries.mjs';
import { createLeselangSceneHandlers, createLeselangMenuHandlers } from './leselang-scene-handlers.mjs';
import { createLeselangObjectActions, createLeselangObjectHandlers } from './leselang-world-objects.mjs';
import { createLeselangAnimationHandlers } from './leselang-animation-service.mjs';
import { createLeselangAssemblyInputHandlers } from './leselang-assembly-input.mjs';
import { createLeselangFilmHandlers } from './leselang-film-service.mjs';
import { createLeselangInputActionHandlers, createLeselangInputBindingHandlers } from './leselang-input-action.mjs';
import { createLeselangInputCreationHandlers } from './leselang-input-map-create.mjs';
import { createLeselangInputHandlers } from './leselang-input-map.mjs';
import { createLeselangProfileHandlers } from './leselang-progress-profile.mjs';
import { createLeselangStateHandlers } from './leselang-behavior-state.mjs';

function limitsFor(profile) {
  if (profile.access !== 'read') return { ...op.LESELANG_LIMITS };
  const { sourceBytes, argumentBytes, argumentTotalBytes, arguments: count, scalarBytes, page } = op.LESELANG_LIMITS;
  const paged = profile.operations.some(item => item.parameters.offset === 'integer');
  return { sourceBytes, argumentBytes, argumentTotalBytes, arguments: count, scalarBytes, ...(paged ? { page } : {}) };
}

const missingAssembly = ['leselang_assembly_unavailable', 'Assembly documents are unavailable.'];
const missingInput = ['leselang_input_map_unavailable', 'Input map inspection is unavailable.'];
const missingCreation = ['leselang_input_creation_unavailable', 'Input map creation inspection is unavailable.'];

// An unavailable optional operation is described by the manifest. A missing
// required port blocks the whole scope, including direct calls without catalog.
export function createLeselangWorldScopes({ allowed, queryWorld, assemblyReader, assemblyDocuments, inspectInputMap,
  inspectInputMapCreation, publishInputAction, publishInputBinding, inspectAnimationCreation,
  inspectAnimationDirectory, inspectBehaviorCreation, inspectBehaviorReferences, inspectPhysics2DCreation,
  filmEpisode, filmRenderStatus, canReadFilmRenderStatus }) {
  const behavior = { behaviorCreationAvailable: Boolean(inspectBehaviorCreation),
    behaviorReferencesAvailable: Boolean(inspectBehaviorReferences) };
  const input = (scope, factory, inspect, { publisher, direct = false }) => ({
    missing: !inspect && (scope === op.LESELANG_INPUT_CREATE_SCOPE ? missingCreation : missingInput),
    proposalReady: Boolean(publisher),
    describe: info => describeLeselangInputControl({ ...info, scope, inputMapAvailable: Boolean(inspect) }),
    handlers: ({ view, signal, conflict, assertProposal, prepareProposal, stage }) =>
      factory({ view, signal, conflict, assertProposal, inspect, ...(direct ? { stage } : { prepareProposal }) }),
  });
  const film = scope => {
    const status = () => scope === op.LESELANG_FILM_MOTION_SCOPE && filmRenderStatus && canReadFilmRenderStatus() === true
      ? filmRenderStatus : undefined;
    return {
      describe: info => describeLeselangFilmControl({ ...info, scope, filmEpisodeAvailable: Boolean(filmEpisode),
        filmRenderStatusAvailable: Boolean(status()) }),
      handlers: ({ view, signal }) => createLeselangFilmHandlers({ scope, view, signal, filmEpisode, filmRenderStatus: status() }),
    };
  };
  const sceneQueries = ({ view, signal, conflict, domainScene }) => createLeselangSceneQueries({
    view, signal, conflict, domainScene, inspectAnimationDirectory, inspectBehaviorCreation,
    inspectBehaviorReferences, inspectPhysics2DCreation,
  });
  const bindings = new Map([
    [undefined, {
      proposalReady: true,
      describe: info => describeLeselangControl({ ...info, ...behavior,
        physics2DCreationAvailable: Boolean(inspectPhysics2DCreation), animationDirectoryAvailable: Boolean(inspectAnimationDirectory) }),
      handlers: context => ({
        ...createLeselangObjectHandlers({ ...context, queryWorld }),
        ...createLeselangSceneHandlers({ ...context, queries: sceneQueries(context) }),
      }),
    }],
    [op.LESELANG_ACTION_SCOPE, {
      describe: describeLeselangActionControl,
      handlers: ({ view }) => createLeselangObjectActions({ view, queryWorld }),
    }],
    [op.LESELANG_MENU_SCOPE, {
      describe: info => describeLeselangMenuControl({ ...info, ...behavior }),
      handlers: context => createLeselangMenuHandlers({ view: context.view, queries: sceneQueries(context) }),
    }],
    [op.LESELANG_STATE_SCOPE, { describe: describeLeselangStateControl, handlers: ({ view }) => createLeselangStateHandlers(view) }],
    [op.LESELANG_FILM_SCOPE, film(op.LESELANG_FILM_SCOPE)],
    [op.LESELANG_FILM_MOTION_SCOPE, film(op.LESELANG_FILM_MOTION_SCOPE)],
    [op.LESELANG_PROFILE_DRAFT_SCOPE, {
      check: view => !(assemblyReader && projectRuntimeUuid(view.world?.projectId)) && missingAssembly,
      describe: info => describeLeselangProfileDraftControl({ ...info, assemblyAvailable: info.available }),
      handlers: ({ view, signal, conflict }) => createLeselangProfileHandlers({ documents: assemblyReader, view, signal, conflict }),
    }],
    [op.LESELANG_ASSEMBLY_INPUT_SCOPE, {
      proposalReady: Boolean(assemblyDocuments),
      missing: !assemblyDocuments && missingAssembly,
      describe: info => describeLeselangAssemblyInputControl({ ...info, assemblyAvailable: info.available }),
      handlers: ({ view, signal, conflict, assertProposal, stage }) => createLeselangAssemblyInputHandlers({
        documents: assemblyDocuments, view, signal, conflict, assertProposal,
        stage: ({ review, payload }, context) => stage({ command: payload, assemblyReview: review }, context),
      }),
    }],
    [op.LESELANG_ANIMATION_SCOPE, {
      proposalReady: Boolean(inspectAnimationCreation),
      describe: info => describeLeselangAnimationControl({ ...info, animationCreationAvailable: Boolean(inspectAnimationCreation) }),
      handlers: ({ view, signal, conflict, assertProposal, prepareProposal, domainScene }) => createLeselangAnimationHandlers({
        inspect: inspectAnimationCreation, view, signal, conflict, assertProposal, prepareProposal, domainScene,
      }),
    }],
    [op.LESELANG_INPUT_SCOPE, input(op.LESELANG_INPUT_SCOPE, createLeselangInputHandlers, inspectInputMap, { publisher: true })],
    [op.LESELANG_INPUT_CREATE_SCOPE, input(op.LESELANG_INPUT_CREATE_SCOPE, createLeselangInputCreationHandlers, inspectInputMapCreation, { publisher: true })],
    [op.LESELANG_INPUT_ACTION_SCOPE, input(op.LESELANG_INPUT_ACTION_SCOPE, createLeselangInputActionHandlers, inspectInputMap,
      { publisher: publishInputAction, direct: true })],
    [op.LESELANG_INPUT_BINDING_SCOPE, input(op.LESELANG_INPUT_BINDING_SCOPE, createLeselangInputBindingHandlers, inspectInputMap,
      { publisher: publishInputBinding, direct: true })],
  ]);

  return (scope, view) => {
    const profile = leselangWorldScope(scope), binding = bindings.get(scope);
    if (!profile || !binding) throw leselangError('leselang_request_invalid', 'Unknown saved World scope.');
    const missing = binding.check ? binding.check(view) : binding.missing;
    const available = !missing;
    const canPropose = () => profile.access !== 'read' && available && binding.proposalReady === true && allowed();
    return {
      profile, canPropose,
      catalog(execution, { sceneFieldsAvailable, sceneFieldEditAvailable } = {}) {
        const granted = canPropose();
        return { supported: true, ...(scope ? { scope } : {}), available: execution.available && available,
          runtime: execution, profile: op.LESELANG_PROFILE, protocolVersion: execution.protocolVersion ?? null,
          operations: copy(profile.operations),
          control: binding.describe({ runtimeAvailable: execution.available, available, canPropose: granted, sceneFieldsAvailable, sceneFieldEditAvailable }),
          world: { id: view.worldId, revision: view.revision }, canPropose: granted, limits: limitsFor(profile) };
      },
      handlers(context) {
        if (missing) throw leselangError(...missing, 422);
        return binding.handlers({ ...context, view });
      },
    };
  };
}
