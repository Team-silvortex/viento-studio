import test from 'node:test';
import assert from 'node:assert/strict';
import { createCreationPaths } from '../../engine/editor-creation-paths.mjs';
import { getCreatePathError } from '../../engine/document-contract.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

const modern = {
  version: 3, paths: { documents: 'documents' }, documentTypes: [
    { id: 'scene', label: '镜头', directory: 'film/scenes', template: '电影/镜头.YAML', templateSource: 'templates/电影/镜头.YAML' },
    { id: 'hero', label: '主角', directory: 'cast', content: '# 主角\r\n' },
    { id: 'note', label: 'Note', directory: '' },
  ],
};
const legacy = { document: { content: '文档' }, hero: { templateSource: 'data-template/design-heros/模板-英雄' }, item: {} };

function fixture(initial) {
  let project = initial;
  const text = { create: { prefix: '新建', hero: '新建英雄', defaultName: '新建文档' }, list: { otherFallback: '其他' } };
  const messages = {
    createPathRequired: 'required', createPathInvalid: 'invalid',
    createPathValidation: { absolutePath: 'absolute', dotSegment: 'dot', basePrefix: 'base', trailingSlash: 'slash', invalidChars: 'chars' },
  };
  const paths = createCreationPaths({
    workspace: () => project, template: id => legacy[id], labels: { hero: '英雄', item: '物品' }, text, messages,
    t: message => 'translated ' + message, now: () => new Date('2026-09-23T01:02:03.004Z'),
  });
  return { paths, text, switchTo(next) { project = next; } };
}

test('creation paths import only engine contracts', async () => {
  await exclude('engine/editor-creation-paths.mjs', /^(?!engine\/)/);
});

test('declared types override builtins and a stored type cannot leak across projects', () => {
  const { paths, switchTo, text } = fixture(modern);
  assert.deepEqual(paths.getCreateTypeDisplayList(), ['scene', 'hero', 'note']);
  assert.equal(paths.getCreateDefaultTypeFromActiveContext({ tab: 'type:hero', category: 'scene', stored: 'note' }), 'hero');
  assert.equal(paths.getCreateDefaultTypeFromActiveContext({ tab: 'type:retired', category: 'note', stored: 'hero' }), 'note');
  assert.equal(paths.getCreateDefaultTypeFromActiveContext({ stored: ' HERO ' }), 'hero');
  assert.equal(paths.getCreateDefaultTypeFromActiveContext({ category: 'item', stored: 'missing' }), 'scene');
  assert.equal(paths.getCreateTypeLabel('hero'), '主角');
  assert.equal(paths.getCreateTemplate('hero'), modern.documentTypes[1]);
  assert.equal(paths.getCreateTemplateContentPath('hero'), '');
  assert.equal(paths.getCreateTemplateContentPath('scene'), '/templates/电影/镜头.YAML');
  text.create.prefix = 'New ';
  assert.equal(paths.getCreateDefaultNameByType('hero'), 'New 主角');
  switchTo(null);
  assert.deepEqual(paths.getCreateTypeDisplayList(), ['document', 'hero', 'item']);
  assert.equal(paths.getCreateTypeLabel('hero'), '英雄');
  assert.equal(paths.getCreateTemplateContentPath('hero'), '/data-template/design-heros/模板-英雄');
  assert.equal(paths.getCreateDefaultNameByType('hero'), '新建英雄');
  assert.equal(paths.getCreateFileExtension('hero'), 'txt');
});

test('suggested filenames inherit only parents inside the selected type and fit portable byte limits', () => {
  const { paths, switchTo } = fixture(modern);
  const reference = 'docs-standard\\documents\\film\\scenes\\第一幕\\开场.md';
  assert.equal(paths.getSuggestedCreatePath(reference, 'scene'), 'documents/film/scenes/第一幕/新建镜头_20260923010203004.yaml');
  assert.equal(paths.getSuggestedCreatePath(reference, 'hero'), 'documents/cast/新建主角_20260923010203004.md');
  assert.equal(paths.getCreateTypeBasePath('note', reference), 'documents/');
  for (const other of ['documents/film/scenes-other/old.md', 'documents/film/scenes/../other/file.md',
    'documents/film/scenes/.hidden/old', 'design-data/film/scenes/first/old']) {
    assert.equal(paths.getCreateTypeBasePath('scene', other), 'documents/film/scenes/');
  }
  const label = '主/角?🤔'.repeat(21);
  const type = Object.freeze({ id: 'custom', label, directory: 'custom', template: 'actor.json' });
  switchTo({ ...modern, documentTypes: [type] });
  const path = paths.getSuggestedCreatePath('', 'custom');
  assert.match(path, /^documents\/custom\/新建主_角_🤔[^/]*\.json$/u);
  assert.equal(getCreatePathError(path), '');
  assert.equal(type.label, label);
});

