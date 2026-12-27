// Scope a document lookup to one Lese invocation and one saved World.
// Input editing additionally needs the verified map catalogue.
import { contentRevision } from './content-revision.mjs';
import { checkedCatalog, checkedDocument } from '../../engine/project-assembly-editor.mjs';
import { checkSignal } from './leselang-execution.mjs';

export function createSavedAssemblyReader({ documents, view, signal, conflict, invalid, requireMaps = false }) {
  const objects = new Map(view.objects.map(item => [item.id, item]));
  const loaded = new Map();
  let catalog;

  function verify(row) {
    const object = objects.get(row.id);
    const ref = object?.documentRefs?.[0];
    if (object?.provenance?.identity !== 'registered' || object.documentRefs?.length !== 1
      || ref?.sourcePath !== row.path || ref.sourceRevision !== row.version) throw conflict();
  }

  async function directory(context) {
    checkSignal(signal); checkSignal(context.signal);
    if (catalog) return catalog;
    const raw = await documents.list();
    checkSignal(signal); checkSignal(context.signal);
    if (raw?.worldId !== view.worldId || raw.baseRevision !== view.revision) throw conflict();
    let data;
    try { data = checkedCatalog(raw); } catch { throw invalid(); }
    if (requireMaps && !data.inputMaps) throw invalid();
    data.documents = data.documents.filter(row => row.valid === true);
    for (const row of data.documents) verify(row);
    if (requireMaps) for (const row of data.inputMaps) verify(row);
    catalog = data;
    return data;
  }

  async function read(id, context) {
    const data = await directory(context);
    const row = data.documents.find(item => item.id === id);
    if (!row) throw invalid();
    if (loaded.has(id)) return loaded.get(id);
    checkSignal(signal); checkSignal(context.signal);
    const raw = await documents.load(id);
    checkSignal(signal); checkSignal(context.signal);
    let result;
    try { result = checkedDocument(raw, id); } catch { throw invalid(); }
    const { value, draft } = result;
    if (value.worldId !== view.worldId || value.baseRevision !== view.revision || row.path !== value.path
      || row.version !== value.version || row.documentType !== value.documentType || value.valid !== true
      || value.version !== contentRevision(value.content)) throw conflict();
    const selected = { data, value, draft, row };
    loaded.set(id, selected);
    return selected;
  }
  return { directory, read };
}
