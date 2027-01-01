import { compileSelector, firstDescendant, allDescendants } from './helpers/dialog-selectors.mjs';
import { loadDialogModule } from './helpers/dialog-module.mjs';
import { extractPayloadErrorMessage, requestAttempt } from '../../engine/editor-request-errors.mjs';
import { loadDocTransport } from './doc-transport-harness.mjs';
import { initialDocumentType, documentTypeChoices } from '../../web/modules/document-type-choices.js';
import { filterDiagnosticRows, diagnosticSourceCounts, diagnosticSourceNavigation, diagnosticFileSteps, navigableDiagnosticIndices, diagnosticStep, diagnosticShortcut } from '../../engine/build-diagnostic-navigation.mjs';
import { diagnosticContinuation, diagnosticSourceSummary } from '../../engine/build-diagnostic-changes.mjs';
import { savedTargetIdentity } from '../../engine/saved-target.mjs';
import { captureObjectActions } from '../../engine/object-actions.mjs';
import { captureProjectCapabilities } from '../../engine/project-capabilities.mjs';
import { captureProjectJobOutputRequest, validateProjectJobOutput } from '../../engine/project-job-output.mjs';
import { createScenePreviewImageResources, modelProvenance, retainScenePreviewImages } from '../../web/modules/scene-preview-image-resources.js';
import { setupSceneBehaviorCreateMenu } from '../../web/modules/app-scene-behavior-create-menu.js';
import { setupSceneBehaviorCreateAnimation } from '../../web/modules/app-scene-behavior-create-animation.js';
import { setupSceneBehaviorCreateAudio } from '../../web/modules/app-scene-behavior-create-audio.js';
import { setupSceneBehaviorCreateReferences } from '../../web/modules/app-scene-behavior-create-references.js';
import { setupSceneBehaviorCreateParameters } from '../../web/modules/app-scene-behavior-create-parameters.js';
import { captureScriptParameterContract } from '../../engine/script-parameter-interface.mjs';
import { reviewSceneBehaviorCreateParameters, proposeSceneBehaviorCreateParameters, applySceneBehaviorCreateParameterSources } from '../../engine/scene-behavior-create-parameters.mjs';
import { setupSceneBehaviorStateValues } from '../../web/modules/app-scene-behavior-state-values.js';
import { setupSceneBehaviorMenuTargets } from '../../web/modules/app-scene-behavior-menu-targets.js';
import { validateProjectPauseObservation } from '../../engine/project-pause-observation.mjs';
import { proposeSceneBehaviorBindingCopy } from '../../engine/scene-behavior-binding-copy.mjs';
import { projectRuntimeUuid, freezeProjectRuntimeData } from '../../engine/project-runtime-contracts.mjs';
import { validateProjectPhysics2DObservation } from '../../engine/project-physics2d-trace.mjs';
import { validateProjectPhysics2DReplayCase } from '../../engine/project-physics2d-replay-case.mjs';
import { validateProjectPhysics2DInputReplay } from '../../engine/project-physics2d-input-replay.mjs';
import { PROJECT_PHYSICS2D_INPUT_REPLAY_ACTIONS, setProjectPhysics2DInputReplayRange } from '../../engine/project-physics2d-input-replay-edit.mjs';
import { supportsStudioCoreSceneAnimationInstances } from '../../engine/studio-core.mjs';
import { setupAnimationStateTrialCaseEditor } from '../../web/modules/app-animation-state-trial-case-editor.js';
import { setupAnimationStateTrialCase } from '../../web/modules/app-animation-state-trial-case.js';
import { ANIMATION_STATE_TRIAL_CASE_LIMITS, createAnimationStateTrialCase, parseAnimationStateTrialCase, serializeAnimationStateTrialCase, replayAnimationStateTrialCase } from '../../engine/animation-state-trial-case.mjs';
import { animationStateEventPreviewKeys } from '../../engine/animation-state-event-preview.mjs';
import { ANIMATION_STATE_TRIAL_LIMITS, createAnimationStateTrialSequence, previewAnimationStateTrialStep, appendAnimationStateTrialStep, truncateAnimationStateTrialSequence } from '../../engine/animation-state-trial-sequence.mjs';
import { setupAnimationStateEventPreview } from '../../web/modules/app-animation-state-event-preview.js';
import { setupAnimationStateConditionGroup } from '../../web/modules/app-animation-state-condition-group.js';
import { setupAnimationStateCondition } from '../../web/modules/app-animation-state-condition.js';
import { supportsStudioCoreAnimationStateConditions, supportsStudioCoreAnimationStateBranches, supportsStudioCoreAnimationStateSelectors, supportsStudioCoreAnimationStateCombinations } from '../../engine/studio-core.mjs';
import { setupAnimationStateGraph } from '../../web/modules/app-animation-state-graph.js';
import { createAnimationStateGraph, layoutAnimationStateGraph } from '../../engine/animation-state-graph.mjs';
import { captureSceneAnimationSpriteLayout, scenePreviewImageDimensions } from '../../engine/scene-animation-sprite-layout.mjs';
import { PLAYER_KIND, PLAYER_TARGET, PLAYER_KIT, PLAYER_PROFILE, playerFileName, playerSource, validatePlayerReceipt } from '../../engine/standalone-player.mjs';
import { backendProjectSourceIdentity } from '../../engine/backend-project.mjs';
import { isBackendProjectVerificationConflict } from '../../engine/project-build-contract.mjs';
import { filterProjectProblems } from '../../engine/project-problems.mjs';
import { createSceneAuthoringWorkflow } from '../../engine/scene-authoring-workflow.mjs';
import { SCENE_PREVIEW_API_PATH } from '../../engine/scene-preview-contract.mjs';
import { WORLD_API_PATH } from '../../engine/world-query.mjs';
import { sceneStructureActors } from '../../engine/scene-structure.mjs';
import { buildSceneOutline, validateSceneGroups } from '../../engine/scene-groups.mjs';
import { sceneActorIdentity } from '../../engine/scene-identity.mjs';
import '../adapters/node-studio-core.mjs';
import { getStudioCoreMetadata } from '../../engine/studio-core.mjs';
import { supportsStudioCoreCompositionPatch, supportsStudioCoreCompositionPositions, supportsStudioCoreCompositionFragment, supportsStudioCoreCompositionFragmentEdit, supportsStudioCoreCompositionPlacement, supportsStudioCoreCompositionStructure, supportsStudioCoreCompositionPlacements, supportsStudioCoreCompositionGroups, supportsStudioCoreCompositionDefinitions } from '../../engine/studio-core.mjs';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { Element } from './editor-harness.mjs';
import { t, getLanguage, translateMessage, uiMessage, asUiMessage } from '../../web/i18n/index.js';
import { diagnosticMessage, translateDiagnostic } from '../../web/i18n/diagnostics.js';
import { bindTextControl, isComposingInput, replaceTextDraft } from '../../web/modules/app-keyboard.js';
import { resetHistoryTool } from '../../web/modules/app-editor-history.js';
import { insertNativeText } from '../../web/modules/app-native-text.js';
import { selectPackageEntries, PACKAGE_LIMITS } from '../../engine/resource-package.mjs';
import { getProjectionTemplates, lockProjectionTemplate, deriveProjectionTemplate, renderProjectionRuntime } from '../../engine/object-projection-template.mjs';
import { projectionDraftChanges, reconcileProjectionDraft, matchesProjectionPreview } from '../../engine/projection-draft.mjs';
import { inspectProjectionImpact } from '../../web/modules/projection-impact.js';
import { projectionReviewView, renderProjectionImpact, focusProjectionOccurrence } from '../../web/modules/projection-review.js';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { canExecuteBackend } from '../../engine/backend-capabilities.mjs';
import { validateExecutionToolStatus } from '../../engine/execution-tool-status.mjs';
import { validateRuntimeCase, validateRuntimeCasePlan, evaluateRuntimeCase } from '../../engine/runtime-verification-case.mjs';
import { validateRuntimeCaseSuite, summarizeRuntimeCaseSuite } from '../../engine/runtime-case-suite-contract.mjs';
import { validateRuntimeCaseReport } from '../../engine/runtime-case-report.mjs';
import { getCreatePathError } from '../../engine/document-contract.mjs';

