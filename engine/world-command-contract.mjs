import { createError } from './service-error.mjs';

export const WORLD_COMMAND_API_PATH = '/api/world/commands';
export const MAX_CHANGESET_COMMANDS = 32;
export const MAX_PROPERTY_VALUE_LENGTH = 262144; // UTF-16 code units
const revision = { type: 'string', pattern: '^sha256:[a-f0-9]{64}$' };
const identifier = { type: 'string', minLength: 1, maxLength: 200 };
const properties = {
  mode: { enum: ['preview', 'apply'] }, worldId: identifier, baseRevision: revision,
  objectId: identifier, objectRevision: revision, sourceRevision: revision,
  propertyPath: { type: 'string', pattern: '^/properties/field-[0-9]{1,4}$' },
  value: { type: 'string', maxLength: MAX_PROPERTY_VALUE_LENGTH },
  actorRef: { type: 'object', properties: { kind: { enum: ['user', 'agent', 'tool'] }, id: identifier },
    required: ['kind', 'id'], additionalProperties: false },
};
const fail = (status, code, message, payload = {}) => { throw createError(status, message, payload, code); };
const batchProperties = { mode: properties.mode, worldId: identifier, baseRevision: revision, actorRef: properties.actorRef,
  commands: { type: 'array', minItems: 1, maxItems: MAX_CHANGESET_COMMANDS, items: { type: 'object',
    properties: { command: { const: 'property.set' }, ...Object.fromEntries(['objectId', 'objectRevision', 'sourceRevision', 'propertyPath', 'value'].map(key => [key, properties[key]])) },
    required: ['command', 'objectId', 'objectRevision', 'sourceRevision', 'propertyPath', 'value'], additionalProperties: false } } };
const createProperties = { mode: properties.mode, worldId: identifier, baseRevision: revision, actorRef: properties.actorRef,
  objectId: { type: 'string', pattern: '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$' },
  documentType: { type: 'string', pattern: '^[a-z][a-z0-9_-]{0,63}$' },
  sourcePath: { type: 'string', minLength: 1, maxLength: 1024 }, content: { type: 'string', maxLength: 262144 } };
const behaviorCreateProperties = { ...createProperties, content: { type: 'string', maxLength: 32768 },
  sceneObjectId: createProperties.objectId, sceneObjectRevision: revision, sceneSourceRevision: revision };
const physics2DCreateProperties = { ...behaviorCreateProperties, content: { type: 'string', maxLength: 65536 } };
const hud2DCreateProperties = { ...behaviorCreateProperties, content: { type: 'string', maxLength: 65536 } };
const camera2DCreateProperties = { ...behaviorCreateProperties, content: { type: 'string', maxLength: 16384 } };
const animationCreateProperties = { ...behaviorCreateProperties, content: { type: 'string', maxLength: 131072 } };
const projectionUpdateProperties = { mode: properties.mode, worldId: identifier, baseRevision: revision, actorRef: properties.actorRef,
  objectId: createProperties.objectId, objectRevision: revision, sourceRevision: revision, content: createProperties.content };
export const RELATION_KINDS = Object.freeze(['part-of', 'references']);
const relationProperties = { mode: properties.mode, worldId: identifier, baseRevision: revision, actorRef: properties.actorRef,
  objectId: createProperties.objectId, objectRevision: revision, targetObjectId: createProperties.objectId, targetRevision: revision,
  kind: { enum: [...RELATION_KINDS] }, slot: { type: 'string', maxLength: 200 } };
const resourceProperties = { mode: properties.mode, worldId: identifier, baseRevision: revision, actorRef: properties.actorRef,
  objectId: createProperties.objectId, objectRevision: revision, resourceId: createProperties.objectId, resourceRevision: revision,
  slot: { type: 'string', minLength: 1, maxLength: 200, pattern: '\\S' } };

