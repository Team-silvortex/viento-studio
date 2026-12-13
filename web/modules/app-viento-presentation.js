// Compatibility presentation for the original, untyped Viento catalog.
// Project-defined categories and authored layouts bypass this adapter.
import { vientoSkillEntries } from '../../engine/viento-skills.mjs';
import { APP_RUNTIME_TEXTS } from './app-state.js';
import { normalizeLabel, normalizeValue, toDisplayValue, sanitizeList } from '../../engine/document-display-values.mjs';
import {
  getHeroImagesForDisplay, getHeroSkillImagePlaceholderPath, getHeroFallbackPath,
  splitAbilityKeyName, collectAbilitySegmentsFromSections,
} from '../../engine/viento-display.mjs';
import { applyImageFallbackChain, resolveHeroBackstory } from './app-helpers.js';
import { getDocTemplate } from './app-type-templates.js';
import {
  compactCards, collectRemainingPairs, createMetaSection, createNarrativeSection, createTextSection,
  dedupeItems, extractParagraphs, hasRenderableToken, hasRenderableValue, readOrderedPairs,
  renderFallbackTemplate, setContentRenderMode,
} from './app-render-parts.js';

export function vientoImages(doc) {
  return getHeroImagesForDisplay(doc, doc.heroSkills || []);
}

export function vientoTitle(doc) {
  return doc.category === 'hero' ? doc.meta?.hero : '';
}

export function vientoBanner(doc) {
  if (doc.category !== 'hero') return {};
  const fields = doc.fields || {};
  const attr = normalizeValue(fields['主属性'] || doc.meta?.attribute || '');
  const hasAttr = hasRenderableValue('主属性', attr);
  const tagClass = hasAttr
    ? (attr.includes('敏捷')
      ? 'hero-attr-agility'
      : attr.includes('智力')
        ? 'hero-attr-intellect'
        : 'hero-attr-strength')
    : '';

  const metaRows = [
    ['攻击', fields.攻击 || '-'],
    ['生命', fields.生命 || fields['生命值'] || '-'],
    ['护甲', fields.护甲 || '-'],
    ['移动速度', fields.基础移动速度 || '-'],
    ['技能数', [fields.技能1, fields.技能2, fields.技能3, fields.技能4].filter((item) => item && toDisplayValue(item).trim()).length || 0],
  ];
  const stats = createTextSection('高亮速览', metaRows);

  return {
    placeholder: getHeroFallbackPath(doc),
    stats,
    attribute: hasAttr ? { text: '主属性：' + attr, className: tagClass } : null,
  };
}

const ITEM_ATTRIBUTE_KEYS = ['属性加成', '属性', '属性加值', '加成'];

const TYPE_METRIC_DEFINITIONS = {
  hero: [
    { label: '主属性', keys: ['主属性'] },
    { label: '攻击类型', keys: ['攻击类型'] },
    { label: '攻击间隔', keys: ['基础攻击间隔', '攻击间隔'] },
    { label: '攻击距离', keys: ['攻击距离', '攻击范围'] },
    { label: '生命', keys: ['生命', '生命值', '基础生命', '生命上限'] },
    { label: '攻击', keys: ['攻击', '基础攻击', '攻击力'] },
    { label: '护甲', keys: ['护甲', '护甲值', '护甲上限'] },
    { label: '移动速度', keys: ['基础移动速度', '移动速度'] },
    { label: '技能数', keys: ['技能1', '技能2', '技能3', '技能4'], type: 'count' },
    { label: '天赋数', keys: ['阳印', '阴印', '铸神', '铸魔'], type: 'count' },
  ],
  item: [
    { label: '价格', keys: ['价格', '售价', 'Cost', 'price'] },
    { label: '类型', keys: ['类型', '物品类型', '所属类型'] },
    { label: '属性加成', keys: ITEM_ATTRIBUTE_KEYS, type: 'attributes' },
    { label: '冷却', keys: ['冷却', '冷却时间', '冷却时长'] },
    { label: '消耗', keys: ['消耗', '魔力消耗', '法力消耗', '魔法消耗'] },
    { label: '最大库存', keys: ['最大存货数量', '上限', '库存上限'] },
  ],
  unit: [
    { label: '生命', keys: ['生命', '生命值', '基础生命', '生命上限'] },
    { label: '攻击', keys: ['攻击', '基础攻击', '攻击力'] },
    { label: '攻击间隔', keys: ['攻击间隔', '基础攻击间隔'] },
    { label: '攻击距离', keys: ['攻击距离', '攻击范围'] },
    { label: '护甲', keys: ['护甲', '护甲值'] },
    { label: '魔抗', keys: ['魔抗', '魔法抗性', '法抗'] },
    { label: '移动速度', keys: ['移动速度', '基础移动速度'] },
    { label: '状态抗性', keys: ['状态抗性', '状态抗性值'] },
    { label: '击杀奖励', keys: ['击杀奖励'], type: 'numeric' },
    { label: '冷却', keys: ['冷却', '冷却时间', '冷却时长'], type: 'numeric' },
  ],
  building: [
    { label: '生命', keys: ['生命', '生命值', '基础生命', '生命上限'] },
    { label: '攻击', keys: ['攻击', '基础攻击', '攻击力'] },
    { label: '攻击间隔', keys: ['攻击间隔', '基础攻击间隔'] },
    { label: '攻击距离', keys: ['攻击距离', '攻击范围'] },
    { label: '护甲', keys: ['护甲', '护甲值'] },
    { label: '魔抗', keys: ['魔抗', '魔法抗性', '法抗'] },
    { label: '击杀奖励', keys: ['击杀奖励'] },
  ],
};

