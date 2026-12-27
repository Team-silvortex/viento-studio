import { queryWorldProjection, validateWorldQuery } from '../../engine/world-query.mjs';
import { readWorldSnapshot } from './node-world-snapshot.mjs';

// Keep the established query entry point for clients that also read a
// snapshot. Read-only consumers can import the reader directly.
export { readWorldSnapshot, readWorldProjection, readWorldWithRegistry } from './node-world-snapshot.mjs';

export function createWorldQueryService(root, { readSnapshot = readWorldSnapshot, actionHost } = {}) {
  if (typeof readSnapshot !== 'function') throw new TypeError('World queries require a trusted snapshot reader.');
  let reading = null;
  return async (query = {}, { local = true } = {}) => {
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
    if (input.command === 'object.locate') {
      // Only this query initializes the core; existing projection-only reads
      // keep their current carrier and never depend on the new operation.
      await import('./node-studio-core.mjs');
      const { queryWorldSourceLocation } = await import('../../engine/world-source-query.mjs');
      return queryWorldSourceLocation(observed, input);
    }
    return queryWorldProjection(observed.projection, input);
  };
}
