// Local control decisions. The host owns the VM, durable proposal ledger and
// writes. The UI supplies a fresh editor context and the two unmodified inputs.
import { isLeselangFilmScope, LESELANG_MENU_SCOPE, LESELANG_LIMITS } from './leselang-control.mjs';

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
    || (command.scope ? value.canPropose !== false : value.canPropose !== undefined && typeof value.canPropose !== 'boolean')) {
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
    ...(scope === 'world' ? { allowProposals: context.editable === true && catalog.canPropose !== false } : { scope }) };
}

function validateProposal(p, world) {
  if (!p || !['property.set', 'behavior.create', 'physics2d.create'].includes(p.command) || !['id', 'objectId', 'sourcePath'].every(key => nonempty(p[key]))
    || p.baseRevision !== world.revision || !(typeof p.expiresAt === 'number' && Number.isFinite(new Date(p.expiresAt).getTime()) && p.expiresAt > 0 || nonempty(p.expiresAt))) throw Error('Invalid Lese control proposal.');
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
    || relation.relation?.kind !== (p.command === 'physics2d.create' ? 'references' : 'behavior') || relation.relation.targetId !== p.objectId) throw Error('Incomplete Lese creation changes.');
  if (p.command === 'physics2d.create' && (relation.relation.slot !== 'physics2d' || creation.record.relations.length !== 1
    || creation.record.relations[0]?.kind !== 'references' || creation.record.relations[0].targetId !== p.sceneObjectId || creation.record.relations[0].slot !== ''
    || !Array.isArray(creation.record.assetBindings) || creation.record.assetBindings.length !== 0)) throw Error('Incomplete Lese physics relationships.');
}

function readProposal(command, next, context) {
  if (next?.status !== 'verified' || next.scope !== command.scope || next.world?.id !== command.expectedWorldId
    || next.world.revision !== command.expectedRevision || !Array.isArray(next.proposals)
    || next.proposals.length > 1 || !record(next.report)) throw Error('Invalid Lese control report.');
  if (!next.proposals.length) return null;
  if (command.allowProposals !== true || context.editable !== true) throw Error('A read-only run cannot create a proposal.');
  const proposal = copy(next.proposals[0]);
  validateProposal(proposal, next.world);
  return proposal;
}

export function createLeselangControlSession() {
  let owner = null, active = null, catalog = null, review = null, report = null, receipt = null;
  const owns = ({ scope, context }) => owner !== null && owner.scope === scope && owner.sourceToken === context.sourceToken;
  const canRun = input => !active && ready(input) && owns(input) && catalog?.available === true;
  const approved = input => canRun(input) && input.context.editable === true && input.scope === 'world'
    && review && review.signature === signature(input) ? review.proposal : null;

  // Each request object doubles as its own identity. An old completion must
  // never overwrite a later request, even with byte-identical inputs.
  function begin(action, input) {
    if (active || !ready(input)) return null;
    const { scope, context } = input;
    let command;
    if (action === 'catalog') {
      if (scope !== 'world' && scope !== LESELANG_MENU_SCOPE && !isLeselangFilmScope(scope)) return null;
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
      command = { action, proposalId: proposal.id };
    } else return null;
    review = report = receipt = null;
    active = { command: Object.freeze(command), signature: action === 'run' ? signature(input) : null };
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
      report = receipt = copy(next);
    }
    return true;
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
    ready, owns, canRun, approved, begin, current, accept, finish, revoke,
    get phase() { return active?.command.action || ''; },
    get catalog() { return catalog; },
    get hasReview() { return Boolean(review); },
    get report() { return report; },
    get receipt() { return receipt; },
    refreshed(input) {
      if (active?.command.action === 'apply' && receipt) owner = { scope: input.scope, sourceToken: input.context.sourceToken };
    },
  };
}
