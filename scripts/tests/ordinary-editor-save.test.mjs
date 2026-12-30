import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { readRegistry, registerWorkspace } from '../lib/workspace.mjs';
import { saveOrdinaryDocument } from './helpers/ordinary-editor-save.mjs';

async function fixture(t) {
  const author = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-save-observer-'));
  t.after(() => fs.rm(author, { recursive: true, force: true }));
  const { workspace } = await registerWorkspace(author);
  const file = workspace.paths.documents + '/notes.md';
  await fs.writeFile(path.join(author, file), '# Notes\n');
  await registerWorkspace(author);
  const [row] = (await readRegistry(author)).documents;
  const temporary = path.join(author, 'metadata/documents', row.id + '.json.' + randomUUID() + '.tmp');
  // Model the interval between linking the registration and retiring the temp file.
  await fs.link(path.join(author, 'metadata/documents', row.id + '.json'), temporary);
  let clicks = 0;
  const ui = {
    author,
    click(selector) { assert.equal(selector, '#docSaveBtn'); assert.equal(++clicks, 1); },
    evaluate: () => ({ id: row.id }),
    wait: async check => assert.equal(await check(), true),
  };
  return { ui, temporary, row, file, clicked: () => clicks };
}

test('ordinary Save waits for the editor and the index before reading a new registration once', async t => {
  const { ui, temporary, row, file, clicked } = await fixture(t);
  let state;
  ui.evaluate = () => state;
  ui.wait = async check => {
    assert.equal(clicked(), 1);
    for (const flag of ['creating', 'dirty', 'saving', 'rebuilding', 'loading']) {
      state = { id: row.id, [flag]: true };
      assert.equal(await check(), false, flag);
    }
    state = {};
    assert.equal(await check(), false);
    await fs.unlink(temporary);
    state = { id: row.id };
    assert.equal(await check(), true);
  };
  assert.deepEqual(await saveOrdinaryDocument(ui, file), row);
  assert.equal(clicked(), 1);
});

test('a pending registration after the editor settles is still a strict read error', async t => {
  const { ui, file, clicked, temporary } = await fixture(t);
  await assert.rejects(saveOrdinaryDocument(ui, file), /\.tmp/);
  assert.equal(clicked(), 1);
  assert.ok((await fs.stat(temporary)).isFile());
});

test('a clean editor on a different document cannot verify an ordinary Save', async t => {
  const { ui, file, temporary } = await fixture(t);
  await fs.unlink(temporary);
  ui.evaluate = () => ({ id: randomUUID() });
  await assert.rejects(saveOrdinaryDocument(ui, file), /active document after Save/);
  await assert.rejects(saveOrdinaryDocument({ ...ui, click() {} }, file + '.missing'), /saved registration/);
});