function normalizeMetricValue(value) {
  return toDisplayValue(value);
}

function parseMetricNumber(value) {
  const text = normalizeMetricValue(value).replace(/,/g, '');
  const match = text.match(/-?\d+(\.\d+)?/);
  if (!match) {
    return null;
  }

  const parsed = Number(match[0]);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return parsed;
}

function splitAttributeRows(value, fallbackLabel) {
  if (Array.isArray(value)) return value.flatMap((entry) => splitAttributeRows(entry, fallbackLabel));
  if (value && typeof value === 'object') {
    return Object.entries(value).filter(([label, entry]) => hasRenderableValue(label, entry));
  }
  return toDisplayValue(value).split(/\r\n?|\n/)
    .map((line) => line.trim().replace(/^(?:[-*•]\s+|\d+[.、)]\s+)/, ''))
    .filter(hasRenderableToken)
    .map((line) => {
      const named = line.match(/^([^:：]+)[:：]\s*(.+)$/);
      if (named) return [named[1].trim(), named[2].trim()];
      // Keep the whole value token, including percentages, signs and formulas.
      const leadingValue = line.match(/^([+\-−]?\d\S*)\s+(.+)$/);
      if (leadingValue) return [leadingValue[2].trim(), leadingValue[1]];
      const trailingValue = line.match(/^(.+?)\s+([+\-−]?\d\S*)$/);
      if (trailingValue) return [trailingValue[1].trim(), trailingValue[2]];
      return [fallbackLabel, line];
    });
}

function collectMetricRows(fields, defs = [], usedKeys = new Set()) {
  const metricRows = [];
  const seenLabels = new Set();

  for (const metric of defs) {
    if (!metric || !metric.label) {
      continue;
    }

    const label = normalizeValue(metric.label);
    if (!label || seenLabels.has(normalizeLabel(label))) {
      continue;
    }
    seenLabels.add(normalizeLabel(label));

    const keys = sanitizeList(metric.keys || []);
    if (!keys.length) {
      continue;
    }

    if (metric.type === 'attributes') {
      for (const key of keys) {
        if (!Object.prototype.hasOwnProperty.call(fields, key) || !hasRenderableToken(fields[key])) continue;
        const rows = splitAttributeRows(fields[key], label);
        if (rows.length) usedKeys.add(key);
        for (const [attribute, value] of rows) {
          metricRows.push({ label: attribute, value: normalizeMetricValue(value), usedKey: key });
        }
      }
      continue;
    }

    if (metric.type === 'count') {
      const presentValues = [];
      for (const key of keys) {
        if (!Object.prototype.hasOwnProperty.call(fields, key)) {
          continue;
        }
        const value = fields[key];
        if (hasRenderableToken(value)) {
          presentValues.push(value);
          usedKeys.add(key);
        }
      }

      if (presentValues.length === 0) {
        continue;
      }

      metricRows.push({
        label,
        value: String(presentValues.length),
        usedKey: presentValues[0] ? keys.find((key) => Object.prototype.hasOwnProperty.call(fields, key) && hasRenderableToken(fields[key])) : null,
      });
      continue;
    }

    let chosen;
    for (const key of keys) {
      if (!Object.prototype.hasOwnProperty.call(fields, key)) {
        continue;
      }
      const value = fields[key];
      if (!hasRenderableValue(metric.label, value)) {
        continue;
      }
      chosen = [key, value];
      usedKeys.add(key);
      break;
    }

    if (!chosen) {
      continue;
    }

    metricRows.push({
      label,
      value: normalizeMetricValue(chosen[1]),
      usedKey: chosen[0],
    });
  }

  return metricRows;
}

