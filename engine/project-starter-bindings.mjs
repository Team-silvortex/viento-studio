// Match exact, unambiguous bound Godot starters. The host supplies complete
// scene plans, and optionally the author documents for navigable locations.
// Each domain checks its own parameters against the same instance identities.
import { parseJsonSource, locateJsonSource } from './json-source.mjs';

const LIMIT = 256;
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);

export function inspectProjectStarterBindings(inputScenes, documents, { starter, starters = [starter], code, label }, inspectScene) {
  function invalid() {
    throw Object.assign(new TypeError('Invalid ' + label + ' inspection input.'), { errorCode: code + 'invalid' });
  }
  function data(record, name, fallback) {
    if (!record || typeof record !== 'object' || Array.isArray(record)) return fallback;
    const field = Object.getOwnPropertyDescriptor(record, name);
    if (!field) return fallback;
    if (!field.enumerable || !Object.hasOwn(field, 'value')) invalid();
    return field.value;
  }
  function list(input, maximum) {
    if (!Array.isArray(input) || input.length > maximum || Reflect.ownKeys(input).length !== input.length + 1) invalid();
    return Array.from({ length: input.length }, (_, index) => {
      const field = Object.getOwnPropertyDescriptor(input, index);
      if (!field?.enumerable || !Object.hasOwn(field, 'value')) invalid();
      return field.value;
    });
  }

  // Defer the author index until a binding actually needs a diagnostic.
  // Frozen plan validation has no editable documents and uses the same rules.
  function locations(documents) {
    let byId;
    const parsed = new Map();
    return (source, propertyPath) => {
      if (!byId) {
        byId = new Map();
        for (const document of list(documents, 200000)) {
          const id = data(data(document, 'record'), 'id');
          if (id) byId.set(id, byId.has(id) ? null : document);
        }
      }
      const doc = byId.get(source.objectId);
      if (!doc || data(doc, 'sourcePath') !== source.sourcePath || data(doc, 'sourceRevision') !== source.sourceRevision
        || data(data(doc, 'record'), 'sourcePath', source.sourcePath) !== source.sourcePath) return;
      if (!parsed.has(doc)) {
        const content = data(doc, 'content');
        if (typeof content !== 'string' || content.length > 32768) return;
        parsed.set(doc, parseJsonSource(content));
      }
      return locateJsonSource(parsed.get(doc), propertyPath, { nearest: true });
    };
  }

  function captureParameters(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) invalid();
    const keys = Reflect.ownKeys(value);
    if (keys.length > 32) invalid();
    return Object.fromEntries(keys.map(key => {
      if (typeof key !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(key)) invalid();
      return [key, data(value, key)];
    }));
  }

  const scenes = list(inputScenes, 32), members = new Set(scenes.map(scene => data(data(scene, 'scene'), 'objectId')));
  const locate = locations(documents), rows = [];
  let count = 0;
  for (const scene of scenes) {
    const behaviors = data(scene, 'behaviors');
    if (data(behaviors, 'backendId') !== 'org.viento.godot4' || data(behaviors, 'language') !== 'gdscript') continue;
    const sources = new Map(), players = new Set(), matches = [];
    for (const source of list(data(behaviors, 'sources', []), 8)) {
      const id = data(source, 'objectId');
      if (uuid(id)) sources.set(id, sources.has(id) ? null : data(source, 'content'));
    }
    if (![...sources.values()].some(content => starters.includes(content))) continue;
    const manifest = data(behaviors, 'manifest'), sceneId = data(data(scene, 'scene'), 'objectId');
    const source = Object.fromEntries(['objectId', 'sourcePath', 'sourceRevision'].map(key => [key, data(manifest, key)]));
    const actors = list(data(scene, 'actors', []), 128);
    const bodies = list(data(data(data(scene, 'physics'), 'document'), 'bodies', []), 128);
    for (const [index, binding] of list(data(behaviors, 'bindings', []), 32).entries()) {
      const content = sources.get(data(data(binding, 'implementation'), 'sourceObjectId'));
      if (!starters.includes(content)) continue;
      const bindingId = data(binding, 'bindingId'), instanceId = data(binding, 'instanceId');
      if (!uuid(sceneId) || !uuid(bindingId) || !uuid(instanceId) || !uuid(source.objectId)
        || typeof source.sourcePath !== 'string' || !source.sourcePath.length || source.sourcePath.length > 4096
        || typeof source.sourceRevision !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(source.sourceRevision)) invalid();
      const report = (parameter, issue, message, reason) => {
        if (++count > LIMIT) return;
        const propertyPath = '/bindings/' + index + (parameter ? '/parameters/' + parameter : '/instanceId');
        const sourceRange = locate(source, propertyPath);
        rows.push(Object.freeze({ severity: 'error', code: code + issue, message, ...source,
          propertyPath, sceneId, bindingId, instanceId, parameter, reason, ...(sourceRange ? { sourceRange: Object.freeze(sourceRange) } : {}) }));
      };
      const actor = actors.find(item => data(item, 'instanceId') === instanceId);
      const body = bodies.find(item => data(item, 'instanceId') === instanceId);
      matches.push({ starter: content, report, parameters: captureParameters(data(binding, 'parameters', {})),
        character: Boolean(actor) && data(body, 'kind') === 'character',
        gravity: data(data(body, 'characterMotion'), 'kind') === 'platformer',
        initialY: list(data(actor, 'position', []), 2)[1], duplicate: players.has(instanceId) });
      players.add(instanceId);
    }
    if (matches.length) inspectScene(matches, sceneId, members);
  }
  if (count > LIMIT) rows[LIMIT - 1] = Object.freeze({ ...rows[LIMIT - 1], code: code + 'limit',
    message: 'Further ' + label + ' errors were omitted. Check the reported bindings.', omittedCount: count - LIMIT + 1 });
  return Object.freeze(rows);
}
