// Local source edits only. This module has no World command, document writer or
// saved-scene precondition. Its caller owns the editor session and must recheck
// that session after asynchronous preparation before replacing text in memory.
import { dispatchStudioCoreSource, STUDIO_CORE_PROTOCOL_VERSION } from './studio-core.mjs';
import { canonicalJson } from './canonical-json.mjs';
import { captureSceneSourceTaskRequest, validateSceneSourceTaskResult } from './scene-source-task.mjs';
import { sceneActorIdentity } from './scene-identity.mjs';
import { createSceneStructure, sceneStructureActors } from './scene-structure.mjs';
import { createSceneGeometryDraft } from './scene-layout.mjs';
import { MAX_SCENE_DRAFT_BYTES } from './scene-preview-contract.mjs';

const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const exact = (value, keys) => plain(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const position = value => Array.isArray(value) && value.length === 2 && Array.from(value).every(item => typeof item === 'number' && Number.isFinite(item) && Math.abs(item) <= 100000);
const samePosition = (left, right) => left[0] === right[0] && left[1] === right[1];
const fail = (code = 'scene_source_layout_invalid', message = 'The source layout does not match a valid scene draft.') => {
  throw Object.assign(new TypeError(message), { errorCode: code });
};
const conflict = () => fail('scene_source_layout_conflict', 'The scene source or its saved baseline changed. Reopen the current draft layout.');

// Copy ordinary data before any task/digest await. In particular, neither a
// structured clone nor JSON.stringify may evaluate caller-owned getters here.
function snapshotData(value, ancestors = new Set(), depth = 0, budget = { nodes: 0 }) {
  if (++budget.nodes > 100000 || depth > 64) fail();
  if (value === null || value === undefined || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (!value || typeof value !== 'object' || ancestors.has(value)) fail();
  const array = Array.isArray(value), prototype = Object.getPrototypeOf(value);
  if (!array && prototype !== null && Object.getPrototypeOf(prototype) !== null) fail();
  const descriptors = Object.getOwnPropertyDescriptors(value), keys = Reflect.ownKeys(descriptors);
  if (Object.hasOwn(descriptors, 'toJSON') || prototype && Object.getOwnPropertyDescriptor(prototype, 'toJSON')) fail();
  if (array && keys.length !== value.length + 1) fail();
  const copy = array ? [] : {};
  ancestors.add(value);
  for (const key of keys) {
    if (array && key === 'length') continue;
    const property = descriptors[key];
    if (typeof key !== 'string' || !property.enumerable || !Object.hasOwn(property, 'value')
      || array && (!/^(?:0|[1-9][0-9]*)$/.test(key) || Number(key) >= value.length)) fail();
    Object.defineProperty(copy, key, { value: snapshotData(property.value, ancestors, depth + 1, budget), enumerable: true, writable: true, configurable: true });
  }
  ancestors.delete(value);
  return copy;
}
function taskPort(sourceTasks) {
  if (sourceTasks === undefined) return null;
  if (!plain(sourceTasks)) fail();
  const inspect = Object.getOwnPropertyDescriptor(sourceTasks, 'inspect'), patch = Object.getOwnPropertyDescriptor(sourceTasks, 'patch');
  if (typeof inspect?.value !== 'function' || typeof patch?.value !== 'function') fail();
  return { inspect: inspect.value.bind(sourceTasks), patch: patch.value.bind(sourceTasks) };
}
function assertSignal(signal) {
  if (signal !== undefined && (!signal || typeof signal.aborted !== 'boolean'
    || typeof signal.addEventListener !== 'function' || typeof signal.removeEventListener !== 'function')) fail();
}
function assertNotAborted(signal) {
  assertSignal(signal);
  if (signal?.aborted) throw Object.assign(new Error('The source layout preparation was cancelled.'), { name: 'AbortError', errorCode: 'scene_source_layout_cancelled' });
}
// A caller's cancellation retires its result even when an injected task ignores
// the signal. It neither cancels another consumer nor grants author write access.
function awaitPreparation(prepare, signal) {
  assertNotAborted(signal);
  return new Promise((resolve, reject) => {
    let finished = false;
    const finish = (action, value) => {
      if (finished) return;
      finished = true; signal?.removeEventListener('abort', abort); action(value);
    };
    const abort = () => { try { assertNotAborted(signal); } catch (error) { finish(reject, error); } };
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) { abort(); return; }
    try { Promise.resolve(prepare()).then(value => {
      try { assertNotAborted(signal); finish(resolve, value); } catch (error) { finish(reject, error); }
    }, error => finish(reject, error)); }
    catch (error) { finish(reject, error); }
  });
}
const invalidTaskResult = () => fail('studio_core_unavailable', 'The source task returned an incompatible result.');
function changesSnapshot(changes) {
  const copy = snapshotData(changes);
  if (!Array.isArray(copy) || copy.length > 128 || copy.some(change => !exact(change, ['objectId', 'position'])
    || !uuid(change.objectId) || !position(change.position)) || new Set(copy.map(change => change.objectId)).size !== copy.length) fail();
  return copy;
}
function sourceTaskError(error) {
  if (['studio_core_request_invalid', 'studio_core_input_limit'].includes(error?.errorCode)) fail();
  throw error;
}
async function inspectAsync(tasks, content, declaration, signal) {
  try {
    const request = captureSceneSourceTaskRequest({ protocolVersion: STUDIO_CORE_PROTOCOL_VERSION, operation: 'sceneSource.inspect', content });
    const result = validateSceneSourceTaskResult(await awaitPreparation(() => tasks.inspect(request.content, { signal }), signal), request);
    if (result.schemaVersion !== declaration.schemaVersion || result.actorCount !== declaration.actors.length) invalidTaskResult();
  } catch (error) { sourceTaskError(error); }
}
async function patchAsync(tasks, content, changes, signal) {
  try {
    const request = captureSceneSourceTaskRequest({ protocolVersion: STUDIO_CORE_PROTOCOL_VERSION, operation: 'sceneSource.patch', content, changes });
    return validateSceneSourceTaskResult(await awaitPreparation(() => tasks.patch(request.content, request.changes, { signal }), signal), request);
  } catch (error) { sourceTaskError(error); }
}

function checkContent(content) {
  if (typeof content !== 'string') fail();
  if (content.length > MAX_SCENE_DRAFT_BYTES) fail('scene_source_layout_content_limit', 'The scene source exceeds 128 KiB.');
  for (const character of content) {
    const code = character.codePointAt(0);
    if (code >= 0xd800 && code <= 0xdfff) fail();
  }
  if (new TextEncoder().encode(content).length > MAX_SCENE_DRAFT_BYTES) fail('scene_source_layout_content_limit', 'The scene source exceeds 128 KiB.');
}
function sourceSnapshot(source) {
  source = snapshotData(source);
  if (!exact(source, ['sourcePath', 'baseSourceRevision', 'content']) || typeof source.sourcePath !== 'string'
    || !source.sourcePath.length || source.sourcePath.length > 4096 || !source.sourcePath.toLowerCase().endsWith('.json')
    || !revision(source.baseSourceRevision)) fail();
  checkContent(source.content);
  return { sourcePath: source.sourcePath, baseSourceRevision: source.baseSourceRevision, content: source.content };
}
async function hashSource(content, digest) {
  if (typeof digest !== 'function') fail();
  const hash = await digest(content);
  if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash)) fail();
  return `sha256:${hash}`;
}
function sourceRequest(operation, content, fields = {}) {
  checkContent(content);
  try { return dispatchStudioCoreSource({ protocolVersion: STUDIO_CORE_PROTOCOL_VERSION, operation: `sceneSource.${operation}`, content, ...fields }); }
  catch (error) {
    sourceTaskError(error);
  }
}
function parseSceneSource(content) {
  // Rust owns syntax, decoded duplicate keys, identities, groups and geometry.
  // JSON.parse decodes detached source for provenance matching. Rust inspection
  // must still succeed before accepting geometry; this value never rewrites it.
  try { return JSON.parse(content.replace(/^\uFEFF/, '')); } catch { fail(); }
}

