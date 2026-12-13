import { t, getLanguage } from '../i18n/index.js';
import { appState as state, domElements, CATEGORY_LABELS, TAB_DEFINITIONS, ASSET_BASE_URL } from './app-state.js';
import { displayCategory, matchesTab, usesVientoDisplay } from '../../engine/document-catalog.mjs';
import { getHeroDisplayKey, splitItemGroup, detectItemRole, getPurposeGroup } from '../../engine/viento-catalog.mjs';
import {
  getDocImagePlaceholderPath, getHeroFallbackPath, getHeroSkillImagePlaceholderPath,
  normalizeMatchValue, sortHeroImagesForDisplay, pickHeroPortraitImage, getHeroImagesForDisplay,
  parseCapabilityHeader, isAbilityKey, splitAbilityKeyName,
  collectAbilitySegmentsFromSections, collectHeroAbilitySegmentsFromSections, vientoListItem,
} from '../../engine/viento-display.mjs';
import {
  normalizeValue, normalizeLabel, hasVisibleValue, toDisplayValue, sanitizeList,
} from '../../engine/document-display-values.mjs';
import { createCatalogReader, renderDirectoryTabs } from './app-document-directory.js';

const { listEl, searchInput, categoryTabsEl } = domElements;
const docButtonCacheByPath = new Map();
const docButtonMetaByPath = new Map();
let docButtonCacheVersion = 0;
let activeDocPath = '';
const docNameAvatarCache = new Map();

const readCatalog = createCatalogReader();

function getDisplayCategory(doc) { return displayCategory(doc, state.workspace); }
function docMatchesTab(doc, tab) { return matchesTab(doc, tab, state.workspace); }
function resolveHeroBackstory(doc) {
  return readCatalog(state.docs, state.workspace).backstory(doc);
}

// The page uses original catalog rows. The historical reader also exposes
// the linked story inline for callers that consume the older display format.
function getHeroDisplayDocs(docs = [], tab = state.activeTab) {
  const model = readCatalog(docs, state.workspace);
  return model.filter('', tab).map(row => {
    const story = model.backstory(row);
    return story ? { ...row, _linkedBackstory: story } : row;
  });
}

function getVisibleDocs(docs = state.docs, keyword = searchInput?.value, tab = state.activeTab) {
  return readCatalog(docs, state.workspace).filter(keyword, tab);
}

function getHeroCount(docs = state.docs) {
  return new Set(readCatalog(docs, state.workspace).filter('', 'hero').map(row => row.id || row.path)).size;
}

function getTabCounts(docs = state.docs) { return readCatalog(docs, state.workspace).counts(); }
function groupDocs(rows) { return readCatalog(state.docs, state.workspace).groups(rows); }

function renderTabs(onTabChange = () => {}, counts = null) {
  renderDirectoryTabs({ document, element: categoryTabsEl, state, t, defaults: TAB_DEFINITIONS,
    counts: counts || getTabCounts(), change(tab) { state.activeTab = tab; onTabChange(); } });
}

function normalizeDisplayValue(value) {
  return normalizeValue(value).normalize('NFKC');
}

function getAvatarPlaceholderLabel(rawLabel) {
  const label = normalizeDisplayValue(rawLabel).replace(/[\s\-_/|【】\[\]{}（）()]+/g, '');
  if (!label) {
    return '文档';
  }
  const compact = label.replace(/\s+/g, '');
  if (!compact) {
    return '文档';
  }
  return compact.slice(0, 2);
}

function hashTextToHue(value) {
  const text = normalizeDisplayValue(value);
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = ((hash << 5) - hash) + text.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % 360;
}

function escapeXml(value) {
  return normalizeDisplayValue(value).replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case '\'':
        return '&#39;';
      default:
        return char;
    }
  });
}