export function worldMutationDescriptors() {
  return JSON.parse(JSON.stringify([{ format: 'viento-command', schemaVersion: 1, id: 'property.set', version: 1,
    inputSchema: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false },
    outputSchema: { type: 'object', required: ['status', 'worldId', 'baseRevision', 'revision', 'proposal', 'change'],
      properties: { status: { enum: ['preview', 'applied', 'unchanged'] }, worldId: identifier, baseRevision: revision, revision } },
    targetTypes: ['io.viento.document/*'], preconditions: ['registered-object', 'known-document-type', 'matching-world-object-source-revisions', 'lossless-field-roundtrip'],
    effects: ['replace-one-document-property'], requiredCapabilities: ['world.read', 'document.write'], undoMode: 'inverse-command' },
  { format: 'viento-command', schemaVersion: 1, id: 'changeset.apply', version: 1,
    inputSchema: { type: 'object', properties: batchProperties, required: Object.keys(batchProperties), additionalProperties: false },
    outputSchema: { type: 'object', required: ['status', 'worldId', 'baseRevision', 'revision', 'proposal', 'changes'],
      properties: { status: { enum: ['preview', 'applied', 'unchanged'] }, worldId: identifier, baseRevision: revision, revision } },
    targetTypes: ['io.viento.document/*'], preconditions: ['one-property-per-object', 'matching-world-object-source-revisions', 'lossless-field-roundtrip'],
    effects: ['replace-document-properties-with-recovery'], requiredCapabilities: ['world.read', 'document.write'], undoMode: 'inverse-command' },
  { format: 'viento-command', schemaVersion: 1, id: 'object.create', version: 1,
    inputSchema: { type: 'object', properties: createProperties, required: Object.keys(createProperties), additionalProperties: false },
    outputSchema: { type: 'object', required: ['status', 'worldId', 'baseRevision', 'revision', 'proposal', 'changes', 'object'],
      properties: { status: { enum: ['preview', 'applied'] }, worldId: identifier, baseRevision: revision, revision } },
    targetTypes: ['io.viento.document/*'], preconditions: ['registered-workspace', 'known-document-type', 'matching-world-revision', 'unused-identity-and-source-path', 'parseable-source'],
    effects: ['create-document-and-registration-with-recovery'], requiredCapabilities: ['world.read', 'document.write'], undoMode: 'none' },
  { format: 'viento-command', schemaVersion: 1, id: 'scene.create', version: 1,
    inputSchema: { type: 'object', properties: createProperties, required: Object.keys(createProperties), additionalProperties: false },
    outputSchema: { type: 'object', required: ['status', 'worldId', 'baseRevision', 'revision', 'proposal', 'changes', 'object'],
      properties: { status: { enum: ['preview', 'applied'] }, worldId: identifier, baseRevision: revision, revision } },
    targetTypes: ['io.viento.document/*'], preconditions: ['registered-workspace', 'known-document-type', 'matching-world-revision', 'unused-identity-and-source-path', 'valid-scene2d', 'registered-actor-and-image-dependencies'],
    effects: ['create-scene-and-dependency-registration-with-recovery'], requiredCapabilities: ['world.read', 'document.write'], undoMode: 'none' },
  { format: 'viento-command', schemaVersion: 1, id: 'behavior.create', version: 1,
    inputSchema: { type: 'object', properties: behaviorCreateProperties, required: Object.keys(behaviorCreateProperties), additionalProperties: false },
    outputSchema: { type: 'object', required: ['status', 'worldId', 'baseRevision', 'revision', 'proposal', 'changes', 'object', 'scene', 'relation'],
      properties: { status: { enum: ['preview', 'applied'] }, worldId: identifier, baseRevision: revision, revision } },
    targetTypes: ['io.viento.document/*'], preconditions: ['registered-workspace', 'known-document-type', 'matching-world-and-scene-revisions', 'unused-identity-and-source-path',
      'valid-scene2d-instances', 'no-existing-behavior-relation', 'valid-behavior-declaration', 'registered-script-and-actor-dependencies'],
    effects: ['create-behavior-and-append-scene-opt-in-with-recovery'], requiredCapabilities: ['world.read', 'document.write'], undoMode: 'none' },
  { format: 'viento-command', schemaVersion: 1, id: 'audio.create', version: 1,
    inputSchema: { type: 'object', properties: behaviorCreateProperties, required: Object.keys(behaviorCreateProperties), additionalProperties: false },
    outputSchema: { type: 'object', required: ['status', 'worldId', 'baseRevision', 'revision', 'proposal', 'changes', 'object', 'scene', 'relation'],
      properties: { status: { enum: ['preview', 'applied'] }, worldId: identifier, baseRevision: revision, revision } },
    targetTypes: ['io.viento.document/*'], preconditions: ['registered-workspace', 'known-document-type', 'matching-world-and-scene-revisions', 'unused-identity-and-source-path',
      'valid-scene2d-instances', 'no-existing-audio-relation', 'valid-audio-declaration', 'registered-audio-and-actor-dependencies'],
    effects: ['create-audio-and-append-scene-opt-in-with-recovery'], requiredCapabilities: ['world.read', 'document.write'], undoMode: 'none' },
  { format: 'viento-command', schemaVersion: 1, id: 'animation.create', version: 1,
    inputSchema: { type: 'object', properties: animationCreateProperties, required: Object.keys(animationCreateProperties), additionalProperties: false },
    outputSchema: { type: 'object', required: ['status', 'worldId', 'baseRevision', 'revision', 'proposal', 'changes', 'object', 'scene', 'relation'],
      properties: { status: { enum: ['preview', 'applied'] }, worldId: identifier, baseRevision: revision, revision } },
    targetTypes: ['io.viento.document/*'], preconditions: ['registered-workspace', 'known-document-type', 'matching-world-and-scene-revisions', 'unused-identity-and-source-path',
      'valid-scene2d-instances', 'no-existing-animation-relation', 'valid-animation-declaration', 'registered-actor-dependencies'],
    effects: ['create-animation-and-append-scene-opt-in-with-recovery'], requiredCapabilities: ['world.read', 'document.write'], undoMode: 'none' },
  { format: 'viento-command', schemaVersion: 1, id: 'physics2d.create', version: 1,
    inputSchema: { type: 'object', properties: physics2DCreateProperties, required: Object.keys(physics2DCreateProperties), additionalProperties: false },
    outputSchema: { type: 'object', required: ['status', 'worldId', 'baseRevision', 'revision', 'proposal', 'changes', 'object', 'scene', 'relation'],
      properties: { status: { enum: ['preview', 'applied'] }, worldId: identifier, baseRevision: revision, revision } },
    targetTypes: ['io.viento.document/*'], preconditions: ['registered-workspace', 'known-document-type', 'matching-world-and-scene-revisions', 'unused-identity-and-source-path',
      'valid-scene2d-instances', 'no-existing-physics2d-relation', 'valid-physics2d-declaration', 'registered-actor-dependencies'],
    effects: ['create-physics2d-and-append-scene-opt-in-with-recovery'], requiredCapabilities: ['world.read', 'document.write'], undoMode: 'none' },
  { format: 'viento-command', schemaVersion: 1, id: 'camera2d.create', version: 1,
    inputSchema: { type: 'object', properties: camera2DCreateProperties, required: Object.keys(camera2DCreateProperties), additionalProperties: false },
    outputSchema: { type: 'object', required: ['status', 'worldId', 'baseRevision', 'revision', 'proposal', 'changes', 'object', 'scene', 'relation'],
      properties: { status: { enum: ['preview', 'applied'] }, worldId: identifier, baseRevision: revision, revision } },
    targetTypes: ['io.viento.document/*'], preconditions: ['registered-workspace', 'known-document-type', 'matching-world-and-scene-revisions', 'unused-identity-and-source-path',
      'valid-scene2d-instances', 'no-existing-camera2d-relation', 'valid-camera2d-declaration', 'registered-actor-dependencies'],
    effects: ['create-camera2d-and-append-scene-opt-in-with-recovery'], requiredCapabilities: ['world.read', 'document.write'], undoMode: 'none' },
  { format: 'viento-command', schemaVersion: 1, id: 'hud2d.create', version: 1,
    inputSchema: { type: 'object', properties: hud2DCreateProperties, required: Object.keys(hud2DCreateProperties), additionalProperties: false },
    outputSchema: { type: 'object', required: ['status', 'worldId', 'baseRevision', 'revision', 'proposal', 'changes', 'object', 'scene', 'relation'],
      properties: { status: { enum: ['preview', 'applied'] }, worldId: identifier, baseRevision: revision, revision } },
    targetTypes: ['io.viento.document/*'], preconditions: ['registered-workspace', 'known-document-type', 'matching-world-and-scene-revisions', 'unused-identity-and-source-path',
      'valid-scene2d', 'no-existing-hud2d-relation', 'valid-hud2d-declaration', 'registered-scene-dependency'],
    effects: ['create-hud2d-and-append-scene-opt-in-with-recovery'], requiredCapabilities: ['world.read', 'document.write'], undoMode: 'none' },
  { format: 'viento-command', schemaVersion: 1, id: 'scene.update', version: 1,
    inputSchema: { type: 'object', properties: projectionUpdateProperties, required: Object.keys(projectionUpdateProperties), additionalProperties: false },
    outputSchema: { type: 'object', required: ['status', 'worldId', 'baseRevision', 'revision', 'proposal', 'changes', 'object'],
      properties: { status: { enum: ['preview', 'applied', 'unchanged'] }, worldId: identifier, baseRevision: revision, revision } },
    targetTypes: ['io.viento.document/*'], preconditions: ['valid-registered-scene', 'matching-world-object-source-revisions', 'fixed-document-identity', 'valid-scene2d', 'registered-actor-and-image-dependencies', 'lossless-json-roundtrip'],
    effects: ['update-scene-and-append-dependencies-with-recovery'], requiredCapabilities: ['world.read', 'document.write'], undoMode: 'none' },
  { format: 'viento-command', schemaVersion: 1, id: 'projection.create', version: 1,
    inputSchema: { type: 'object', properties: createProperties, required: Object.keys(createProperties), additionalProperties: false },
    outputSchema: { type: 'object', required: ['status', 'worldId', 'baseRevision', 'revision', 'proposal', 'changes', 'object'],
      properties: { status: { enum: ['preview', 'applied'] }, worldId: identifier, baseRevision: revision, revision } },
    targetTypes: ['io.viento.document/*'], preconditions: ['registered-workspace', 'known-document-type', 'matching-world-revision', 'unused-identity-and-source-path', 'locked-declarative-template', 'ordinary-source-object', 'registered-image-dependencies'],
    effects: ['create-projection-and-dependency-registration-with-recovery'], requiredCapabilities: ['world.read', 'document.write'], undoMode: 'none' },
  { format: 'viento-command', schemaVersion: 1, id: 'projection.update', version: 1,
    inputSchema: { type: 'object', properties: projectionUpdateProperties, required: Object.keys(projectionUpdateProperties), additionalProperties: false },
    outputSchema: { type: 'object', required: ['status', 'worldId', 'baseRevision', 'revision', 'proposal', 'changes', 'object'],
      properties: { status: { enum: ['preview', 'applied', 'unchanged'] }, worldId: identifier, baseRevision: revision, revision } },
    targetTypes: ['io.viento.document/*'], preconditions: ['valid-registered-projection', 'matching-world-object-source-revisions', 'fixed-source-and-template', 'registered-image-dependencies', 'lossless-scalar-roundtrip'],
    effects: ['update-projection-and-append-image-bindings-with-recovery'], requiredCapabilities: ['world.read', 'document.write'], undoMode: 'none' },
  { format: 'viento-command', schemaVersion: 1, id: 'relation.add', version: 1,
    inputSchema: { type: 'object', properties: relationProperties, required: Object.keys(relationProperties), additionalProperties: false },
    outputSchema: { type: 'object', required: ['status', 'worldId', 'baseRevision', 'revision', 'proposal', 'changes', 'relation'],
      properties: { status: { enum: ['preview', 'applied'] }, worldId: identifier, baseRevision: revision, revision } },
    targetTypes: ['io.viento.document/*'], preconditions: ['registered-endpoints-with-source', 'matching-world-and-endpoint-revisions', 'distinct-endpoints', 'unique-relation', 'acyclic-ownership'],
    effects: ['append-document-relation-with-recovery'], requiredCapabilities: ['world.read', 'document.write'], undoMode: 'none' },
  { format: 'viento-command', schemaVersion: 1, id: 'resource.bind', version: 1,
    inputSchema: { type: 'object', properties: resourceProperties, required: Object.keys(resourceProperties), additionalProperties: false },
    outputSchema: { type: 'object', required: ['status', 'worldId', 'baseRevision', 'revision', 'proposal', 'changes', 'binding'],
      properties: { status: { enum: ['preview', 'applied'] }, worldId: identifier, baseRevision: revision, revision } },
    targetTypes: ['io.viento.document/*'], preconditions: ['registered-object-with-source', 'registered-resource', 'matching-world-object-resource-revisions', 'unique-resource-slot-binding'],
    effects: ['append-resource-binding-with-recovery'], requiredCapabilities: ['world.read', 'document.write'], undoMode: 'none' }]));
}