/** Rust replaces only changed coordinate tokens; other source bytes survive. */
export function patchSceneSourcePositions(content, changes) {
  return sourceRequest('patch', content, { changes });
}

/** Bind Rust positions/history to one exact, already-previewed editor source. */
export async function createSceneSourceLayoutDraft(model, source, { digest, sourceTasks, signal } = {}) {
  assertNotAborted(signal);
  const before = sourceSnapshot(source), tasks = taskPort(sourceTasks), declaration = parseSceneSource(before.content);
  model = snapshotData(model);
  if (!plain(declaration) || ![1, 2, 3].includes(declaration.schemaVersion) || !Array.isArray(declaration.actors)) fail();
  if (!plain(model) || model.ok !== true || model.format !== 'viento-scene-preview'
    || model.schemaVersion !== (declaration.schemaVersion === 1 ? 1 : 2) || Object.hasOwn(model, 'sceneEditing')
    || !uuid(model.scene?.objectId) || !exact(model.draft, ['baseSourceRevision', 'sourceRevision'])
    || !revision(model.draft.sourceRevision) || !revision(model.draft.baseSourceRevision)
    || !Array.isArray(model.actors) || model.actors.length !== declaration.actors.length) fail();
  if (model.scene.sourcePath !== before.sourcePath || model.draft.baseSourceRevision !== before.baseSourceRevision
    || model.scene.sourceRevision !== model.draft.sourceRevision) conflict();
  if (declaration.schemaVersion === 3) {
    try {
      sceneStructureActors(model.sceneStructure, model.actors);
      if (canonicalJson(model.sceneStructure) !== canonicalJson(createSceneStructure(declaration))) fail();
    } catch { fail(); }
  } else if (model.sceneStructure !== undefined) fail();
  for (const [index, actor] of declaration.actors.entries()) {
    const resolved = model.actors[index];
    if (!plain(actor) || !position(actor.position) || !plain(resolved) || resolved.objectId !== actor.objectId || !position(resolved.position)
      || !samePosition(resolved.position, actor.position)
      || declaration.schemaVersion === 1 && Object.hasOwn(resolved, 'instanceId')
      || declaration.schemaVersion >= 2 && resolved.instanceId !== actor.instanceId) fail();
  }
  // Model, source and geometry were detached and matched before the first task
  // await. The immutable source string still undergoes Rust's full inspection.
  const sceneId = model.scene.objectId, expectedRevision = model.draft.sourceRevision, resolvedActors = model.actors;
  if (tasks) await inspectAsync(tasks, before.content, declaration, signal);
  else sourceRequest('inspect', before.content);
  const sourceRevision = await awaitPreparation(() => hashSource(before.content, digest), signal);
  assertNotAborted(signal);
  if (sourceRevision !== expectedRevision) conflict();
  const geometry = createSceneGeometryDraft(declaration.actors, resolvedActors);
  let generation = 0;
  const changes = () => {
    geometry.assertAlive();
    return declaration.actors.flatMap(actor => {
      const objectId = sceneActorIdentity(actor), current = geometry.currentPosition(objectId);
      return samePosition(actor.position, current) ? [] : [{ objectId, position: current }];
    });
  };
  const proposal = (captured, afterContent) => ({ sceneId, sourcePath: before.sourcePath,
    baseSourceRevision: before.baseSourceRevision, sourceRevision, changes: captured, afterContent });
  const mutate = method => (...args) => {
    const dirty = method === 'reset' && geometry.state().dirty;
    const changed = geometry[method](...args);
    if (changed === true || dirty) generation++;
    return changed;
  };
  return {
    actors: geometry.actors,
    state: geometry.state,
    currentPosition: geometry.currentPosition,
    setPositions: mutate('setPositions'),
    setPosition: mutate('setPosition'),
    move: mutate('move'),
    align: mutate('align'),
    undo: mutate('undo'),
    redo: mutate('redo'),
    reset: mutate('reset'),
    dispose() { try { geometry.dispose(); } finally { generation++; } },
    propose() {
      geometry.assertAlive();
      if (tasks) fail('scene_source_layout_async_required', 'Use asynchronous source proposal preparation with this source task port.');
      const captured = changes(), { afterContent } = patchSceneSourcePositions(before.content, captured);
      return proposal(captured, afterContent);
    },
    async proposeAsync({ signal: proposalSignal } = {}) {
      assertNotAborted(proposalSignal);
      const captured = changes(), expectedGeneration = generation;
      const prepared = tasks ? await patchAsync(tasks, before.content, captured, proposalSignal)
        : await awaitPreparation(() => patchSceneSourcePositions(before.content, captured), proposalSignal);
      assertNotAborted(proposalSignal); geometry.assertAlive();
      if (generation !== expectedGeneration) conflict();
      return proposal(captured, prepared.afterContent);
    },
  };
}

