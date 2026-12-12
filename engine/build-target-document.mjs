// Fresh recognition only. The build catalog may keep an older broken target
// visible for diagnostics, but another saved selection never inherits it.
import { inspectProjectAssembly } from './project-assembly.mjs';

export function inspectBuildDocument(document) {
  if (!document.record?.id || !document.sourcePath.toLowerCase().endsWith('.json')) return null;
  let value, parsed = false;
  try { value = JSON.parse(document.content?.replace(/^\uFEFF/, '')); parsed = true; }
  catch { /* A damaged assembly may still carry its explicit marker. */ }
  const assembly = inspectProjectAssembly(document.content);
  const kind = assembly.recognized ? 'project' : value?.format === 'viento-scene2d' ? 'scene2d' : 'document';
  return { kind, value, parsed, assembly };
}
