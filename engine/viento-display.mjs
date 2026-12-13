// Conventions from the original untyped index. No project state or rendering.
import { normalizeValue, normalizeLabel, hasVisibleValue } from './document-display-values.mjs';

const RENDER_PLACEHOLDERS = new Set([
  '-','—','——','———','暂无','未填写','无','未知','待补充','待完善','null','none','n/a','na',
]);

// The generic row renderer only consumes a description of its decoration.
export function vientoListItem(doc, label) {
  const hero = doc.category === 'hero';
  const cover = hero && getHeroImagesForDisplay(doc, doc.heroSkills || [])[0];
  const attribute = normalizeValue(doc.meta?.attribute || doc.fields?.主属性);
  const key = attribute.replace(/\s+/g, '').toLowerCase();
  return {
    style: hero ? 'is-hero' : doc.category === 'backstory' ? 'is-backstory' : '',
    images: cover ? [cover, getHeroFallbackPath(doc)]
      : shouldShowDocThumbnail(doc) ? [getDocImagePlaceholderPath(doc, label)].filter(Boolean) : null,
    placeholder: !cover,
    hint: key && !RENDER_PLACEHOLDERS.has(key) ? attribute : '',
  };
}

const PLACEHOLDER_ASSET_ROOT = {
  item: 'assets/images/item',
  unit: 'assets/images/units',
  skill: 'assets/images/skills',
  building: 'assets/images/building',
  scene: 'assets/images/scene',
};
const CATEGORIES_NO_DOC_THUMBNAIL = new Set(['template', 'rule', 'root', 'other']);

