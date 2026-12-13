import { t } from '../i18n/index.js';
import { CATEGORY_LABELS, domElements } from './app-state.js';
import { formatSize, formatTime, getDisplayCategory, applyImageFallbackChain } from './app-helpers.js';
import { hasDocumentLayout, renderDocumentLayout } from './app-document-layout.js';
import { compactCards, createMetaSection, renderFallbackTemplate } from './app-render-parts.js';
import { vientoBanner, vientoCards, vientoImages, vientoTitle } from './app-viento-presentation.js';

const { bannerEl } = domElements;

// A category name is project data. Only the caller can opt into the original
// example's historical presentation, and a declared layout always wins.
export function getDocumentCards(doc, legacy = false) {
  if (hasDocumentLayout(doc)) return renderDocumentLayout(doc);
  return legacy === true ? vientoCards(doc) : renderFallbackTemplate(doc);
}

export function getDocumentImages(doc, legacy = false) {
  if (legacy === true && !hasDocumentLayout(doc)) return vientoImages(doc);
  // Older indexes use the same transport field for images of every type.
  return Array.isArray(doc.heroImages) ? doc.heroImages.filter(path => typeof path === 'string' && path) : [];
}

function documentTitle(doc, legacy) {
  const alias = legacy === true && !hasDocumentLayout(doc) && vientoTitle(doc);
  return doc.meta?.title || alias || doc.title || doc.name || doc.path || t('文档');
}

export function renderDocumentBanner(doc, legacy = false) {
  bannerEl.innerHTML = '';
  const title = documentTitle(doc, legacy);
  const coverImage = getDocumentImages(doc, legacy)[0];
  const extra = legacy === true && !hasDocumentLayout(doc) ? vientoBanner(doc) : null;

  const banner = document.createElement('div');
  banner.className = 'hero-identity';
  banner.style.setProperty('--hero-bg', 'linear-gradient(140deg, rgba(7, 21, 45, 0.78) 0%, rgba(6, 15, 34, 0.78) 58%, rgba(7, 13, 29, 0.85) 100%)');
  banner.style.setProperty('--hero-cover', 'none');

  const cover = document.createElement('div');
  cover.className = `hero-poster ${coverImage ? '' : 'placeholder'}`;

  const image = document.createElement('img');
  image.loading = 'lazy';
  if (!coverImage) image.className = 'hero-cover-placeholder';
  applyImageFallbackChain(image, [coverImage, extra?.placeholder], title);
  if (coverImage) {
    banner.style.setProperty('--hero-cover', `url("${image.src}")`);
  }
  cover.appendChild(image);

  const info = document.createElement('div');
  info.className = 'hero-identity-meta';
  const titleEl = document.createElement('h2');
  titleEl.className = 'hero-title';
  titleEl.textContent = title;

  const chips = document.createElement('div');
  chips.className = 'chips';

  const categoryTag = document.createElement('span');
  categoryTag.className = 'hero-tag hero-category';
  chips.appendChild(categoryTag);

  const groupTag = document.createElement('span');
  groupTag.className = 'hero-tag';
  if (doc.group) {
    groupTag.textContent = doc.group;
    chips.appendChild(groupTag);
  }

  if (extra?.attribute) {
    const tag = document.createElement('span');
    tag.className = 'hero-tag ' + extra.attribute.className;
    tag.textContent = extra.attribute.text;
    chips.appendChild(tag);
  }

  info.appendChild(titleEl);
  info.appendChild(chips);
  if (extra?.stats) info.appendChild(extra.stats);

  banner.appendChild(cover);
  banner.appendChild(info);
  bannerEl.appendChild(banner);
  refreshDocumentBannerLabels(doc, legacy);
}

export function refreshDocumentBannerLabels(doc, legacy = false) {
  const categoryLabel = CATEGORY_LABELS[getDisplayCategory(doc)] || t('文档');
  const title = documentTitle(doc, legacy);
  const image = bannerEl.querySelector('img');
  if (image) image.alt = image.classList.contains('hero-cover-placeholder') ? t`《${title}》的封面占位图` : t`《${title}》的图像`;
  const category = bannerEl.querySelector('.hero-category');
  if (category) category.textContent = t`分类：${categoryLabel}`;
}

export function buildCommonCards(doc) {
  const parser = doc.parser || {};
  const parserStats = doc.parserStats || {};
  const fields = doc.fields || {};
  const category = getDisplayCategory(doc);

  const metaPairs = [
    [t('标题'), doc.meta?.title || doc.title || doc.name],
    [t('分类'), CATEGORY_LABELS[category] || category || 'other'],
    [t('分组'), doc.group || t('其他')],
    [t('文件类型'), doc.type || 'txt'],
    [t('标准版本'), doc.schemaVersion || doc.meta?.schemaVersion || 'standard-doc-v2'],
    [t('最后更新'), formatTime(doc.lastModified)],
    [t('体积'), formatSize(doc.size)],
  ];

  const parserPairs = [
    [t('解析类型'), parser.contentType || '-'],
    [t('解析格式'), parser.format || '-'],
    [t('解析形态'), parser.profile || '-'],
    [t('行数'), parser.lineCount || 0],
    [t('字段数'), Object.keys(fields || {}).length],
    [t('块数'), parser.blockCount || (doc.blocks ? doc.blocks.length : 0)],
    [t('段落块'), parserStats.paragraphCount || 0],
    [t('列表块'), parserStats.listCount || 0],
    [t('表格块'), parserStats.tableCount || 0],
    [t('KV块'), parserStats.kvCount || 0],
  ];

  const cards = [
    createMetaSection(t('档案标识'), metaPairs, { cardClass: 'meta-card--meta' }),
    createMetaSection(t('解析信息'), parserPairs, { cardClass: 'meta-card--meta' }),
  ];
  return compactCards(cards);
}

// Older consumers may explicitly request the historical presentation.
export const renderHeroBanner = doc => renderDocumentBanner(doc, true);
export const refreshHeroBannerLabels = doc => refreshDocumentBannerLabels(doc, true);
export const getHeroCardsByCategory = doc => getDocumentCards(doc, true);
export {
  createMetaSection, createTextSection, createNarrativeSection, collectSectionRows,
  readOrderedPairs, collectRemainingPairs, renderFallbackTemplate, extractParagraphs,
  createTextBlock, renderKvTableRows, renderListBlock, renderTableBlock,
} from './app-render-parts.js';
export {
  renderHeroTemplate, renderItemTemplate, renderUnitLikeTemplate, renderSkillTemplate,
  renderBackstoryTemplate, renderSceneTemplate, renderRuleTemplate, renderTemplateLike,
} from './app-viento-presentation.js';
