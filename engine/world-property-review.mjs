// Shared by field editing and Lese. A scalar path is meaningful only at
// its recorded World, object and document revisions.
import { canonicalJson } from './canonical-json.mjs';
import { canSetObjectProperty } from './world-command-contract.mjs';

const same = (a, b) => canonicalJson(a) === canonicalJson(b);
const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const invalid = () => { throw new Error('The property preview does not match the selected saved field.'); };

export function readSelectedProperty(view, target) {
  if (!view || !target || view.world?.id !== target.worldId || view.world.revision !== target.baseRevision
    || Object.hasOwn(view, 'worldId') && view.worldId !== target.worldId
    || Object.hasOwn(view, 'revision') && view.revision !== target.baseRevision) return null;
  const objects = view.objects.filter(item => item.id === target.objectId);
  const object = objects[0];
  if (objects.length !== 1 || object.worldId !== target.worldId
    || object.revision !== target.objectRevision || object.documentRefs?.[0]?.sourceRevision !== target.sourceRevision
    || !canSetObjectProperty(view, object)) return null;
  const bindings = object.propertyBindings.filter(row => row.propertyPath === target.propertyPath);
  const field = object.properties[target.propertyPath.slice('/properties/'.length)];
  const doc = object.documentRefs[0], ref = bindings[0]?.authorityRef;
  if (bindings.length !== 1 || bindings[0].authorityKind !== 'document' || bindings[0].sourceRevision !== target.sourceRevision
    || !doc.sourcePath || ref?.sourcePath !== doc.sourcePath || ref.range?.unit !== 'utf16'
    || !Number.isSafeInteger(ref.range.start) || !Number.isSafeInteger(ref.range.end)
    || ref.range.start < 0 || ref.range.end < ref.range.start || typeof field?.value !== 'string') return null;
  return { kind: field.kind, value: field.value, sourcePath: doc.sourcePath, range: ref.range };
}

// The planner normalizes the spelling of numeric whitespace and text line
// endings. The command itself must still carry the exact submitted text.
function sameValue(field, input, output) {
  if (typeof input !== 'string' || typeof output !== 'string') return false;
  if (field.kind === 'number') return (input === field.value ? input : input.trim()) === output;
  if (field.kind === 'string' && !/\.(?:json|ya?ml)$/i.test(field.sourcePath)) {
    return input.replace(/\r\n?/g, '\n') === output.replace(/\r\n?/g, '\n');
  }
  return input === output;
}

export function verifyPropertyPreview(field, request, preview) {
  const { command, mode, ...input } = request;
  const proposal = preview?.proposal, change = preview?.change, inverse = preview?.inverseCommand;
  if (!field || command !== 'property.set' || mode !== 'preview' || preview?.status !== 'preview'
    || preview.worldId !== input.worldId || preview.baseRevision !== input.baseRevision || !revision(preview.revision)
    || proposal?.format !== 'viento-changeset' || proposal.schemaVersion !== 1 || proposal.state !== 'proposed'
    || typeof proposal.id !== 'string' || !/^proposal:[a-f0-9]{64}$/.test(proposal.id)
    || proposal.worldId !== input.worldId || proposal.baseRevision !== input.baseRevision
    || !same(proposal.actorRef, input.actorRef) || !same(proposal.affectedObjects, [input.objectId])
    || !same(proposal.preconditions, [{ objectId: input.objectId, revision: input.objectRevision }])
    || !same(proposal.commands, [{ id: command, input }])) invalid();
  if (change?.objectId !== input.objectId || change.propertyPath !== input.propertyPath
    || change.sourcePath !== field.sourcePath || change.beforeSourceRevision !== input.sourceRevision
    || !revision(change.afterSourceRevision) || change.beforeValue !== field.value
    || !sameValue(field, input.value, change.afterValue) || !same(change.range, field.range)
    || typeof change.beforeText !== 'string' || typeof change.afterText !== 'string'
    || change.beforeText.length !== field.range.end - field.range.start
    || !revision(inverse?.objectRevision) || !same(inverse, { ...request, baseRevision: preview.revision,
      objectRevision: inverse.objectRevision, sourceRevision: change.afterSourceRevision, value: field.value })) invalid();
  const unchanged = change.beforeSourceRevision === change.afterSourceRevision;
  if (unchanged !== (preview.revision === input.baseRevision) || unchanged !== (inverse.objectRevision === input.objectRevision)
    || unchanged !== (change.beforeText === change.afterText) || unchanged && change.beforeValue !== change.afterValue) invalid();
  return preview;
}

// Re-serializing the same scalar can alter escaping or YAML quoting. A
// reviewed undo must restore the exact source, even for those documents.
export function verifyPropertyUndo(view, original, command, reverse) {
  if (!same(command, original.inverseCommand) || propertyReadback(original, view) !== 'confirmed') invalid();
  if (!reverse) return;
  const before = original.change, after = reverse.change;
  if (reverse.revision !== original.baseRevision
    || reverse.inverseCommand.objectRevision !== original.proposal.commands[0].input.objectRevision
    || after.afterSourceRevision !== before.beforeSourceRevision || after.afterValue !== before.beforeValue
    || after.beforeText !== before.afterText || after.afterText !== before.beforeText) {
    throw Object.assign(Error('The previous source cannot be restored exactly.'), { code: 'world_property_undo_inexact' });
  }
}

export function matchesPropertyReceipt(review, result) {
  const unchanged = review.change.beforeSourceRevision === review.change.afterSourceRevision;
  return result?.status === (unchanged ? 'unchanged' : 'applied')
    && same(review, { ...result, status: 'preview' });
}

// A receipt identifies an attempt. A separate fresh read establishes what
// is saved now, including changes made by another editor after publication.
export function propertyReadback(review, view) {
  const after = readSelectedProperty(view, review.inverseCommand);
  if (after?.sourcePath === review.change.sourcePath && after.value === review.change.afterValue) return 'confirmed';
  const before = readSelectedProperty(view, review.proposal.commands[0].input);
  return before?.sourcePath === review.change.sourcePath && before.value === review.change.beforeValue ? 'original' : 'changed';
}
