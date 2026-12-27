// Local control decisions. The host owns the VM, durable proposal ledger and
// writes. The UI supplies a fresh editor context and the two unmodified inputs.
import { canonicalJson } from './canonical-json.mjs';
import { validateAssemblyInputReview, validateAssemblyInputResult } from './assembly-input-review.mjs';
import { validateInputMapCreationReview, validateInputMapCreationResult } from './input-map-creation-review.mjs';
import { INPUT_BINDING_COMMANDS, validateInputBindingReview, validateInputBindingResult, INPUT_ACTION_COMMAND, validateInputActionReview, validateInputActionResult } from './input-action-review.mjs';
import { validateInputKeyReview, validateInputKeyResult } from './input-map-review.mjs';
import { isLeselangConsoleScope, isLeselangProposalScope as scopedProposal } from './leselang-scopes.mjs';
import { LESELANG_INPUT_BINDING_SCOPE, LESELANG_INPUT_ACTION_SCOPE, LESELANG_ASSEMBLY_INPUT_SCOPE,
  LESELANG_INPUT_CREATE_SCOPE, LESELANG_INPUT_SCOPE, LESELANG_ANIMATION_SCOPE, LESELANG_LIMITS } from './leselang-operations.mjs';

const nonempty = value => typeof value === 'string' && value.length > 0;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const copy = value => JSON.parse(JSON.stringify(value), (_, item) =>
  item && typeof item === 'object' ? Object.freeze(item) : item);
const ready = ({ context }) => context.available === true && context.sourceToken != null
  && !context.dirty && !context.creating && !context.busy;
const signature = ({ source, arguments: raw }) => JSON.stringify([source, raw]);

function readCatalog(command, value) {
  if (value?.supported !== true || value.scope !== command.scope || !Array.isArray(value.operations)
    || typeof value.available !== 'boolean' || !nonempty(value.world?.id) || !nonempty(value.world.revision)
    || (scopedProposal(command.scope) ? typeof value.canPropose !== 'boolean'
      : command.scope ? value.canPropose !== false : value.canPropose !== undefined && typeof value.canPropose !== 'boolean')) {
    throw Error('Invalid Lese control catalog.');
  }
  return copy(value);
}

function prepareRun({ context, scope, source, arguments: raw }, catalog) {
  const args = raw.trim() ? JSON.parse(raw) : {};
  if (!record(args) || Object.keys(args).length > LESELANG_LIMITS.arguments
    || Object.values(args).some(item => typeof item !== 'string')) {
    throw Object.assign(Error('Invalid named arguments.'), { field: 'arguments' });
  }
  if (!source.trim()) throw Object.assign(Error('Missing source.'), { field: 'source' });
  return { action: 'run', source, arguments: Object.freeze(args),
    expectedWorldId: catalog.world.id, expectedRevision: catalog.world.revision,
    ...(scope === 'world' ? {} : { scope }),
    ...(scope === 'world' || scopedProposal(scope)
      ? { allowProposals: context.editable === true && catalog.canPropose !== false } : {}) };
}

