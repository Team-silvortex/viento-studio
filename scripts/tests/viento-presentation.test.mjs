import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildDocumentLayout } from '../../engine/layout.mjs';
import { vientoSkillEntries } from '../../engine/viento-skills.mjs';
import { Element } from './editor-harness.mjs';
import { exclude } from './helpers/module-boundaries.mjs';

const banner = new Element();
globalThis.location = { href: 'http://127.0.0.1/web/', origin: 'http://127.0.0.1' };
globalThis.document = {
  getElementById: id => id === 'heroBanner' ? banner : null,
  createElement: tag => new Element(tag),
  createDocumentFragment: () => new Element('fragment'),
};

const { getDocumentCards, getDocumentImages, renderDocumentBanner, refreshDocumentBannerLabels } =
  await import('../../web/modules/app-render.js');

const row = (changes = {}) => ({
  path: 'hero/力量/旧名', category: 'hero', title: 'The protagonist', meta: { hero: '旧名' },
  fields: { 主属性: '敏捷', 技能1: '破晓', 生命: '35' },
  heroSkills: [{ key: '技能1', name: '破晓', description: '天色明亮' }],
  heroImages: ['assets/破晓.png', 'assets/原画.png'],
  ...changes,
});
const text = cards => cards.map(card => card.textContent).join('\n');

test('the historical skill reader is portable and structured rendering never imports the template adapter', async () => {
  await exclude('engine/viento-skills.mjs', /^(?!engine\/)/);
  await exclude('web/modules/app-structured.js', /app-(?:viento-presentation|render|runtime)\.js$/);
});

test('an authored category name alone never opts into Viento cards or role-specific image selection', () => {
  for (const category of ['hero', 'item', 'scene', 'skill']) {
    const doc = row({ category });
    const cards = getDocumentCards(doc);
    assert.doesNotMatch(text(cards), /核心属性|关键参数|单位指标|技能图标与说明|场景说明|技能机制/);
    assert.match(text(cards), /破晓/);
    assert.deepEqual(getDocumentImages(doc), doc.heroImages);
    renderDocumentBanner(doc);
    const image = banner.querySelector('img');
    assert.match(decodeURIComponent(image.src), /破晓\.png$/);
    assert.equal(banner.querySelector('.hero-title').textContent, doc.title);
    assert.doesNotMatch(banner.textContent, /旧名|高亮速览|主属性/);
    refreshDocumentBannerLabels(doc);
    assert.equal(banner.querySelector('img'), image);
    assert.equal(doc._heroImagesOrdered, undefined);
    image.onerror();
    assert.match(image.src, /^data:image\/svg/);
  }
});

test('the official definition uses the authored field group even when compatibility presentation is requested', async () => {
  const file = new URL('../../docs/examples/epic-of-viento-line.project.json', import.meta.url);
  const definition = JSON.parse(await readFile(file, 'utf8'));
  const type = definition.documentTypes.find(type => type.id === 'character');
  const layout = buildDocumentLayout({ fieldGroups: type.fieldGroups, blocks: [
    { type: 'kv', key: '主属性', value: '敏捷' }, { type: 'paragraph', text: 'My own story' },
  ] });
  const doc = row({ category: type.id, layout });
  const cards = getDocumentCards(doc, true);
  assert.equal(cards[0].querySelector('h3').textContent, type.fieldGroups[0].title);
  assert.match(text(cards), /敏捷.*\n.*My own story/);
  assert.doesNotMatch(text(cards), /技能图标与说明|核心属性/);
  assert.equal(doc._contentRenderMode, 'card-only');
  renderDocumentBanner(doc, true);
  assert.doesNotMatch(banner.textContent, /旧名|高亮速览|主属性/);
  assert.deepEqual(getDocumentImages(doc, true), doc.heroImages);
});

test('historical cards preserve cover, skill, linked story and original values without repeating the skill', () => {
  const doc = row({ backstory: { fields: { 正文: '归途' } } });
  const before = structuredClone(doc.fields);
  renderDocumentBanner(doc, true);
  assert.match(banner.textContent, /主属性：敏捷/);
  assert.match(decodeURIComponent(banner.querySelector('img').src), /原画\.png$/);
  const cards = getDocumentCards(doc, true);
  assert.equal(cards.flatMap(card => card.querySelectorAll('.hero-skill-row')).length, 1);
  assert.equal(text(cards).split('破晓').length - 1, 1);
  assert.match(text(cards), /归途/);
  assert.deepEqual(doc.fields, before);
  assert.equal(doc._contentDedupeKeys.has('技能1'), true);
  assert.equal(doc._contentRenderMode, 'hybrid');
});

test('the old reader can recover skill names from text, skip duplicate rows and keep explicit icon paths', () => {
  const doc = row({ heroSkills: [], sections: [
    { key: '技能1', value: '名称：破晓\r\n描述：天色明亮' },
    { key: '技能1', value: '重复' },
    { key: '铸神', value: '描述：提升持续时间' },
  ] });
  const images = ['assets/原画.png', 'assets/破晓.png'];
  assert.deepEqual(vientoSkillEntries(doc, images), [
    { key: '技能1', name: '破晓', icon: images[1], description: '天色明亮' },
    { key: '铸神', name: '铸神', icon: null, description: '提升持续时间' },
  ]);
  const fieldsOnly = row({ heroSkills: [] });
  assert.equal(text(getDocumentCards(fieldsOnly, true)).split('破晓').length - 1, 1);
  const explicit = { key: '技能1', name: '破晓', icon: 'assets/手工指定.png', description: '指定' };
  assert.deepEqual(vientoSkillEntries({ heroSkills: [explicit, explicit] }, images), [explicit]);
});
