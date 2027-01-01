import { createSceneScriptReturnHost } from '../../web/modules/app-scene-script-return-host.js';
import { createEditorScene } from '../../web/modules/app-editor-scene.js';
import { createSceneDraftCreators } from '../../engine/editor-scene-creation.mjs';
import { createEditorSceneScript } from '../../engine/editor-scene-script.mjs';
import { createProjectionReturn } from '../../engine/editor-projection-return.mjs';
import { getStudioCoreSceneFieldEditMetadata } from '../../engine/studio-core.mjs';
import { createEditorNavigationView } from '../../web/modules/app-editor-navigation.js';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { injectedModuleBody } from './helpers/injected-module.mjs';
import { webcrypto } from 'node:crypto';
import { createSourceNavigator } from '../../engine/editor-navigation.mjs';
import { createEditorNavigationSession } from '../../engine/editor-navigation-session.mjs';
import { API_PATHS, API_ERRORS, API_RESPONSE, getCreatePathError, normalizeDocumentVersion } from '../lib/doc-api-contract.mjs';
import { getDocTemplate } from '../../web/modules/app-type-templates.js';
import { t, localize, getLanguage, onLanguageChange, translatePage, translateMessage, asUiMessage } from '../../web/i18n/index.js';
import { createEditorControlContext } from '../../engine/editor-control-context.mjs';
import { createEditorMode } from '../../engine/editor-mode.mjs';
import { readEditorMode, reflectEditorMode } from '../../web/modules/app-editor-mode.js';
import { createEditorShortcuts } from '../../web/modules/app-editor-shortcuts.js';
import { createEditorSaveFeedback } from '../../web/modules/app-editor-save-feedback.js';
import { diagnosticMessage } from '../../web/i18n/diagnostics.js';
import { createEditorSourcePorts } from '../../engine/editor-source-ports.mjs';
import { createEditorInputMap } from '../../engine/editor-input-map.mjs';
import { createEditorSource } from '../../engine/editor-source.mjs';
import { cacheEditorSource, forgetEditorSource } from '../../engine/editor-source-cache.mjs';
import { createEditorSourceView } from '../../web/modules/app-editor-source.js';
import { createEditorReads } from '../../engine/editor-reads.mjs';
import { createEditorView } from '../../web/modules/app-editor-view.js';
import { editorViewState } from '../../engine/editor-view.mjs';
import { assistantModelOptions } from '../../engine/assistant-models.mjs';
import { createProjectLifecycle } from '../../engine/editor-lifecycle.mjs';
import { createEditorModulePorts, sceneDraftPorts } from '../../engine/editor-module-ports.mjs';
import { bindEditorEvents } from '../../web/modules/app-editor-events.js';
import { createCatalogReader, createDocumentDirectory, renderDirectoryTabs } from '../../web/modules/app-document-directory.js';
import { createRequestMessages, enrichRequestError, normalizeEditBackendState, parseStatusCode } from '../../engine/editor-request-errors.mjs';
import { createEditorDiagnosticsView } from '../../web/modules/app-editor-diagnostics.js';
import { catalogUrls, createIndexLoadView } from '../../web/modules/app-index-load.js';
import { renderEditorLabels } from '../../web/modules/app-editor-labels.js';
import { createCreationPaths } from '../../engine/editor-creation-paths.mjs';
import { createDocumentCreation } from '../../engine/editor-creation.mjs';
import { createEditorInput } from '../../engine/editor-input.mjs';
import { createInputView } from '../../web/modules/app-editor-input.js';
import { createDocumentForm } from '../../web/modules/app-document-create.js';
import { createDocumentList } from '../../web/modules/app-document-list.js';
import { createDocumentView } from '../../web/modules/app-document-view.js';
import { normalizeDocFromIndex } from '../../engine/document-presentation.mjs';
import { createEditorPreview } from '../../engine/editor-preview.mjs';
import { createEditorFeedback } from '../../web/modules/app-editor-feedback.js';
import * as editorSave from '../../engine/editor-save.mjs';
import * as editorSession from '../../engine/editor-session.mjs';
import * as editorWorkspace from '../../engine/editor-workspace.mjs';

