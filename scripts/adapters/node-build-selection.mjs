import { inspectBuildDocument } from '../../engine/build-target-document.mjs';
import { selectSavedObject } from '../../engine/saved-target.mjs';
import { buildError } from './node-build-files.mjs';

export const buildSelectionConflict = () => buildError('build_selection_conflict',
  'The saved build selection changed. Refresh World and select the target again.', { statusCode: 409 });

// Check the actual registration and declaration at each read. Cached catalog
// labels, path-derived objects and an assembly's entry scene cannot stand in.
export function matchesBuildSelection(observed, selection) {
  const object = observed.projection.objects.find(item => item.id === selection.objectId);
  const target = selectSavedObject(observed, object);
  return Boolean(target && target.document.record?.id === selection.objectId
    && Object.keys(target.selection).every(key => target.selection[key] === selection[key])
    && ['scene2d', 'project'].includes(inspectBuildDocument(target.document)?.kind));
}

export function assertBuildSelection(observed, selection) {
  if (!matchesBuildSelection(observed, selection)) throw buildSelectionConflict();
}
