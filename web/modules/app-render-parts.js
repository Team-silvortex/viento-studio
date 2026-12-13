// Shared drawing primitives. Structured blocks and template adapters depend
// on these helpers without importing each other through the page renderer.
import { normalizeLabel, normalizeValue, sanitizeList, toDisplayValue } from '../../engine/document-display-values.mjs';

const RENDER_PLACEHOLDERS = new Set([
  '-',
  '—',
  '——',
  '———',
  '暂无',
  '未填写',
  '无',
  '未知',
  '待补充',
  '待完善',
  'null',
  'none',
  'n/a',
  'na',
]);

function hasRenderableToken(value) {
  if (value === null || value === undefined) {
    return false;
  }

  if (typeof value === 'string') {
    const normalized = normalizeValue(value).replace(/\s+/g, '');
    if (!normalized) {
      return false;
    }
    const lowered = normalized.toLowerCase();
    return !RENDER_PLACEHOLDERS.has(lowered) && !RENDER_PLACEHOLDERS.has(normalized);
  }

  if (Array.isArray(value)) {
    return value.some((entry) => hasRenderableToken(entry));
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return true;
  }

  if (typeof value === 'object') {
    return Object.keys(value || {}).length > 0;
  }

  return true;
}

function hasRenderableValue(label, value) {
  if (!hasRenderableToken(value)) {
    return false;
  }

  if (!hasRenderableToken(label)) {
    return false;
  }

  return true;
}

function setContentRenderMode(doc, mode) {
  doc._contentRenderMode = mode;
}