function getNameAvatarDataUrl(rawLabel) {
  const label = getAvatarPlaceholderLabel(rawLabel);
  const cacheKey = normalizeDisplayValue(rawLabel) || label;
  if (docNameAvatarCache.has(cacheKey)) {
    return docNameAvatarCache.get(cacheKey);
  }

  const hue = hashTextToHue(cacheKey);
  const hue2 = (hue + 45 + (cacheKey.length * 7)) % 360;
  const escapedLabel = escapeXml(label);
  const svg = `<?xml version=\"1.0\" encoding=\"UTF-8\"?>
<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"128\" height=\"128\" viewBox=\"0 0 128 128\" role=\"img\" aria-label=\"${escapeXml(label)}\">
  <defs>
    <linearGradient id=\"g\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"100%\">
      <stop offset=\"0%\" stop-color=\"hsl(${hue}, 72%, 46%)\" />
      <stop offset=\"100%\" stop-color=\"hsl(${hue2}, 72%, 36%)\" />
    </linearGradient>
  </defs>
  <rect width=\"128\" height=\"128\" rx=\"18\" fill=\"url(#g)\" />
  <text x=\"64\" y=\"82\" text-anchor=\"middle\" font-size=\"46\" fill=\"#eff4ff\" font-family=\"Arial, sans-serif\" font-weight=\"700\" letter-spacing=\"2\">${escapedLabel}</text>
</svg>`;

  const dataUrl = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  docNameAvatarCache.set(cacheKey, dataUrl);
  return dataUrl;
}

function resolveImageUrl(rawImagePath = '') {
  const imagePath = normalizeValue(rawImagePath);
  if (!imagePath) {
    return '';
  }

  if (imagePath.startsWith('data:image/svg+xml')) {
    return imagePath;
  }

  if (
    /^([a-z][a-z\d+\-.]*:)?\/\//i.test(imagePath)
    || imagePath.startsWith('blob:')
    || imagePath.startsWith('javascript:')
    || imagePath.startsWith('data:')
  ) {
    return '';
  }

  const safePrefixes = [
    'asset-files/',
    '/asset-files/',
    'assets/',
    '/assets/',
    '/web/',
    'web/',
    '/data/',
    'data/',
    '/documents/', 'documents/', '/templates/', 'templates/',
    '/data-template/',
    'data-template/',
    '/design-data/',
    'design-data/',
    '/docs-standard/',
    'docs-standard/',
  ];

  const hasSafePrefix = safePrefixes.some((prefix) => imagePath.startsWith(prefix));
  if (!hasSafePrefix) {
    return '';
  }

  const normalizedRelativePath = imagePath.replace(/^\/+/, '');
  if (normalizedRelativePath.split('/').some((part) => part === '.' || part === '..') || normalizedRelativePath.includes('\\')) {
    return '';
  }

  try {
    // Registry paths are filenames, not URL strings. A literal # or % must not
    // turn into a fragment or an already-encoded character in the request.
    const encodedPath = normalizedRelativePath.split('/').map(encodeURIComponent).join('/');
    const resolved = new URL(`./${encodedPath}`, ASSET_BASE_URL);
    if (resolved.origin !== location.origin) {
      return '';
    }

    if (!safePrefixes.some((prefix) => resolved.pathname.startsWith(prefix.startsWith('/') ? prefix : `/${prefix}`))) {
      return '';
    }

    return resolved.href;
  } catch {
    return '';
  }
}

function applyImageFallbackChain(imageEl, fallbackPaths = [], fallbackLabel = '媒体') {
  if (!imageEl || typeof imageEl.setAttribute !== 'function') {
    return;
  }

  const normalizedPaths = [];
  const seen = new Set();
  const candidates = Array.isArray(fallbackPaths) ? fallbackPaths : [fallbackPaths];

  for (const candidate of candidates) {
    const resolved = resolveImageUrl(candidate);
    if (!resolved || seen.has(resolved)) {
      continue;
    }
    seen.add(resolved);
    normalizedPaths.push(resolved);
  }

  const fallbackDataUrl = getNameAvatarDataUrl(fallbackLabel);
  imageEl.dataset.fallbackState = '';
  imageEl.dataset.fallbackIndex = '0';

  const handleImageError = () => {
    if (imageEl.dataset.fallbackState === 'resolved') {
      return;
    }

    const nextIndex = Number.parseInt(imageEl.dataset.fallbackIndex || '0', 10);
    if (!Number.isFinite(nextIndex) || nextIndex >= normalizedPaths.length) {
      imageEl.dataset.fallbackState = 'resolved';
      if (imageEl.src !== fallbackDataUrl) {
        imageEl.src = fallbackDataUrl;
      }
      return;
    }

    imageEl.dataset.fallbackIndex = String(nextIndex + 1);
    imageEl.src = normalizedPaths[nextIndex];
  };

  imageEl.onerror = handleImageError;

  if (normalizedPaths.length === 0) {
    imageEl.dataset.fallbackState = 'resolved';
    imageEl.src = fallbackDataUrl;
    return;
  }

  imageEl.src = normalizedPaths[0];
  imageEl.dataset.fallbackIndex = '1';
}

