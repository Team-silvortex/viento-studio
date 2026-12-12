// Receipts are data, never serializers or executable accessors. This budget is
// for a complete saved-state directory; Lese separately bounds each scalar/page.
export function captureSavedQueryData(input, invalid) {
  const ancestors = new Set(); let nodes = 0, units = 0;
  function copy(value, depth) {
    if (++nodes > 65536 || depth > 20) throw invalid();
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'number') { if (!Number.isFinite(value)) throw invalid(); return value; }
    if (typeof value === 'string') {
      units += value.length;
      if (value.length > 8192 || units > 1048576) throw invalid();
      return value;
    }
    if (!value || typeof value !== 'object' || ancestors.has(value)) throw invalid();
    const array = Array.isArray(value), prototype = Object.getPrototypeOf(value);
    if (prototype !== (array ? Array.prototype : Object.prototype) && !(prototype === null && !array)) throw invalid();
    const descriptors = Object.getOwnPropertyDescriptors(value), keys = Reflect.ownKeys(descriptors);
    if (keys.length > (array ? 1025 : 128)) throw invalid();
    for (const key of keys) {
      const descriptor = descriptors[key];
      if (typeof key !== 'string' || ['__proto__', 'prototype', 'constructor'].includes(key)
        || !Object.hasOwn(descriptor, 'value') || !(array && key === 'length') && !descriptor.enumerable) throw invalid();
      units += key.length;
      if (key.length > 256 || units > 1048576) throw invalid();
    }
    ancestors.add(value);
    const result = array ? [] : {};
    if (array) {
      const length = descriptors.length?.value;
      if (!Number.isSafeInteger(length) || length < 0 || length > 1024 || keys.length !== length + 1) throw invalid();
      for (let index = 0; index < length; index++) {
        if (!Object.hasOwn(descriptors, String(index))) throw invalid();
        result.push(copy(descriptors[index].value, depth + 1));
      }
    } else for (const key of keys) result[key] = copy(descriptors[key].value, depth + 1);
    ancestors.delete(value);
    return result;
  }
  try { return copy(input, 0); } catch { throw invalid(); }
}
