import { browserSourceHashes } from './browser-module-inputs.mjs';
import { transactionHash } from '../../lib/world-transaction-state.mjs';
import { buildPanelFiles } from './build-panel-sources.mjs';

// Both browser drivers must pin the same build controls and dispatch paths.
// These are selected inputs. Full desktop resources have a separate receipt.
const common = [
  ...buildPanelFiles, 'web/project-build.css', 'web/i18n/en.js', 'web/i18n/ja.js',
  'engine/project-build-reads.mjs', 'engine/project-build-request.mjs', 'engine/project-build-run.mjs',
  'engine/project-replay-scope.mjs', 'engine/project-physics2d-replay-review.mjs', 'engine/project-physics2d-replay-case.mjs',
  'engine/leselang-control.mjs', 'engine/leselang-operations.mjs', 'engine/leselang-scopes.mjs',
  'scripts/adapters/node-project-build.mjs', 'scripts/lib/project-build-service.mjs',
  'scripts/lib/project-build-documents.mjs', 'scripts/lib/project-build-artifacts.mjs', 'scripts/lib/project-task-reader.mjs',
  'scripts/lib/leselang-service.mjs', 'scripts/lib/leselang-world-scopes.mjs', 'scripts/lib/leselang-task-service.mjs',
  'scripts/doc-site-server.mjs', 'scripts/lib/doc-api-service.mjs',
  'scripts/tests/helpers/build-panel-sources.mjs', 'scripts/tests/helpers/build-workflow-inputs.mjs',
  'scripts/tests/helpers/world-build-browser.mjs', 'scripts/tests/helpers/prepared-editor-runtime.mjs',
  'scripts/tests/helpers/topdown-progress-input.py',
];

export async function buildWorkflowInputs(extra) {
  return browserSourceHashes('build', [...common, ...extra], transactionHash);
}
