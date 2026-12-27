// Only saved-World control scopes. Job and save inspection have their own
// authorities and lifecycle. A missing scope means World on the wire. An
// explicit "world" is a console selection only and is never accepted here.
import * as op from './leselang-operations.mjs';

const read = (scope, operations, { console = true } = {}) =>
  Object.freeze({ scope, operations, access: 'read', console });
const propose = (scope, operations, capability) =>
  Object.freeze({ scope, operations, access: 'proposal', console: true,
    proposal: Object.freeze({ operations, capability }) });

export const LESELANG_WORLD_SCOPES = Object.freeze([
  read(op.LESELANG_ACTION_SCOPE, op.LESELANG_ACTION_OPERATIONS, { console: false }),
  read(op.LESELANG_MENU_SCOPE, op.LESELANG_MENU_OPERATIONS),
  read(op.LESELANG_STATE_SCOPE, op.LESELANG_STATE_OPERATIONS),
  propose(op.LESELANG_INPUT_SCOPE, op.LESELANG_INPUT_OPERATIONS, op.LESELANG_INPUT_PROPOSE_CAPABILITY),
  propose(op.LESELANG_INPUT_CREATE_SCOPE, op.LESELANG_INPUT_CREATE_OPERATIONS, op.LESELANG_INPUT_CREATE_CAPABILITY),
  propose(op.LESELANG_INPUT_ACTION_SCOPE, op.LESELANG_INPUT_ACTION_OPERATIONS, op.LESELANG_INPUT_ACTION_CAPABILITY),
  propose(op.LESELANG_INPUT_BINDING_SCOPE, op.LESELANG_INPUT_BINDING_OPERATIONS, op.LESELANG_INPUT_BINDING_CAPABILITY),
  propose(op.LESELANG_ASSEMBLY_INPUT_SCOPE, op.LESELANG_ASSEMBLY_INPUT_OPERATIONS, op.LESELANG_ASSEMBLY_INPUT_CAPABILITY),
  read(op.LESELANG_PROFILE_DRAFT_SCOPE, op.LESELANG_PROFILE_DRAFT_OPERATIONS),
  propose(op.LESELANG_ANIMATION_SCOPE, op.LESELANG_ANIMATION_OPERATIONS, op.LESELANG_ANIMATION_PROPOSE_CAPABILITY),
  read(op.LESELANG_FILM_SCOPE, op.LESELANG_FILM_OPERATIONS),
  read(op.LESELANG_FILM_MOTION_SCOPE, op.LESELANG_FILM_MOTION_OPERATIONS),
]);

const world = Object.freeze({ operations: op.LESELANG_OPERATIONS, access: 'world', console: true });
const named = new Map(LESELANG_WORLD_SCOPES.map(profile => [profile.scope, profile]));
export const leselangWorldScope = scope => scope === undefined ? world : named.get(scope);
export const isLeselangConsoleScope = scope => scope === 'world' || named.get(scope)?.console === true;
export const leselangProposalProfile = scope => named.get(scope)?.proposal;
export const isLeselangProposalScope = scope => named.get(scope)?.access === 'proposal';
export const isLeselangWorldReadScope = scope => named.get(scope)?.access === 'read';
export const leselangWorldReadOperations = scope => isLeselangWorldReadScope(scope) ? named.get(scope).operations : undefined;
