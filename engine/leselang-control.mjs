// Portable, data-only Leselang control contract. Host adapters own execution,
// grants, saved snapshots and publication of ordinary World commands.
import { captureLeselangRecord, leselangText, leselangError, invalidLeselangRecord as invalid } from './leselang-values.mjs';
export { captureLeselangRecord, leselangText, leselangError } from './leselang-values.mjs';

import { LESELANG_LIMITS, LESELANG_TASK_SCOPE } from './leselang-operations.mjs';
import { isLeselangProposalScope, isLeselangWorldReadScope } from './leselang-scopes.mjs';

// Keep the original public import path for existing adapters.
export * from './leselang-operations.mjs';
export { isLeselangProposalScope, isLeselangWorldReadScope, leselangProposalProfile,
  leselangWorldReadOperations } from './leselang-scopes.mjs';

const encoder = new TextEncoder();
export function captureLeselangArguments(input) {
  const supplied = captureLeselangRecord(input, [], Object.keys(Object.getOwnPropertyDescriptors(input || {})));
  if (Object.keys(supplied).length > LESELANG_LIMITS.arguments) invalid();
  const arguments_ = Object.create(null); let bytes = 0;
  for (const [name, input] of Object.entries(supplied)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(name) || name.startsWith('_lese_')
      || ['fn', 'true', 'false', 'none', 'body', '__proto__', 'prototype', 'constructor'].includes(name)) invalid();
    arguments_[name] = leselangText(input, LESELANG_LIMITS.argumentBytes);
    if ((bytes += encoder.encode(arguments_[name]).length) > LESELANG_LIMITS.argumentTotalBytes) invalid();
  }
  return Object.freeze(arguments_);
}
export function captureLeselangCatalog(value = {}) {
  const data = captureLeselangRecord(value, [], ['scope']);
  if (!Object.hasOwn(data, 'scope')) return Object.freeze({});
  if (data.scope !== LESELANG_TASK_SCOPE && !isLeselangProposalScope(data.scope) && !isLeselangWorldReadScope(data.scope)) invalid();
  return Object.freeze({ scope: data.scope });
}
export function captureLeselangRun(value) {
  const scope = value && typeof value === 'object' ? Object.getOwnPropertyDescriptor(value, 'scope') : undefined;
  const scopedRead = isLeselangWorldReadScope(scope?.value);
  const proposalScope = isLeselangProposalScope(scope?.value);
  if (scope && !scopedRead && !proposalScope) {
    const data = captureLeselangRecord(value, ['scope', 'source', 'arguments', 'expectedJobId']);
    if (data.scope !== LESELANG_TASK_SCOPE || data.expectedJobId !== null && (typeof data.expectedJobId !== 'string'
      || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(data.expectedJobId))) invalid();
    return Object.freeze({ scope: LESELANG_TASK_SCOPE, source: leselangText(data.source, LESELANG_LIMITS.sourceBytes, { nonempty: true }),
      arguments: captureLeselangArguments(data.arguments), expectedJobId: data.expectedJobId });
  }
  const fields = ['source', 'arguments', 'expectedWorldId', 'expectedRevision'];
  if (scope) fields.push('scope');
  const data = captureLeselangRecord(value, fields, scopedRead ? [] : ['allowProposals']);
  if (scope && data.scope !== scope.value) invalid();
  const source = leselangText(data.source, LESELANG_LIMITS.sourceBytes, { nonempty: true });
  const expectedWorldId = leselangText(data.expectedWorldId, 200, { nonempty: true });
  if (typeof data.expectedRevision !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(data.expectedRevision)) invalid();
  if (Object.hasOwn(data, 'allowProposals') && typeof data.allowProposals !== 'boolean') invalid();
  return Object.freeze({ source, arguments: captureLeselangArguments(data.arguments), expectedWorldId,
    expectedRevision: data.expectedRevision, ...(scope ? { scope: data.scope } : {}),
    ...(scopedRead ? {} : { allowProposals: data.allowProposals === true }) });
}
export function captureLeselangApply(value) {
  const data = captureLeselangRecord(value, ['proposalId']);
  if (typeof data.proposalId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(data.proposalId)) invalid();
  return Object.freeze({ proposalId: data.proposalId });
}
export function leselangObject(snapshot, id) {
  leselangText(id);
  const object = snapshot.objects.find(item => item.id === id);
  if (!object) throw leselangError('leselang_object_missing', 'The saved object is unavailable.', 404);
  return object;
}
export function leselangPage(items, offset, encode = item => item) {
  if (typeof offset !== 'bigint' || offset < 0n || offset > 18446744073709551615n) invalid();
  if (offset >= BigInt(items.length)) return [];
  const result = []; let bytes = 0;
  const end = Math.min(items.length, Number(offset) + LESELANG_LIMITS.page);
  for (let index = Number(offset); index < end; index++) {
    const value = encode(items[index], index);
    leselangText(value);
    const length = encoder.encode(value).length;
    if (bytes + length > LESELANG_LIMITS.scalarBytes) break;
    bytes += length; result.push(value);
  }
  return result;
}
const clip = (value, maximum) => [...String(value ?? '')].slice(0, maximum).join('');
export function leselangWorldSummary(snapshot) {
  return JSON.stringify({ id: snapshot.worldId, revision: snapshot.revision, name: clip(snapshot.world?.name, 160),
    objectCount: snapshot.objects.length, resourceCount: snapshot.resources?.length || 0,
    diagnosticCount: snapshot.diagnostics?.length || 0 });
}
export function leselangObjectSummary(snapshot, id) {
  const object = leselangObject(snapshot, id);
  return leselangText(JSON.stringify({ id: object.id, name: clip(object.name, 160), typeRef: clip(object.typeRef, 200),
    revision: object.revision, sourcePath: clip(object.documentRefs[0]?.sourcePath, 512),
    sourceRevision: object.documentRefs[0]?.sourceRevision, propertyCount: Object.keys(object.properties).length }));
}

// Unlike presentation labels in World summaries, author content, names and
// domain metadata are never shortened to make a scalar operation succeed.
export function leselangJson(value) {
  const encoded = JSON.stringify(value);
  try { return leselangText(encoded, LESELANG_LIMITS.scalarBytes); }
  catch { throw leselangError('leselang_scalar_limit', 'This result exceeds the 4096-byte operation budget; request a smaller directory entry.', 413); }
}
export function leselangCreationSummary(catalog) {
  const { instances, ...scene } = catalog.scene;
  return leselangJson({ worldId: catalog.worldId, baseRevision: catalog.baseRevision,
    documentRoot: catalog.documentRoot, documentTypes: catalog.documentTypes, scene,
    instanceCount: instances.length, sourceCount: catalog.sources.length });
}
