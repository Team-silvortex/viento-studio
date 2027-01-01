import { queryWorldProjection, validateWorldQuery } from '../../engine/world-query.mjs';
import { readWorldSnapshot } from './node-world-snapshot.mjs';
import { digest } from './node-source-io.mjs';

// Keep the established query entry point for clients that also read a
// snapshot. Read-only consumers can import the reader directly.
export { readWorldSnapshot, readWorldProjection, readWorldWithRegistry } from './node-world-snapshot.mjs';

export function createWorldQueryService(root, { readSnapshot = readWorldSnapshot, actionHost } = {}) {
  if (typeof readSnapshot !== 'function') throw new TypeError('World queries require a trusted snapshot reader.');
  let reading = null;
  const queryWorld = async (query = {}, { local = true } = {}) => {
    const input = validateWorldQuery(query);
    if (!reading) reading = Promise.resolve(readSnapshot(root)).finally(() => { reading = null; });
    const observed = await reading;
    // Keep optional actions, the Studio profile registry and source tooling
    // off the plain projection path. Each receives the same captured input.
    if (input.command === 'object.actions') {
      const { queryObjectActions } = await import('./node-object-actions.mjs');
      return queryObjectActions(observed, input, actionHost, local);
    }
    if (input.command === 'project.capabilities') {
      const { queryProjectCapabilities } = await import('../../engine/project-capabilities.mjs');
      return queryProjectCapabilities(observed, input);
    }
    if (input.command.startsWith('scene.')) {
      await import('./node-studio-core.mjs');
      const { querySceneField } = await import('../../engine/world-scene-field.mjs');
      return querySceneField(observed, input, { digest });
    }
    if (input.command === 'object.locate') {
      // Ordinary projection-only reads do not require a Studio core.
      await import('./node-studio-core.mjs');
      const { queryWorldSourceLocation } = await import('../../engine/world-source-query.mjs');
      return queryWorldSourceLocation(observed, input);
    }
    return queryWorldProjection(observed.projection, input);
  };
  // A host-only probe lets discovery check the same lazily loaded core
  // without selecting an actor or changing ordinary World snapshots.
  Object.defineProperty(queryWorld, 'sceneFieldEditAvailable', { async value() {
    await import('./node-studio-core.mjs');
    const { getStudioCoreSceneFieldEditMetadata } = await import('../../engine/studio-core.mjs');
    return getStudioCoreSceneFieldEditMetadata().ready;
  } });
  return Object.defineProperty(queryWorld, 'sceneFieldsAvailable', { async value() {
    await import('./node-studio-core.mjs');
    const { getStudioCoreSceneFieldsMetadata } = await import('../../engine/studio-core.mjs');
    return getStudioCoreSceneFieldsMetadata().ready;
  } });
}