function createMetricStripSection(title, metricRows, options = {}) {
  const rows = Array.isArray(metricRows) ? metricRows : [];
  const visibleRows = rows.filter((item) => item && hasRenderableToken(item.value));
  if (visibleRows.length === 0) {
    return null;
  }

  const uniqueRows = dedupeItems(visibleRows.map((item) => [item.label, item.value]));
  const normalizedRows = uniqueRows.map(([label, value]) => ({ label, value: normalizeMetricValue(value) }));
  const numericValues = normalizedRows
    .map((item) => parseMetricNumber(item.value))
    .filter((value) => typeof value === 'number' && Number.isFinite(value));

  const minValue = numericValues.length > 0 ? Math.min(...numericValues) : 0;
  const maxValue = numericValues.length > 0 ? Math.max(...numericValues) : 0;

  const card = document.createElement('section');
  const cardClass = normalizeValue(options.cardClass || '');
  card.className = `meta-card metrics-card ${cardClass}`.trim();
  if (options.showMeters === false) card.classList.add('metrics-card--values');

  const heading = document.createElement('h3');
  heading.textContent = title;
  card.appendChild(heading);

  const track = document.createElement('div');
  track.className = 'metric-strip';

  for (const { label, value } of normalizedRows) {
    const itemEl = document.createElement('div');
    itemEl.className = 'metric-item';

    const top = document.createElement('div');
    top.className = 'metric-item-top';

    const metricLabel = document.createElement('span');
    metricLabel.className = 'metric-item-label';
    metricLabel.textContent = label;

    const metricValue = document.createElement('span');
    metricValue.className = 'metric-item-value';
    metricValue.textContent = toDisplayValue(value);

    top.appendChild(metricLabel);
    top.appendChild(metricValue);
    itemEl.appendChild(top);

    if (options.showMeters !== false) {
      const meter = document.createElement('div');
      meter.className = 'metric-item-meter';

      const fill = document.createElement('span');
      fill.className = 'metric-item-fill';

      const numeric = parseMetricNumber(value);
      let percent = 26;
      if (typeof numeric === 'number' && numericValues.length > 1 && maxValue > minValue) {
        percent = ((numeric - minValue) / (maxValue - minValue)) * 84 + 8;
      } else if (typeof numeric === 'number') {
        percent = Math.max(16, Math.min(88, Math.abs(numeric) > 0 ? 60 : 26));
      }

      fill.style.setProperty('--fill', `${percent.toFixed(1)}%`);
      meter.appendChild(fill);
      itemEl.appendChild(meter);
    }
    track.appendChild(itemEl);
  }

  card.appendChild(track);
  return card;
}

function buildTemplateCardsFromDefinition(doc, category, usedKeys) {
  const template = getDocTemplate(category);
  if (!template || !Array.isArray(template.sections)) {
    return [];
  }

  const fields = doc.fields || {};
  const cards = [];

  for (const section of template.sections) {
    const rows = readOrderedPairs(fields, section.fields || [], usedKeys);
    const card = createMetaSection(section.title || '字段', rows, { cardClass: `meta-card--${category}` });
    if (card) {
      cards.push(card);
    }
  }

  if (template.includeRemaining) {
    const remaining = collectRemainingPairs(fields, usedKeys);
    if (remaining.length > 0) {
      cards.push(createMetaSection('全部字段', remaining, { cardClass: `meta-card--${category}` }));
      for (const [key] of remaining) usedKeys.add(key);
    }
  }

  return cards;
}

function getTypeMetricTitle(category) {
  if (category === 'hero') {
    return '核心属性';
  }
  if (category === 'item') {
    return '关键参数';
  }
  if (category === 'unit') {
    return '单位指标';
  }
  if (category === 'building') {
    return '建筑指标';
  }
  return '关键指标';
}

function buildTypeMetricCard(category, fields, usedKeys) {
  const defs = TYPE_METRIC_DEFINITIONS[category] || [];
  const rows = collectMetricRows(fields || {}, defs, usedKeys);
  if (rows.length === 0) {
    return null;
  }

  return createMetricStripSection(getTypeMetricTitle(category), rows, {
    cardClass: `meta-card--${category}`,
    showMeters: category !== 'item',
  });
}

