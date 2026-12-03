// One trusted host/root/policy owns this reader. Only an active capture is
// shared; settled observations never authorize a later read or any write.
import fs from 'node:fs/promises';
import path from 'node:path';
import { readWorldSnapshot } from '../adapters/node-world-projection.mjs';
import { createError } from '../../engine/service-error.mjs';

const invalid = () => { throw Object.assign(new TypeError('Expected one fixed host root and a trusted World capture function.'), {
  errorCode: 'world_snapshot_reader_invalid',
}); };
const unavailable = () => createError(422, 'The saved World root is unavailable.', {}, 'world_unavailable');
const changedRoot = () => createError(409, 'The host workspace changed during this read; retry.', {}, 'world_read_conflict');
const invalidData = () => { throw createError(422, 'World capture must return detached plain data.', {}, 'world_snapshot_data_invalid'); };
const rootText = value => typeof value === 'string' && value.length > 0 && !value.includes('\0');
function captureOption(options) {
  if (!options || typeof options !== 'object' || Array.isArray(options) || ![Object.prototype, null].includes(Object.getPrototypeOf(options))) invalid();
  const descriptors = Object.getOwnPropertyDescriptors(options), keys = Reflect.ownKeys(descriptors);
  if (keys.length > 1 || keys.some(key => key !== 'capture')) invalid();
  if (!keys.length) return readWorldSnapshot;
  const descriptor = descriptors.capture;
  if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value') || typeof descriptor.value !== 'function') invalid();
  return descriptor.value;
}
function immutableData(input) {
  // Read descriptors rather than invoking accessors/serializers, and detach
  // before freezing: a capture adapter may retain its own ordinary data.
  const copies = new Map(), pending = [];
  const copy = value => {
    if (value === null || ['undefined', 'string', 'number', 'boolean'].includes(typeof value)) return value;
    if (typeof value !== 'object') invalidData();
    if (copies.has(value)) return copies.get(value);
    const prototype = Object.getPrototypeOf(value), array = Array.isArray(value);
    if (array ? prototype !== Array.prototype : ![Object.prototype, null].includes(prototype)) invalidData();
    const result = array ? [] : Object.create(prototype);
    copies.set(value, result); pending.push([value, result]); return result;
  };
  const result = copy(input);
  if (!input || typeof input !== 'object' || Array.isArray(input)) invalidData();
  while (pending.length) {
    const [source, target] = pending.pop(), descriptors = Object.getOwnPropertyDescriptors(source);
    for (const key of Reflect.ownKeys(descriptors)) {
      const descriptor = descriptors[key];
      if (typeof key !== 'string' || !Object.hasOwn(descriptor, 'value')) invalidData();
      if (Array.isArray(source) && key === 'length') { target.length = descriptor.value; continue; }
      Object.defineProperty(target, key, { value: copy(descriptor.value), enumerable: descriptor.enumerable, writable: true, configurable: true });
    }
  }
  for (const value of copies.values()) Object.freeze(value);
  return result;
}

export function createWorldSnapshotReader(root, options = {}) {
  if (!rootText(root)) invalid();
  const hostPath = path.resolve(root), capture = captureOption(options);
  let active = null;
  return Object.freeze(async function readSnapshot(requestedRoot = hostPath) {
    // No request options/signals can alter the shared capture policy. Existing
    // consumers retain their own cancellation and late-result checks.
    if (arguments.length > 1 || !rootText(requestedRoot) || path.resolve(requestedRoot) !== hostPath) invalid();
    let canonicalRoot;
    try { canonicalRoot = await fs.realpath(hostPath); } catch { throw unavailable(); }
    if (active?.canonicalRoot === canonicalRoot) return active.promise;
    const entry = { canonicalRoot, promise: null };
    entry.promise = Promise.resolve().then(() => capture(canonicalRoot)).then(immutableData).then(async snapshot => {
      // Resolve on every call and again before publication. A retargeted host
      // symlink cannot silently retain a different workspace for this reader.
      let currentRoot;
      try { currentRoot = await fs.realpath(hostPath); } catch { throw changedRoot(); }
      if (currentRoot !== canonicalRoot) throw changedRoot();
      return snapshot;
    }).finally(() => { if (active === entry) active = null; });
    active = entry;
    return entry.promise;
  });
}
