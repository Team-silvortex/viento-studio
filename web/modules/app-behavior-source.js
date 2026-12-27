import { captureSceneBehaviorAnimationClips, sceneBehaviorAnimationClipsMatchSource } from '../../engine/scene-animation-directory.mjs';
import { captureSceneBehaviorAudioTracks, sceneBehaviorAudioTracksMatchSource } from '../../engine/scene-audio-directory.mjs';
import { captureSceneBehaviorReferences, sceneBehaviorReferencesMatchSource } from '../../engine/scene-behavior-reference-directory.mjs';
import { inspectSceneBehaviors } from '../../engine/scene-behaviors.mjs';
import { isSceneBehaviorProposal, prepareSceneBehaviorApply } from '../../engine/scene-behaviors-edit.mjs';

// The editor host owns source versions, dependency review and a synchronous
// in-memory write. No UI controller, renderer, ordinary Save or tool is shared.
export function createSceneBehaviorSourceHost({ getState, digest, inspect, inspectAudioDirectory, inspectAnimationDirectory, inspectReferenceDirectory, writeDraft, focus = () => {} }) {
  let previous, generation = 0, recognitionContent, recognitionPath, recognitionJSON, recognized = false;
  let audioAvailability, audioGeneration = 0;
  let animationAvailability, animationGeneration = 0;
  let referenceAvailability, referenceGeneration = 0;
  const conflict = () => { throw Object.assign(new Error('Behavior editing no longer owns this source or its dependencies.'), { errorCode: 'scene_behavior_authoring_conflict' }); };
  function capture() {
    const s = getState(), keys = ['document','token','sourcePath','content','baseline','version','editable','creating','busy','available','sourceJSON'];
    if (!previous || keys.some(key => previous[key] !== s[key])) { previous = { ...s }; generation++; }
    // Optional directory availability revokes only directory requests; it must
    // not invalidate an otherwise current ordinary behavior proposal.
    if (audioAvailability !== s.audioTracksAvailable) { audioAvailability = s.audioTracksAvailable; audioGeneration++; }
    if (animationAvailability !== s.animationClipsAvailable) { animationAvailability = s.animationClipsAvailable; animationGeneration++; }
    if (referenceAvailability !== s.referencesAvailable) { referenceAvailability = s.referencesAvailable; referenceGeneration++; }
    if (recognitionContent !== s.content || recognitionPath !== s.sourcePath || recognitionJSON !== s.sourceJSON) {
      recognitionContent = s.content; recognitionPath = s.sourcePath; recognitionJSON = s.sourceJSON;
      const checked = s.sourceJSON ? inspectSceneBehaviors(s.content) : null;
      recognized = checked?.recognized === true && checked.ok === true;
    }
    return { ...s, sourceToken: `${String(s.token)}:${generation}`, behaviorSource: recognized, audioGeneration, animationGeneration, referenceGeneration };
  }
  const eligible = s => s.editable === true && s.available === true && !s.creating && !s.busy && s.sourceJSON === true && s.behaviorSource && Boolean(s.document);
  const current = (owner, guard = () => true) => {
    // Caller guards may synchronously change the editor. Read ownership after
    // the guard returns, including the final check before writing a draft.
    if (guard() !== true) return false;
    const s = capture();
    return eligible(s) && s.document === owner.document && s.sourceToken === owner.sourceToken
      && s.content === owner.content && s.baseline === owner.baseline && s.version === owner.version;
  };
  function getContext() {
    const s = capture();
    return { editable: s.editable, creating: s.creating, busy: s.busy, available: s.available,
      audioTracksAvailable: s.audioTracksAvailable === true && typeof inspect === 'function' && typeof inspectAudioDirectory === 'function',
      animationClipsAvailable: s.animationClipsAvailable === true && typeof inspect === 'function' && typeof inspectAnimationDirectory === 'function',
      referencesAvailable: s.referencesAvailable === true && typeof inspect === 'function' && typeof inspectReferenceDirectory === 'function',
      sourceJSON: s.sourceJSON, sourcePath: s.sourcePath, sourceToken: s.sourceToken, behaviorSource: s.behaviorSource };
  }
  async function snapshot(owner, guard) {
    if (!eligible(owner) || !current(owner, guard)) return null;
    const baseSourceRevision = `sha256:${await digest(owner.baseline)}`;
    if (!current(owner, guard) || typeof owner.version !== 'string' || owner.version.startsWith('sha256:') && owner.version !== baseSourceRevision) return null;
    const sourceRevision = `sha256:${await digest(owner.content)}`;
    if (!current(owner, guard)) return null;
    return Object.freeze({ sourcePath: owner.sourcePath, token: owner.sourceToken, content: owner.content, baseSourceRevision, sourceRevision });
  }
  async function getSource() { return snapshot(capture()); }
  async function getAudioTracks(requestedSource) {
    // Capture the caller's five data fields before any await. A later mutation,
    // accessor or source switch cannot retarget this read to another draft.
    const keys = ['sourcePath', 'token', 'baseSourceRevision', 'sourceRevision', 'content'];
    if (!requestedSource || typeof requestedSource !== 'object' || Array.isArray(requestedSource)) conflict();
    const properties = Object.getOwnPropertyDescriptors(requestedSource);
    if (Reflect.ownKeys(properties).length !== keys.length
      || keys.some(key => !properties[key]?.enumerable || !Object.hasOwn(properties[key], 'value') || typeof properties[key].value !== 'string')) conflict();
    const requested = Object.fromEntries(keys.map(key => [key, properties[key].value]));
    const owner = capture();
    if (owner.audioTracksAvailable !== true || typeof inspect !== 'function' || typeof inspectAudioDirectory !== 'function') conflict();
    const audioCurrent = () => {
      const state = capture();
      return state.audioTracksAvailable === true && state.audioGeneration === owner.audioGeneration;
    };
    const source = await snapshot(owner, audioCurrent);
    if (!source || keys.some(key => source[key] !== requested[key])) conflict();
    // Reuse the behavior authoring service only to establish the current scene
    // dependency. Its ordinary approval revision never includes audio tracks.
    const review = await inspect({ sourcePath: source.sourcePath, content: source.content });
    if (!current(owner, audioCurrent) || review?.format !== 'viento-behavior-authoring-context' || review.schemaVersion !== 1
      || review.sourcePath !== source.sourcePath || !/^sha256:[a-f0-9]{64}$/.test(review.dependencyRevision)
      || review.scene?.objectId !== inspectSceneBehaviors(source.content).value.sceneObjectId) conflict();
    const scene = { objectId: review.scene.objectId, sourcePath: review.scene.sourcePath, sourceRevision: review.scene.sourceRevision };
    const raw = await inspectAudioDirectory({ sceneObjectId: scene.objectId });
    if (!current(owner, audioCurrent)) conflict();
    const tracks = captureSceneBehaviorAudioTracks(source, raw, scene);
    if (!sceneBehaviorAudioTracksMatchSource(tracks, requested) || !current(owner, audioCurrent)) conflict();
    return tracks;
  }
  async function getAnimationClips(requestedSource) {
    // Capture the caller's five data fields before any await. A later mutation,
    // accessor or source switch cannot retarget this read to another draft.
    const keys = ['sourcePath', 'token', 'baseSourceRevision', 'sourceRevision', 'content'];
    if (!requestedSource || typeof requestedSource !== 'object' || Array.isArray(requestedSource)) conflict();
    const properties = Object.getOwnPropertyDescriptors(requestedSource);
    if (Reflect.ownKeys(properties).length !== keys.length
      || keys.some(key => !properties[key]?.enumerable || !Object.hasOwn(properties[key], 'value') || typeof properties[key].value !== 'string')) conflict();
    const requested = Object.fromEntries(keys.map(key => [key, properties[key].value]));
    const owner = capture();
    if (owner.animationClipsAvailable !== true || typeof inspect !== 'function' || typeof inspectAnimationDirectory !== 'function') conflict();
    const animationCurrent = () => {
      const state = capture();
      return state.animationClipsAvailable === true && state.animationGeneration === owner.animationGeneration;
    };
    const source = await snapshot(owner, animationCurrent);
    if (!source || keys.some(key => source[key] !== requested[key])) conflict();
    // Reuse the behavior authoring service only to establish the current scene
    // dependency. Its ordinary approval revision never includes animation clips.
    const review = await inspect({ sourcePath: source.sourcePath, content: source.content });
    if (!current(owner, animationCurrent) || review?.format !== 'viento-behavior-authoring-context' || review.schemaVersion !== 1
      || review.sourcePath !== source.sourcePath || !/^sha256:[a-f0-9]{64}$/.test(review.dependencyRevision)
      || review.scene?.objectId !== inspectSceneBehaviors(source.content).value.sceneObjectId) conflict();
    const scene = { objectId: review.scene.objectId, sourcePath: review.scene.sourcePath, sourceRevision: review.scene.sourceRevision };
    const raw = await inspectAnimationDirectory({ sceneObjectId: scene.objectId });
    if (!current(owner, animationCurrent)) conflict();
    const clips = captureSceneBehaviorAnimationClips(source, raw, scene);
    if (!sceneBehaviorAnimationClipsMatchSource(clips, requested) || !current(owner, animationCurrent)) conflict();
    return clips;
  }
  async function getReferences(requestedSource, options, expectedDependencyRevision = null) {
    if (expectedDependencyRevision !== null && (typeof expectedDependencyRevision !== 'string'
      || !/^sha256:[a-f0-9]{64}$/.test(expectedDependencyRevision))) conflict();
    const keys = ['sourcePath', 'token', 'baseSourceRevision', 'sourceRevision', 'content'];
    if (!requestedSource || typeof requestedSource !== 'object' || Array.isArray(requestedSource)
      || ![Object.prototype, null].includes(Object.getPrototypeOf(requestedSource))) conflict();
    const properties = Object.getOwnPropertyDescriptors(requestedSource);
    if (Reflect.ownKeys(properties).length !== keys.length
      || keys.some(key => !properties[key]?.enumerable || !Object.hasOwn(properties[key], 'value') || typeof properties[key].value !== 'string')) conflict();
    const requested = Object.fromEntries(keys.map(key => [key, properties[key].value]));
    if (!options || typeof options !== 'object' || Array.isArray(options)
      || ![Object.prototype, null].includes(Object.getPrototypeOf(options))) conflict();
    const descriptors = Object.getOwnPropertyDescriptors(options), field = descriptors.assemblyObjectId;
    if (Reflect.ownKeys(descriptors).length !== 1 || !field?.enumerable || !Object.hasOwn(field, 'value')
      || field.value !== null && (typeof field.value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(field.value))) conflict();
    const assemblyObjectId = field.value, owner = capture();
    if (owner.referencesAvailable !== true || typeof inspect !== 'function' || typeof inspectReferenceDirectory !== 'function') conflict();
    const referenceCurrent = () => {
      const state = capture();
      return state.referencesAvailable === true && state.referenceGeneration === owner.referenceGeneration;
    };
    const source = await snapshot(owner, referenceCurrent);
    if (!source || keys.some(key => source[key] !== requested[key])) conflict();
    const review = await inspect({ sourcePath: source.sourcePath, content: source.content });
    if (!current(owner, referenceCurrent) || review?.format !== 'viento-behavior-authoring-context' || review.schemaVersion !== 1
      || review.sourcePath !== source.sourcePath || !/^sha256:[a-f0-9]{64}$/.test(review.dependencyRevision)
      || review.scene?.objectId !== inspectSceneBehaviors(source.content).value.sceneObjectId) conflict();
    if (expectedDependencyRevision !== null && expectedDependencyRevision !== review.dependencyRevision) conflict();
    const scene = { objectId: review.scene.objectId, sourcePath: review.scene.sourcePath, sourceRevision: review.scene.sourceRevision };
    const raw = await inspectReferenceDirectory({ sceneObjectId: scene.objectId, assemblyObjectId });
    if (!current(owner, referenceCurrent)) conflict();
    // A profile describes a particular saved course and starter. Check both
    // sides of the directory read, even before a first draft is submitted.
    if (expectedDependencyRevision !== null) {
      const latest = await inspect({ sourcePath: source.sourcePath, content: source.content });
      if (!current(owner, referenceCurrent) || latest?.dependencyRevision !== expectedDependencyRevision
        || latest.format !== review.format || latest.schemaVersion !== review.schemaVersion || latest.sourcePath !== source.sourcePath
        || latest.scene?.objectId !== scene.objectId || latest.scene.sourceRevision !== scene.sourceRevision
        || latest.scene.sourcePath !== scene.sourcePath) conflict();
    }
    const references = captureSceneBehaviorReferences(source, raw, scene);
    if ((references.selectedAssembly?.objectId ?? null) !== assemblyObjectId
      || !sceneBehaviorReferencesMatchSource(references, requested) || !current(owner, referenceCurrent)) conflict();
    return references;
  }
  async function applyDraft(proposal, { isCurrent = () => true, dependencyRevision } = {}) {
    if (!isSceneBehaviorProposal(proposal) || typeof dependencyRevision !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(dependencyRevision)) conflict();
    const owner = capture(), source = await snapshot(owner, isCurrent);
    if (!source) conflict();
    const prepared = await prepareSceneBehaviorApply(source, proposal, { digest });
    if (!current(owner, isCurrent)) conflict();
    const review = await inspect({ sourcePath: source.sourcePath, content: prepared.afterContent });
    if (!current(owner, isCurrent) || review?.format !== 'viento-behavior-authoring-context' || review.schemaVersion !== 1
      || review.sourcePath !== source.sourcePath || review.dependencyRevision !== dependencyRevision) conflict();
    // No await may separate this final ownership check from the draft write.
    writeDraft(prepared.afterContent);
    const after = capture();
    return { applied: true, sourcePath: after.sourcePath, sourceToken: after.sourceToken, content: prepared.afterContent,
      focus() { if (current(after) && after.content === prepared.afterContent) focus(); } };
  }
  return Object.freeze({ getContext, getSource, getAudioTracks, getAnimationClips, getReferences, applyDraft });
}