function renderHeroTemplate(doc, entries = vientoSkillEntries(doc, vientoImages(doc))) {
  const used = new Set();
  const fields = doc.fields || {};
  const cards = [];
  const metricCard = buildTypeMetricCard('hero', fields, used);
  if (metricCard) {
    cards.push(metricCard);
  }
  // A skill with a dedicated row must not reappear as a text field.
  const shown = new Set(entries.map(skill => skill.key));
  const details = Object.fromEntries(Object.entries(fields).filter(([key]) => !shown.has(key)));
  cards.push(...buildTemplateCardsFromDefinition({ ...doc, fields: details }, 'hero', used));
  for (const key of shown) used.add(key);

  setContentRenderMode(doc, 'hybrid');
  doc._contentDedupeKeys = used;
  return compactCards(cards);
}

function renderItemTemplate(doc) {
  const fields = doc.fields || {};
  const used = new Set();
  const cards = [];
  const metricCard = buildTypeMetricCard('item', fields, used);
  if (metricCard) {
    cards.push(metricCard);
  }
  const detailFields = Object.fromEntries(Object.entries(fields)
    .filter(([key]) => !ITEM_ATTRIBUTE_KEYS.includes(key) || !used.has(key)));
  cards.push(...buildTemplateCardsFromDefinition({ ...doc, fields: detailFields }, 'item', used));
  const abilitySegments = collectAbilitySegmentsFromSections(doc.sections || [], used);
  const usedSegmentKeys = new Set();

  const segmentsFromFields = [];
  for (const [key, value] of Object.entries(fields)) {
    const info = splitAbilityKeyName(key);
    if (!info) {
      continue;
    }
    const rowValue = toDisplayValue(value);
    if (!hasRenderableValue(`${info.title}`, rowValue)) {
      continue;
    }
    segmentsFromFields.push([`${info.title}`, rowValue]);
    used.add(key);
  }
  if (segmentsFromFields.length > 0) {
    for (const [label] of segmentsFromFields) {
      usedSegmentKeys.add(label);
    }
    cards.push(createTextSection('字段化效果', segmentsFromFields, { cardClass: 'meta-card--item' }));
  }

  const uniqueAbilitySegments = abilitySegments.filter((segment) => {
    if (!segment?.title || usedSegmentKeys.has(segment.title)) {
      return false;
    }
    usedSegmentKeys.add(segment.title);
    return true;
  });

  if (uniqueAbilitySegments.length > 0) {
    cards.push(createTextSection('结构化效果', uniqueAbilitySegments.map((segment) => [segment.title, segment.value]), { cardClass: 'meta-card--item' }));
  }

  setContentRenderMode(doc, 'hybrid');
  doc._contentDedupeKeys = used;
  return compactCards(cards);
}

function renderUnitLikeTemplate(doc) {
  const used = new Set();
  const category = doc?.category || 'unit';
  const fields = doc.fields || {};
  const cards = [];
  const metricCard = buildTypeMetricCard(category, fields, used);
  if (metricCard) {
    cards.push(metricCard);
  }
  cards.push(...buildTemplateCardsFromDefinition(doc, category, used));

  setContentRenderMode(doc, 'hybrid');
  doc._contentDedupeKeys = used;
  return compactCards(cards);
}

function renderSkillTemplate(doc) {
  const used = new Set();
  const cards = buildTemplateCardsFromDefinition(doc, 'skill', used);
  const paragraphs = extractParagraphs(doc);
  if (paragraphs.length > 0) {
    used.add('段落');
    cards.push(createNarrativeSection('技能说明', paragraphs, { cardClass: 'meta-card--skill' }));
  }

  setContentRenderMode(doc, 'hybrid');
  doc._contentDedupeKeys = used;
  return compactCards(cards);
}

function renderBackstoryTemplate(doc) {
  const used = new Set();
  const cards = buildTemplateCardsFromDefinition(doc, 'backstory', used);
  setContentRenderMode(doc, 'hybrid');
  doc._contentDedupeKeys = used;
  return compactCards(cards);
}

function renderSceneTemplate(doc) {
  const used = new Set();
  const cards = buildTemplateCardsFromDefinition(doc, 'scene', used);

  const paragraphs = extractParagraphs(doc);
  if (paragraphs.length > 0) {
    used.add('段落');
    cards.push(createNarrativeSection('场景内容', paragraphs, { cardClass: 'meta-card--scene' }));
  }

  setContentRenderMode(doc, 'hybrid');
  doc._contentDedupeKeys = used;
  return compactCards(cards);
}

