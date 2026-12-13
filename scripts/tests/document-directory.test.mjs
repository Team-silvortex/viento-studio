import test from 'node:test';
import assert from 'node:assert/strict';
import { Element, editorHarness } from './editor-harness.mjs';
import { createCatalogReader } from '../../web/modules/app-document-directory.js';
import { documentBody } from '../../engine/document-presentation.mjs';

const workspace = { version: 3, documentTypes: [{ id: 'hero', label: 'Leads' }] };
const row = n => ({ path: 'hero/' + n, name: 'Lead ' + n, category: 'hero', group: 'Cast', meta: {} });

async function directory(docs) {
  const frames = [], cancelled = [];
  const h = await editorHarness({
    requestAnimationFrame(callback) { frames.push(callback); return frames.length; },
    cancelAnimationFrame(id) { cancelled.push(id); },
    createDocButton(doc) {
      const button = new Element('button');
      button.dataset.path = doc.path;
      return button;
    },
  });
  Object.assign(h.state, { workspace, docs, activePath: docs[0].path });
  h.runtime.rebuildDocPathCaches(docs);
  return { ...h, frames, cancelled,
    paths: () => h.element('docList').querySelectorAll('button').map(button => button.dataset.path),
    search(value) {
      h.element('searchInput').value = value;
      h.runtime.renderFilteredDocs('', { preserveSelection: true });
    },
  };
}

test('a single large group yields between batches and a retired frame cannot replace search results or stats', async () => {
  const docs = Array.from({ length: 241 }, (_, i) => row(i));
  docs[239].content = 'Unmistakable';
  const h = await directory(docs);
  h.search('');
  assert.equal(h.paths().length, 120);
  assert.equal(h.element('leftVisibleStat').textContent, '241');
  h.frames[0]();
  assert.equal(h.paths().length, 240);
  h.search('unmistakable');
  assert.deepEqual(h.cancelled, [2]);
  assert.deepEqual(h.paths(), ['hero/239']);
  const message = h.element('status').textContent;
  h.frames[1]();
  assert.deepEqual(h.paths(), ['hero/239']);
  assert.equal(h.element('status').textContent, message);
  assert.equal(h.element('leftVisibleStat').textContent, '1');
  h.search('');
  h.frames[2](); h.frames[3]();
  assert.deepEqual(h.paths(), docs.map(doc => doc.path));
  assert.equal(h.frames.length, 4);
});

test('a retired tab falls back to All and a project policy change invalidates a reused array', async () => {
  const docs = [row(1)];
  const h = await directory(docs);
  h.state.activeTab = 'type:retired';
  h.search('');
  assert.equal(h.state.activeTab, 'all');
  assert.deepEqual(h.paths(), ['hero/1']);
  assert.equal(h.element('categoryTabs').children[0].getAttribute('aria-selected'), 'true');
  const read = createCatalogReader();
  assert.equal(read(docs, null).counts().hero, 1);
  assert.equal(read(docs, workspace).counts()['type:hero'], 1);
  assert.equal(read(docs, workspace).counts().hero, undefined);
});

for (const side of ['owners', 'ownedDocuments']) {
  test('one-sided ' + side + ' supports the list, return navigation and preferred source selection', async () => {
    const parent = row(1), child = { ...row(2), sourcePath: 'documents/note.md', content: 'Needle' };
    const ownerSide = side === 'owners';
    (ownerSide ? child : parent)[side] = [{ path: ownerSide ? parent.path : child.path, slot: 'Note' }];
    const h = await directory([parent, child]);
    h.element('searchInput').value = 'needle';
    h.runtime.renderFilteredDocs('', { preferredSourcePath: 'docs-standard/documents/note.md' });
    assert.equal(h.state.activePath, child.path);
    assert.equal(h.element('docList').querySelector('.doc-owned-item').dataset.ownedPath, child.path);
    const links = h.element('sectionCards').querySelectorAll('.document-link');
    assert.equal(links[0].dataset.ownedPath, parent.path);
    assert.equal(links.find(link => link.dataset.ownedPath === child.path).getAttribute('aria-current'), 'page');
    assert.equal(h.runtime.directory.visible().length, 1);
  });
}

test('plain body keeps repeated dialogue, omits card values and gives saved source precedence on redraw', async () => {
  const doc = { ...row(1), content: 'Line!\r\n\r\nCard\n\nLine!', fields: { Info: 'Card' }, _contentDedupeKeys: ['Info'] };
  assert.deepEqual(documentBody(doc).paragraphs, ['Line!', 'Line!']);
  const h = await directory([doc]);
  const view = h.runtime.documentView;
  view.show(doc);
  assert.equal(h.element('docContent').textContent, 'Line!\n\nLine!');
  assert.equal(view.current(doc), true);
  assert.equal(view.current({ ...doc, content: 'Line?' }), false);
  doc._contentRenderMode = 'card-only';
  view.content(doc);
  assert.equal(h.element('docContent').style.display, 'none');
  doc._sourceRenderedText = '  Changed!\n';
  assert.equal(view.current(doc), false);
  view.show(doc);
  assert.equal(h.element('docContent').style.display, '');
  assert.equal(h.element('docContent').textContent, doc._sourceRenderedText);
  h.element('heroBanner').textContent = 'Previous project';
  view.reset(true);
  assert.equal(view.current(doc), false);
  for (const id of ['heroBanner', 'docContent', 'docTitle', 'metaCards']) assert.equal(h.element(id).textContent, '');
});
