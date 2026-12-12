import path from 'node:path';
import { portablePath, DOCUMENT_SOURCE_EXTENSIONS } from '../../engine/document-contract.mjs';

// Cheap source eligibility shared with discovery. Export still owns selection,
// media, budgets, snapshot validation and archive publication.
export function documentShareSource(source, documentsRoot) {
  if (!portablePath(source) || !source.startsWith(documentsRoot + '/')) return 'outside';
  return DOCUMENT_SOURCE_EXTENSIONS.includes(path.extname(source).toLowerCase()) ? 'supported' : 'unsupported';
}
