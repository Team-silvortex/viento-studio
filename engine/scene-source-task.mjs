// Data-only transport guards for the two stateless Rust source operations.
// Rust owns scene parsing, identity membership and coordinate semantics. These
// guards grant no editor, filesystem, layout-session or command authority.
const MAX_SOURCE_BYTES = 128 * 1024, MAX_CHANGES = 128;
const encoder = new TextEncoder();
const coordinatePath = /^\/actors\/(?:0|[1-9][0-9]{0,2})\/position\/[01]$/;
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.exec(value)?.[0] === value;
const fail = (code, message) => { throw Object.assign(new TypeError(message), { errorCode: code }); };
const invalid = () => fail('studio_core_request_invalid', 'Expected one bounded stateless scene source request.');
const limit = () => fail('studio_core_input_limit', 'Scene source task input exceeds its transport budget.');
const receipt = () => fail('studio_core_unavailable', 'Rust core returned an invalid scene source receipt.');
const unicode = value => !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(value);

function record(input, required, optional, reject) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(input))) reject();
  const descriptors = Object.getOwnPropertyDescriptors(input), keys = Reflect.ownKeys(descriptors);
  if (required.some(key => !Object.hasOwn(descriptors, key))
    || keys.some(key => typeof key !== 'string' || ![...required, ...optional].includes(key))) reject();
  const result = {};
  for (const key of keys) {
    const descriptor = descriptors[key];
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) reject();
    Object.defineProperty(result, key, { value: descriptor.value, enumerable: true });
  }
  return result;
}
function array(input, maximum, reject, overflow = reject) {
  if (!Array.isArray(input) || Object.getPrototypeOf(input) !== Array.prototype) reject();
  const descriptors = Object.getOwnPropertyDescriptors(input), length = descriptors.length?.value;
  if (!Number.isSafeInteger(length) || length < 0) reject();
  if (length > maximum) overflow();
  if (Reflect.ownKeys(descriptors).length !== length + 1) reject();
  return Array.from({ length }, (_, index) => {
    const descriptor = descriptors[String(index)];
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) reject();
    return descriptor.value;
  });
}
function text(value, reject, overflow = reject) {
  if (typeof value !== 'string') reject();
  if (value.length > MAX_SOURCE_BYTES) overflow();
  if (!unicode(value)) reject();
  if (encoder.encode(value).length > MAX_SOURCE_BYTES) overflow();
  return value;
}

export function captureSceneSourceTaskRequest(input) {
  const value = record(input, ['protocolVersion', 'operation', 'content'], ['changes'], invalid);
  if (value.protocolVersion !== 1 || !['sceneSource.inspect', 'sceneSource.patch'].includes(value.operation)) invalid();
  const content = text(value.content, invalid, limit);
  if (value.operation === 'sceneSource.inspect') {
    if (Object.hasOwn(value, 'changes')) invalid();
    return Object.freeze({ protocolVersion: 1, operation: value.operation, content });
  }
  if (!Object.hasOwn(value, 'changes')) invalid();
  const changes = array(value.changes, MAX_CHANGES, invalid, limit).map(inputChange => {
    const change = record(inputChange, ['objectId', 'position'], [], invalid);
    if (!uuid(change.objectId)) invalid();
    const position = array(change.position, 2, invalid);
    if (position.length !== 2 || position.some(number => typeof number !== 'number' || !Number.isFinite(number))) invalid();
    return Object.freeze({ objectId: change.objectId, position: Object.freeze(position) });
  });
  return Object.freeze({ protocolVersion: 1, operation: value.operation, content, changes: Object.freeze(changes) });
}

// Task consumers capture requests before crossing their asynchronous boundary.
export function validateSceneSourceTaskResult(inputSource, inputRequest) {
  return validateSceneSourceReceipt(inputSource, captureSceneSourceTaskRequest(inputRequest));
}

// Receipt-only validation for requests already accepted by task capture or by
// the synchronous bridge's assertJson and Rust request validation. Do not apply
// the task transport's local-realm carrier rules to existing synchronous calls.
// The core bridge checks its complete protocolVersion/ok/source envelope too.
export function validateSceneSourceReceipt(inputSource, request) {
  if (request.operation === 'sceneSource.inspect') {
    const source = record(inputSource, ['schemaVersion', 'actorCount'], [], receipt);
    if (![1, 2, 3].includes(source.schemaVersion) || !Number.isInteger(source.actorCount)
      || source.actorCount < 1 || source.actorCount > 128) receipt();
    return Object.freeze({ schemaVersion: source.schemaVersion, actorCount: source.actorCount });
  }
  const source = record(inputSource, ['afterContent', 'changedPaths'], [], receipt);
  const afterContent = text(source.afterContent, receipt);
  const changedPaths = array(source.changedPaths, 256, receipt);
  if (changedPaths.length > request.changes.length * 2) receipt();
  let previous = -1;
  for (const pointer of changedPaths) {
    if (typeof pointer !== 'string' || coordinatePath.exec(pointer)?.[0] !== pointer) receipt();
    const parts = pointer.split('/'), actor = Number(parts[2]), index = actor * 2 + Number(parts[4]);
    if (actor >= 128 || index <= previous) receipt();
    previous = index;
  }
  if ((changedPaths.length === 0) !== (afterContent === request.content)) receipt();
  return Object.freeze({ afterContent, changedPaths: Object.freeze(changedPaths) });
}
