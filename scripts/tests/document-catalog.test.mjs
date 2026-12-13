import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocumentCatalog, collectSearchText, displayCategory, matchesTab, projectCategories, usesVientoDisplay } from '../../engine/document-catalog.mjs';
import { getHeroDisplayKey, splitItemGroup, detectItemRole } from '../../engine/viento-catalog.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

const workspace = { version: 3, documentTypes: ['hero', 'backstory', 'item', 'scene'].map(id => ({ id })) };
const paths = rows => rows.map(row => row.path);

test('catalog and historical grouping stay independent of hosts, rendering and editor state', async () => {
  await exclude('engine/document-catalog.mjs', /^(?!engine\/)/);
  await exclude('engine/viento-catalog.mjs', /^(?!engine\/)/);
});

test('project types and explicit layouts win over historical names and example badges', () => {
  const docs = workspace.documentTypes.map(({ id }) => Object.freeze({
    path: id, category: id, name: 'Same', group: 'Level / Path / Detail', fields: { 主动: '治疗' }, meta: { purpose: '旧用途' },
  }));
  for (const project of [workspace, { ...workspace, version: 2, projectTypes: true, example: { id: 'official' } }]) {
    assert.equal(projectCategories(project), true);
    const catalog = createDocumentCatalog({ workspace: project, docs });
    assert.deepEqual(catalog.counts(), { all: 4, 'type:hero': 1, 'type:backstory': 1, 'type:item': 1, 'type:scene': 1 });
    assert.equal(catalog.backstory(docs[0]), null);
    for (const doc of docs) {
      assert.equal(usesVientoDisplay(doc, project), false);
      assert.equal(displayCategory(doc, project), doc.category);
      assert.equal(catalog.filter('SaME', 'type:' + doc.category)[0], doc);
      assert.deepEqual([...catalog.groups().get(doc.category).keys()], [doc.group]);
    }
  }
  const layout = { schemaVersion: 'viento-layout-v1', sections: [] };
  const laidOut = docs.map(row => ({ ...row, layout }));
  assert.ok(laidOut.every(row => !usesVientoDisplay(row, { version: 1 })));
  assert.equal(createDocumentCatalog({ docs: laidOut }).filter().length, docs.length);
  assert.equal(usesVientoDisplay({ category: 'prose' }, null), false);
});

test('legacy flat links keep original row identities, ignore chapters and never choose between ambiguous names', () => {
  const hero = Object.freeze({ path: 'main', category: 'hero', name: '中庭' });
  const story = Object.freeze({ path: 'about', category: 'backstory', name: '中庭', content: 'Birthplace' });
  const chapter = { ...story, path: 'chapter', sourcePath: 'design-data/backstory/第一幕/景/01.md', content: 'Chapter' };
  const catalog = createDocumentCatalog({ docs: [story, chapter, hero] });
  assert.equal(usesVientoDisplay(hero, null), true);
  assert.equal(displayCategory(hero), 'character');
  assert.equal(matchesTab(hero, 'hero'), true);
  assert.match(getHeroDisplayKey(chapter), /^chapter:/);
  assert.equal(catalog.backstory(hero), story);
  assert.deepEqual(paths(catalog.filter()), ['chapter', 'main']);
  assert.equal(catalog.filter('birthplace', 'hero')[0], hero);
  assert.deepEqual(catalog.filter('', 'other'), [chapter]);
  assert.deepEqual(catalog.counts(), { all: 2, hero: 1, item: 0, other: 1 });
  for (const extra of [{ ...hero, path: 'another' }, { ...story, path: 'another' }]) {
    const ambiguous = createDocumentCatalog({ docs: [story, hero, extra] });
    assert.equal(ambiguous.backstory(hero), null);
    assert.equal(ambiguous.filter().length, 3);
  }
  const explicit = createDocumentCatalog({ docs: [hero, { ...story, owners: [] }] });
  assert.equal(explicit.backstory(hero), null);
  assert.equal(explicit.filter().length, 2);
});

test('nested text reaches every visible owner while missing parents keep their children visible', () => {
  const rows = [
    { category: 'hero', path: 'a', owners: [] },
    { category: 'scene', path: 'b', ownedDocuments: [{ path: 'branch' }] },
    { category: 'item', path: 'branch', owners: [{ path: 'a' }], ownedDocuments: [{ path: 'leaf' }] },
    { category: 'backstory', path: 'leaf', content: '神殿' },
    { category: 'scene', path: 'orphan', owners: [{ path: 'missing' }], _searchText: '神殿 Library' },
  ];
  const catalog = createDocumentCatalog({ workspace, docs: rows });
  assert.deepEqual(paths(catalog.filter('神殿')), ['a', 'b', 'orphan']);
  assert.deepEqual(paths(catalog.filter('神殿', 'type:scene')), ['b', 'orphan']);
  assert.deepEqual(paths(catalog.filter('library')), ['orphan']);
  assert.equal(catalog.counts()['type:item'], 0);
  assert.equal(catalog.counts().all, 3);
});