// A small DOM surface for testing the production editor controller without a browser dependency.
export class Element {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.className = '';
    this.dataset = {};
    this.style = { setProperty: (key, value) => { this.style[key] = value; } };
    this.value = '';
    this.textContent = '';
    this.hidden = false;
    this.disabled = false;
    this.classList = {
      contains: (name) => this.className.split(' ').includes(name),
      add: (...names) => { this.className = [...new Set([...this.className.split(' '), ...names])].join(' '); },
      remove: (...names) => { this.className = this.className.split(' ').filter((name) => !names.includes(name)).join(' '); },
      toggle: (name, force) => {
        const add = force ?? !this.classList.contains(name);
        this.classList[add ? 'add' : 'remove'](name);
        return add;
      },
    };
  }
  set innerHTML(value) { this.children = []; this.markup = value; }
  get innerHTML() { return this.markup || ''; }
  get childElementCount() { return this.children.length; }
  set value(value) { this.inputValue = this.tagName === 'TEXTAREA' ? String(value).replace(/\r\n|\r/g, '\n') : value; }
  get value() { return this.inputValue; }
  set textContent(value) { this.children = []; this.text = String(value ?? ''); }
  get textContent() { return (this.text || '') + this.children.map((child) => child.textContent).join(''); }
  setAttribute(name, value) { this[name] = value; }
  getAttribute(name) { return this[name] ?? null; }
  removeAttribute(name) { delete this[name]; }
  replaceChildren(...children) { this.children = [...children]; this.text = ''; }
  appendChild(child) { this.children.push(...(child.tagName === 'FRAGMENT' ? child.children : [child])); }
  focus() { this.focused = true; }
  setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; }
  scrollIntoView() { this.scrolledIntoView = true; }
  addEventListener() {}
  contains(node) { return this === node || this.children.some(child => child.contains(node)); }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  querySelectorAll(selector) {
    return this.children.flatMap((child) => {
      const matches = selector.startsWith('.') ? child.classList.contains(selector.slice(1)) : child.tagName === selector.toUpperCase();
      return [...(matches ? [child] : []), ...child.querySelectorAll(selector)];
    });
  }
}

export function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

// Compile only on first use. The dialog harness also imports Element from
// here and needs no editor program. Instances still own their injected
// functions, document, sessions, globals and asynchronous continuations.
let compiledEditor;
async function compileEditor() {
  const view = async url => injectedModuleBody(await fs.readFile(url, 'utf8'));
  const [labels, stateSource, sceneTools, sourceTools, runtimeSource] = await Promise.all([
    view(new URL('../../web/modules/app-request-labels.js', import.meta.url)),
    view(new URL('../../web/modules/app-state.js', import.meta.url)),
    view(new URL('../../web/modules/app-scene-source-tools.js', import.meta.url)),
    view(new URL('../../web/modules/app-editor-source-tools.js', import.meta.url)),
    view(new URL('../../web/modules/app-runtime.js', import.meta.url)),
  ]);
  return new vm.Script(`
    ${labels.replace(/^export /gm, '')}
    ${stateSource.replaceAll('export ', '')}
    const state = appState;
    ${sceneTools.replace(/^export /gm, '')}
    ${sourceTools.replace(/^export /gm, '')}
    ${runtimeSource.replace('export { initApp, getStudioSystemSnapshot };', '')}
    Object.assign(globalThis, sceneDrafts, {
      state, directory, documentView, diagnostics, editorSource, inputMap, creation, inputs, paths,
      handleEditorSaveShortcut: shortcuts.save,
      handleCreatePathKeydown: shortcuts.path,
      handleWindowKeydown: shortcuts.keydown,
      getScenePreviewDraft: editorPreview.draft,
      getSceneCompositionSource: editorPreview.composition,
      sceneScriptReturnContext: sceneScript.context,
      prepareExistingBehaviorScript: sceneScript.prepare,
      restoreExistingBehaviorScript: sceneScript.restore,
      releaseExistingBehaviorScript: sceneScript.release,
      openSceneScriptReturnSource: sceneScript.open,
      createScriptDraft: sceneCreators.script,
      createCompositionDraft: sceneCreators.composition,
    });
  `, { filename: 'editor-harness-runtime.js' });
}

