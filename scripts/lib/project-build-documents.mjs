import { createProjectAssemblyDocumentService } from './project-assembly-documents.mjs';
import { createRuntimeCaseDocumentService } from './runtime-case-documents.mjs';
import { createPhysicsReplayDocumentService } from './physics-replay-documents.mjs';
import { createPhysicsReplayCaseDocumentService } from './physics-replay-case-documents.mjs';
import { createRuntimeCaseSuiteDocumentService } from './runtime-case-suites.mjs';

// Only routes produced by checkBuildRequest reach this adapter. Each
// document service retains its own locking, source checks and write receipt.
export function createBuildDocumentRouter(root, { onWrite, invalidateCatalog }) {
  const services = {
    assembly: createProjectAssemblyDocumentService(root, { onWrite }),
    case: createRuntimeCaseDocumentService(root, { onWrite }),
    suite: createRuntimeCaseSuiteDocumentService(root, { onWrite }),
    'physics-replay': createPhysicsReplayDocumentService(root, { onWrite }),
    'physics-case': createPhysicsReplayCaseDocumentService(root, { onWrite }),
  };
  return async ({ family, operation }, payload) => {
    const service = services[family];
    switch (operation) {
      case 'list': return family === 'assembly' ? service.list() : service.list(payload.sceneId);
      case 'load': return service.load(payload.documentId);
      case 'inspectInputs': return service.inspectInputs(payload);
      case 'save': {
        const result = await service.save(payload);
        if (family === 'assembly') invalidateCatalog();
        return result;
      }
      default: throw new TypeError('Unsupported document operation.');
    }
  };
}
