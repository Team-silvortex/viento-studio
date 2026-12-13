// A preview belongs to one editor document. The last valid frame can be
// inspected while the text changes. Navigating to a declaration or sampling
// a particle field requires the exact snapshot that produced that frame.
import { createScene3DObjectIndex, queryScene3DObjects } from './scene3d-navigation.mjs';

export function eligible(context) {
  return Boolean(context.editable && !context.creating && context.sourceJSON === true
    && typeof context.sourcePath === 'string' && context.sourcePath && typeof context.sourceToken === 'string');
}

export function sameDocument(context, snapshot) {
  return Boolean(snapshot && eligible(context) && context.sourcePath === snapshot.sourcePath);
}

export function currentSnapshot(context, snapshot) {
  return sameDocument(context, snapshot) && context.sourceToken === snapshot.token;
}

export function captureSource(context, source) {
  if (!source) return null;
  const { sourcePath, token, content } = source;
  if (typeof content !== 'string' || !currentSnapshot(context, { sourcePath, token })) return null;
  return Object.freeze({ sourcePath, token, content });
}

// The native parser is the sole authority for object declarations and ranges.
// Retain the selected UUID across reorderings, even when search hides it.
export function preparePreview(snapshot, parsed, selected) {
  const index = createScene3DObjectIndex(parsed);
  const session = { snapshot, parsed, index };
  return { session, selected: hasInstance(session, selected) ? selected : index.objects[0].instanceId };
}

export function hasInstance(session, instanceId) {
  return Boolean(session && typeof instanceId === 'string'
    && session.index.objects.some(object => object.instanceId === instanceId));
}

export function canLocate(context, session, selected) {
  return !context.busy && currentSnapshot(context, session?.snapshot) && hasInstance(session, selected);
}

export function objectList(session, query, selected) {
  const matches = session ? queryScene3DObjects(session.index, query) : [];
  return { matches, total: session?.index.objects.length || 0,
    selectionHidden: Boolean(session && selected && !matches.some(row => row.instanceId === selected)) };
}