// Transport only data descriptors across the fixture's VM boundary. Browser
// imports share one realm; the adversarial pure-module tests remain strict.
function parameterData(value, depth = 0) {
  if (value === null || typeof value !== 'object') {
    if (['string', 'number', 'boolean', 'undefined'].includes(typeof value) || value === null) return value;
    throw new TypeError('Expected parameter fixture data');
  }
  if (depth > 16) throw new TypeError('Parameter fixture data is too deep');
  const descriptors = Object.getOwnPropertyDescriptors(value), result = Array.isArray(value) ? [] : {};
  for (const key of Reflect.ownKeys(descriptors)) {
    if (Array.isArray(value) && key === 'length') { result.length = descriptors[key].value; continue; }
    const descriptor = descriptors[key];
    if (typeof key !== 'string' || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) throw new TypeError('Expected a data descriptor');
    Object.defineProperty(result, key, { value: parameterData(descriptor.value, depth + 1), enumerable: true, writable: true, configurable: true });
  }
  return result;
}
function parameterCreationFixture(options) {
  const sources = new WeakMap();
  return setupSceneBehaviorCreateParameters({ ...options, getContext() {
    const context = options.getContext(), source = context.source;
    if (!source || typeof source !== 'object') return context;
    if (!sources.has(source)) sources.set(source, parameterData(source));
    return { ...context, source: sources.get(source) };
  } });
}