function dedupeItems(items = []) {
  const seen = new Set();
  const list = [];

  for (const item of items) {
    if (!Array.isArray(item) || item.length < 2) {
      continue;
    }

    const key = `${normalizeValue(item[0])}||${toDisplayValue(item[1])}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    list.push(item);
  }

  return list;
}

function compactCards(cards = []) {
  const result = [];
  const seen = new Set();

  for (const card of cards) {
    if (!card || typeof card.querySelector !== 'function') {
      continue;
    }

    const title = card.querySelector('h3')?.textContent?.trim() || '';
    const text = normalizeValue(card.textContent);
    if (!text || !title) {
      continue;
    }

    const signature = `${normalizeValue(title)}|${text}`;
    if (seen.has(signature)) {
      continue;
    }

    seen.add(signature);
    result.push(card);
  }

  return result;
}

function createMetaSection(title, rows, options = {}) {
  const card = document.createElement('section');
  const cardClass = normalizeValue(options.cardClass || '');
  card.className = `meta-card ${cardClass}`.trim();

  const heading = document.createElement('h3');
  heading.textContent = title;
  card.appendChild(heading);

  const visibleRows = (Array.isArray(rows) ? rows : []).filter((item) => Array.isArray(item) && hasRenderableValue(item[0], item[1]));
  const uniqueRows = dedupeItems(visibleRows);
  if (uniqueRows.length === 0) {
    return null;
  }

  for (const [label, value] of uniqueRows) {
    const row = document.createElement('div');
    row.className = 'meta-row';

    const dt = document.createElement('div');
    dt.className = 'meta-row-key';
    dt.textContent = label;

    const dd = document.createElement('div');
    dd.className = 'meta-row-value';
    dd.textContent = toDisplayValue(value);

    row.appendChild(dt);
    row.appendChild(dd);
    card.appendChild(row);
  }

  return card;
}

function createTextSection(title, items, options = {}) {
  const card = document.createElement('section');
  const cardClass = normalizeValue(options.cardClass || '');
  card.className = `meta-card ${cardClass}`.trim();

  const heading = document.createElement('h3');
  heading.textContent = title;
  card.appendChild(heading);

  const list = Array.isArray(items) ? items : [];
  const visibleList = list.filter((item) => Array.isArray(item) && hasRenderableValue(item[0], item[1]));
  const uniqueList = dedupeItems(visibleList);
  if (uniqueList.length === 0) {
    return null;
  }

  for (const [label, value] of uniqueList) {
    const item = document.createElement('div');
    item.className = 'text-item';

    const titleEl = document.createElement('div');
    titleEl.className = 'text-title';
    titleEl.textContent = label;

    const body = document.createElement('div');
    body.className = 'text-body';
    body.textContent = toDisplayValue(value);

    item.appendChild(titleEl);
    item.appendChild(body);
    card.appendChild(item);
  }

  return card;
}

function createNarrativeSection(title, paragraphs, options = {}) {
  const lines = (Array.isArray(paragraphs) ? paragraphs : [])
    .map((line) => normalizeValue(line))
    .filter(Boolean);

  if (lines.length === 0) {
    return null;
  }

  const card = document.createElement('section');
  const cardClass = normalizeValue(options.cardClass || '');
  card.className = `meta-card narrative-card ${cardClass}`.trim();

  const heading = document.createElement('h3');
  heading.textContent = title;
  card.appendChild(heading);

  const list = document.createElement('ol');
  list.className = 'narrative-list';
  for (const line of lines) {
    const li = document.createElement('li');
    li.textContent = line;
    list.appendChild(li);
  }
  card.appendChild(list);
  return card;
}

function collectSectionRows(sections, options = {}) {
  const rows = [];
  const skipKeys = options.skipKeys instanceof Set ? options.skipKeys : new Set();
  const usedKeys = options.usedKeys instanceof Set ? options.usedKeys : new Set();
  const entries = Array.isArray(sections) ? sections : [];
  let index = 1;

  for (const item of entries) {
    if (!item || typeof item !== 'object') {
      continue;
    }

    const key = item.key || '字段';
    if (skipKeys.has(key)) {
      continue;
    }
    if (usedKeys.has(key) || usedKeys.has(normalizeLabel(key))) {
      continue;
    }

    if (!hasRenderableValue(key, item.value)) {
      continue;
    }

    rows.push([`${index}. ${key}`, item.value]);
    index += 1;
  }

  return rows;
}

function readOrderedPairs(fields, specs, used = new Set()) {
  const rows = [];
  if (!fields) {
    return rows;
  }

  for (const spec of specs) {
    const keys = sanitizeList(spec.keys || spec.key || []);
    const label = spec.label || spec;
    let hitKey;

    for (const key of keys) {
      if (Object.prototype.hasOwnProperty.call(fields, key) && hasRenderableValue(label, fields[key])) {
        hitKey = key;
        break;
      }
    }

    if (!hitKey) {
      continue;
    }

    used.add(hitKey);
    rows.push([label, fields[hitKey]]);
  }

  return rows;
}

function collectRemainingPairs(fields, used = new Set()) {
  if (!fields) {
    return [];
  }

  const rows = [];
  const sortedKeys = Object.keys(fields).sort((a, b) => a.localeCompare(b, 'zh-CN'));
  for (const key of sortedKeys) {
    if (used.has(key) || used.has(normalizeLabel(key)) || key === '_header') {
      continue;
    }
    if (!hasRenderableValue(key, fields[key])) {
      continue;
    }
    rows.push([key, fields[key]]);
  }

  return rows;
}

function renderFallbackTemplate(doc) {
  const fields = doc.fields || {};
  const used = new Set();
  const cards = [];

  const remainingPairs = collectRemainingPairs(fields, used);
  cards.push(createMetaSection('结构化字段', remainingPairs, { cardClass: 'meta-card--template' }));

  const sections = Array.isArray(doc.sections) ? doc.sections : [];
  if (sections.length > 0) {
    const rows = sections
      .filter((item) => item && item.key !== '_header')
      .filter((item) => hasRenderableValue(item.key, item.value))
      .map((item) => {
        const key = item.key || '段落';
        used.add(key);
        return [key, item.value];
      });
    cards.push(createTextSection('文档段落', rows, { cardClass: 'meta-card--template' }));
  }

  setContentRenderMode(doc, 'hybrid');
  doc._contentDedupeKeys = used;
  return compactCards(cards);
}

function extractParagraphs(doc) {
  const fromSections = Array.isArray(doc.sections)
    ? doc.sections.filter((item) => item?.key === '段落' && normalizeValue(item.value)).map((item) => item.value)
    : [];

  if (fromSections.length > 0) {
    return fromSections;
  }

  if (typeof doc.content !== 'string') {
    return [];
  }

  return doc.content
    .split(/\n{2,}/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function createTextBlock(text) {
  const node = document.createElement('div');
  node.className = 'doc-block';
  node.style.whiteSpace = 'pre-wrap';
  node.textContent = text;
  return node;
}

function renderKvTableRows(blocks) {
  const blockEl = document.createElement('div');
  blockEl.className = 'doc-kv-block';

  for (const item of blocks) {
    const row = document.createElement('div');
    row.className = 'doc-row';

    const key = document.createElement('div');
    key.className = 'doc-key';
    key.textContent = item.key;

    const value = document.createElement('div');
    value.className = 'doc-value';
    value.textContent = item.value;

    row.appendChild(key);
    row.appendChild(value);
    blockEl.appendChild(row);
  }

  return blockEl;
}

function renderListBlock(block) {
  const list = document.createElement(block.ordered ? 'ol' : 'ul');
  for (const item of block.items || []) {
    const line = document.createElement('li');
    line.textContent = item;
    list.appendChild(line);
  }
  return list;
}

function renderTableBlock(block) {
  const wrapper = document.createElement('div');
  wrapper.className = 'doc-table-wrap';

  const table = document.createElement('table');
  table.className = 'doc-table';

  const header = block.header || [];
  if (header.length > 0) {
    const thead = document.createElement('thead');
    const tr = document.createElement('tr');
    for (const [index, cell] of header.entries()) {
      const th = document.createElement('th');
      th.textContent = cell;
      if (['left', 'center', 'right'].includes(block.align?.[index])) th.style.textAlign = block.align[index];
      tr.appendChild(th);
    }
    thead.appendChild(tr);
    table.appendChild(thead);
  }

  const body = document.createElement('tbody');
  for (const row of block.rows || []) {
    const tr = document.createElement('tr');
    for (const [index, cell] of row.entries()) {
      const td = document.createElement('td');
      td.textContent = cell;
      if (['left', 'center', 'right'].includes(block.align?.[index])) td.style.textAlign = block.align[index];
      tr.appendChild(td);
    }
    body.appendChild(tr);
  }
  table.appendChild(body);

  wrapper.appendChild(table);
  return wrapper;
}

export {
  hasRenderableToken, hasRenderableValue, setContentRenderMode, dedupeItems, compactCards,
  createMetaSection, createTextSection, createNarrativeSection, collectSectionRows,
  readOrderedPairs, collectRemainingPairs, renderFallbackTemplate, extractParagraphs,
  createTextBlock, renderKvTableRows, renderListBlock, renderTableBlock,
};