function createDocButton(doc, onSelect = () => {}, options = {}) {
  const showEditAccess = options.showEditAccess === true;
  const isEditable = options.isEditable === true;
  const initialEditPermissionState = showEditAccess
    ? (isEditable ? 'editable' : 'readonly')
    : 'hidden';
  const category = getDisplayCategory(doc);
  const categoryLabel = CATEGORY_LABELS[category] || category || t('其他');
  const groupText = doc.group ? `${doc.group}` : '';
  const label = doc.name || doc.title || categoryLabel;
  const image = Array.isArray(doc.heroImages) ? doc.heroImages[0] : null;
  const item = usesVientoDisplay(doc, state.workspace) ? vientoListItem(doc, label)
    : { images: image ? [image] : null, style: '', hint: '' };
  const button = document.createElement('button');
  button.className = ['doc-item', item.style, item.images ? '' : 'doc-item-no-avatar',
    isEditable ? 'doc-item-editable' : showEditAccess ? 'doc-item-readonly' : ''].filter(Boolean).join(' ');
  button.type = 'button';
  if (item.images) {
    const avatar = document.createElement('div');
    avatar.className = 'doc-item-avatar' + (item.placeholder ? ' doc-item-avatar--placeholder' : '');
    const img = document.createElement('img');
    img.loading = 'lazy';
    applyImageFallbackChain(img, item.images, item.placeholder ? getAvatarPlaceholderLabel(label) : label);
    img.alt = t`${label} 缩略图`;
    avatar.appendChild(img);
    button.appendChild(avatar);
  }

  const textWrap = document.createElement('div');
  textWrap.className = 'doc-item-body';

  const titleText = document.createElement('div');
  titleText.className = 'doc-item-main';
  titleText.textContent = doc.name || doc.title || doc.path;

  const subText = document.createElement('div');
  subText.className = 'doc-item-sub';
  const pieces = [categoryLabel];
  if (groupText) {
    pieces.push(groupText);
  }
  subText.textContent = pieces.join(' · ');

  textWrap.appendChild(titleText);
  textWrap.appendChild(subText);
  if (item.hint) {
    const hint = document.createElement('div');
    hint.className = 'doc-item-hint';
    hint.textContent = t`属性：${item.hint}`;
    textWrap.appendChild(hint);
  }

  let permissionTag = null;
  if (showEditAccess) {
    permissionTag = document.createElement('div');
    permissionTag.className = isEditable ? 'doc-item-edit-access is-editable' : 'doc-item-edit-access is-readonly';
    permissionTag.textContent = isEditable ? t('可编辑') : t('不可编辑');
    textWrap.appendChild(permissionTag);
  }

  button.appendChild(textWrap);
  button.title = normalizeValue(`${doc.title || doc.name}`);
  const normalizedPath = normalizeValue(doc.path);
  button.dataset.path = doc.path;
  button.dataset.pathKey = normalizedPath;
  button.dataset.editPermission = initialEditPermissionState;
  cacheDocListButton(doc.path, button, permissionTag, textWrap, normalizedPath);
  button.addEventListener('click', () => onSelect(doc.path));
  return button;
}

function createDetailsGroup(title, count, expanded = true) {
  const details = document.createElement('details');
  details.className = 'doc-group';
  details.open = expanded;

  const summary = document.createElement('summary');
  summary.setAttribute('data-expand-label', t('展开'));
  summary.setAttribute('data-collapse-label', t('收起'));
  summary.textContent = `${title}（${count}）`;
  details.appendChild(summary);

  return details;
}

