// Strict data-only records and bounded UTF-8 text, shared by project
// definitions and host commands. Never invoke a getter while copying a field.
const encoder = new TextEncoder();
export function captureDataRecord(value, required, optional = []) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) return null;
  const descriptors = Object.getOwnPropertyDescriptors(value), keys = Reflect.ownKeys(descriptors);
  if (required.some(key => !Object.hasOwn(descriptors, key))
    || keys.some(key => typeof key !== 'string' || ![...required, ...optional].includes(key))) return null;
  const result = {};
  for (const key of keys) {
    const descriptor = descriptors[key];
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) return null;
    Object.defineProperty(result, key, { value: descriptor.value, enumerable: true });
  }
  return result;
}
// The editor can check an intact paste without throwing or cutting it to fit.
// Reject large strings before allocating their UTF-8 representation.
export function utf8TextIssue(value, maximum = 4096, { nonempty = false } = {}) {
  if (typeof value !== 'string') return 'invalid';
  if (value.length > maximum) return 'too-long';
  if (value.includes('\0') || /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value)) return 'invalid';
  if (nonempty && !value.trim()) return 'empty';
  return encoder.encode(value).length > maximum ? 'too-long' : null;
}