export function validateWorldCommand(request) {
  const invalid = () => fail(400, 'world_command_invalid', 'Invalid world command request');
  if (!request || typeof request !== 'object' || Array.isArray(request) || !Object.hasOwn(request, 'command')) invalid();
  const command = Object.getOwnPropertyDescriptor(request, 'command');
  if (!command || !Object.hasOwn(command, 'value')) invalid();
  if (['animation.create', 'physics2d.create', 'camera2d.create', 'hud2d.create'].includes(command.value) && (Object.getOwnPropertyDescriptor(Object.prototype, 'toJSON')
    || Object.getOwnPropertyDescriptor(Array.prototype, 'toJSON'))) invalid();
  if (['behavior.create', 'audio.create', 'animation.create', 'physics2d.create', 'camera2d.create', 'hud2d.create'].includes(command.value)) {
    // This authoring entry accepts data only. Detach before any planner await;
    // neither accessors, inherited serializers nor late caller edits run here.
    const copy = (value, depth = 0) => {
      if (typeof value === 'string') {
        if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value)) invalid();
        return value;
      }
      if (!value || typeof value !== 'object' || Array.isArray(value) || depth > 1
        || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) invalid();
      const descriptors = Object.getOwnPropertyDescriptors(value), output = {};
      const keys = Reflect.ownKeys(descriptors);
      if (keys.length > 16) invalid();
      for (const key of keys) {
        const descriptor = descriptors[key];
        if (typeof key !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(key)
          || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) invalid();
        output[key] = copy(descriptor.value, depth + 1);
      }
      return output;
    };
    request = copy(request);
  }
  if (request.command === 'world.recover') {
    if (Object.keys(request).length !== 2 || !Object.hasOwn(request, 'mode') || request.mode !== 'apply') invalid();
    return { command: 'world.recover', mode: 'apply' };
  }
  if (!['property.set', 'changeset.apply', 'object.create', 'scene.create', 'behavior.create', 'audio.create', 'animation.create', 'physics2d.create', 'camera2d.create', 'hud2d.create', 'projection.create', 'projection.update', 'scene.update', 'relation.add', 'resource.bind'].includes(request.command)) invalid();
  const check = (value, rule) => {
    if (rule.const) return value === rule.const;
    if (rule.enum) return rule.enum.includes(value);
    if (rule.type === 'array') return Array.isArray(value) && value.length >= rule.minItems && value.length <= rule.maxItems
      && Array.from(value).every(item => check(item, rule.items));
    if (rule.type === 'object') return value && typeof value === 'object' && !Array.isArray(value)
      && Object.keys(value).length === rule.required.length
      && rule.required.every(key => Object.hasOwn(value, key) && check(value[key], rule.properties[key]));
    return typeof value === 'string' && value.length >= (rule.minLength || 0) && value.length <= (rule.maxLength || 200)
      && (!rule.pattern || new RegExp(rule.pattern).test(value));
  };
  const rules = request.command === 'changeset.apply' ? batchProperties : request.command === 'hud2d.create' ? hud2DCreateProperties : request.command === 'camera2d.create' ? camera2DCreateProperties : request.command === 'physics2d.create' ? physics2DCreateProperties : request.command === 'animation.create' ? animationCreateProperties : ['behavior.create', 'audio.create'].includes(request.command) ? behaviorCreateProperties : ['object.create', 'scene.create', 'projection.create'].includes(request.command) ? createProperties
    : ['projection.update', 'scene.update'].includes(request.command) ? projectionUpdateProperties : request.command === 'relation.add' ? relationProperties : request.command === 'resource.bind' ? resourceProperties : properties;
  if (Object.keys(request).length !== Object.keys(rules).length + 1
    || !Object.entries(rules).every(([key, rule]) => Object.hasOwn(request, key) && check(request[key], rule))) invalid();
  // Prevent UTF-8 encoding from replacing an unpaired UTF-16 surrogate on disk.
  const commands = request.command === 'changeset.apply' ? request.commands : [request];
  if (new Set(commands.map(item => item.objectId)).size !== commands.length) invalid();
  const malformed = value => typeof value === 'string' && /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value);
  if (commands.some(item => [item.value, item.content, item.sourcePath, item.slot].some(malformed))) invalid();
  return JSON.parse(JSON.stringify(request));
}

export function canSetObjectProperty(projection, object) {
  return object?.provenance.identity === 'registered' && Boolean(object.documentRefs[0]?.sourceRevision)
    && !projection.diagnostics.some(item => item.objectId === object.id
      && ['unknown-document-type', 'unparsed-document', 'source-unavailable', 'object-projection-invalid'].includes(item.code));
}

export function canRelateObject(object) {
  return object?.provenance.identity === 'registered' && [2, 3].includes(object.provenance.workspaceVersion)
    && Boolean(object.documentRefs[0]?.sourceRevision);
}
