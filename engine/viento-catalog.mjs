// Only flat historical catalogs need name links and combat-oriented groups.
// Keep this policy independent of the document layout and the host.
const templates = new Set(['hero', 'backstory', 'item', 'skill', 'unit', 'building', 'scene', 'rule', 'template']);
const text = value => String(value ?? '').trim();
const label = value => text(value).replace(/\s+/g, '').replace(/["“”‘’《》『』「」]/g, '');

export function hasVientoTemplate(doc) {
  return templates.has(doc?.category);
}

export function vientoCategory(doc) {
  if (doc.category === 'hero') return 'character';
  if (doc.category === 'backstory') return 'story';
  return doc.category;
}

export function vientoTab(doc) {
  const category = vientoCategory(doc);
  if (category === 'character') return 'hero';
  if (category === 'item') return 'item';
  return 'other';
}

export function getHeroDisplayKey(doc) {
  if (doc?.category === 'backstory') {
    const path = text(doc.source?.path || doc.meta?.source || doc.sourcePath || doc.path);
    const parts = path.split('/');
    const index = parts.indexOf('backstory');
    if (index >= 0 && parts.length - index > 3) return 'chapter:' + path;
  }
  return text(doc?.meta?.hero) || text(doc?.name) || text(doc?.path);
}

// A repeated name cannot determine ownership. Keep every ambiguous row visible.
export function createVientoCatalog(docs = []) {
  const heroes = new Map(), stories = new Map(), links = new Map();
  for (const doc of docs) {
    if (doc.category !== 'hero' && doc.category !== 'backstory') continue;
    const key = getHeroDisplayKey(doc);
    if (!key) continue;
    const entries = doc.category === 'hero' ? heroes : stories;
    entries.set(key, entries.has(key) ? null : doc);
  }
  for (const [key, hero] of heroes) {
    const story = stories.get(key);
    if (hero && story) links.set(hero, story);
  }
  return {
    links,
    backstory: doc => doc?.category === 'hero' ? doc.backstory || doc._linkedBackstory || links.get(doc) || null : null,
  };
}

export function splitItemGroup(groupText) {
  const parts = text(groupText).replace(/^物品\s*\/\s*/, '').split('/').map(text).filter(Boolean);
  return { type: parts[0] || '物品', subType: parts[1]?.replace(/\.json$/i, '') || '' };
}

export function detectItemRole(fields = {}) {
  const keys = Object.keys(fields).map(label), values = Object.values(fields).map(label);
  const has = (names, contents = names) => keys.some(key => names.test(key)) || values.some(value => contents.test(value));
  const active = keys.some(key => key.includes('主动'));
  const passive = keys.some(key => key.includes('被动'));
  if (active && passive) return '主动·被动';
  if (active) return '主动';
  if (passive) return '被动';
  if (has(/伤害|攻击|爆发|法术伤害|物理伤害|暴击/, /伤害|攻击|法术|暴击|爆发/)) return '输出';
  if (has(/眩晕|沉默|减速|禁锢|控制|束缚|定身/)) return '控制';
  if (has(/护甲|魔抗|法抗|抗性|护盾|回血|生命|治疗/, /护甲|魔抗|法抗|抗性|治疗|回血|生命/)) return '防御';
  if (has(/消耗|冷却|位移|移动|视野|探测|回血|恢复|补给|携带/)) return '功能';
  return '通用';
}

export function countItemPairs(docs) {
  const counts = new Map();
  for (const doc of docs) {
    if (doc.category !== 'item' || !/^物品\s*\//.test(doc.group)) continue;
    const { type, subType } = splitItemGroup(doc.group);
    const pair = type + '/' + subType;
    counts.set(pair, (counts.get(pair) || 0) + 1);
  }
  return counts;
}

export function getPurposeGroup(doc, itemPairCounts = new Map(), overrideFields = null) {
  const group = text(doc.group) || '其他';
  const fields = overrideFields || doc.fields || {};
  const [main, sub] = group.split('/').map(text);
  if (doc.category === 'backstory') return (sub || '其他') + ' / 背景故事';
  if (doc.category !== 'item' && doc.meta?.purpose) return doc.meta.purpose;
  if (doc.category === 'hero') {
    const attack = text(text(fields.攻击类型 || fields.类型).split(/[,，]/)[0]) || '未标注';
    return (text(doc.meta?.attribute) || text(fields.主属性) || '其他属性') + ' / ' + attack;
  }
  if (doc.category === 'item') {
    const { type, subType } = splitItemGroup(group);
    if (subType === '价格表') return type + ' / 通用';
    const role = detectItemRole(fields);
    if (type !== '消耗品' && type !== '特殊' && subType && itemPairCounts.get(type + '/' + subType) > 1) {
      return [type, subType, role].join(' / ');
    }
    return type + ' / ' + role;
  }
  if (sub && ['unit', 'building', 'skill', 'scene', 'rule'].includes(doc.category)) return main + ' / ' + sub;
  return group;
}