function validateProposal(p, world) {
  if (!p || ![...INPUT_BINDING_COMMANDS, INPUT_ACTION_COMMAND, 'assembly.input_map', 'property.set', 'object.create', 'behavior.create', 'physics2d.create', 'animation.create'].includes(p.command) || !['id', 'objectId', 'sourcePath'].every(key => nonempty(p[key]))
    || p.baseRevision !== world.revision || !(typeof p.expiresAt === 'number' && Number.isFinite(new Date(p.expiresAt).getTime()) && p.expiresAt > 0 || nonempty(p.expiresAt))) throw Error('Invalid Lese control proposal.');
  if (INPUT_BINDING_COMMANDS.includes(p.command)) return validateInputBindingReview(p, world);
  if (p.command === INPUT_ACTION_COMMAND) return validateInputActionReview(p, world);
  if (p.command === 'assembly.input_map') return validateAssemblyInputReview(p, world);
  if (p.command === 'object.create') return validateInputMapCreationReview(p, world);
  if (p.command === 'property.set') {
    if (!['propertyPath', 'objectRevision', 'sourceRevision'].every(key => nonempty(p[key])) || !Object.hasOwn(p, 'beforeValue') || !Object.hasOwn(p, 'afterValue')) throw Error('Invalid Lese property proposal.');
    return;
  }
  if (!['sceneObjectId', 'documentType', 'content', 'sceneObjectRevision', 'sceneSourceRevision'].every(key => nonempty(p[key])) || !Array.isArray(p.changes) || p.changes.length !== 2) throw Error('Invalid Lese creation proposal.');
  const [creation, relation] = p.changes;
  if (creation?.kind !== p.command || creation.objectId !== p.objectId || creation.sourcePath !== p.sourcePath || creation.beforeText !== null || creation.beforeSourceRevision !== null
    || creation.afterText !== p.content || !nonempty(creation.afterSourceRevision) || !nonempty(creation.recordPath) || creation.record?.id !== p.objectId
    || creation.record.sourcePath !== p.sourcePath || creation.record.documentType !== p.documentType || !Array.isArray(creation.record.relations)
    || relation?.kind !== 'relation.add' || relation.objectId !== p.sceneObjectId || !nonempty(relation.sourcePath) || relation.targetObjectId !== p.objectId || relation.targetSourcePath !== p.sourcePath
    || relation.relation?.kind !== ({ 'physics2d.create': 'references', 'animation.create': 'animation', 'behavior.create': 'behavior' })[p.command] || relation.relation.targetId !== p.objectId) throw Error('Incomplete Lese creation changes.');
  if (p.command !== 'behavior.create' && (relation.relation.slot !== (p.command === 'physics2d.create' ? 'physics2d' : '') || creation.record.relations.length !== 1
    || creation.record.relations[0]?.kind !== 'references' || creation.record.relations[0].targetId !== p.sceneObjectId || creation.record.relations[0].slot !== ''
    || !Array.isArray(creation.record.assetBindings) || creation.record.assetBindings.length !== 0)) throw Error('Incomplete Lese creation relationships.');
}

function readProposal(command, next, context) {
  if (next?.status !== 'verified' || next.scope !== command.scope || next.world?.id !== command.expectedWorldId
    || next.world.revision !== command.expectedRevision || !Array.isArray(next.proposals)
    || next.proposals.length > 1 || !record(next.report)) throw Error('Invalid Lese control report.');
  if (!next.proposals.length) return null;
  if (command.allowProposals !== true || context.editable !== true) throw Error('A read-only run cannot create a proposal.');
  const proposal = copy(next.proposals[0]);
  if ((command.scope === LESELANG_ANIMATION_SCOPE) !== (proposal?.command === 'animation.create')) throw Error('Unexpected Lese proposal scope.');
  const changingKeys = command.scope === LESELANG_INPUT_BINDING_SCOPE;
  if (changingKeys !== INPUT_BINDING_COMMANDS.includes(proposal?.command) || changingKeys !== Object.hasOwn(proposal ?? {}, 'inputKeyChange')) throw Error('Unexpected key edit scope.');
  const addingAction = command.scope === LESELANG_INPUT_ACTION_SCOPE;
  if (addingAction !== (proposal?.command === INPUT_ACTION_COMMAND) || addingAction !== Object.hasOwn(proposal ?? {}, 'inputAction')) throw Error('Unexpected input action scope.');
  const linking = command.scope === LESELANG_ASSEMBLY_INPUT_SCOPE;
  if (linking !== (proposal?.command === 'assembly.input_map') || linking !== Object.hasOwn(proposal ?? {}, 'inputSelection')) throw Error('Unexpected assembly input scope.');
  const creatingMap = command.scope === LESELANG_INPUT_CREATE_SCOPE;
  if (creatingMap !== (proposal?.command === 'object.create') || creatingMap !== Object.hasOwn(proposal ?? {}, 'inputCreation')) throw Error('Unexpected input-map creation scope.');
  validateProposal(proposal, next.world);
  if (command.scope === LESELANG_INPUT_SCOPE) validateInputKeyReview(proposal, next.world);
  else if (Object.hasOwn(proposal, 'inputBinding')) throw Error('Unexpected input-map proposal scope.');
  return proposal;
}

