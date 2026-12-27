// A new keyboard map uses ordinary object.create. Keep the exposed contract
// narrower: one canonical document, one UUID record, no links or asset edits.
import { getCreatePathError } from './document-contract.mjs';
import { renderInputMap } from './input-map-source.mjs';

export function validInputMapDestination(owner, path, type) {
  return typeof path === 'string' && path.startsWith(owner.documentRoot + '/')
    && /\.json$/i.test(path) && !getCreatePathError(path) && owner.documentTypes.some(row => row.id === type);
}

export function createInputMapSource(owner, { actions, path, type }) {
  if (!validInputMapDestination(owner, path, type)) throw Error('Invalid input map destination.');
  return renderInputMap(actions);
}


export function sharedInputMapKeys(actions) {
  const seen = new Set(), shared = new Set();
  for (const action of actions) for (const key of action.keys) {
    if (seen.has(key)) shared.add(key);
    seen.add(key);
  }
  return [...shared];
}
