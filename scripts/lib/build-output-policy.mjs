// Fixed development output policy only. Declarations never accept host paths,
// author roots, engine projects or user-selected deletion targets.
const SCOPES = Object.freeze(['rust', 'prepared', 'downloads']);
// Packaging is a subset of prepared outputs, never a new declaration category.
const CORE_OUTPUTS = Object.freeze(['engine/studio-core.wasm', 'engine/studio-core.build.json']);
export const BUILD_CLEANUP_SCOPES = Object.freeze([...SCOPES, 'packaging', 'all']);
const invalid = () => { throw new TypeError('Invalid fixed build-output layout or cleanup scope.'); };
const record = (value, fields) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) invalid();
  const properties = Object.getOwnPropertyDescriptors(value), keys = Reflect.ownKeys(properties);
  if (keys.length !== fields.length || fields.some(key => !Object.hasOwn(properties, key))
    || keys.some(key => typeof key !== 'string' || !fields.includes(key) || !properties[key].enumerable || !Object.hasOwn(properties[key], 'value'))) invalid();
  return Object.fromEntries(fields.map(key => [key, properties[key].value]));
};
const portable = value => typeof value === 'string' && value.length <= 256 && !value.startsWith('/')
  && !value.includes('\\') && value.split('/').every(part => /^[a-zA-Z0-9_.-]+$/.test(part) && !['.', '..'].includes(part));
export function validateBuildOutputLayout(input) {
  const value = record(input, ['format', 'schemaVersion', 'outputs']);
  if (value.format !== 'viento-build-output-layout' || value.schemaVersion !== 1 || !Array.isArray(value.outputs)
    || Object.getPrototypeOf(value.outputs) !== Array.prototype) invalid();
  const properties = Object.getOwnPropertyDescriptors(value.outputs), keys = Reflect.ownKeys(properties), length = properties.length?.value;
  if (!Number.isSafeInteger(length) || length < 1 || length > 128 || keys.length !== length + 1) invalid();
  const seen = new Set(), outputs = [];
  for (let index = 0; index < length; index++) {
    const property = properties[String(index)];
    if (!property?.enumerable || !Object.hasOwn(property, 'value')) invalid();
    const item = record(property.value, ['path', 'scope']);
    if (!portable(item.path) || !SCOPES.includes(item.scope) || seen.has(item.path)
      || [...seen].some(old => item.path.startsWith(old + '/') || old.startsWith(item.path + '/'))) invalid();
    seen.add(item.path); outputs.push(Object.freeze(item));
  }
  return Object.freeze({ format: value.format, schemaVersion: value.schemaVersion, outputs: Object.freeze(outputs) });
}
export function selectBuildOutputs(layout, scope = 'all') {
  if (!BUILD_CLEANUP_SCOPES.includes(scope)) invalid();
  return Object.freeze(validateBuildOutputLayout(layout).outputs.filter(item => {
    if (scope === 'packaging') return item.scope === 'prepared' && !CORE_OUTPUTS.includes(item.path);
    return scope === 'all' || item.scope === scope;
  }));
}
