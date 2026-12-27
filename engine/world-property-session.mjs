import { readSelectedProperty, verifyPropertyPreview, matchesPropertyReceipt, propertyReadback, verifyPropertyUndo } from './world-property-review.mjs';

const copy = data => JSON.parse(JSON.stringify(data), (_, item) =>
  item && typeof item === 'object' ? Object.freeze(item) : item);

// A pending apply owns the original immutable review, never a fresh dispatch.
// A later source check may reconcile it but cannot write or retry the command.
export async function visitPropertyEdit({ mode, view, request, value, review, undoOf, send, read }) {
  let receipt;
  if (mode === 'preview' || mode === 'apply') {
    const command = { ...request, value, mode: 'preview' };
    const field = readSelectedProperty(view, command);
    if (!field) throw Error('The selected saved field is no longer available.');
    if (mode === 'preview') {
      if (undoOf) verifyPropertyUndo(view, undoOf, command);
      const result = verifyPropertyPreview(field, command, await send(copy(command)));
      if (undoOf) verifyPropertyUndo(view, undoOf, command, result);
      return { phase: 'preview', review: copy(result) };
    }
    verifyPropertyPreview(field, command, review);
    if (undoOf) verifyPropertyUndo(view, undoOf, command, review);
    receipt = await send({ ...command, mode: 'apply' });
    if (!matchesPropertyReceipt(review, receipt)) throw Error('The property receipt differs from the preview.');
  } else if (mode !== 'recheck' || !review) throw Error('A pending property review is required.');

  const latest = await read();
  const phase = propertyReadback(review, latest);
  if (phase !== 'confirmed') return { phase };
  const original = review.change.afterValue;
  // The operator may have kept typing after a lost reply. Only after an
  // explicit matching read can that newer text target the new source revision.
  const edited = value !== review.proposal.commands[0].input.value;
  const continued = edited ? { request: { ...review.inverseCommand, value: original }, value, original } : null;
  // Offer one inverse only after a positively acknowledged write and fresh
  // readback. A reconciled value alone cannot attribute a write to this author.
  const undo = !undoOf && !continued && receipt?.status === 'applied' && original !== review.change.beforeValue
    ? Object.freeze({ request: review.inverseCommand, original, value: review.change.beforeValue, undoOf: review }) : null;
  return { phase, latest, continued, undo, receipt: receipt || { status: 'reconciled', change: review.change } };
}