/** Prepare a local text replacement; the caller must still recheck its owner. */
export async function prepareSceneSourceLayoutApply(current, proposal, { digest, sourceTasks, signal } = {}) {
  assertNotAborted(signal);
  const source = sourceSnapshot(current), tasks = taskPort(sourceTasks);
  proposal = snapshotData(proposal);
  if (!exact(proposal, ['sceneId', 'sourcePath', 'baseSourceRevision', 'sourceRevision', 'changes', 'afterContent'])
    || !uuid(proposal.sceneId) || !revision(proposal.sourceRevision) || !revision(proposal.baseSourceRevision)
    || typeof proposal.sourcePath !== 'string' || typeof proposal.afterContent !== 'string') fail();
  if (source.sourcePath !== proposal.sourcePath || source.baseSourceRevision !== proposal.baseSourceRevision) conflict();
  const capturedChanges = changesSnapshot(proposal.changes), expectedRevision = proposal.sourceRevision, expectedContent = proposal.afterContent;
  checkContent(expectedContent);
  const prepared = tasks ? await patchAsync(tasks, source.content, capturedChanges, signal) : patchSceneSourcePositions(source.content, capturedChanges);
  if (await awaitPreparation(() => hashSource(source.content, digest), signal) !== expectedRevision) conflict();
  assertNotAborted(signal);
  if (prepared.afterContent !== expectedContent) fail();
  return prepared;
}