export function createLeselangControlSession() {
  let owner = null, active = null, catalog = null, review = null, report = null, receipt = null;
  const owns = ({ scope, context }) => owner !== null && owner.scope === scope && owner.sourceToken === context.sourceToken;
  const canRun = input => !active && ready(input) && owns(input) && catalog?.available === true;
  const approved = input => canRun(input) && input.context.editable === true && (input.scope === 'world' || scopedProposal(input.scope))
    && review && review.signature === signature(input) ? review.proposal : null;

  // Each request object doubles as its own identity. An old completion must
  // never overwrite a later request, even with byte-identical inputs.
  function begin(action, input) {
    if (active || !ready(input)) return null;
    const { scope, context } = input;
    let command, scopedReview;
    if (action === 'catalog') {
      if (!isLeselangConsoleScope(scope)) return null;
      owner = { scope, sourceToken: context.sourceToken };
      catalog = null;
      command = scope === 'world' ? { action } : { action, scope };
    } else if (action === 'run') {
      if (!canRun(input)) return null;
      review = report = null;
      command = prepareRun(input, catalog);
    } else if (action === 'apply') {
      const proposal = approved(input);
      if (!proposal) return null;
      // Consume before transport. A missing or contradictory receipt requires
      // a fresh catalog and another explicit review.
      catalog = null;
      if (scopedProposal(scope)) scopedReview = proposal;
      command = { action, proposalId: proposal.id };
    } else return null;
    review = report = receipt = null;
    active = { command: Object.freeze(command), scopedReview, signature: action === 'run' ? signature(input) : null };
    return active.command;
  }

  function current(command, input) {
    if (!active || active.command !== command) return false;
    if (command.action === 'apply') return true;
    return ready(input) && owns(input) && (command.action === 'catalog' || active.signature === signature(input));
  }

  function accept(command, input, next) {
    if (!current(command, input) || active.settled) return false;
    active.settled = true;
    if (command.action === 'catalog') {
      catalog = readCatalog(command, next);
    } else if (command.action === 'run') {
      const proposal = readProposal(command, next, input.context);
      report = copy(next.report);
      if (proposal) review = { proposal, signature: active.signature };
    } else {
      if (!['applied', 'unchanged'].includes(next?.status) || next.proposalId !== command.proposalId
        || !record(next.result) || next.result.status !== next.status) throw Error('Invalid Lese apply receipt.');
      const expected = active.scopedReview;
      if (expected?.inputKeyChange) validateInputBindingResult(expected, next.result);
      else if (expected?.inputAction) validateInputActionResult(expected, next.result);
      else if (expected?.inputSelection) validateAssemblyInputResult(expected, next.result);
      else if (expected?.inputCreation) validateInputMapCreationResult(expected, next.result, 'applied');
      else if (expected?.inputBinding) validateInputKeyResult(expected, next.result, 'applied');
      else if (expected && (next.status !== 'applied' || next.result.baseRevision !== expected.baseRevision
        || next.result.receipt?.state !== 'committed' || next.result.receipt.revision !== next.result.revision
        || next.result.receipt.proposalId !== next.result.proposal?.id || !nonempty(next.result.proposal?.id)
        || canonicalJson(next.result.changes) !== canonicalJson(expected.changes))) {
        throw Error('The animation receipt does not match the review.');
      }
      report = receipt = copy(next);
    }
    return true;
  }

  // The host wraps every failure after dispatch as leselang_apply_unknown.
  // Only classify a matching, explicit refusal received before a receipt.
  function applyRefusal(command, error) {
    if (command?.action !== 'apply' || !active || active.command !== command || active.settled
      || !record(error?.payload) || error.code !== error.payload.errorCode || Object.hasOwn(error.payload, 'outcome')) return null;
    if (error.status === 409 && error.code === 'leselang_world_changed') return 'changed';
    if (error.status === 409 && error.code === 'leselang_proposal_expired') return 'expired';
    if (error.status === 403 && error.code === 'leselang_proposal_forbidden') return 'forbidden';
    return null;
  }

  function finish(command) {
    if (!active || active.command !== command) return false;
    active = null;
    return true;
  }

  function revoke({ reset = false } = {}) {
    if (active?.command.action === 'apply') return false;
    active = review = report = null;
    if (reset) owner = catalog = receipt = null;
    return true;
  }

  return {
    ready, owns, canRun, approved, begin, current, accept, applyRefusal, finish, revoke,
    get phase() { return active?.command.action || ''; },
    get catalog() { return catalog; },
    get hasReview() { return Boolean(review); },
    get report() { return report; },
    get receipt() { return receipt; },
    get reviewedSourceChange() {
      if (!active?.settled || active.command.action !== 'apply' || receipt?.status !== 'applied'
        || receipt.proposalId !== active.command.proposalId) return null;
      // Only the scoped validators below bind a complete replacement
      // or one exact key range and both source versions to this receipt.
      if (active.scopedReview?.inputBinding) return copy(receipt.result.change);
      if (active.scopedReview?.inputSelection || active.scopedReview?.inputAction || active.scopedReview?.inputKeyChange) return copy(receipt.result.changes[0]);
      return null;
    },
    refreshed(input) {
      if (active?.command.action === 'apply' && receipt) owner = { scope: input.scope, sourceToken: input.context.sourceToken };
    },
  };
}
