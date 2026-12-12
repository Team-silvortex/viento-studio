// A saved target identifies author bytes. It carries no path authority,
// operation, tool choice or output-specific validation.
export function findSavedDocument(documents, reference) {
  if (typeof reference !== 'string' || !reference) return undefined;
  return documents.find(item => item.record?.id === reference || item.sourcePath === reference);
}

export function savedTargetIdentity({ worldId, revision, objectId, sourceRevision }) {
  return Object.freeze({ worldId, revision, objectId, sourceRevision });
}

const id = value => typeof value === 'string' && value.length > 0 && value.length <= 200;
const hash = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);

export function isSavedTargetIdentity(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 4
    && ['worldId', 'revision', 'objectId', 'sourceRevision'].every(key => Object.hasOwn(value, key))
    && id(value.worldId) && id(value.objectId) && hash(value.revision) && hash(value.sourceRevision);
}

// A World object may have a projected ID without a registration. Resolve
// through its own document reference, then bind the exact registration and
// revision. An unregistered source can be shared without becoming executable.
export function selectSavedObject({ source, projection }, object) {
  const ref = object?.documentRefs?.[0];
  if (!ref?.sourceRevision || !source?.documents) return null;
  const document = findSavedDocument(source.documents, ref.sourcePath);
  if (!document || document.sourcePath !== ref.sourcePath || typeof document.content !== 'string'
    || document.sourceRevision !== ref.sourceRevision
    || (document.record?.id ?? null) !== (object.provenance.identity === 'registered' ? object.id : null)) return null;
  const { id: worldId, revision } = projection.world;
  const selection = savedTargetIdentity({ worldId, revision, objectId: object.id, sourceRevision: ref.sourceRevision });
  return { document, selection };
}