function renderRuleTemplate(doc) {
  const used = new Set();
  const cards = buildTemplateCardsFromDefinition(doc, 'rule', used);

  const paragraphs = extractParagraphs(doc);
  if (paragraphs.length > 0) {
    used.add('段落');
    cards.push(createNarrativeSection('规则段落', paragraphs, { cardClass: 'meta-card--rule' }));
  }

  setContentRenderMode(doc, 'hybrid');
  doc._contentDedupeKeys = used;
  return compactCards(cards);
}

function renderTemplateLike(doc) {
  const used = new Set();
  const cards = buildTemplateCardsFromDefinition(doc, 'template', used);
  if (cards.length === 0) {
    cards.push(createMetaSection('模板骨架', collectRemainingPairs(doc.fields || {}, used), { cardClass: 'meta-card--template' }));
  }

  setContentRenderMode(doc, 'hybrid');
  doc._contentDedupeKeys = used;
  return compactCards(cards);
}

export function buildHeroSkillCards(doc, entries = vientoSkillEntries(doc, vientoImages(doc))) {
  if (!entries.length) return null;
  const card = document.createElement('section');
  card.className = 'meta-card';
  const heading = document.createElement('h3');
  heading.textContent = APP_RUNTIME_TEXTS.heroSkill.heading;
  card.appendChild(heading);

  const list = document.createElement('div');
  list.className = 'hero-skill-list';

  for (const item of entries) {
    const row = document.createElement('div');
    row.className = 'hero-skill-row';

    const media = document.createElement('div');
    media.className = 'hero-skill-media';
    const iconLabel = normalizeValue(item.name || item.key || APP_RUNTIME_TEXTS.heroSkill.fallbackName);
    const fallbackIconPath = getHeroSkillImagePlaceholderPath(doc, iconLabel);
    const img = document.createElement('img');
    img.loading = 'lazy';
    if (!item.icon) img.className = 'hero-skill-empty';
    img.alt = item.icon
      ? `${iconLabel}${APP_RUNTIME_TEXTS.heroSkill.mediaImageAltSuffix}`
      : `${iconLabel} ${APP_RUNTIME_TEXTS.heroSkill.mediaPlaceholderSuffix}`;
    applyImageFallbackChain(img, [item.icon, fallbackIconPath], iconLabel);
    media.appendChild(img);

    const info = document.createElement('div');
    info.className = 'hero-skill-info';

    const title = document.createElement('div');
    title.className = 'text-title';
    title.textContent = `${item.key || APP_RUNTIME_TEXTS.heroSkill.sectionKeyDefault}：${item.name}`;

    info.appendChild(title);
    const body = document.createElement('div');
    body.className = 'text-body';
    if (item.description) {
      body.textContent = item.description;
      info.appendChild(body);
    }

    row.appendChild(media);
    row.appendChild(info);
    list.appendChild(row);
  }

  card.appendChild(list);
  return card;
}

export function vientoCards(doc) {
  switch (doc.category) {
    case 'hero': {
      const entries = vientoSkillEntries(doc, vientoImages(doc));
      const cards = renderHeroTemplate(doc, entries);
      const linkedBackstory = Array.isArray(doc.ownedDocuments) ? null : resolveHeroBackstory(doc);
      if (linkedBackstory) {
        cards.push(...renderBackstoryTemplate(linkedBackstory));
      }
      cards.push(buildHeroSkillCards(doc, entries));
      return compactCards(cards);
    }
    case 'item':
      return renderItemTemplate(doc);
    case 'unit':
      return renderUnitLikeTemplate(doc);
    case 'building':
      return renderUnitLikeTemplate(doc);
    case 'skill':
      return renderSkillTemplate(doc);
    case 'backstory':
      return renderBackstoryTemplate(doc);
    case 'scene':
      return renderSceneTemplate(doc);
    case 'rule':
      return renderRuleTemplate(doc);
    case 'template':
      return renderTemplateLike(doc);
    default:
      return renderFallbackTemplate(doc);
  }
}

export {
  renderHeroTemplate, renderItemTemplate, renderUnitLikeTemplate, renderSkillTemplate,
  renderBackstoryTemplate, renderSceneTemplate, renderRuleTemplate, renderTemplateLike,
};