// Event-capable DOM fixture for the real dialog controllers. It reads their
// actual markup; layout and rendering remain covered by the native smoke test.
class DialogElement extends Element {
  get nextElementSibling() {
    const siblings = this.parentElement?.children;
    return siblings?.[siblings.indexOf(this) + 1] ?? null;
  }
  get lastElementChild() { return this.children.at(-1) || null; }
  constructor(tag, document) {
    super(tag);
    this.ownerDocument = document;
    this.listeners = new Map();
    this.open = false;
  }
  set innerHTML(html) {
    this.replaceChildren();
    const stack = [this];
    const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
    for (const token of html.matchAll(/<!--[\s\S]*?-->|<![^>]*>|<\/?([\w-]+)\b([^>]*)>|([^<]+)/g)) {
      if (!token[1]) { if (token[3]) stack.at(-1).text = (stack.at(-1).text || '') + token[3]; continue; }
      const tag = token[1].toLowerCase();
      if (token[0].startsWith('</')) { if (stack.at(-1).tagName === tag.toUpperCase()) stack.pop(); continue; }
      const node = new DialogElement(tag, this.ownerDocument);
      for (const attr of token[2].matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s/>]+)))?/g)) {
        node.setAttribute(attr[1], attr[2] ?? attr[3] ?? attr[4] ?? '');
      }
      stack.at(-1).appendChild(node);
      if (!voidTags.has(tag) && !token[0].endsWith('/>')) stack.push(node);
    }
  }
  get innerHTML() { return ''; }
  setAttribute(name, value) {
    if (name === 'class') this.className = value;
    else if (name.startsWith('data-')) this.dataset[name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
    else this[name] = ['disabled', 'checked', 'hidden', 'required', 'multiple'].includes(name) ? true : value;
  }
  getAttribute(name) {
    if (name === 'open') return this.open ? '' : null;
    if (name === 'class') return this.className;
    if (name.startsWith('data-')) return this.dataset[name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] ?? null;
    return super.getAttribute(name);
  }
  appendChild(child) {
    if (child.tagName === 'FRAGMENT') { child.children.forEach((node) => this.appendChild(node)); return child; }
    child.parentElement = this; this.children.push(child);
    if (this.tagName === 'SELECT' && this.children.length === 1) this.value = child.value;
    return child;
  }
  append(...children) { children.forEach((child) => this.appendChild(child)); }
  cloneNode(deep) {
    if (deep || this.tagName !== 'INPUT') throw new Error('Fixture only implements shallow text input clones');
    const clone = new DialogElement('input', this.ownerDocument);
    for (const key of ['id', 'type', 'maxlength', 'placeholder', 'pattern', 'required', 'readOnly', 'value']) {
      if (key in this) clone[key] = this[key];
    }
    return clone;
  }
  replaceWith(next) {
    const parent = this.parentElement;
    parent.children[parent.children.indexOf(this)] = next;
    next.parentElement = parent;
    this.parentElement = null;
  }
  replaceChildren(...children) { this.children = []; this.text = ''; this.append(...children); }
  remove() { this.parentElement.children = this.parentElement.children.filter((child) => child !== this); }
  contains(node) { return node === this || this.children.some((child) => child.contains(node)); }
  matches(selector) { return compileSelector(selector)(this); }
  querySelector(selector) { return firstDescendant(this, compileSelector(selector)); }
  querySelectorAll(selector) { return allDescendants(this, compileSelector(selector)); }
  addEventListener(type, listener) { if (!this.listeners.has(type)) this.listeners.set(type, []); this.listeners.get(type).push(listener); }
  removeEventListener(type, listener) { this.listeners.set(type, (this.listeners.get(type) || []).filter((item) => item !== listener)); }
  dispatch(type, properties = {}) {
    const event = { type, target: this, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }, ...properties };
    let node = this;
    do {
      for (const listener of node.listeners.get(type) || []) listener(event);
      node = event.bubbles && !event.stopped ? node.parentElement : null;
    } while (node);
    return event;
  }
  click() {
    for (let node = this; node; node = node.parentElement) if (node.disabled) return;
    this.dispatch('click', { bubbles: true });
  }
  focus() { this.ownerDocument.activeElement = this; }
  select() { this.focus(); this.selectionStart = 0; this.selectionEnd = this.value.length; }
  setSelectionRange(start, end, direction = 'none') {
    this.selectionStart = start; this.selectionEnd = end; this.selectionDirection = direction;
  }
  setRangeText(text, start, end, selectionMode) {
    if (selectionMode !== 'end') throw new Error('This fixture only models selectionMode=end');
    this.value = this.value.slice(0, start) + text + this.value.slice(end);
    this.selectionStart = this.selectionEnd = start + text.length;
  }
  showModal() { this.open = true; }
  close() { if (!this.open) return; this.open = false; setImmediate(() => this.dispatch('close')); }
  requestSubmit() { this.dispatch('submit', { bubbles: true }); }
  scrollIntoView() {}
  pause() {}
}

export const flushDialogs = () => new Promise(setImmediate);

// Check and Save dispatch only after hashing the draft. Wait for real digests
// and their continuations, leaving intentionally deferred host replies pending.
export function dialogDigests(cryptoSubtle) {
  const pending = new Set();
  const subtle = {
    digest(...args) {
      const task = cryptoSubtle.digest(...args);
      pending.add(task);
      const done = () => pending.delete(task);
      task.then(done, done);
      return task;
    },
  };
  async function settle() {
    do {
      await Promise.all(pending);
      await flushDialogs();
    } while (pending.size);
  }
  return { subtle, settle };
}

