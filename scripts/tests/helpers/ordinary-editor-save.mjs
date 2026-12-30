import assert from 'node:assert/strict';
import { readRegistry } from '../../lib/workspace.mjs';

// A click dispatches Save, it does not acknowledge publication. In particular,
// the registration can still have a temporary sibling during the write.
const editor = `(s => ({
  saving: s.isSaving, creating: s.isCreating, rebuilding: s.isRebuilding,
  loading: s.isLoadingSource, dirty: s.editHasUnsavedChanges,
  id: s.docs.find(row => row.path === s.activePath)?.id
}))((await import('/web/modules/app-state.js')).appState)`;

export async function saveOrdinaryDocument({ author, click, wait, evaluate }, file) {
  await click('#docSaveBtn');
  let current;
  await wait(async () => {
    current = await evaluate(editor);
    return !current.saving && !current.creating && !current.rebuilding && !current.loading
      && !current.dirty && Boolean(current.id);
  }, 'saved and indexed ' + file);
  // A settled editor must match a strict disk read. Do not retry a failed
  // registration or mistake an older document for the one just saved.
  const saved = (await readRegistry(author)).documents.find(row => row.sourcePath === file);
  assert.ok(saved, 'saved registration ' + file);
  assert.equal(current.id, saved.id, 'active document after Save ' + file);
  return saved;
}