export async function editorHarness(overrides = {}) {
  const elements = new Map();
  const document = {
    getElementById: (id) => {
      if (!elements.has(id)) elements.set(id, new Element(id === 'docSourceEditor' ? 'textarea' : 'div'));
      return elements.get(id);
    },
    createElement: (tag) => new Element(tag),
    createDocumentFragment: () => new Element('fragment'),
  };
  const context = vm.createContext({
    createEditorInputMap, createEditorSource, cacheEditorSource, forgetEditorSource, createEditorSourceView,
    ...editorWorkspace, ...editorSession, ...editorSave, createEditorPreview, createEditorFeedback, createEditorModulePorts, bindEditorEvents, assistantModelOptions, createProjectLifecycle, createEditorView, editorViewState, createEditorSourcePorts, createEditorReads,
    URL, Set, Map, console, crypto: webcrypto, TextEncoder, createSourceNavigator, createEditorNavigationSession, createEditorNavigationView, setTimeout, clearTimeout, setInterval, clearInterval, document, AbortController,
    location: { href: 'http://127.0.0.1/web/?mode=edit', search: '?mode=edit' },
    history: { replaceState() {} },
    localStorage: { getItem: () => null, setItem() {} },
    window: { confirm: () => false },
    API_PATHS, API_ERRORS, API_RESPONSE, getCreatePathError, normalizeDocumentVersion, getDocTemplate,
    t, localize, getLanguage, onLanguageChange, translatePage, translateMessage, asUiMessage, diagnosticMessage,
    createEditorControlContext, createEditorMode, readEditorMode, reflectEditorMode, createEditorShortcuts, createEditorSaveFeedback,
    inspectSceneBehaviorDirectory: async () => { throw new Error('Saved behavior directory is not configured in this editor harness'); },
    inspectSceneBehaviorCreation: async () => { throw new Error('Behavior creation directory is not configured in this editor harness'); },
    createSceneScriptReturnHost: options => createSceneScriptReturnHost({ ...options, getContext: () => structuredClone(options.getContext()) }),
    sceneDraftPorts, createEditorSceneScript, createProjectionReturn, getStudioCoreSceneFieldEditMetadata,
    createSceneDraftCreators, sceneSourceTasks: undefined,
    createEditorScene: host => createEditorScene({ ...host, preparers: {
      layout: overrides.prepareSceneSourceLayoutApply,
      instance: overrides.prepareSceneCompositionOverrideApply,
      positions: overrides.prepareSceneCompositionBatchLayoutApply,
      fragment: overrides.prepareSceneCompositionFragmentApply,
      placement: overrides.prepareSceneCompositionPlacementApply,
      structure: overrides.prepareSceneCompositionStructureApply,
      placements: overrides.prepareSceneCompositionPlacementsApply,
      groups: overrides.prepareSceneCompositionGroupsApply,
      definitions: overrides.prepareSceneCompositionDefinitionsApply,
    } }),
    inspectSceneBehaviorReferenceDirectory: async () => { throw new Error('Behavior references are not configured in this editor harness'); },
    inspectSceneAudioDirectory: async () => { throw new Error('Scene audio directory is not configured in this editor harness'); },
    inspectScenePhysics2DTargets: async () => { throw new Error('Scene physics targets are not configured in this editor harness'); },
    inspectSceneAnimationTargets: async () => { throw new Error('Scene animation targets are not configured in this editor harness'); },
    inspectSceneAudioUsage: async () => { throw new Error('Scene audio usage inspection is not configured in this editor harness'); },
    readSceneAudioBytes: async () => { throw new Error('Audio resource reading is not configured in this editor harness'); },
    inspectScriptUsage: async () => { throw new Error('Script usage inspection is not configured in this editor harness'); },
    createScriptUsageSourceHost: () => ({ getContext() {}, getSource() {}, getUsage() {}, openSource() {} }),
    createAnimationStateScriptSourceHost: () => ({ getContext() {}, getSource() {}, applyDraft() {} }),
    createScenePhysics2DSourceHost: () => ({ getContext() {}, getSource() {}, applyDraft() {} }),
    createSceneAnimationSourceHost: () => ({ getContext() {}, getSource() {}, getTargets() {}, applyDraft() {} }),
    createSceneAudioSourceHost: () => ({ getContext() {}, getSource() {}, applyDraft() {} }),
    createSceneBehaviorSourceHost: () => ({ getContext() {}, getSource() {}, applyDraft() {} }),
    setupFilmEpisodeEditor: () => ({ refresh() {}, translate() {} }),
    setupStudioSystem: async () => ({ refreshMedia() {}, updateCapabilities() {}, updateProject() {}, snapshot: () => ({}) }),
    createEditorInput, createInputView, createCreationPaths, createDocumentCreation, createDocumentForm,
    createDocumentView, createDocumentList, createDocumentDirectory, renderDirectoryTabs, normalizeDocFromIndex,
    createRequestMessages, enrichRequestError, normalizeEditBackendState, parseStatusCode,
    createEditorDiagnosticsView, catalogUrls, createIndexLoadView, renderEditorLabels,
    readCatalog: createCatalogReader(),
    renderDocumentBanner() {}, refreshDocumentBannerLabels() {}, getDocumentCards: () => [],
    getDocumentImages: () => [], buildCommonCards: () => [], renderStructuredBlocks: () => null,
    hasRenderableToken: Boolean, applyImageFallbackChain() {}, markActiveItem() {}, resetDocListButtonCache() {},
    getDocListButtonMeta: () => null, createDetailsGroup: () => context.document.createElement('details'),
    createDocButton: () => context.document.createElement('button'),
    toDisplayValue: (value) => String(value ?? ''),
    getDisplayCategory: (doc) => doc?.category || 'other',
    formatTime: value => String(value ?? ''),
    getDocListButtonCacheVersion: () => 0,
    getRenderedDocListButtons: () => [],
    readDocSource: async () => ({ content: '', version: '1' }),
    loadTemplateContent: async () => '',
    writeDoc: async () => ({ version: '2' }),
    ...overrides,
  });
  const program = await (compiledEditor ??= compileEditor());
  program.runInContext(context);
  Object.assign(context, {
    scriptCreateContext: context.creation.context, compositionCreateContext: context.creation.context,
    renderCreateTypeOptions: context.creation.options, setCreateTypeState: context.creation.select,
    loadCreateTypeTemplate: context.creation.load, enterFieldEditMode: context.inputs.fields,
    ensureMarkdownLikeExtension: context.creation.complete, getCreateTypeBasePath: context.paths.getCreateTypeBasePath,
    getSuggestedCreatePath: context.paths.getSuggestedCreatePath, isInvalidCreatePath: context.paths.isInvalidCreatePath,
    getCreateTypeDisplayList: context.paths.getCreateTypeDisplayList,
  });
  context.state.mode = 'edit';
  context.state.editBackendAvailable = true;
  const doc = {
    path: 'rule/编辑检查', sourcePath: 'design-data/design-rules/编辑检查.md',
    category: 'rule', meta: {}, blocks: [{ type: 'heading', title: '旧索引的错误标题' }],
    _sourceCachedText: '原文\n', _sourceVersion: '1',
  };
  context.state.docs = [doc];
  context.state.activePath = doc.path;
  context.rebuildDocPathCaches([doc]);
  const source = document.getElementById('docSourceEditor');
  const begin = (content = '原文\n', version = '1') => {
    source.value = content;
    context.state.activeEditSource = doc.sourcePath;
    context.applyEditMode(doc, true);
    context.setEditSessionClean(content, version);
  };
  // Exercise real page composition. Substitute only the leaf tools observed by
  // the test, without mutating the runtime's private controller variables.
  const bindPage = (ports = {}) => {
    const noop = () => {};
    Object.assign(context, {
      bindEditorEvents: noop, onLanguageChange: noop, setupSourceHistory: noop,
      setupSourcePosition: noop, setupSourceIndentation: noop, setupSourceSearch: noop,
      setupSourceDiagnostic: noop, ...ports,
    });
    context.bindEditorPage();
  };
  return { runtime: context, state: context.state, doc, source, element: document.getElementById, begin, bindPage };
}