test('typed v2 uses design-data with local templates and historical untyped directories retain their defaults', () => {
  const { paths, switchTo } = fixture({ version: 2, projectTypes: true, documentTypes: [
    { id: 'hero', label: 'Actor', directory: 'actors', template: 'person.yml', templateSource: 'data-template/person.yml' },
  ] });
  assert.equal(paths.getSuggestedCreatePath('design-data/actors/A/name.yml', 'hero'), 'design-data/actors/A/新建Actor_20260923010203004.yml');
  assert.equal(paths.getCreateTemplateContentPath('hero'), '/data-template/person.yml');
  switchTo(null);
  assert.equal(paths.getCreateTypeBasePath('hero', 'design-data/design-item/消耗品/药品'), 'design-data/design-heros/力量/');
  assert.equal(paths.getCreateTypeBasePath('item', 'docs-standard/design-data/design-item/消耗品/药品'), 'design-data/design-item/消耗品/');
  assert.equal(paths.getCreateTypeBasePath('item', 'design-data/design-item/item.txt'), 'design-data/design-item/基础/通用/');
});

test('typed v2 uses plain text for extensionless templates and Markdown for a type with no template', () => {
  const { paths } = fixture({ version: 2, projectTypes: true, documentTypes: [
    { id: 'notes', label: 'Notes', directory: 'notes', template: '旧稿.1/开篇', templateSource: 'data-template/旧稿.1/开篇' },
    { id: 'draft', label: 'Draft', directory: 'draft' },
  ] });
  assert.match(paths.getSuggestedCreatePath('', 'notes'), /\.txt$/);
  assert.equal(paths.ensureMarkdownLikeExtension('design-data/notes/春天', 'notes'), 'design-data/notes/春天.txt');
  assert.equal(paths.ensureMarkdownLikeExtension('design-data/notes/春天.md', 'notes'), 'design-data/notes/春天.md');
  assert.match(paths.getSuggestedCreatePath('', 'draft'), /\.md$/);
});

test('project root checks precede portable-source checks and preserve the normalized author path', () => {
  const { paths } = fixture(modern);
  for (const [path, issue] of [['', 'required'], ['C:\\documents\\a.md', 'absolute'], ['/documents/a', 'absolute'],
    ['documents/../b', 'dot'], ['documents/./a', 'dot'], ['design-data/a.md', 'base'], ['documents/', 'slash'], ['documents/?.md', 'chars']]) {
    assert.equal(paths.isInvalidCreatePath(path), issue);
    assert.equal(paths.validateCreatePath(path).message, 'invalid：' + issue);
  }
  for (const path of ['documents/.note', 'documents/AUX.md', 'documents/node_modules/file.md', 'documents/double//separator',
    'documents/name.bin', 'documents/' + '文'.repeat(86)]) {
    assert.equal(paths.isInvalidCreatePath(path), 'translated ' + getCreatePathError(path));
  }
  assert.deepEqual(paths.validateCreatePath('  docs-standard\\documents\\项目\\台本.md '),
    { isValid: true, value: 'docs-standard/documents/项目/台本.md', message: '' });
});

test('suffix checks include the final UTF-8 length without changing an unfinished filename', () => {
  const { paths } = fixture(modern);
  assert.equal(paths.ensureMarkdownLikeExtension('documents/第一幕', 'scene'), 'documents/第一幕.yaml');
  assert.equal(paths.ensureMarkdownLikeExtension('documents/第一幕.JSON', 'scene'), 'documents/第一幕.JSON');
  const path = 'documents/' + '文'.repeat(84);
  assert.equal(paths.validateCreatePath(path).isValid, true);
  assert.equal(paths.validateCreatePath(path, 'hero').isValid, true);
  const invalid = paths.validateCreatePath(path, 'scene');
  assert.equal(invalid.value, path);
  assert.equal(invalid.isValid, false);
  assert.match(invalid.message, /文件名过长/);
});