test('exact text search includes body, structured fields, tables, lists, nested layouts and typed scalar values', () => {
  const doc = { category: 'scene', path: 'one', content: '空を見て', meta: { title: 'A title' },
    fields: { nested: { label: 'Crème' } }, blocks: [
      { type: 'paragraph', text: '旅人😀' }, { type: 'list', items: ['raven'] },
      { type: 'table', header: ['季節'], rows: [['spring']] },
    ], layout: { schemaVersion: 'viento-layout-v1', sections: [
      { title: '昼', blocks: [{ type: 'json', value: { flags: [0, false, { scale: 'αβ' }] } }] },
    ] },
    _sourceCachedText: 'PRIVATE', _sourceRenderedText: 'not-yet-indexed',
  };
  const catalog = createDocumentCatalog({ workspace, docs: [doc] });
  for (const query of ['見', 'a TITLe', 'crÈme', '旅人😀', 'RavEN', '季節', 'riNg', '昼', 'flags', '0', 'false', 'SCALE', 'αβ']) {
    assert.equal(catalog.filter(query)[0], doc, query);
  }
  for (const query of ['private', 'not-yet-indexed', '[object object]', 'undefined', 'raen']) {
    assert.equal(catalog.filter(query).length, 0, query);
  }
  assert.equal(catalog.filter('spring'), catalog.filter(' SPRING '));
  assert.equal(catalog.groups(), catalog.groups(catalog.filter()));
  assert.equal(collectSearchText(doc), collectSearchText({ ...doc, _searchText: 'retired' }));
});

test('legacy item grouping groups repeated subtypes without touching modern item labels', () => {
  const item = { path: 'first', category: 'item', group: '物品 / 商店 / 套装', fields: { 主动: '记录' } };
  const second = { ...item, path: 'second', fields: { 被动技能: '记录' } };
  const prior = createDocumentCatalog({ docs: [item, second] });
  assert.deepEqual(splitItemGroup('物品 / 商店 / 套装.json'), { type: '商店', subType: '套装' });
  assert.equal(detectItemRole({ 主动: '', 被动: '' }), '主动·被动');
  assert.deepEqual([...prior.groups().get('item').keys()], ['商店 / 套装 / 主动', '商店 / 套装 / 被动']);
  const modern = createDocumentCatalog({ workspace, docs: [item, second] });
  assert.deepEqual([...modern.groups().get('item').keys()], [item.group]);
});

test('query reuse stays scoped to the catalog and bounded across terms and tabs', () => {
  const docs = [{ path: 'first', category: 'hero', content: 'word' }];
  const catalog = createDocumentCatalog({ workspace, docs });
  const match = catalog.filter('word');
  assert.equal(catalog.filter('Word'), match);
  for (let i = 0; i < 70; i++) catalog.filter('w', 'type:' + i);
  assert.notEqual(catalog.filter('word'), match);
  assert.deepEqual(catalog.filter('word'), match);
  const replacement = createDocumentCatalog({ workspace, docs: [{ ...docs[0], content: 'new' }] });
  assert.equal(replacement.filter('word').length, 0);
});

test('a cycle keeps its first row visible only if no real root can reach it', () => {
  const row = (path, ...children) => ({ path, ownedDocuments: children.map(path => ({ path })) });
  const cycle = [row('leaf'), row('parent', 'child', 'missing'), row('child', 'detail', 'leaf'), row('detail', 'parent')];
  for (const root of [null, row('root', 'detail')]) {
    const catalog = createDocumentCatalog({ docs: [...cycle, row('other'), root] });
    const expected = root || cycle[1];
    assert.equal(catalog.counts().all, 2);
    assert.deepEqual(catalog.filter('detail'), [expected]);
    assert.deepEqual(catalog.filter('leaf'), [expected]);
    assert.deepEqual(catalog.filter('missing'), []);
  }
});

test('an embedded historical story survives explicit ownership without consuming a separate namesake', () => {
  const backstory = { content: '童年' };
  const profile = { path: 'profile', category: 'hero', name: '西风', owners: [], backstory };
  const standalone = { path: 'story', category: 'backstory', name: '西风', owners: [], content: '日常' };
  const catalog = createDocumentCatalog({ docs: [profile, standalone] });
  assert.equal(catalog.backstory(profile), backstory);
  assert.deepEqual(catalog.filter('童年'), [profile]);
  assert.deepEqual(catalog.filter('日常'), [standalone]);
  assert.deepEqual(catalog.filter(), [profile, standalone]);
});
