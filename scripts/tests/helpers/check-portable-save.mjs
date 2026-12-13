// Run only on the disposable author copies made by portable-author-games-smoke.
// The competing writer simulates a second editor while the local draft is open.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { readRegistry } from '../../lib/workspace.mjs';
import { transactionHash as hash } from '../../lib/world-transaction-state.mjs';
import { editorPorts } from './platformer-editor.mjs';
import { wait } from './world-build-browser.mjs';

export async function checkPortableSave(editor, author) {
  const { authors, call, click, evaluate, ready, saves } = editor;
  const { openDocument, savedIdle, leaveEditor } = editorPorts(editor, { wait });
  const first = saves.length, before = await authors(), source = 'documents/scripts/menu.txt';
  const { documents } = await readRegistry(author);
  const menu = documents.find(d => d.sourcePath === source);
  const other = documents.find(d => d.sourcePath.startsWith('documents/scripts/') && d !== menu);
  assert.ok(menu && other);
  const file = path.join(author, source), original = await fs.readFile(file, 'utf8');
  const edited = '# Saved before migration\n' + original;
  const local = '# Pending local edit\n' + edited;
  const external = '# Second editor\n' + edited;
  const state = "(await import('/web/modules/app-state.js')).appState";
  const value = () => evaluate("document.querySelector('#docSourceEditor').value");

  async function replace(text) {
    await evaluate("document.querySelector('#docSourceEditor').select()");
    await call('Input.insertText', { text });
    assert.equal(await value(), text);
  }
  async function save(text) {
    await replace(text);
    await click('#docSaveBtn');
    await savedIdle();
    assert.deepEqual(await authors(), { ...before, [source]: hash(text) });
  }

  await openDocument(menu);
  assert.equal(await value(), original);
  await save(edited);
  await openDocument(other);
  await openDocument(menu);
  assert.equal(await value(), edited);
  assert.equal(await evaluate(state + '.activeEditSourceVersion'), hash(edited));

  await replace(local);
  await fs.writeFile(file, external);
  await click('#docSaveBtn');
  await click('#docSaveConflictKeepBtn');
  await wait(() => evaluate('!' + state + '.isSaving'), 'keep the local draft');
  assert.equal(await value(), local);
  assert.equal(await evaluate(state + '.editHasUnsavedChanges'), true);
  assert.deepEqual(await authors(), { ...before, [source]: hash(external) });

  await click('#docSaveBtn');
  await click('#docSaveConflictReloadBtn');
  await savedIdle();
  assert.equal(await value(), external);
  assert.equal(await evaluate(state + '.activeEditSourceVersion'), hash(external));
  await save(original);
  await leaveEditor();
  await ready('#docExportBtn');
  assert.deepEqual(await authors(), before);
  const requests = saves.slice(first);
  const statuses = requests.map(row => row.status);
  assert.deepEqual(statuses, [200, 409, 409, 200]);
  for (const row of requests) {
    assert.equal(row.source, 'docs-standard/' + source);
    assert.equal(row.guarded, true);
    assert.equal(row.forced, false);
  }
  return { source, statuses, reopened: hash(edited), conflictPreserved: hash(external), restored: hash(original) };
}