function markActiveItem() {
  const nextPath = state.activePath || '';
  for (const button of listEl?.querySelectorAll('.doc-owned-item') || []) {
    const active = button.dataset.ownedPath === nextPath;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-current', active ? 'page' : 'false');
  }
  if (activeDocPath === nextPath) {
    return;
  }

  if (activeDocPath) {
    const previousButton = docButtonCacheByPath.get(activeDocPath);
    if (previousButton) {
      previousButton.classList.remove('active');
    }
  }

  if (nextPath) {
    const nextButton = docButtonCacheByPath.get(nextPath);
    if (nextButton) {
      nextButton.classList.add('active');
    }
  }

  activeDocPath = nextPath;
}

function cacheDocListButton(pathValue, button, permissionTag = null, textWrap = null, normalizedPathValue = '') {
  if (!pathValue || !button) {
    return;
  }
  const normalizedPath = String(pathValue);
  docButtonCacheByPath.set(normalizedPath, button);
  // A later batch may attach the selected row after markActiveItem ran.
  if (normalizedPath === activeDocPath) button.classList.add('active');
  if (!docButtonMetaByPath.has(normalizedPath)) {
    docButtonMetaByPath.set(normalizedPath, {
      normalizedPath: normalizedPathValue || normalizeValue(normalizedPath),
      path: normalizedPath,
      permissionTag: null,
      textWrap: null,
      editPermissionState: button?.dataset?.editPermission || 'hidden',
    });
  }
  const existingMeta = docButtonMetaByPath.get(normalizedPath);
  existingMeta.permissionTag = permissionTag || null;
  existingMeta.textWrap = textWrap || null;
  existingMeta.button = button;
  existingMeta.editPermissionState = button?.dataset?.editPermission || existingMeta.editPermissionState || 'hidden';
}

function resetDocListButtonCache() {
  docButtonCacheByPath.clear();
  docButtonMetaByPath.clear();
  activeDocPath = '';
  docButtonCacheVersion += 1;
}

function getDocListButtonMeta(pathValue) {
  if (!pathValue) {
    return null;
  }
  return docButtonMetaByPath.get(String(pathValue)) || null;
}

function setDocListButtonMeta(pathValue, patch = {}) {
  if (!pathValue || !patch || typeof patch !== 'object') {
    return;
  }
  const normalizedPath = String(pathValue);
  const existingMeta = docButtonMetaByPath.get(normalizedPath);
  if (existingMeta) {
    Object.assign(existingMeta, patch);
  }
}

function getRenderedDocListButtons() {
  return docButtonCacheByPath.values();
}

function getDocListButtonCacheVersion() {
  return docButtonCacheVersion;
}

function formatTime(value) {
  if (!value) {
    return '-';
  }
  return new Date(value).toLocaleString(getLanguage());
}

function formatSize(bytes) {
  const size = Number.parseFloat(bytes || 0);
  if (!Number.isFinite(size) || size <= 0) {
    return '0 B';
  }

  const units = ['B', 'KB', 'MB', 'GB'];
  let unitIndex = 0;
  let value = size;

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const rounded = value >= 10 ? value.toFixed(1) : value.toFixed(2);
  return `${rounded} ${units[unitIndex]}`;
}

export {
  getDisplayCategory,
  docMatchesTab,
  getVisibleDocs,
  getHeroDisplayKey,
  resolveHeroBackstory,
  getHeroDisplayDocs,
  getHeroCount,
  getTabCounts,
  renderTabs,
  normalizeValue,
  normalizeLabel,
  readCatalog,
  splitItemGroup,
  detectItemRole,
  normalizeMatchValue,
  getNameAvatarDataUrl,
  getDocImagePlaceholderPath,
  getHeroFallbackPath,
  getHeroSkillImagePlaceholderPath,
  sortHeroImagesForDisplay,
  pickHeroPortraitImage,
  getHeroImagesForDisplay,
  parseCapabilityHeader,
  isAbilityKey,
  splitAbilityKeyName,
  collectAbilitySegmentsFromSections,
  collectHeroAbilitySegmentsFromSections,
  createDocButton,
  createDetailsGroup,
  groupDocs,
  getPurposeGroup,
  markActiveItem,
  cacheDocListButton,
  resetDocListButtonCache,
  getRenderedDocListButtons,
  getDocListButtonCacheVersion,
  getDocListButtonMeta,
  setDocListButtonMeta,
  formatTime,
  formatSize,
  hasVisibleValue,
  toDisplayValue,
  sanitizeList,
  applyImageFallbackChain,
  resolveImageUrl,
};
