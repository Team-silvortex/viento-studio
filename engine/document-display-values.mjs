// Values shared by the document reader and the historical presentation.
function normalizeValue(value) {
  return (value ?? '').toString().trim();
}

function normalizeLabel(value) {
  return normalizeValue(value)
    .replace(/[-\u2013\u2014\uFE63\uFF0D]/g, '—')
    .replace(/\s+/g, '')
    .replace(/["“”‘’‘’《》『』「」]/g, '')
    .toLowerCase();
}

function hasVisibleValue(value) {
  if (value === null || value === undefined) {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasVisibleValue(item));
  }
  if (typeof value === 'string') {
    return value.trim() !== '';
  }
  if (typeof value === 'number') {
    return true;
  }
  if (typeof value === 'boolean') {
    return true;
  }
  if (typeof value === 'object') {
    return Object.keys(value || {}).length > 0;
  }
  return true;
}

function toDisplayValue(value) {
  if (value === null || value === undefined) {
    return '-';
  }
  if (value === false) {
    return 'false';
  }
  if (value === true) {
    return 'true';
  }
  if (Array.isArray(value)) {
    return value.map(toDisplayValue).join('\n');
  }
  if (typeof value === 'object') {
    return JSON.stringify(value, null, 2);
  }
  return String(value);
}

function sanitizeList(value) {
  if (value === null || value === undefined) {
    return [];
  }
  if (Array.isArray(value)) {
    return value;
  }
  return [value];
}

export { normalizeValue, normalizeLabel, hasVisibleValue, toDisplayValue, sanitizeList };
