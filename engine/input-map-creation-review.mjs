import { canonicalJson } from './canonical-json.mjs';
import { inspectProjectInputMap } from './project-input-map.mjs';
import { createInputMapSource } from './input-map-creation.mjs';

const invalid = () => { throw new Error('Input-map creation differs from the reviewed source or registration.'); };
const matches = (value, pattern) => typeof value === 'string' && pattern.test(value);
const uuid = value => matches(value, /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
const revision = value => matches(value, /^sha256:[0-9a-f]{64}$/);
const same = (a, b) => canonicalJson(a) === canonicalJson(b);
const present = value => typeof value === 'string' && value.length > 0;

export function validateInputMapCreationReview(p, world) {
  const m = p?.inputCreation;
  if (!m || p.command !== 'object.create' || !uuid(p.objectId) || !present(m.worldId) || m.worldId !== world?.id
    || !revision(p.baseRevision) || p.baseRevision !== world.revision || !revision(m.sourceRevision)
    || !revision(m.revision) || p.baseRevision === m.revision || !matches(m.proposalId, /^proposal:[0-9a-f]{64}$/)
    || !present(m.documentRoot) || !present(m.parserProfile) || !matches(p.documentType, /^[a-z][a-z0-9_-]{0,63}$/)) invalid();
  const { objectId, sourcePath, documentType, content } = p;
  const owner = { documentRoot: m.documentRoot, documentTypes: [{ id: documentType }] };
  const { actions } = inspectProjectInputMap(content);
  if (content !== createInputMapSource(owner, { actions, path: sourcePath, type: documentType })) invalid();
  const record = { format: 'viento-document', version: 1, id: objectId, sourcePath, documentType,
    parserProfile: m.parserProfile, relations: [], assetBindings: [] };
  const change = { kind: 'object.create', objectId, sourcePath, beforeText: null, beforeSourceRevision: null,
    afterText: content, afterSourceRevision: m.sourceRevision, recordPath: 'metadata/documents/' + objectId + '.json', record };
  if (!same(p.changes, [change])) invalid();
}

export function validateInputMapCreationResult(p, result, status) {
  validateInputMapCreationReview(p, { id: result?.worldId, revision: result?.baseRevision });
  const { objectId, sourcePath, documentType, content, baseRevision, inputCreation: m } = p;
  const { worldId, revision, proposalId, sourceRevision } = m;
  const actorRef = { kind: 'tool', id: 'viento-leselang' };
  const input = { command: 'object.create', objectId, sourcePath, documentType, content, baseRevision, worldId, actorRef };
  const proposal = { format: 'viento-changeset', schemaVersion: 1, id: proposalId, worldId, actorRef, baseRevision,
    commands: [{ id: 'object.create', input }], preconditions: [], affectedObjects: [objectId], state: 'proposed' };
  if (result.status !== status || result.revision !== revision || !same(result.proposal, proposal)
    || !same(result.changes, p.changes) || result.object?.id !== objectId || result.object.worldId !== worldId
    || result.object.typeRef !== 'io.viento.document/' + documentType
    || !same(result.object.documentRefs, [{ sourcePath, sourceRevision }])) invalid();
  if (status === 'preview' && !Object.hasOwn(result, 'receipt')) return;
  const transactionId = result.receipt?.transactionId;
  if (status !== 'applied' || !uuid(transactionId) || !same(result.receipt, {
    format: 'viento-transaction-receipt', schemaVersion: 1, transactionId, worldId, proposalId,
    baseRevision, revision, state: 'committed',
  })) invalid();
}