export async function dialogHarness(module, overrides = {}) {
  const document = {};
  if (module === 'app-media-editor' || module === 'app-services') document.execCommand = (command, _ui, text) => {
    const input = document.activeElement;
    if (command !== 'insertText' || !input || input.readOnly || input.disabled || document.getElementById('docMediaDialog')?.open) return false;
    input.setRangeText(text, input.selectionStart, input.selectionEnd, 'end');
    input.dispatch('input', { bubbles: true });
    return true;
  };
  document.documentElement = new DialogElement('html', document);
  document.body = new DialogElement('body', document);
  document.createElement = (tag) => new DialogElement(tag, document);
  document.createElementNS = (namespace, tag) => { const element = new DialogElement(tag, document); element.namespaceURI = namespace; return element; };
  document.createDocumentFragment = () => document.createElement('fragment');
  document.getElementById = (id) => document.body.querySelector(`#${id}`);
  document.querySelector = (selector) => document.body.querySelector(selector);
  document.querySelectorAll = (selector) => document.body.querySelectorAll(selector);
  const html = await fs.readFile(new URL('../../web/index.html', import.meta.url), 'utf8');
  document.body.innerHTML = html.match(/<body\b[^>]*>([\s\S]*?)<script/)[1];
  const window = new DialogElement('window', document);
  window.confirm = () => true; window.alert = () => {};
  const timers = new Map();
  let timerId = 0;
  const runtime = vm.createContext({
    document, window, URL, URLSearchParams, Blob, TextEncoder,
    projectionDraftChanges, reconcileProjectionDraft, matchesProjectionPreview, inspectProjectionImpact, projectionReviewView, renderProjectionImpact,
    filterDiagnosticRows, diagnosticSourceCounts, diagnosticSourceNavigation, diagnosticFileSteps, navigableDiagnosticIndices, diagnosticStep, diagnosticShortcut,
    diagnosticContinuation, diagnosticSourceSummary, savedTargetIdentity,
    captureObjectActions: (value, expected) => captureObjectActions(parameterData(value), parameterData(expected)),
    captureProjectCapabilities: (value, expected) => captureProjectCapabilities(parameterData(value), parameterData(expected)),
    captureProjectJobOutputRequest: value => captureProjectJobOutputRequest(parameterData(value)),
    validateProjectJobOutput: (value, input) => validateProjectJobOutput(parameterData(value), parameterData(input)), SCENE_PREVIEW_API_PATH, WORLD_API_PATH, PROJECT_PHYSICS2D_INPUT_REPLAY_ACTIONS,
    createScenePreviewImageResources, modelProvenance,
    retainScenePreviewImages: input => retainScenePreviewImages(input, { createCanvas: () => document.createElement('canvas') }),
    setProjectPhysics2DInputReplayRange: (value, ...args) => setProjectPhysics2DInputReplayRange(JSON.parse(JSON.stringify(value)), ...args),
    validateProjectPauseObservation: value => validateProjectPauseObservation(JSON.parse(JSON.stringify(value))),
    validateProjectPhysics2DObservation: value => validateProjectPhysics2DObservation(JSON.parse(JSON.stringify(value))), projectRuntimeUuid, freezeProjectRuntimeData,
    validateProjectPhysics2DReplayCase: value => validateProjectPhysics2DReplayCase(JSON.parse(JSON.stringify(value))),
    validateProjectPhysics2DInputReplay: value => validateProjectPhysics2DInputReplay(JSON.parse(JSON.stringify(value))),
    captureSceneAnimationSpriteLayout: value => captureSceneAnimationSpriteLayout(JSON.parse(JSON.stringify(value))), scenePreviewImageDimensions,
    PLAYER_KIND, PLAYER_TARGET, PLAYER_KIT, PLAYER_PROFILE, playerFileName, playerSource,
    validatePlayerReceipt: (value, source) => validatePlayerReceipt(JSON.parse(JSON.stringify(value)), source),
    isBackendProjectVerificationConflict,
    backendProjectSourceIdentity: value => backendProjectSourceIdentity(JSON.parse(JSON.stringify(value))),
    // Browser modules share a realm. This VM fixture transports catalog/source
    // JSON DTOs into the host-imported workflow realm at injected port returns.
    createSceneAuthoringWorkflow: options => createSceneAuthoringWorkflow({ ...options,
      getSource: async (...args) => JSON.parse(JSON.stringify(await options.getSource(...args))),
      ...(options.loadCatalog ? { loadCatalog: async (...args) => JSON.parse(JSON.stringify(await options.loadCatalog(...args))) } : {}),
    }), AbortController, DOMException, console, selectPackageEntries, PACKAGE_LIMITS, getStudioCoreMetadata, supportsStudioCoreSceneAnimationInstances, supportsStudioCoreCompositionPatch, supportsStudioCoreCompositionPositions, supportsStudioCoreCompositionFragment, supportsStudioCoreCompositionFragmentEdit, supportsStudioCoreCompositionPlacement, supportsStudioCoreCompositionStructure, supportsStudioCoreCompositionPlacements, supportsStudioCoreCompositionGroups, supportsStudioCoreCompositionDefinitions,
    initialDocumentType, documentTypeChoices,
    getProjectionTemplates, lockProjectionTemplate, deriveProjectionTemplate, renderProjectionRuntime, getCreatePathError, canonicalJson, canExecuteBackend, validateExecutionToolStatus, sceneActorIdentity, sceneStructureActors, buildSceneOutline, validateSceneGroups,
    validateRuntimeCase: value => validateRuntimeCase(JSON.parse(JSON.stringify(value))),
    validateRuntimeCasePlan: (plan, value) => validateRuntimeCasePlan(JSON.parse(JSON.stringify(plan)), JSON.parse(JSON.stringify(value))),
    evaluateRuntimeCase: (plan, value, samples, options = {}) => evaluateRuntimeCase(JSON.parse(JSON.stringify(plan)), JSON.parse(JSON.stringify(value)), JSON.parse(JSON.stringify(samples)), JSON.parse(JSON.stringify(options))),
    validateRuntimeCaseSuite: value => validateRuntimeCaseSuite(JSON.parse(JSON.stringify(value))),
    summarizeRuntimeCaseSuite: value => summarizeRuntimeCaseSuite(JSON.parse(JSON.stringify(value))),
    validateRuntimeCaseReport, filterProjectProblems,
    location: { href: 'http://127.0.0.1/web/' },
    t, getLanguage, translateMessage, uiMessage, asUiMessage, diagnosticMessage, translateDiagnostic, bindTextControl, isComposingInput, replaceTextDraft, resetHistoryTool, insertNativeText, translatePage() {}, onLanguageChange() {},
    setTimeout: (callback) => { timers.set(++timerId, callback); return timerId; },
    clearTimeout: (id) => timers.delete(id),
    proposeSceneBehaviorBindingCopy: value => proposeSceneBehaviorBindingCopy(JSON.parse(JSON.stringify(value))),
    setupSceneBehaviorMenuTargets,
    setupSceneBehaviorStateValues: options => {
      const scripts = new WeakMap();
      return setupSceneBehaviorStateValues({ ...options, getContext() {
        const context = options.getContext(), script = context.script;
        if (script && !scripts.has(script)) scripts.set(script, parameterData(script));
        return { ...context, script: script ? scripts.get(script) : script };
      } });
    },
    setupSceneBehaviorCreateMenu: options => {
      const sources = new WeakMap();
      return setupSceneBehaviorCreateMenu({ ...options,
        getContext: () => { const context = options.getContext(), source = context.source;
          if (source && !sources.has(source)) sources.set(source, parameterData(source));
          return { ...context, source: source ? sources.get(source) : source, origin: context.origin ? parameterData(context.origin) : context.origin }; },
        ...(typeof options.getReferences === 'function' ? { getReferences: async payload => parameterData(await options.getReferences(payload)) } : {}),
      });
    },
    setupSceneBehaviorCreateParameters: parameterCreationFixture,
    setupSceneBehaviorCreateReferences: options => setupSceneBehaviorCreateReferences({ ...options,
      getContext: () => { const context = options.getContext(); return { ...context, origin: context.origin ? parameterData(context.origin) : context.origin }; },
      ...(typeof options.getReferences === 'function' ? { getReferences: async payload => parameterData(await options.getReferences(payload)) } : {}),
    }),
    setupSceneBehaviorCreateAudio: options => setupSceneBehaviorCreateAudio({ ...options,
      getContext: () => { const context = options.getContext(); return { ...context, origin: context.origin ? parameterData(context.origin) : context.origin }; },
      ...(typeof options.getAudioTracks === 'function' ? { getAudioTracks: async payload => parameterData(await options.getAudioTracks(payload)) } : {}),
    }),
    setupSceneBehaviorCreateAnimation: options => setupSceneBehaviorCreateAnimation({ ...options,
      getContext: () => { const context = options.getContext(); return { ...context, origin: context.origin ? parameterData(context.origin) : context.origin }; },
      ...(typeof options.getAnimationClips === 'function' ? { getAnimationClips: async payload => parameterData(await options.getAnimationClips(payload)) } : {}),
    }),
    captureScriptParameterContract: value => captureScriptParameterContract(parameterData(value)),
    reviewSceneBehaviorCreateParameters: value => reviewSceneBehaviorCreateParameters(parameterData(value)),
    proposeSceneBehaviorCreateParameters: value => proposeSceneBehaviorCreateParameters(parameterData(value)),
    applySceneBehaviorCreateParameterSources: value => applySceneBehaviorCreateParameterSources(parameterData(value)),
    setupSceneBehaviorReferences: () => ({ refresh() {}, reset() {}, dispose() {} }),
    setupSceneLayout: () => ({ setAvailable() {}, open() {} }),
    setupSceneCompositionOverrides: () => ({ open() {}, refresh() {}, destroy() {} }),
    setupSceneCompositionLayout: () => ({ open() {}, refresh() {}, destroy() {} }),
    setupSceneCompositionBatchLayout: () => ({ open() {}, refresh() {}, destroy() {} }),
    setupSceneCompositionFragments: () => ({ open() {}, refresh() {}, destroy() {} }),
    setupSceneCompositionPlacement: () => ({ open() {}, refresh() {}, destroy() {} }),
    setupSceneCompositionStructure: () => ({ open() {}, refresh() {}, destroy() {} }),
    setupSceneCompositionPlacements: () => ({ open() {}, refresh() {}, destroy() {} }),
    setupSceneCompositionGroups: () => ({ open() {}, refresh() {}, destroy() {} }),
    setupSceneCompositionDefinitions: () => ({ open() {}, refresh() {}, destroy() {} }),
    setupBackendProjectDelivery: () => ({ open() {}, close: () => true, refresh() {}, dispose() {}, isBusy: () => false }),
    setupBackendProject: () => ({ open() {}, render() {}, closed() {}, dispose() {} }),
    setupScenePreview: () => ({ setAvailable() {}, setScene() {}, setVisible() {}, invalidate() {}, destroy() {} }),
    setupSceneMaterialize: () => ({ setAvailable() {}, open() {}, refresh() {}, dispose() {} }),
    setupAnimationStateCondition, setupAnimationStateConditionGroup, supportsStudioCoreAnimationStateConditions, supportsStudioCoreAnimationStateBranches, supportsStudioCoreAnimationStateSelectors, supportsStudioCoreAnimationStateCombinations,
    createAnimationStateGraph: value => createAnimationStateGraph(JSON.parse(JSON.stringify(value))), layoutAnimationStateGraph,
    setupAnimationStateGraph: options => setupAnimationStateGraph({ ...options, getTable: () => JSON.parse(JSON.stringify(options.getTable())) }),
    setupAnimationStateTrialCaseEditor,
    ANIMATION_STATE_TRIAL_CASE_LIMITS, createAnimationStateTrialCase, parseAnimationStateTrialCase, serializeAnimationStateTrialCase,
    replayAnimationStateTrialCase: (table, trialCase) => replayAnimationStateTrialCase(JSON.parse(JSON.stringify(table)), trialCase),
    setupAnimationStateTrialCase: options => setupAnimationStateTrialCase({ ...options, getTable: () => JSON.parse(JSON.stringify(options.getTable())) }),
    animationStateEventPreviewKeys, ANIMATION_STATE_TRIAL_LIMITS,
    createAnimationStateTrialSequence: (table, state) => createAnimationStateTrialSequence(JSON.parse(JSON.stringify(table)), state),
    previewAnimationStateTrialStep: (sequence, input) => previewAnimationStateTrialStep(sequence, JSON.parse(JSON.stringify(input))),
    appendAnimationStateTrialStep, truncateAnimationStateTrialSequence,
    setupAnimationStateEventPreview: options => setupAnimationStateEventPreview({ ...options, getTable: () => JSON.parse(JSON.stringify(options.getTable())) }),
    ...overrides,
    // Browser form DTOs stay in one realm. This fixture runs the real form in
    // a VM and its injected edit port in Node; transport only that form-built
    // JSON candidate, while direct pure-module adversarial tests stay strict.
    ...(typeof overrides.editSceneCamera2DSource === 'function' ? {
      editSceneCamera2DSource: (content, camera) => overrides.editSceneCamera2DSource(content, JSON.parse(JSON.stringify(camera))),
    } : {}),
  });
  if (module === 'app-assembly-input-map-return') {
    const { createAssemblyInputMapReturn } = await import('../../engine/assembly-input-map-return.mjs');
    runtime.createAssemblyInputMapReturn = createAssemblyInputMapReturn;
  }
  if (module === 'app-input-map') {
    const { reviewInputMap } = await import('../../engine/editor-input-map.mjs');
    const { replaceInputKey, otherInputActions } = await import('../../engine/input-map-source.mjs');
    const { suggestInputAction } = await import('../../engine/input-map-action.mjs');
    const { changedInputKeys, planBindingChange } = await import('../../engine/input-map-bindings.mjs');
    const { CHECKPOINT_INPUT_ACTIONS, checkpointInputMapping, checkpointConflictBinding } = await import('../../engine/checkpoint-input.mjs');
    Object.assign(runtime, { replaceInputKey, otherInputActions, suggestInputAction, changedInputKeys, planBindingChange,
      CHECKPOINT_INPUT_ACTIONS, checkpointInputMapping, checkpointConflictBinding });
    runtime.reviewInputMap = (owner, fields) => reviewInputMap(owner, JSON.parse(JSON.stringify(fields)));
  }
  if (module === 'app-leselang-control') Object.assign(runtime, await import('../../web/modules/leselang-compile-feedback.js'));
  if (module === 'app-project-build' || module === 'app-leselang-control') {
    runtime.profileIssueKey = (await import('../../web/modules/progress-profile-feedback.js')).profileIssueKey;
  }
  if (module === 'app-project-assembly' || module === 'app-leselang-control') {
    runtime.renderInputImpact = (await import('../../web/modules/input-impact-view.js')).renderInputImpact;
  }
  if (module === 'app-project-assembly') {
    const { createProjectAssemblyReturn } = await import('../../engine/project-assembly-return.mjs');
    runtime.createProjectAssemblyReturn = createProjectAssemblyReturn;
  }
  if (module === 'app-build-repair') {
    const { createBuildRepairSession } = await import('../../engine/build-repair-session.mjs');
    runtime.createBuildRepairSession = createBuildRepairSession;
  }
  if (module === 'app-project-build') {
    const { createBuildAssemblyReturn } = await import('../../engine/project-build-assembly-return.mjs');
    runtime.createBuildAssemblyReturn = createBuildAssemblyReturn;
    const { createBuildReviewSession } = await import('../../engine/build-review-session.mjs');
    runtime.createBuildReviewSession = createBuildReviewSession;
    Object.assign(runtime, await import('../../engine/build-report-navigation.mjs'));
    Object.assign(runtime, await import('../../engine/build-scene-review.mjs'), await import('../../engine/build-scene-changes.mjs'));
  }
  if (module === 'app-project-assembly') runtime.assemblyEditor = await import('../../engine/project-assembly-editor.mjs');
  if (module === 'app-project-build') runtime.buildObservations = await import('../../engine/project-build-observations.mjs');
  if (module === 'app-scene-preview') runtime.scenePreviewModel = await import('../../engine/scene-preview-model.mjs');
  if (['app-scene-preview', 'app-scene-layout', 'app-scene-outline'].includes(module)) {
    const outlineSource = (await fs.readFile(new URL('../../web/modules/app-scene-outline.js', import.meta.url), 'utf8'))
      .replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replaceAll('export ', '');
    if (module !== 'app-scene-outline') vm.runInContext(outlineSource, runtime);
  }
  if (module === 'app-project-settings') {
    runtime.setupTemplateRules = (await import('../../web/modules/project-template-rules.js')).setupTemplateRules;
    const capabilities = (await fs.readFile(new URL('../../web/modules/app-project-capabilities.js', import.meta.url), 'utf8'))
      .replace(/^import[^\n]+\n/gm, '').replaceAll('export ', '');
    vm.runInContext(`(() => { ${capabilities}\nglobalThis.setupProjectCapabilities = setupProjectCapabilities; })()`, runtime);
  }
  if (module === 'app-object-projection' || module === 'app-world-browser') {
    const { SCENE_EDIT_FIELDS, sceneEditValue } = await import('../../engine/scene-identity.mjs');
    Object.assign(runtime, { SCENE_EDIT_FIELDS, sceneEditValue, focusProjectionOccurrence });
    await loadDialogModule(runtime, new URL('../../web/modules/app-scene-field-editor.js', import.meta.url), ['setupSceneFieldEditor']);
    await loadDialogModule(runtime, new URL('../../web/modules/projection-return.js', import.meta.url), ['setupProjectionReturn']);
  }
  if (module === 'app-world-browser') {
    runtime.visitPropertyEdit = (await import('../../engine/world-property-session.mjs')).visitPropertyEdit;
    runtime.MAX_PROPERTY_VALUE_LENGTH = (await import('../../engine/world-command-contract.mjs')).MAX_PROPERTY_VALUE_LENGTH;
    runtime.DRAFT_LIMITS = (await import('../../engine/leselang-property-draft.mjs')).DRAFT_LIMITS;
    const { leselangTextIssue, leselangErrorCode } = await import('../../engine/leselang-values.mjs');
    Object.assign(runtime, { leselangTextIssue, leselangErrorCode });
    await loadDialogModule(runtime, new URL('../../web/modules/leselang-suggestion-feedback.js', import.meta.url), ['validInput', 'suggestionFeedback']);
    await loadDialogModule(runtime, new URL('../../web/modules/world-property-comparison.js', import.meta.url), ['showPropertyChange', 'propertyValueCell', 'propertyWhitespace', 'setupComparisonPane', 'revealChange']);
    await loadDialogModule(runtime, new URL('../../web/modules/world-property-suggestion.js', import.meta.url), ['setupPropertySuggestion']);
    await loadDialogModule(runtime, new URL('../../web/modules/world-property-editor.js', import.meta.url), ['mountPropertyEditor']);
    const authoring = (await fs.readFile(new URL('../../web/modules/app-world-scene-authoring.js', import.meta.url), 'utf8'))
      .replace(/^import[^\n]+\n/gm, '').replaceAll('export ', '');
    vm.runInContext(authoring, runtime);
    const actions = (await fs.readFile(new URL('../../web/modules/app-object-actions.js', import.meta.url), 'utf8'))
      .replace(/^import[^\n]+\n/gm, '').replaceAll('export ', '');
    vm.runInContext(actions, runtime);
    const projectionCreator = (await fs.readFile(new URL('../../web/modules/app-object-projection.js', import.meta.url), 'utf8'))
      .replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replaceAll('export ', '');
    vm.runInContext(projectionCreator, runtime);
  }
  if (['app-project-build', 'app-project-physics-observation', 'app-project-physics-diagram'].includes(module)) {
    const diagramModel = (await fs.readFile(new URL('../../engine/project-physics2d-sample-diagram.mjs', import.meta.url), 'utf8'))
      .replace(/^import[^\n]+\n/gm, '').replaceAll('export ', '');
    vm.runInContext(`(() => { ${diagramModel}\nglobalThis.createProjectPhysics2DSampleDiagram = createProjectPhysics2DSampleDiagram; })()`, runtime);
    if (module !== 'app-project-physics-diagram') {
      const renderer = (await fs.readFile(new URL('../../web/modules/app-project-physics-diagram.js', import.meta.url), 'utf8'))
        .replace(/^import[^\n]+\n/gm, '').replaceAll('export ', '');
      vm.runInContext(`(() => { ${renderer}\nglobalThis.setupProjectPhysicsDiagram = setupProjectPhysicsDiagram; })()`, runtime);
    }
  }
  if (['app-project-build', 'app-physics-replay-targets'].includes(module)) {
    const inputContract = (await fs.readFile(new URL('../../engine/project-physics2d-input-replay.mjs', import.meta.url), 'utf8')).replace(/^import[^\n]+\n/gm, '').replaceAll('export ', '');
    vm.runInContext(`(() => { ${inputContract}\nglobalThis.validateProjectPhysics2DInputReplay = validateProjectPhysics2DInputReplay; })()`, runtime);
    // Exercise the real strict validator in the value's own fixture realm.
    // Browser JSON/edit values use the VM; HTTP fixture records use Node.
    // Neither requests nor responses are cloned or serialized at this boundary.
    const browserInputValidator = runtime.validateProjectPhysics2DInputReplay;
    runtime.validateProjectPhysics2DInputReplay = value => value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
      ? validateProjectPhysics2DInputReplay(value) : browserInputValidator(value);
    const inputEdit = (await fs.readFile(new URL('../../engine/project-physics2d-input-replay-edit.mjs', import.meta.url), 'utf8')).replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replaceAll('export ', '');
    vm.runInContext(`(() => { const count = 30, targetLimit = 8, validate = globalThis.validateProjectPhysics2DInputReplay; ${inputEdit}\nglobalThis.setProjectPhysics2DInputReplayRange = setProjectPhysics2DInputReplayRange; globalThis.convertProjectPhysics2DInputReplayToInstances = convertProjectPhysics2DInputReplayToInstances; })()`, runtime);
    if (module === 'app-project-build') {
      const targets = (await fs.readFile(new URL('../../web/modules/app-physics-replay-targets.js', import.meta.url), 'utf8')).replace(/^import[^\n]+\n/gm, '').replaceAll('export ', '');
      vm.runInContext(`(() => { ${targets}\nglobalThis.setupPhysicsReplayTargets = setupPhysicsReplayTargets; })()`, runtime);
    }
  }
  if (module === 'app-project-build') {
    Object.assign(runtime, { TextDecoder, crypto: globalThis.crypto }, await import('../../engine/project-progress-preview.mjs'),
      await import('../../engine/progress-profile-plan.mjs'),
      await import('../../engine/game-progress-transfer.mjs'), await import('../../engine/project-progress-transfer.mjs'),
      await import('../../engine/project-progress-task.mjs'), await import('../../engine/project-progress-recovery.mjs'));
    const recoveryView = (await fs.readFile(new URL('../../web/modules/app-project-progress-recovery.js', import.meta.url), 'utf8'))
      .replace(/^import[^\n]+\n/gm, '').replaceAll('export ', '');
    vm.runInContext(`(() => { ${recoveryView}\nglobalThis.setupProjectProgressRecovery = setupProjectProgressRecovery; })()`, runtime);
    const desktopProgressView = await fs.readFile(new URL('../../web/modules/desktop-progress-export.js', import.meta.url), 'utf8');
    vm.runInContext(desktopProgressView.replace('export function saveDesktopProgress', 'function saveDesktopProgress'), runtime);
    const transferView = (await fs.readFile(new URL('../../web/modules/app-project-progress-transfer.js', import.meta.url), 'utf8'))
      .replace(/^import[^\n]+\n/gm, '').replaceAll('export ', '');
    vm.runInContext(`(() => { ${transferView}\nglobalThis.setupProjectProgressTransfer = setupProjectProgressTransfer; })()`, runtime);
    const profileView = (await fs.readFile(new URL('../../web/modules/app-progress-profile.js', import.meta.url), 'utf8'))
      .replace(/^import[^\n]+\n/gm, '').replaceAll('export ', '');
    vm.runInContext(`(() => { ${profileView}\nglobalThis.setupProgressProfileSource = setupProgressProfileSource; })()`, runtime);
    Object.assign(runtime, await import('../../web/modules/project-build-labels.js'),
      await import('../../engine/project-replay-scope.mjs'));
    runtime.scoreProjectPhysics2DChecks = (await import('../../engine/project-physics2d-replay-case.mjs')).scoreProjectPhysics2DChecks;
    await loadDialogModule(runtime, new URL('../../engine/project-physics2d-replay-review.mjs', import.meta.url),
      ['reviewPhysicsReplayCase', 'samplePhysicsReplayCase']);
    await loadDialogModule(runtime, new URL('../../web/modules/app-project-progress.js', import.meta.url),
      ['setupProjectProgressPreview', 'progressMarkup']);
    await loadDialogModule(runtime, new URL('../../web/modules/app-project-playtest.js', import.meta.url),
      ['renderProjectPlaytest', 'playtestMarkup']);
    await loadDialogModule(runtime, new URL('../../web/modules/app-project-scene-changes.js', import.meta.url),
      ['setupProjectSceneChanges']);
    await loadDialogModule(runtime, new URL('../../web/modules/app-project-control.js', import.meta.url),
      ['setupProjectControl', 'controlEditorMarkup']);
    await loadDialogModule(runtime, new URL('../../web/modules/app-project-physics-replay.js', import.meta.url),
      ['setupProjectPhysicsReplay', 'physicsReplayMarkup']);
    await loadDialogModule(runtime, new URL('../../web/modules/app-project-runtime-case.js', import.meta.url),
      ['setupProjectRuntimeCase', 'runtimeCaseMarkup', 'runtimeCaseResultMarkup']);
    await loadDialogModule(runtime, new URL('../../web/modules/app-project-run-inputs.js', import.meta.url),
      ['setupProjectRunInputs', 'runInputMarkup']);
    const outputController = (await fs.readFile(new URL('../../web/modules/app-project-job-output.js', import.meta.url), 'utf8'))
      .replace(/^import[^\n]+\n/gm, '').replaceAll('export ', '').replace('t = translate', 't = globalThis.t');
    vm.runInContext(`(() => { ${outputController}\nglobalThis.setupProjectJobOutput = setupProjectJobOutput; })()`, runtime);
  }
  if (module === 'app-project-build') {
    // Production modules share one browser realm. Run the actual strict helper
    // in this VM as well: no clone/serializer may pre-read selection getters.
    const selection = (await fs.readFile(new URL('../../engine/project-physics2d-observation-selection.mjs', import.meta.url), 'utf8'))
      .replace(/^import[^\n]+\n/gm, '').replaceAll('export ', '');
    vm.runInContext(`(() => { ${selection}\nglobalThis.resolveProjectPhysics2DObservationSelection = resolveProjectPhysics2DObservationSelection; })()`, runtime);
    const problems = (await fs.readFile(new URL('../../web/modules/app-project-problems.js', import.meta.url), 'utf8'))
      .replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replaceAll('export ', '');
    vm.runInContext(problems, runtime);
    const authoring = (await fs.readFile(new URL('../../web/modules/app-scene-authoring.js', import.meta.url), 'utf8'))
      .replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replaceAll('export ', '');
    vm.runInContext(authoring, runtime);
    const caseReport = (await fs.readFile(new URL('../../web/modules/app-runtime-case-report.js', import.meta.url), 'utf8'))
      .replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replaceAll('export ', '');
    vm.runInContext(caseReport, runtime);
    const caseDocuments = (await fs.readFile(new URL('../../web/modules/app-runtime-case-documents.js', import.meta.url), 'utf8'))
      .replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replaceAll('export ', '');
    vm.runInContext(caseDocuments, runtime);
    const physicsDocuments = (await fs.readFile(new URL('../../web/modules/app-physics-replay-documents.js', import.meta.url), 'utf8'))
      .replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replaceAll('export ', '');
    vm.runInContext(physicsDocuments, runtime);
    const physicsCaseDocuments = (await fs.readFile(new URL('../../web/modules/app-physics-case-documents.js', import.meta.url), 'utf8'))
      .replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replaceAll('export ', '');
    vm.runInContext(physicsCaseDocuments, runtime);
    const caseSuites = (await fs.readFile(new URL('../../web/modules/app-runtime-case-suites.js', import.meta.url), 'utf8'))
      .replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replaceAll('export ', '');
    vm.runInContext(caseSuites, runtime);
    const sceneCreate = (await fs.readFile(new URL('../../web/modules/app-scene-create.js', import.meta.url), 'utf8'))
      .replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replaceAll('export ', '');
    vm.runInContext(sceneCreate, runtime);
    const tools = (await fs.readFile(new URL('../../web/modules/app-scene-author-tools.js', import.meta.url), 'utf8'))
      .replace(/^import[^\n]+\n/gm, '').replaceAll('export ', '');
    vm.runInContext(tools, runtime);
  }
  if (module === 'app-export') {
    const packages = (await fs.readFile(new URL('../../web/modules/app-resource-packages.js', import.meta.url), 'utf8'))
      .replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replaceAll('export ', '');
    vm.runInContext(packages, runtime);
  }
  if (module === 'app-services') Object.assign(runtime, { extractPayloadErrorMessage, requestAttempt });
  if (module === 'app-doc-service') {
    await loadDocTransport(runtime);
  } else {
    const source = (await fs.readFile(new URL(`../../web/modules/${module}.js`, import.meta.url), 'utf8'))
      .replace(/^import[\s\S]*?from ['"][^'"]+['"];\n/gm, '').replaceAll('export ', '');
    vm.runInContext(source, runtime);
  }
  return { runtime, document, element: document.getElementById, timers };
}
