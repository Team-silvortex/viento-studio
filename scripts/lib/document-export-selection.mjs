// Optional precondition for exports initiated from a saved World selection.
// The caller cannot use a matching file name to substitute a different object.
import { isSavedTargetIdentity, savedTargetIdentity, selectSavedObject } from '../../engine/saved-target.mjs';
import { readWorldWithRegistry } from '../adapters/node-world-projection.mjs';
import { userError } from './user-message.mjs';

const conflict = () => userError('已保存版本有变化。请先保留草稿，再刷新世界。', 409, 'export_selection_conflict');

export async function pinDocumentExport(root, options, signal) {
  const { selection, path } = options;
  if (options.kind !== 'document' || !isSavedTargetIdentity(selection)) {
    throw userError('请选择当前项目中的正文文档', 400, 'export_selection_invalid');
  }
  const expected = savedTargetIdentity(selection);
  const observed = await readWorldWithRegistry(root, { signal });
  signal?.throwIfAborted();
  const object = observed.projection.objects.find(item => item.id === expected.objectId);
  const target = selectSavedObject(observed, object);
  if (!target || (path !== undefined && path !== target.document.sourcePath)
    || Object.keys(expected).some(key => expected[key] !== target.selection[key])) throw conflict();

  // Retain only identities while the export owner reads and verifies its own
  // files, including part-of descendants. Do not keep another copy of the World.
  const revisions = new Map(observed.source.documents.map(doc =>
    [doc.sourcePath, { id: doc.record?.id, revision: doc.sourceRevision }]));
  return {
    sourcePath: target.document.sourcePath, manifest: observed.source.workspace, registry: observed.registry,
    verify(sourcePath, id, digest) {
      const pinned = revisions.get(sourcePath);
      if (!pinned || pinned.id !== id || pinned.revision !== 'sha256:' + digest) throw conflict();
    },
  };
}
