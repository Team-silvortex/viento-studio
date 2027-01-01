import { WORLD_API_PATH } from '../../engine/world-query.mjs';
import { captureProjectionUsesReceipt, projectionPropertyPaths } from '../../engine/projection-uses-receipt.mjs';
import { affectedProjectionInstances, sameProjectionValue } from '../../engine/projection-draft.mjs';

// One read per accepted preview, for both the form and the scalar editor.
// Nothing from the directory can enter the author's write request.
export function inspectProjectionImpact({ world, request, changes, scalar, read, t, done }) {
  const { objectId, baseRevision: expectedRevision } = request;
  const object = world.objects.find(item => item.id === objectId);
  const snapshot = object?.provenance?.authoredProjection?.template.snapshot;
  if (snapshot?.runtime?.kind !== 'scene2d-actor') return null;
  const { kind, ...mapping } = snapshot.runtime;
  const keys = new Set(Object.values(mapping));
  const paths = changes ? null : projectionPropertyPaths(object);
  const fields = snapshot.fields.filter(field => keys.has(field.id) && (changes
    ? changes.some(row => row.id === field.id)
    : paths[field.id] === request.propertyPath && !sameProjectionValue(field.type, scalar.beforeValue, scalar.afterValue)));
  if (!fields.length) return null;
  const impact = { fields };
  if (!world.commands?.some(item => item.id === 'scene.projection_uses')) return impact;
  const pending = impact.pending = new AbortController();
  const params = new URLSearchParams({ command: 'scene.projection_uses', objectId, expectedRevision });
  async function observe() {
    try {
      const { payload } = await read(WORLD_API_PATH + '?' + params,
        { signal: pending.signal, cache: 'no-store' }, 45000, t('读取世界'));
      if (pending.signal.aborted) return;
      const uses = captureProjectionUsesReceipt(payload, world, objectId);
      const affected = affectedProjectionInstances(fields, uses);
      const scenes = new Map(world.objects.map(row => [row.id, row]));
      impact.affected = affected.map(row => {
        const scene = scenes.get(row.sceneId);
        return { ...row, sourcePath: scene.documentRefs[0].sourcePath, sceneName: scene.name };
      });
      impact.unchanged = uses.instances.length - affected.length;
      impact.incomplete = uses.limited || uses.unresolved > 0;
    } catch (error) {
      const code = error.payload?.errorCode || error.payload?.data?.errorCode || error.errorCode;
      // Unavailable means unknown. A revision conflict invalidates the preview.
      if (code === 'world_revision_conflict' || code === 'world_read_conflict') impact.conflict = code;
    }
  }
  void observe().then(() => {
    impact.pending = null;
    if (!pending.signal.aborted) done(impact);
  });
  return impact;
}
