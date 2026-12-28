// Shared transport names only: safe for browser hosts without a module bundler.
export const PROJECT_BUILD_API_PATH = '/api/project-build';

// These diagnostics invalidate a previous file check. A transport error
// alone says nothing about whether the generated files are still valid.
const verificationConflicts = new Set([
  'backend_project_changed', 'backend_project_owner_changed', 'backend_project_workspace_changed',
  'backend_project_catalog_changed', 'backend_project_invalid', 'backend_project_unavailable',
  'runtime_artifact_changed', 'runtime_build_invalid',
]);
export const isBackendProjectVerificationConflict = code => verificationConflicts.has(code);
