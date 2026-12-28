import path from 'node:path';
import { createHash } from 'node:crypto';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { userError } from './user-message.mjs';
import { readRegistry, readWorkspace } from './workspace.mjs';
import { resolveDocumentDefinition, workspacePaths } from './project-layout.mjs';
import { createDocumentFieldDraft } from '../../engine/fields.mjs';
export { createDocumentFieldDraft };
const invalid = message => userError(message, 400, 'field_draft_invalid');

// A template edit, type reassignment or recreated registry entry retires
// the local grant even if the visible values and field labels still match.
function templateRules(manifest, descriptor, record, sourcePath) {
  const type = manifest?.documentTypes?.find(item => item.id === descriptor.documentType);
  if (!type || manifest.version < 2) return;
  const revision = createHash('sha256').update(canonicalJson([manifest.id, sourcePath, record?.id ?? null, type])).digest('hex');
  return { workspaceId: manifest.id, typeId: type.id, revision, rules: type.fieldRules ?? [] };
}

export async function prepareDocumentFields(root, payload = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw invalid('字段读取参数无效。');
  const { content, sourcePath, documentType } = payload;
  const manifest = readWorkspace(root);
  const prefix = workspacePaths(manifest).documents + '/';
  if (typeof content !== 'string' || typeof sourcePath !== 'string' || !sourcePath.startsWith(prefix)
    || sourcePath.split('/').some(part => !part || part === '.' || part === '..') || sourcePath.includes('\\')
    || !['', '.md', '.txt', '.json', '.yaml', '.yml'].includes(path.extname(sourcePath).toLowerCase())) {
    throw invalid('字段读取参数无效。');
  }
  const registry = await readRegistry(root);
  const record = registry.documents.find(record => record.sourcePath === sourcePath);
  const descriptor = resolveDocumentDefinition(manifest, sourcePath, record || (documentType ? { documentType } : {}));
  const catalog = payload.includeRules === true && templateRules(manifest, descriptor, record, sourcePath);
  const draft = createDocumentFieldDraft(content, sourcePath, descriptor, {
    includeSections: payload.includeSections, includeRulePaths: Boolean(catalog),
  });
  if (catalog) draft.templateRules = catalog;
  return draft;
}
