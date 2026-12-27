// These files form the capture path used by the CLI, editor and Lese.
// Include deferred implementation modules in receipts even on a warm host.
export const buildSnapshotFiles = Object.freeze([
  'scripts/tests/helpers/build-snapshot-sources.mjs',
  'scripts/adapters/node-build-snapshot.mjs',
  'scripts/adapters/node-build-files.mjs',
  'scripts/adapters/node-build-selection.mjs',
  'scripts/adapters/node-build-capture.mjs',
  'scripts/adapters/node-world-snapshot.mjs',
  'engine/scene-draft-request.mjs',
  'engine/scene-draft-preview.mjs',
]);