function normalizePlaceholderSegment(rawValue) {
  const text = String(rawValue || '')
    .normalize('NFKC')
    .trim()
    .replace(/\r\n?/g, '')
    .replace(/[/\\:*?"<>|]/g, '')
    .replace(/\.\.+/g, '.');
  return text || '占位';
}

function isSourceMarkdownDoc(doc) {
  const extension = String(doc?.source?.extension || '').toLowerCase();
  const sourcePath = String(doc?.source?.path || '');
  return extension === '.md' || sourcePath.toLowerCase().endsWith('.md');
}

function shouldShowDocThumbnail(doc = {}) {
  const category = String(doc?.category || doc?.displayCategory || '').trim();
  if (CATEGORIES_NO_DOC_THUMBNAIL.has(category)) {
    return false;
  }
  if (isSourceMarkdownDoc(doc)) {
    return false;
  }
  return true;
}

function getDocImagePlaceholderPath(doc = {}, fallbackLabel = '') {
  const category = String(doc?.category || '').trim();
  if (CATEGORIES_NO_DOC_THUMBNAIL.has(category)) {
    return '';
  }
  if (isSourceMarkdownDoc(doc)) {
    return '';
  }

  if (!doc || category === 'hero' || category === 'backstory') {
    return '';
  }

  const docPath = String(doc.path || '').trim();
  if (!docPath) {
    return '';
  }
  const base = PLACEHOLDER_ASSET_ROOT[category];
  if (!base) {
    return '';
  }

  const segments = docPath.split('/').map((segment) => segment.trim()).filter(Boolean);
  if (segments.length < 2) {
    return '';
  }

  const fileName = normalizePlaceholderSegment(fallbackLabel || doc.name || doc.title || '文档');
  const folderParts = segments.slice(1, -1).map((segment) => normalizePlaceholderSegment(segment));
  const pathParts = [base, ...folderParts, `${fileName}.png`];
  return pathParts.filter(Boolean).join('/');
}

function getHeroFallbackPath(doc = {}) {
  const docPath = String(doc.path || '').trim();
  if (!docPath.startsWith('hero/')) {
    return '';
  }
  const parts = docPath.split('/').map((segment) => segment.trim()).filter(Boolean);
  if (parts.length < 3) {
    return '';
  }
  const attr = normalizePlaceholderSegment(parts[1]);
  const hero = normalizePlaceholderSegment(parts[2]);
  return `assets/images/heros/${attr}/${hero}/${hero}.png`;
}

function getHeroSkillImagePlaceholderPath(doc = {}, label = '') {
  if (!doc || String(doc.category || '').trim() !== 'hero') {
    return '';
  }
  const docPath = String(doc.path || '').trim();
  const parts = docPath.split('/').map((segment) => segment.trim()).filter(Boolean);
  if (parts.length < 3) {
    return '';
  }
  const attr = normalizePlaceholderSegment(parts[1]);
  const hero = normalizePlaceholderSegment(parts[2]);
  const name = normalizePlaceholderSegment(label || '技能');
  return `assets/images/heros/${attr}/${hero}/${name}.png`;
}

const HERO_PORTRAIT_KEYWORDS = ['原画', '立绘', '封面', '头像', 'hero', 'portrait', 'cover', '原画图', '立绘图'];

function normalizeMatchValue(value) {
  return normalizeValue(value)
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\uFEFF]/g, '')
    .replace(/[\s\-_.:：()（）【】\[\]]/g, '')
    .replace(/[“”‘’"']/g, '')
    .replace(/[^0-9A-Za-z\u4e00-\u9fff]/g, '');
}

function normalizeAssetFilename(value) {
  const normalized = normalizeValue(value);
  if (!normalized) {
    return '';
  }
  const base = normalized.split('/').at(-1);
  return base.replace(/\.[^.]+$/u, '');
}

function isHeroPortraitImage(imagePath) {
  const base = normalizeAssetFilename(imagePath);
  if (!base) {
    return false;
  }
  const text = normalizeValue(base).toLowerCase();
  if (!text) {
    return false;
  }

  return HERO_PORTRAIT_KEYWORDS.some((keyword) => {
    const normalizedKeyword = keyword.toLowerCase();
    return text.includes(normalizedKeyword);
  });
}

function extractHeroSkillImageNames(skillEntries = []) {
  const names = [];
  const seen = new Set();

  for (const skill of skillEntries) {
    const sourceName = normalizeValue(skill?.name || skill?.key);
    if (!sourceName) {
      continue;
    }
    const normalized = normalizeMatchValue(sourceName);
    if (normalized && !seen.has(normalized) && normalized.length > 1) {
      seen.add(normalized);
      names.push(normalized);
    }
  }

  return names;
}

function isImageNameMatchSkillToken(fileName, skillTokens = []) {
  const target = normalizeMatchValue(fileName);
  if (!target) {
    return false;
  }

  for (const token of skillTokens) {
    if (!token) {
      continue;
    }
    if (target === token || target.includes(token) || token.includes(target)) {
      return true;
    }
  }

  return false;
}

function sortHeroImagesForDisplay(rawImages = [], heroSkills = []) {
  if (!Array.isArray(rawImages) || !rawImages.length) {
    return [];
  }

  const uniqueImages = [];
  const seenImages = new Set();
  for (const image of rawImages) {
    const path = normalizeValue(image);
    if (!path || seenImages.has(path)) {
      continue;
    }
    seenImages.add(path);
    uniqueImages.push(path);
  }

  if (!uniqueImages.length) {
    return [];
  }

  const output = [];
  const used = new Set();
  const imageSet = new Set(uniqueImages);
  const markUsed = (path) => {
    const normalizedPath = normalizeValue(path);
    if (!normalizedPath || used.has(normalizedPath)) {
      return;
    }
    used.add(normalizedPath);
    output.push(normalizedPath);
  };

  const portrait = uniqueImages.find((image) => isHeroPortraitImage(image));
  if (portrait) {
    markUsed(portrait);
  }

  const skillIcons = Array.isArray(heroSkills) ? heroSkills.map((skill) => normalizeValue(skill?.icon || '')) : [];
  for (const icon of skillIcons) {
    if (!icon) {
      continue;
    }
    if (imageSet.has(icon)) {
      markUsed(icon);
    }
  }

  const skillTokens = extractHeroSkillImageNames(heroSkills);
  for (const image of uniqueImages) {
    if (used.has(image)) {
      continue;
    }
    if (isImageNameMatchSkillToken(image, skillTokens)) {
      markUsed(image);
    }
  }

  for (const image of uniqueImages) {
    if (!used.has(image)) {
      markUsed(image);
    }
  }

  return output;
}

function pickHeroPortraitImage(heroImages = [], heroSkills = []) {
  const ordered = sortHeroImagesForDisplay(heroImages, heroSkills);
  return ordered.length ? ordered[0] : null;
}

function getHeroImagesForDisplay(doc = {}, heroSkills = []) {
  if (!doc || typeof doc !== 'object') {
    return [];
  }

  if (Array.isArray(doc._heroImagesOrdered)) {
    return doc._heroImagesOrdered;
  }

  const ordered = sortHeroImagesForDisplay(
    Array.isArray(doc.heroImages) ? doc.heroImages : [],
    heroSkills.length ? heroSkills : (doc.heroSkills || []),
  );
  doc._heroImagesOrdered = ordered;
  return ordered;
}

function parseCapabilityHeader(text) {
  const raw = normalizeValue(text);
  if (!raw) {
    return null;
  }

  const [firstLine, ...restLines] = raw.split('\n');
  const heading = normalizeValue(firstLine).replace(/^\u3010|\u3011$/g, '');
  const match = heading.match(/^(主动|被动|主动技能|被动技能)\s*(?:——+|—+|–|-|－|:|：)?\s*(?:[“\"《『「]?\s*(.*?)\s*[”\"》』」]?\s*)?$/);
  if (!match) {
    return null;
  }

  const kind = match[1].startsWith('主动') ? '主动' : '被动';
  const name = normalizeValue(match[2]);
  const title = name ? `${kind}：${name}` : kind;
  const body = normalizeValue(restLines.join('\n'));
  return { kind, name, title, body, fromText: true };
}

function isAbilityKey(key) {
  return /^(主动|被动|主动技能|被动技能)/.test(normalizeLabel(key));
}

function splitAbilityKeyName(key) {
  const match = normalizeValue(key).match(/^(主动|被动|主动技能|被动技能)\s*(?:——+|—+|–|-|－|:|：)?\s*(.+)?$/);
  if (!match) {
    return null;
  }
  const kind = match[1].startsWith('主动') ? '主动' : '被动';
  const name = normalizeValue((match[2] || '').replace(/["“”‘’《』「」『』]/g, ''));
  const title = name ? `${kind}：${name}` : kind;
  return { kind, name, title };
}

function collectAbilitySegmentsFromSections(sections = [], usedKeys = new Set()) {
  const segments = [];
  const metadataStopKeys = new Set([
    '价格',
    '属性',
    '属性加成',
    '合成',
    '合成公式',
    '物品背景',
    '物品描述',
    '背景',
    '背景描述',
    '背景叙事',
    '合成方式',
    '说明',
  ]);
  let current = null;
  let currentIndex = 0;

  const pushCurrent = () => {
    if (!current || !normalizeValue(current.value)) {
      current = null;
      return;
    }

    currentIndex += 1;
    current.title = `${currentIndex}、${current.title}`;
    segments.push(current);
    current = null;
  };

  const appendLine = (text) => {
    const value = normalizeValue(text);
    if (!value) {
      return;
    }
    current.value = normalizeValue([current.value, value].filter(Boolean).join('\n'));
  };

  for (const section of sections) {
    if (!section || typeof section !== 'object' || section.key === '_header' || section.key === '段落标题') {
      continue;
    }

    const key = normalizeValue(section.key);
    const value = normalizeValue(section.value);
    const hasUsedKey = usedKeys.has(key) || usedKeys.has(normalizeLabel(key));
    const fromParagraph = section.key === '段落';
    const headingFromKey = isAbilityKey(key) ? splitAbilityKeyName(key) : null;
    const headingFromValue = headingFromKey ? null : (fromParagraph ? parseCapabilityHeader(value) : null);
    const heading = headingFromKey ? { ...headingFromKey, fromText: false } : headingFromValue;

    if (heading) {
      pushCurrent();
      if (hasUsedKey && !heading.fromText) {
        continue;
      }
      const title = heading.title || (heading.kind === '主动' ? '主动效果' : '被动效果');
      current = {
        title,
        value: '',
        kind: heading.kind,
      };

      if (!fromParagraph) {
        if (value && value !== key) {
          current.value = value;
        }
      } else if (heading.body) {
        appendLine(heading.body);
      }
      continue;
    }

    if (!current) {
      continue;
    }

    if (metadataStopKeys.has(key)) {
      pushCurrent();
      continue;
    }

    if (key === '段落' && value === '合成方式') {
      pushCurrent();
      continue;
    }

    if (key === '段落' && (value.startsWith('被动') || value.startsWith('主动'))) {
      const maybeHeading = parseCapabilityHeader(value);
      if (maybeHeading) {
        pushCurrent();
        if (usedKeys.has(key)) {
          continue;
        }
        current = {
          title: maybeHeading.title || (maybeHeading.kind === '主动' ? '主动效果' : '被动效果'),
          value: maybeHeading.body,
          kind: maybeHeading.kind,
        };
        continue;
      }
    }

    if (hasUsedKey && key === '段落') {
      continue;
    }
    const content = normalizeValue(key) === '段落' ? value : `${key}: ${value}`;
    if (content) {
      appendLine(content);
    }
  }

  pushCurrent();
  return segments;
}

function collectHeroAbilitySegmentsFromSections(sections = [], usedKeys = new Set()) {
  const segments = [];
  let current = null;
  let currentIndex = 0;

  const pushCurrent = () => {
    if (!current || !hasVisibleValue(current.value)) {
      current = null;
      return;
    }

    currentIndex += 1;
    segments.push({
      ...current,
      title: `${currentIndex}、${current.title}`,
    });
    current = null;
  };

  const appendLine = (text) => {
    const value = normalizeValue(text);
    if (!value) {
      return;
    }
    current.value = normalizeValue([current.value, value].filter(Boolean).join('\n'));
  };

  const parseHeroAbilityHeader = (key, value) => {
    const rawKey = normalizeValue(key);
    if (!rawKey || rawKey === '_header') {
      return null;
    }

    const normalized = normalizeLabel(rawKey).replace(/[:：]/g, '');
    const normalizedValue = normalizeValue(value);

    if (/^(技能\d+|天生技能)$/.test(normalized)) {
      const lines = normalizedValue
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const explicitName = lines[0]?.match(/^名称[:：]\s*(.*)$/);
      const titleLine = explicitName ? (explicitName[1] || rawKey) : (lines.shift() || rawKey);
      if (explicitName) {
        lines.shift();
      }
      const bodyLines = lines
        .map((line) => line.replace(/^描述[:：]\s*/, ''))
        .filter((line) => !/^(?:类型|描述)[:：]\s*$/.test(line));
      const body = bodyLines.join('\n');
      return {
        title: `${rawKey}：${titleLine === rawKey ? '' : titleLine}`.trim().replace(/^：/, ''),
        body,
      };
    }

    const split = splitAbilityKeyName(rawKey);
    if (split) {
      return {
        title: split.title,
        body: normalizedValue,
      };
    }

    if (rawKey === '段落') {
      const heading = parseCapabilityHeader(normalizedValue);
      if (heading) {
        return {
          title: heading.title || (heading.kind === '主动' ? '主动效果' : '被动效果'),
          body: heading.body,
        };
      }
    }

    return null;
  };

  for (const section of sections) {
    if (!section || typeof section !== 'object' || section.key === '_header' || section.key === '段落标题') {
      continue;
    }

    const key = normalizeValue(section.key);
    const value = normalizeValue(section.value);
    if (!hasVisibleValue(value)) {
      continue;
    }

    const header = parseHeroAbilityHeader(key, value);
    if (header) {
      pushCurrent();
      usedKeys.add(key);
      usedKeys.add(normalizeLabel(key));

      current = {
        title: header.title || key,
        value: '',
      };
      if (header.body) {
        appendLine(header.body);
      }
      continue;
    }

    if (!current) {
      continue;
    }

    const line = key === '段落' ? value : `${key}: ${value}`;
    appendLine(line);
    if (key !== '段落') {
      usedKeys.add(key);
      usedKeys.add(normalizeLabel(key));
    }
  }

  pushCurrent();
  return segments;
}

export {
  getDocImagePlaceholderPath, getHeroFallbackPath, getHeroSkillImagePlaceholderPath,
  normalizeMatchValue, sortHeroImagesForDisplay, pickHeroPortraitImage, getHeroImagesForDisplay,
  parseCapabilityHeader, isAbilityKey, splitAbilityKeyName,
  collectAbilitySegmentsFromSections, collectHeroAbilitySegmentsFromSections, shouldShowDocThumbnail,
};
