import { createEditorModulePorts, sceneDraftPorts } from '../../engine/editor-module-ports.mjs';
import { bindEditorEvents } from './app-editor-events.js';
import { createProjectLifecycle } from '../../engine/editor-lifecycle.mjs';
import { editorViewState } from '../../engine/editor-view.mjs';
import { createEditorView } from './app-editor-view.js';
import { createEditorReads } from '../../engine/editor-reads.mjs';
import { createEditorSourcePorts } from '../../engine/editor-source-ports.mjs';
import { createEditorSaveCoordinator, resolveEditorConflict } from '../../engine/editor-save.mjs';
import { createDocumentSession, editorActivity } from '../../engine/editor-session.mjs';
import { createEditorPreview } from '../../engine/editor-preview.mjs';
import { createEditorFeedback } from './app-editor-feedback.js';
import {
  canonicalizeSourcePath, createWorkspaceIndex, getSourcePath, getSourcePathKey,
} from '../../engine/editor-workspace.mjs';
import { sceneSourceTasks } from './scene-source-tasks.js';
import { createSceneScriptReturnHost } from './app-scene-script-return-host.js';
import { inspectProjectInputMap } from '../../engine/project-input-map.mjs';
import { createScriptUsageSourceHost } from './app-script-usage-source.js';
import { createAnimationStateScriptSourceHost } from './app-animation-state-script-source.js';
import { createScenePhysics2DSourceHost } from './app-scene-physics2d-source.js';
import { createSceneAnimationSourceHost } from './app-scene-animation-source.js';
import { supportsStudioCoreSceneAnimation, supportsStudioCoreAnimationStateTable, supportsStudioCoreScenePhysics2D } from '../../engine/studio-core.mjs';
import { readSceneAudioBytes } from './app-scene-audio-media.js';
import { setupSourceSearch } from './app-source-search.js';
import { setupSourceHistory } from './app-source-history.js';
import { setupBuildRepair } from './app-build-repair.js';
import { setupSourceDiagnostic } from './app-source-diagnostic.js';
import { revealSourceOffset } from './app-source-reveal.js';
import { setupSourcePosition } from './app-source-position.js';
import { setupSourceIndentation } from './app-source-indentation.js';
import { createSceneAudioSourceHost } from './app-scene-audio-source.js';
import { createSceneBehaviorSourceHost } from './app-behavior-source.js';
import { t, getLanguage, onLanguageChange, translatePage, translateMessage, asUiMessage } from '../i18n/index.js';
import { diagnosticMessage } from '../i18n/diagnostics.js';
import {
  appState as state,
  domElements,
  DATA_INDEX_URL,
  DOC_CAPABILITIES_URL,
  DOC_HEALTH_URL,
  DOC_API_URL,
  DOC_REBUILD_URL,
  CATEGORY_LABELS,
  CATEGORY_TAG,
  CATEGORY_ORDER,
  TAB_DEFINITIONS,
  APP_ERROR_MESSAGES,
  APP_REQUEST_LABELS,
  APP_RUNTIME_TEXTS,
} from './app-state.js';
import {
  readCatalog, applyImageFallbackChain, createDetailsGroup, markActiveItem, formatTime, createDocButton,
  resetDocListButtonCache, getRenderedDocListButtons, getDocListButtonCacheVersion, getDocListButtonMeta, toDisplayValue,
} from './app-helpers.js';
import {
  renderDocumentBanner, refreshDocumentBannerLabels, buildCommonCards, getDocumentCards, getDocumentImages,
} from './app-render.js';
import { normalizeDocFromIndex } from '../../engine/document-presentation.mjs';
import { createDocumentView } from './app-document-view.js';
import { createDocumentList } from './app-document-list.js';
import { createDocumentDirectory, renderDirectoryTabs } from './app-document-directory.js';
import { renderStructuredBlocks, hasRenderableToken } from './app-structured.js';
import { getDocTemplate } from './app-type-templates.js';
import { createCreationPaths } from '../../engine/editor-creation-paths.mjs';
import { createDocumentCreation } from '../../engine/editor-creation.mjs';
import { createEditorInput } from '../../engine/editor-input.mjs';
import { createInputView } from './app-editor-input.js';
import { createDocumentForm } from './app-document-create.js';
import { setupFilmEpisodeEditor } from './app-film-episode.js';
import { setupStudioSystem } from './app-studio-system.js';
import { createSourceNavigator, sourceFocus } from '../../engine/editor-navigation.mjs';
import { createEditorScene } from './app-editor-scene.js';
import { createEditorSceneScript } from '../../engine/editor-scene-script.mjs';
import { createSceneDraftCreators } from '../../engine/editor-scene-creation.mjs';
import { isComposingInput } from './app-keyboard.js';
import { createRequestMessages, enrichRequestError, normalizeEditBackendState, parseStatusCode } from '../../engine/editor-request-errors.mjs';
import { createEditorDiagnosticsView } from './app-editor-diagnostics.js';
import { catalogUrls, createIndexLoadView } from './app-index-load.js';
import { renderEditorLabels } from './app-editor-labels.js';
import { API_ERRORS, getCreatePathError, normalizeDocumentVersion } from '../../scripts/lib/doc-api-contract.mjs';
import {
  detectEditBackendAvailability,
  loadDocIndexPayload,
  readDocSource,
  loadTemplateContent,
  rebuildDocIndex,
  writeDoc,
  loadDocumentFields,
  inspectSceneBehaviorAuthoring,
  inspectSceneBehaviorCreation, inspectSceneBehaviorDirectory,
  inspectSceneBehaviorReferenceDirectory,
  inspectSceneAudioCreation,
  inspectSceneAudioDirectory,
  inspectSceneAudioUsage,
  inspectScenePhysics2DTargets,
  inspectScenePhysics2DSpace,
  inspectSceneAnimationTargets,
  inspectSceneAnimationDirectory,
  inspectSceneAnimationUsage,
  inspectScriptUsage,
  requestLeselangControl,
} from './app-doc-service.js';

let studioSystem = null, filmEditor = null;
let leselangBusy = false;
let filmRenderBusy = false;
let leselangObservation = null, leselangGeneration = 0;
let sceneScriptReturnHost = null;
let sourceIndentationController = null;
let sourcePositionController = null;
let sourceDiagnosticController = null;
let buildRepairController = null;
let sourceSearchController = null;
let sourceInteractionEpoch = 0;
function markSourceInteraction() {
  sourceInteractionEpoch++;
  editorReads.navigation.cancel();
}
const editorReads = createEditorReads();

const {
  statusEl,
  categoryTabsEl,
  titleEl,
  subtitleEl,
  contentEl,
  editActionsEl,
  editPathEl,
  editBlockEditorEl,
  editFieldEditorEl,
  editStatusEl,
  editEditorEl,
  saveConflictDialogEl,
  modeStateEl,
  editPanelEl,
  docEditorWrapEl,
} = domElements;

const LIST_UI_TEXT = APP_RUNTIME_TEXTS.list;
const DATA_INDEX_REQUEST_TIMEOUT_MS = 12000;
const CAPABILITIES_REQUEST_TIMEOUT_MS = 5000;
const MODE_LOCAL_STORAGE_KEY = 'doc-site-mode';
const DEFAULT_DOC_MODE = 'browse';
let detectedEditBackendState = normalizeEditBackendState({ source: 'not_checked' });
let workspaceIndex = createWorkspaceIndex();

function setStatusText(message = '') {
  const normalized = normalizeDisplayValue(message);
  if (statusEl && statusEl.textContent !== normalized) {
    statusEl.textContent = normalized;
  }
}

function getEditModeUnavailableText() {
  return state.editBackendAvailable ? APP_ERROR_MESSAGES.editModeUnavailable
    : requestMessages.unavailable(detectedEditBackendState);
}

const requestMessages = createRequestMessages({ t, messages: APP_ERROR_MESSAGES });
const diagnostics = createEditorDiagnosticsView({
  document, elements: domElements, t, translateMessage, messages: APP_ERROR_MESSAGES, requests: requestMessages,
});

function getFriendlyRequestError(error) { return requestMessages.getFriendlyRequestError(error); }
function logRuntimeErrorOrMessage(context, error) { return diagnostics.report(context, error); }

function refreshLanguageUi() {
  filmEditor?.translate();
  // Update labels in place: source/blocks, selection, undo history and the
  // editing session must not be recreated just to change interface language.
  renderEditorLabels(document, APP_RUNTIME_TEXTS);
  translatePage();
  if (state.generatedAt) state.generatedStatus = APP_ERROR_MESSAGES.generatedStatusTemplate(formatTime(state.generatedAt));
  directory.relabel(indexLoad.render);
  creation.relabel();
  const doc = getActiveDoc();
  if (doc) documentView.relabel(doc);
  inputView.relabel();
  if (editStatusEl) editStatusEl.textContent = translateMessage(editStatusEl.textContent);
  if (!state.isCreating && editPathEl) editPathEl.textContent = doc ? `${APP_RUNTIME_TEXTS.editPath.sourcePrefix}${canonicalizeSourcePath(getSourcePath(doc))}` : APP_RUNTIME_TEXTS.editPath.sourceMissing;
  refreshEditButtons();
  updateEditUnsavedUi();
  setModeUi();
  updateEmptyProject();
  diagnostics.render();
  feedback.refreshConflict();
}

function rebuildDocPathCaches(docs = state.docs) {
  workspaceIndex = createWorkspaceIndex(docs);
}

function getDocByPath(path) {
  return workspaceIndex.byPath(path);
}

function getDocBySourcePath(path) {
  return workspaceIndex.bySourcePath(path);
}

function isInEditSession() {
  return state.isEditing || state.isCreating;
}

function isEditorWriteBusy(includeRender = true) {
  return editorActivity(state, includeRender && filmRenderBusy, leselangBusy).writing;
}

function isEditorBusy(includeRender = true) {
  return editorActivity(state, includeRender && filmRenderBusy, leselangBusy).busy;
}

function invalidateEditorLoads() {
  buildRepairController?.clear();
  documentSession.advance();
  editorReads.cancelSession();
  state.isLoadingSource = false;
  state.isLoadingTemplate = false;
  state.isLoadingFields = false;
}

const editorView = createEditorView(domElements, APP_RUNTIME_TEXTS, t);

function currentEditorView(overrides) {
  const doc = getActiveDoc();
  return editorViewState(state, {
    hasDocument: Boolean(doc), canEdit: canUserEditDoc(doc), canUseBlocks: inputs.canUseBlocks(doc),
    rendering: filmRenderBusy, automation: leselangBusy, ...overrides,
  });
}

function syncEditorBusyUi(overrides) {
  const view = currentEditorView(overrides);
  editorView.controls(view);
  inputView.fields()?.setBusy(view.busy);
  filmEditor?.refresh();
  buildRepairController?.refresh();
  refreshSourceTools();
  studioSystem?.refreshMedia();
}

function mediaDraftContext(preferredInput = null) {
  if (!isInEditSession()) return null;
  const target = inputView.mediaInput(state.editInputMode, preferredInput);
  if (!target) return null;
  return { ...target, documentType: state.isCreating ? state.activeCreateType : getActiveDoc()?.category,
    content: inputs.content(), path: state.isCreating ? state.activeCreatePath : getSourcePathKey(getActiveDoc()) };
}

function insertMediaText(context, text) { inputView.insert(context, text); }
function replaceMediaDraftSource(content) { inputs.replaceMedia(content); }

function refreshEditButtons() {
  setEditButtons({
    isEditing: state.isEditing && !state.isCreating,
    isCreating: state.isCreating,
    canEdit: canUserEditDoc(getActiveDoc()),
  });
}

function getCurrentEditDraftContent() {
  if (!isInEditSession()) {
    return '';
  }
  return getCurrentEditContent();
}

function normalizeEditSessionVersion(rawVersion) {
  return normalizeDocumentVersion(rawVersion);
}

const feedback = createEditorFeedback(domElements, {
  messages: APP_ERROR_MESSAGES, labels: APP_REQUEST_LABELS, t, language: getLanguage,
  translate: translateMessage, status: message => setEditorStatus(message),
});

function openSaveConflictDialog(payload, options) { return feedback.ask(payload, options); }
function resolveSaveConflictAction(action) { feedback.resolve(action); }

function handleSaveConflict(doc, payload, isCurrent = () => true) {
  return resolveEditorConflict(payload, {
    isCurrent,
    choose: async (value, force) => {
      const key = await openSaveConflictDialog(value, force ? { mode: 'force' } : undefined);
      return ({ 1: 'reload', 2: 'keep', 3: 'force' })[key] || 'cancel';
    },
    reload: current => syncDocEditorSource(doc, { conflict: true, current }),
    replace(latest) {
      state.activeEditSourceVersion = latest.version;
      fillSourcePreview(doc, latest.sourcePath, { skipSync: true });
      setEditInputMode('source', { doc, skipBlockToSourceRestore: true, forceSourceRefresh: true });
    },
    notice: saveNotice,
  });
}

const documentSession = createDocumentSession({
  read: () => ({
    editing: state.isEditing, creating: state.isCreating, mode: state.editInputMode,
    path: state.isCreating ? getCreateInputPath() : canonicalizeSourcePath(state.activeEditSource),
    documentType: state.activeCreateType, content: getCurrentEditDraftContent(),
  }),
  present(summary) {
    state.editHasUnsavedChanges = summary.dirty;
    feedback.draft(summary);
    buildRepairController?.refresh();
  },
});

function setEditSessionClean(content, version = '', path = state.isCreating ? getCreateInputPath() : '') {
  state.activeEditSourceVersion = documentSession.accept(content, version, path).version;
  inputs.commit(content);
  documentSession.publish();
}

function refreshEditSessionDirtyState() {
  return documentSession.publish().dirty;
}

function updateEditUnsavedUi() { documentSession.publish(); }
function captureEditorDraft() { return documentSession.capture(); }

function restoreEditorDraft(value) {
  return documentSession.restore(value, {
    ready: draft => (draft.creating || isEditableSourcePath(draft.path)) && !isInEditSession()
      && !isEditorBusy() && hasEditableBackend() && !projectLifecycle.mismatch,
    index: () => workspaceIndex,
    workspace: () => state.workspace?.id,
    available: () => isEditModeActive() && !projectLifecycle.mismatch,
    edit: () => setMode('edit'),
    open(path) { selectDoc(path); return enterEditMode(); },
    close: () => exitEditMode({ skipUnsavedConfirm: true }),
    hasType: type => paths.getCreateTypeDisplayList().includes(type),
    create: enterCreateMode,
    chooseType: type => creation.select(type, { loadTemplate: false }),
    apply(draft) {
      if (draft.creating) {
        // Keep an intentionally empty filename until the author completes it.
        creation.assign(draft.path);
      }
      state.activeEditSourceVersion = draft.baseline.version;
      setSourceEditorContent(draft.content);
      refreshEditSessionDirtyState();
      updateCreatePathValidation();
    },
  });
}

function syncEditorLayout() {
  editorView.layout(currentEditorView());
}

function setEditorSidebarCollapsed(collapsed) {
  state.isSidebarCollapsed = collapsed;
  syncEditorLayout();
  resizeBlockEditors();
}

function confirmDiscardUnsavedChanges(message = APP_ERROR_MESSAGES.unsavedConfirmDefault) {
  if (!state.editHasUnsavedChanges) {
    return true;
  }
  return window.confirm(message);
}

function getActiveDoc() {
  return getDocByPath(state.activePath);
}

function setModeUi() {
  editorView.mode(currentEditorView(), getEditModeUnavailableText);
}

function setMode(requestedMode, options = {}) {
  if (isEditorWriteBusy()) return;
  const shouldPersist = options.persist === true;
  const resolvedMode = normalizeMode(requestedMode) || DEFAULT_DOC_MODE;
  const finalMode = resolvedMode === 'edit' && state.editBackendAvailable ? 'edit' : 'browse';

  const prevMode = state.mode;

  if (prevMode === 'edit' && finalMode === 'browse' && (state.isEditing || state.isCreating)) {
    if (!confirmDiscardUnsavedChanges(APP_ERROR_MESSAGES.discardUnsavedModeExit)) {
      return;
    }
  }

  state.mode = finalMode;

  if (shouldPersist) {
    if (typeof window !== 'undefined' && window.localStorage) {
      localStorage.setItem(MODE_LOCAL_STORAGE_KEY, finalMode);
    }
  }

  const url = new URL(location.href);
  url.searchParams.set('mode', finalMode);
  if (url.searchParams.get('mode') !== state.mode || location.search !== url.search) {
    if (typeof history !== 'undefined' && history.replaceState) {
      history.replaceState({}, '', url.toString());
    }
  }

  setModeUi();
  updateEmptyProject();

  if (prevMode !== finalMode) {
    if (!isEditModeActive()) {
      resetDocEditorState();
      setEditorPanelVisibility(false);
      contentEl.classList.remove('is-hidden');
      contentEl.hidden = false;
      const current = getDocByPath(state.activePath);
      if (current) {
        updateEditorForDoc(current);
      } else if (state.docs.length > 0) {
        selectDoc(state.docs[0].path);
      } else updateEmptyProject();
      syncDocListEditPermissions();
      return;
    }
    const current = getDocByPath(state.activePath);
    if (current) {
      updateEditorForDoc(current);
    } else if (state.docs.length > 0) {
      selectDoc(state.docs[0].path);
    }
  }

  if (resolvedMode === 'edit' && !state.editBackendAvailable && modeStateEl) {
    modeStateEl.textContent = getEditModeUnavailableText();
  }

  syncDocListEditPermissions();
}

function detectEditBackend() {
  return projectLifecycle.detect();
}

function resolveInitialMode() {
  const queryMode = normalizeMode(new URL(location.href).searchParams.get('mode'));
  if (queryMode) {
    return queryMode;
  }

  const savedMode = normalizeMode(
    typeof window !== 'undefined' && window.localStorage
      ? localStorage.getItem(MODE_LOCAL_STORAGE_KEY)
      : '',
  );
  return savedMode || DEFAULT_DOC_MODE;
}

function normalizeMode(mode) {
  const normalized = normalizeDisplayValue(mode).toLowerCase();
  if (normalized === 'edit') {
    return 'edit';
  }
  if (normalized === 'browse') {
    return 'browse';
  }
  return '';
}

function hasEditableBackend() {
  return Boolean(state.editBackendAvailable);
}

function isEditModeActive() {
  return state.mode === 'edit' && hasEditableBackend();
}

function isEditableSourceAvailable(sourcePath) {
  return isEditModeActive() && isEditableSourcePath(sourcePath);
}

function canUserEditDoc(doc) {
  return isEditableSourceAvailable(getSourcePath(doc));
}

const paths = createCreationPaths({
  workspace: () => state.workspace, template: getDocTemplate, labels: CATEGORY_LABELS,
  text: APP_RUNTIME_TEXTS, messages: APP_ERROR_MESSAGES, t, now: () => new Date(),
});

function refreshSourceTools() {
  sourceIndentationController?.refresh();
  sourcePositionController?.refresh();
  sourceDiagnosticController?.refresh();
  sourceSearchController?.refresh();
}

const inputView = createInputView({
  document, elements: domElements, labels: APP_RUNTIME_TEXTS.editBlock, t,
  changed: refreshEditSessionDirtyState, refreshSource: refreshSourceTools,
});

const inputs = createEditorInput({
  state, view: inputView, slot: editorReads.fields, labels: APP_ERROR_MESSAGES, doc: getActiveDoc,
  editable: isEditModeActive, busy: isEditorBusy, session: () => documentSession.token,
  changed: refreshEditSessionDirtyState, controls: syncEditorBusyUi, refresh: refreshEditButtons,
  idle: () => editorView.inputs(currentEditorView()), preview: doc => fillSourcePreview(doc, getSourcePath(doc)),
  createPath: () => creation.complete(creation.path()), checkPath: () => creation.validate(true).isValid,
  readFields: (...args) => loadDocumentFields(...args), status: setEditorStatus,
  fieldStatus(kind, error) {
    if (kind === 'loading') return setEditorStatus(t('正在读取字段…'));
    if (kind === 'finished') {
      if (editStatusEl?.textContent === t('正在读取字段…')) setEditorStatus('');
      return;
    }
    const reason = error?.payload?.error ? diagnosticMessage(error.payload.userMessage, error.payload.error) : asUiMessage(error?.message);
    setEditorStatus(t`读取字段失败，草稿已保留：${reason}`);
  },
});

const creation = createDocumentCreation({
  state, paths, inputs, session: documentSession, slot: editorReads.template,
  form: createDocumentForm({
    document, elements: domElements, paths, labels: APP_RUNTIME_TEXTS.create, storage: () => window.localStorage,
  }),
  doc: getActiveDoc, editable: isEditModeActive, canEdit: canUserEditDoc, busy: isEditorBusy, writing: isEditorWriteBusy,
  discard: reason => confirmDiscardUnsavedChanges(reason === 'type' ? APP_RUNTIME_TEXTS.createTypeSwitchConfirm : APP_ERROR_MESSAGES.discardUnsavedCreate),
  close: () => exitEditMode({ skipUnsavedConfirm: true }), invalidate: invalidateEditorLoads,
  open() {
    setEditorPanelVisibility(true);
    setEditButtons({ isEditing: false, isCreating: true, canEdit: true });
    setEditorStatus('');
  },
  controls: syncEditorBusyUi, refresh: refreshEditButtons, clean: setEditSessionClean,
  changed: refreshEditSessionDirtyState, saveEnabled: () => currentEditorView().save.enabled,
  media: () => studioSystem?.refreshMedia(), status: setEditorStatus,
  read: (templatePath, signal) => loadTemplateContent({
    templatePath, signal, requestTimeoutMs: DATA_INDEX_REQUEST_TIMEOUT_MS, requestLabel: APP_REQUEST_LABELS.templateLoad,
  }),
  notice(kind, error) {
    if (kind === 'template') return setEditorStatus(APP_ERROR_MESSAGES.createDocHintTemplate(t('创建文档')));
    const message = logRuntimeErrorOrMessage(APP_REQUEST_LABELS.templateLoad, error);
    if (kind === 'template-error') setEditorStatus(`${APP_ERROR_MESSAGES.templateLoadFallback}：${message}`);
  },
});

function getSourceEditorContent() { return inputs.source(); }
function setSourceEditorContent(value) { inputs.replace(value); }
function getCurrentEditContent() { return inputs.content(); }
function setEditInputMode(mode, options) { inputs.select(mode, options); }
function resizeBlockEditors() { if (state.editInputMode === 'blocks') inputView.resizeAll(); }
function getCreateInputPath() { return creation.path(); }
function enterCreateMode() { return creation.enter(); }
function updateCreatePathValidation(showStatus) { return creation.validate(showStatus); }
function documentCreateContext() { return creation.context(); }

function normalizeDisplayValue(value) {
  return (value ?? '').toString().trim();
}

function toRebuildFilter(sourcePath) {
  const normalized = normalizeDisplayValue(sourcePath).replace(/^[/\\]+/, '').replace(/^docs-standard\//, '');
  return normalized.startsWith(`${paths.getProjectDocumentsPath()}/`) ? normalized : '';
}

function isEditableSourcePath(sourcePath) {
  return (
    typeof sourcePath === 'string'
    && [`${paths.getProjectDocumentsPath()}/`, `docs-standard/${paths.getProjectDocumentsPath()}/`].some((prefix) => sourcePath.startsWith(prefix))
  );
}

function getEditableFallbackContent(doc) {
  if (typeof doc?.content === 'string') {
    return doc.content;
  }

  if (Array.isArray(doc?.sections) && doc.sections.length > 0) {
    return doc.sections
      .map((item) => `${normalizeDisplayValue(item?.key ?? '')}: ${toDisplayValue(item?.value)}`.trim())
      .filter(Boolean)
      .join('\n\n');
  }

  if (Array.isArray(doc?.blocks) && doc.blocks.length > 0) {
    return doc.blocks
      .map((block) => {
        if (!block || typeof block !== 'object') {
          return '';
        }
        if (block.type === 'paragraph' || block.type === 'heading') {
          return normalizeDisplayValue(block.text || block.title || '');
        }
        if (block.type === 'json') {
          return JSON.stringify(block.value, null, 2);
        }
        if (block.type === 'code') return block.value ?? '';
        if (block.type === 'table' && Array.isArray(block.rows)) {
          return JSON.stringify(block.rows, null, 2);
        }
        if (block.type === 'list' && Array.isArray(block.items)) {
          return block.items.map(toDisplayValue).join('\n');
        }
        if (block.type === 'kv' && block.key) {
          return `${block.key}: ${toDisplayValue(block.value)}`;
        }
        return '';
      })
      .filter(Boolean)
      .join('\n\n');
  }

  return '';
}

function syncEditSessionBaseline(nextVersion = '') {
  if (!isInEditSession()) {
    return;
  }
  const cleanContent = getCurrentEditDraftContent();
  setEditSessionClean(cleanContent, nextVersion || state.activeEditSourceVersion);
}

function resetDocEditorState() {
  invalidateEditorLoads();
  state.isEditing = state.isCreating = false;
  state.activeEditPath = state.activeEditSource = state.activeEditSourceVersion = '';
  state.editHasUnsavedChanges = false;
  inputs.reset();
  inputs.commit('');
  creation.reset();
  documentSession.accept();
  updateEditUnsavedUi();
  setEditorStatus('');
  editorView.controls(currentEditorView());
  studioSystem?.refreshMedia();
}

function setEditorPanelVisibility(visible) {
  if (!editPanelEl) {
    return;
  }
  editPanelEl.classList.toggle('is-hidden', !visible);
}

function setEditorStatus(message = '') {
  const normalizedMessage = normalizeDisplayValue(message);
  if (!editStatusEl || editStatusEl.textContent === normalizedMessage) {
    return;
  }
  editStatusEl.textContent = normalizedMessage;
  editStatusEl.className = normalizedMessage ? 'doc-edit-status is-visible' : 'doc-edit-status';
}

function setEditButtons(overrides) {
  syncEditorBusyUi(overrides);
  if (!isEditModeActive()) setEditorPanelVisibility(false);
}

function applyEditMode(doc, isEditing, { focus = true } = {}) {
  if (!isEditModeActive()) {
    resetDocEditorState();
    setEditorPanelVisibility(false);
    return;
  }
  state.isEditing = isEditing;
  state.isCreating = false;
  state.isCreatePathValid = true;
  if (!isEditing) {
    invalidateEditorLoads();
    state.editHasUnsavedChanges = false;
    state.activeEditSourceVersion = '';
    documentSession.accept();
  }
  setEditButtons({
    isEditing,
    isCreating: false,
    canEdit: isEditableSourceAvailable(getSourcePath(doc)),
  });
  if (!state.isCreating && state.isEditing && !state.activeEditPath) {
    state.activeEditPath = doc?.path || '';
  }

  if (!isEditing) {
    state.activeEditPath = '';
    state.activeEditSource = '';
    if (editEditorEl) {
      setSourceEditorContent('');
    }
    setEditInputMode('source', { doc: null });
    contentEl.classList.remove('is-hidden');
    contentEl.hidden = false;
  } else if (editEditorEl) {
    contentEl.classList.add('is-hidden');
    contentEl.hidden = true;
    setEditInputMode(state.editInputMode || 'source', { doc, focus });
  }
  contentEl.classList.toggle('is-empty', false);
  // Publish the completed exit, including the cleared source and input mode.
  // A later language repaint must not invalidate a newly opened scene dialog.
  if (!isEditing) updateEditUnsavedUi();
}

function leselangControlContext() {
  const observed = [projectLifecycle.generation, state.workspace, state.activePath, state.activeEditPath, state.activeEditSource,
    documentSession.token, inputs.epoch, documentSession.baseline.version, state.mode,
    isInEditSession() ? getCurrentEditContent() : ''];
  if (!leselangObservation || observed.some((value, index) => value !== leselangObservation[index])) {
    leselangObservation = observed; leselangGeneration++;
  }
  return { available: projectLifecycle.has('leselangControl'), editable: isEditModeActive(),
    dirty: Boolean(state.editHasUnsavedChanges), creating: Boolean(state.isCreating),
    busy: Boolean(filmRenderBusy || state.isSaving || state.isRebuilding || state.isImportingMedia || state.isExporting || state.isConfiguringProject
      || state.isMutatingWorld || state.isLoadingSource || state.isLoadingTemplate || state.isLoadingFields),
    sourceToken: `leselang:${leselangGeneration}` };
}

async function handleWorldApplied(result) {
  if (!['applied', 'committed', 'rolled-back'].includes(result.status)) return;
  // Preserve an older unsaved draft during recovery; its version must still conflict.
  if (result.status !== 'applied' && (state.editHasUnsavedChanges || state.isCreating)) return;
  const changes = result.changes || (result.change ? [result.change] : []);
  const affectedPaths = new Set(changes.flatMap(change => [change.sourcePath, change.targetSourcePath].filter(Boolean)));
  for (const sourcePath of affectedPaths) {
    const doc = getDocBySourcePath(sourcePath);
    if (state.isEditing && canonicalizeSourcePath(state.activeEditSource) === canonicalizeSourcePath(sourcePath)) applyEditMode(doc, false);
    if (doc) for (const key of ['_sourceCachedText', '_sourceRenderedText', '_sourceVersion']) delete doc[key];
  }
  if (!changes.length && state.isEditing) applyEditMode(getActiveDoc(), false);
  const sourceFilter = changes.length === 1 && !['relation.add', 'resource.bind'].includes(changes[0].kind) ? toRebuildFilter(changes[0].sourcePath) : '';
  await rebuildDocIndex({ rebuildUrl: DOC_REBUILD_URL, sourceFilter, requestTimeoutMs: DATA_INDEX_REQUEST_TIMEOUT_MS });
  await loadData(state.activePath, { forceCacheBust: true, allowDuringWrite: true, throwOnError: true });
}

let inputMapObservation = null, inputMapGeneration = 0;
function inputMapContext({ create = false } = {}) {
  const doc = getActiveDoc(), creating = documentCreateContext();
  const path = state.isEditing && !state.isCreating ? canonicalizeSourcePath(state.activeEditSource) : '';
  const content = state.isEditing && !state.isCreating ? getCurrentEditContent() : '';
  let valid = false;
  if (/\.json$/i.test(path)) { try { inspectProjectInputMap(content); valid = true; } catch {} }
  const canEdit = valid && isEditModeActive() && state.isEditing && state.editInputMode === 'source'
    && state.activeEditPath === doc?.path && !isEditorBusy();
  const canCreate = creating.editable && !creating.busy && !creating.dirty && !creating.creating;
  const mode = create ? canCreate ? 'create' : '' : canEdit ? 'edit' : canCreate ? 'create' : '';
  const observed = [canEdit, canCreate, doc, path, content, state.activeEditPath, state.editInputMode, documentSession.token,
    documentSession.baseline.content, documentSession.baseline.version, creating.sourceToken];
  if (!inputMapObservation || observed.some((value, index) => value !== inputMapObservation[index])) { inputMapObservation = observed; inputMapGeneration++; }
  return { mode, token: `input-map:${inputMapGeneration}`, path, content, documentRoot: creating.documentRoot, documentTypes: creating.documentTypes };
}
function applyInputMapDraft(proposal, { isCurrent = () => true } = {}) {
  const conflict = () => { throw Object.assign(new Error('Input map no longer owns this editor session.'), { errorCode: 'input_map_authoring_conflict' }); };
  const owner = inputMapContext({ create: proposal?.mode === 'create' });
  if (!proposal || typeof isCurrent !== 'function' || !isCurrent() || !owner.mode || proposal.mode !== owner.mode || proposal.token !== owner.token) conflict();
  inspectProjectInputMap(proposal.content);
  if (owner.mode === 'create') {
    if (proposal.before !== '' || typeof proposal.sourcePath !== 'string' || !proposal.sourcePath.startsWith(owner.documentRoot + '/')
      || !/\.json$/i.test(proposal.sourcePath) || getCreatePathError(proposal.sourcePath)
      || !owner.documentTypes.some(item => item.id === proposal.documentType)) conflict();
    if (!isCurrent() || inputMapContext({ create: true }).token !== owner.token) conflict();
    return creation.prepared({ sourcePath: proposal.sourcePath, documentType: proposal.documentType, content: proposal.content },
      t('输入映射草稿已准备好；保存后才会登记到工程。'));
  }
  if (proposal.before !== owner.content || proposal.sourcePath !== owner.path || !isCurrent() || inputMapContext().token !== owner.token) conflict();
  setSourceEditorContent(proposal.content); refreshEditSessionDirtyState(); refreshEditButtons();
  setEditorStatus(t('输入映射修改已应用到原文草稿；尚未保存。'));
  return Object.freeze({ applied: true, sourcePath: owner.path, content: proposal.content, focus() { editEditorEl?.focus?.({ preventScroll: true }); } });
}

function assemblyInputMapReturnContext() {
  const context = documentCreateContext();
  return { editable: context.editable, busy: context.busy, dirty: context.dirty, creating: context.creating,
    nonWorldBusy: Boolean(state.isSaving || state.isRebuilding || state.isImportingMedia || state.isExporting || state.isConfiguringProject || state.isLoadingSource || state.isLoadingTemplate || state.isLoadingFields),
    workspaceId: state.workspace?.id || '', sourceToken: `${documentSession.token}:${inputs.epoch}:${documentSession.epoch}`,
    sourcePath: state.isCreating ? getCreateInputPath() : canonicalizeSourcePath(state.activeEditSource || getSourcePath(getActiveDoc())), content: getCurrentEditContent() };
}

async function fetchEditableSource(pathValue, signal) {
  if (projectLifecycle.mismatch) return { error: new Error(workspaceMismatchMessage()) };
  if (!isEditModeActive()) {
    return { error: APP_ERROR_MESSAGES.noEditablePath };
  }
  try {
    const payload = await readDocSource({
      docApiUrl: DOC_API_URL,
      pathValue, signal,
      requestTimeoutMs: DATA_INDEX_REQUEST_TIMEOUT_MS,
      requestLabel: APP_REQUEST_LABELS.readSource,
    });
    if (typeof payload?.content !== 'string' || payload.ok === false || payload.path !== undefined
      && (typeof payload.path !== 'string' || canonicalizeSourcePath(payload.path) !== canonicalizeSourcePath(pathValue))) {
      return { error: APP_ERROR_MESSAGES.requestInvalidResponse };
    }
    return {
      content: payload.content,
      lastModified: typeof payload?.lastModified === 'string' ? payload.lastModified : '',
      version: normalizeEditSessionVersion(payload?.version),
    };
  } catch (error) {
    // The caller checks that this request is still current before reporting it.
    return { error };
  }
}

function fillSourcePreview(doc, sourcePath, options = {}) {
  const sourceContent = typeof doc._sourceCachedText === 'string' ? doc._sourceCachedText : getEditableFallbackContent(doc);
  const sourceVersion = typeof doc._sourceVersion === 'string' ? doc._sourceVersion : '';
  if (editPathEl) {
    editPathEl.textContent = sourcePath
      ? t`源文件：${canonicalizeSourcePath(sourcePath)}`
      : `${APP_RUNTIME_TEXTS.editPath.sourcePrefix}${APP_RUNTIME_TEXTS.editPath.sourceMissing}`;
    editPathEl.setAttribute('title', canonicalizeSourcePath(sourcePath));
  }
  if (editEditorEl) {
    setSourceEditorContent(sourceContent);
  }
  if (!options.skipSync && isInEditSession() && getActiveDoc()?.path === doc?.path && !state.isCreating) {
    syncEditSessionBaseline(sourceVersion);
  }
}

async function enterEditMode() {
  if (!isEditModeActive() || isEditorBusy()) {
    return;
  }
  const doc = getDocByPath(state.activePath);
  if (!doc) {
    return;
  }
  const sourcePath = getSourcePath(doc);
  if (!isEditableSourceAvailable(sourcePath)) {
    return;
  }

  const requestToken = documentSession.advance();
  state.isLoadingSource = true;
  setEditorStatus(APP_ERROR_MESSAGES.loadingSource);
  refreshEditButtons();
  const sourceInfo = await syncDocEditorSource(doc);
  if (requestToken !== documentSession.token || state.activePath !== doc.path || !isEditModeActive() || state.isCreating) return;
  state.isLoadingSource = false;
  if (!sourceInfo || sourceInfo.error) {
    if (sourceInfo?.error) setEditorStatus(sourceInfo.error);
    refreshEditButtons();
    return;
  }
  activateSourceEditor(doc, sourcePath);
  return requestToken;
}

function activateSourceEditor(doc, sourcePath, { focus = true } = {}) {
  state.activeEditPath = doc.path;
  state.activeEditSource = sourcePath;
  state.activeEditSourceVersion = normalizeEditSessionVersion(
    doc._sourceVersion || doc._sourceLastModified || doc.lastModified,
  );
  inputs.reset();
  applyEditMode(doc, true, { focus });
  if (editEditorEl) {
    fillSourcePreview(doc, sourcePath);
    editEditorEl.setSelectionRange?.(0, 0);
    editEditorEl.scrollTop = 0;
    if (focus) editEditorEl.focus();
  }
  syncEditSessionBaseline();
  studioSystem?.refreshMedia();
}


const editorPreview = createEditorPreview(documentSession, {
  context: () => ({
    generation: projectLifecycle.generation, mismatch: projectLifecycle.mismatch,
    workspace: state.workspace?.id, path: state.activePath, source: getSourcePathKey(getActiveDoc()),
    editable: isEditModeActive(), busy: isEditorBusy(), saving: state.isSaving,
  }),
  revision: sourceContentRevision,
  allowed: isEditableSourceAvailable,
  mismatch: () => setEditorStatus(workspaceMismatchMessage()),
  busy(active, owns) {
    state.isRebuilding = active;
    feedback.progress(active, owns);
    refreshEditButtons();
  },
  rebuild: path => rebuildDocIndex({
    rebuildUrl: DOC_REBUILD_URL, sourceFilter: toRebuildFilter(path),
    requestTimeoutMs: DATA_INDEX_REQUEST_TIMEOUT_MS, requestLabel: APP_REQUEST_LABELS.rebuildIndex,
  }),
  refresh: (path, options) => loadData(path, options),
  complete: () => setEditorStatus(APP_ERROR_MESSAGES.rebuildSuccess + APP_ERROR_MESSAGES.rebuildElapsedTemplate(feedback.elapsed())),
  failed: showRefreshFailure,
});

function readSceneEditor() {
  return {
    document: getActiveDoc(), source: state.activeEditSource, editPath: state.activeEditPath,
    editing: state.isEditing, creating: state.isCreating, mode: state.editInputMode,
    canEdit: isEditModeActive() && !projectLifecycle.mismatch, busy: isEditorBusy(),
    workspace: state.workspace, generation: projectLifecycle.generation,
    loadToken: documentSession.token, draftEpoch: documentSession.epoch, contentEpoch: inputs.epoch,
    content: getCurrentEditDraftContent(), baseline: documentSession.baseline, dirty: state.editHasUnsavedChanges,
  };
}

const sceneDrafts = createEditorScene({
  readEditor: readSceneEditor, digest: sourceDigest, sourceTasks: sceneSourceTasks,
  editor: editEditorEl, document, style: editor => globalThis.getComputedStyle?.(editor),
  claim: () => sourceNavigator.claim(), replace: setSourceEditorContent, status: setEditorStatus, t,
  refresh() { refreshEditSessionDirtyState(); refreshEditButtons(); },
});

const sceneScript = createEditorSceneScript({
  state, session: documentSession, creation, doc: getActiveDoc, content: getCurrentEditContent,
  busy: () => isEditorBusy() || projectLifecycle.mismatch, clean: setEditSessionClean, inspect: payload => inspectSceneBehaviorDirectory(payload),
  open: (...args) => openAuthorSource(...args), observer: () => sceneScriptReturnHost,
  selection: sceneDrafts.selection, replace: sceneDrafts.replace,
});

const sceneCreators = createSceneDraftCreators(creation, kind => kind === 'script'
  ? t('脚本草稿已准备好。可继续编辑，点击保存后才会登记到工程。')
  : t('场景配方草稿已准备好。可继续编辑，点击保存后才会登记到工程。'));

const sourceNavigator = createSourceNavigator({
  interaction: () => sourceInteractionEpoch,
  reads: editorReads.navigation,
  bySource: getDocBySourcePath,
  byPath: path => projectLifecycle.mismatch ? null : getDocByPath(path),
  active: doc => state.activePath === doc.path,
  select: (doc, deferSourceRead) => selectDoc(doc.path, { deferSourceRead }),
  dirty: () => isInEditSession() && (state.editHasUnsavedChanges || state.isCreating),
  ready: path => isEditableSourceAvailable(path) && !isEditorBusy(),
  read: fetchEditableSource,
  revision: sourceContentRevision,
  loading: beginSourceNavigation,
  draft: navigationDraft,
  activate(doc, path, info, stepping) {
    cacheEditorSource(doc, path, info);
    // Reuse the textarea and undo stack within an unchanged source.
    if (!stepping || state.activeEditPath !== doc.path || state.editInputMode !== 'source'
      || getCurrentEditContent() !== info.content) activateSourceEditor(doc, path, { focus: false });
  },
  editing: (doc, content) => state.isEditing && state.activeEditPath === doc.path && state.editInputMode === 'source'
    && doc._sourceCachedText === content && getCurrentEditContent() === content,
  notice(reason) {
    const message = {
      'draft-mode': '草稿来源定位需要源码模式；当前内容已保留。',
      'draft-stale': '草稿已变化，请重新预览后定位；当前内容和光标已保留。',
      'draft-unavailable': '草稿没有可精确定位的字段范围；当前内容和光标已保留。',
      'author-unavailable': '无法打开已创建的行为原文，请刷新目录后重试。',
      dirty: '当前文档有未保存草稿，已保留内容和光标；请保存或取消修改后再定位来源。',
      unavailable: '已打开文档，但无法精确定位来源。请刷新构建或场景预览后重试。',
    }[reason];
    setEditorStatus(t(message));
    return true;
  },
  present: presentSourceNavigation,
});

function beginSourceNavigation(signal) {
  const token = documentSession.advance(), previous = editStatusEl?.textContent;
  editorReads.source.cancel();
  if (signal.aborted || token !== documentSession.token) return null;
  signal.addEventListener('abort', finish, { once: true });
  state.isLoadingSource = true;
  const loading = normalizeDisplayValue(APP_ERROR_MESSAGES.loadingSource);
  setEditorStatus(loading);
  refreshEditButtons();
  function finish() {
    signal.removeEventListener('abort', finish);
    if (documentSession.token !== token || !state.isLoadingSource) return;
    state.isLoadingSource = false;
    if (editStatusEl?.textContent === loading) setEditorStatus(previous === loading ? '' : previous);
    refreshEditButtons();
  }
  return { current: () => token === documentSession.token && isEditModeActive(), finish };
}

function navigationDraft(path) {
  const doc = getActiveDoc(), token = documentSession.token, epoch = documentSession.epoch;
  const owns = () => token === documentSession.token && epoch === documentSession.epoch && getActiveDoc() === doc
    && isEditModeActive() && state.isEditing && !state.isCreating && !isEditorBusy()
    && canonicalizeSourcePath(state.activeEditSource) === path;
  if (!owns()) return null;
  if (state.editInputMode !== 'source') return { available: false };
  const content = getCurrentEditContent(), value = editEditorEl.value;
  return { available: true, content, current: () => owns() && state.editInputMode === 'source'
    && getCurrentEditContent() === content && editEditorEl.value === value };
}

function presentSourceNavigation(target, selection, diagnostic, current) {
  const value = editEditorEl.value, exact = selection.status === 'exact';
  const { start = 0, end = 0 } = selection;
  const reveal = () => {
    editEditorEl.setSelectionRange?.(start, end);
    revealSourceOffset(editEditorEl, value, start);
  };
  if (exact) {
    reveal();
    setEditorStatus(t(target.mode === 'draft' ? '已定位草稿字段：{0}' : '已定位来源字段：{0}', target.propertyPath || '/'));
  } else if (selection.status === 'source') {
    editEditorEl.setSelectionRange?.(0, 0);
    setEditorStatus(t('已打开行为原文，可继续编辑参数与信号。'));
  } else if (selection.status === 'stale') setEditorStatus(t('原文已变化，已打开当前文档；请刷新构建或场景预览后重新定位。'));
  else if (selection.status === 'approximate') setEditorStatus(t('该字段没有独立的原文位置，已打开来源文档，未选择近似范围。'));
  else setEditorStatus(t('已打开文档，但无法精确定位来源。请刷新构建或场景预览后重试。'));
  if (diagnostic) sourceDiagnosticController?.show(diagnostic);
  return { focus: sourceFocus({
    current: () => current() && editEditorEl.value === value,
    blocked: () => isEditorBusy() || document.querySelector?.('dialog[open]'),
    focus: () => editEditorEl.focus({ preventScroll: true }),
    reveal() {
      reveal();
      editEditorEl.scrollIntoView?.({ block: 'nearest' });
      if (diagnostic) buildRepairController?.revealSteps();
      sourcePositionController?.refresh();
    },
  }) };
}

async function openAuthorSource(sourcePath, { sourceRevision, isCurrent = () => true } = {}) {
  if (typeof sourceRevision !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(sourceRevision)
    || state.editHasUnsavedChanges || state.isCreating || isEditorBusy()) return false;
  return sourceNavigator.open(sourcePath, { author: { sourceRevision }, isCurrent });
}

async function openScriptUsageSource(source, { isCurrent = () => true } = {}) {
  if (typeof isCurrent !== 'function' || !projectLifecycle.has('scriptUsage') || state.isCreating || isEditorBusy()) return false;
  // A reference without a binding opens its saved document at the start; bound
  // rows retain their exact revision/range. selectDoc owns dirty-draft consent.
  const current = () => isCurrent() === true && projectLifecycle.has('scriptUsage');
  if (source.sourceRange) return sourceNavigator.open(source.sourcePath, { location: source, isCurrent: current });
  return sourceNavigator.open(source.sourcePath, { author: { sourceRevision: source.sourceRevision }, isCurrent: current });
}

async function openBuildSource(sourcePath, location = null, context = null) {
  return sourceNavigator.open(sourcePath, {
    location, diagnostic: context?.diagnostic,
    isCurrent: context?.isCurrent === undefined ? undefined : () => typeof context.isCurrent === 'function' && context.isCurrent(),
    stepCurrent: context?.stepCurrent ? () => context.stepCurrent() : undefined,
  });
}

async function digestBytes(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

function sourceDigest(content) { return digestBytes(new TextEncoder().encode(content)); }
async function sourceContentRevision(content) { return 'sha256:' + await sourceDigest(content); }

function handleEditorSaveShortcut(event) {
  if (event.defaultPrevented || isComposingInput(event) || event.altKey || !(event.ctrlKey || event.metaKey)
    || !isEditModeActive() || !isInEditSession()) return;
  const key = event.key.toLowerCase();
  if (document.querySelector?.('dialog[open]') || (saveConflictDialogEl && !saveConflictDialogEl.classList.contains('is-hidden'))) {
    if (key === 's') event.preventDefault();
    return;
  }
  const inEditor = event.target === editEditorEl || editBlockEditorEl?.contains?.(event.target)
    || (editFieldEditorEl?.contains?.(event.target) && event.target.classList?.contains('doc-field-input'));
  if (key !== 's' && !(key === 'enter' && inEditor)) return;
  event.preventDefault();
  if (!event.repeat) void saveCurrentDoc();
}

// Source tools can edit only the active text surface. They receive neither a
// persistence API nor a scene/backend controller; ordinary input owns drafts.
function sourceEditorContext() {
  return {
    editable: Boolean(isEditModeActive() && state.editBackendAvailable && isInEditSession()
      && state.editInputMode === 'source' && !isEditorBusy()),
    sourceToken: `${documentSession.token}:${inputs.epoch}:${state.isCreating ? state.activeCreatePath : state.activeEditSource || state.activeEditPath}`,
  };
}

function handleSourceInput() {
  if (!isInEditSession()) return;
  refreshEditSessionDirtyState();
  refreshSourceTools();
  // Ordinary typing, native undo and source tools update the same draft views.
  studioSystem?.refreshMedia();
}

function handleCreatePathKeydown(event) {
  if (!state.isCreating || event.defaultPrevented || isComposingInput(event) || event.key !== 'Enter') return;
  event.preventDefault();
  if (event.repeat) return;
  updateCreatePathValidation(true);
  if (state.isCreatePathValid) void saveCurrentDoc();
}

function handleWindowKeydown(event) {
  if (event.defaultPrevented || isComposingInput(event)) return;
  handleEditorSaveShortcut(event);
  if (event.defaultPrevented || event.repeat || !saveConflictDialogEl || saveConflictDialogEl.classList.contains('is-hidden')) return;
  if (['1', '2', '3'].includes(event.key)) {
    event.preventDefault();
    resolveSaveConflictAction(event.key);
  } else if (event.key === 'Escape' && feedback.pending) {
    resolveSaveConflictAction('cancel');
  }
}

function workspaceMismatchMessage() {
  return t('目录不属于当前作品。已保留草稿，请重新加载原作品目录后再保存。');
}

function saveNotice(kind, detail) {
  const messages = {
    mismatch: workspaceMismatchMessage,
    keep: () => APP_ERROR_MESSAGES.conflictKeepDraftMessage,
    reload: () => APP_ERROR_MESSAGES.conflictReloadMessage,
    'reload-error': () => `${APP_ERROR_MESSAGES.readLatestSourceFailure}：${detail}`,
    'missing-version': () => APP_ERROR_MESSAGES.lockVersionMissing,
    saving: () => APP_ERROR_MESSAGES.savingSource,
    cancelled: () => APP_ERROR_MESSAGES.saveConflictCancelled,
    unconfirmed: () => t('无法确认这次保存的结果。已保留草稿，请先核对文件内容再决定是否重试。'),
  };
  setEditorStatus(messages[kind]());
}

function validateSaveInputs() {
  if (!inputs.validate()) {
    setEditorStatus(t('请先修正标记的字段，再保存。'));
    return false;
  }
  return !state.isCreating || creation.validate(true, true).isValid;
}

const editorSave = createEditorSaveCoordinator(documentSession, {
  context: () => ({
    mismatch: projectLifecycle.mismatch, workspace: state.workspace?.id, editable: isEditModeActive(),
    active: isInEditSession() && Boolean(editEditorEl), busy: isEditorBusy(),
    selected: state.activeEditPath === state.activePath, source: getSourcePath(getActiveDoc()),
  }),
  busy(active) { state.isSaving = active; refreshEditButtons(); },
  validate: validateSaveInputs,
  allowed: isEditableSourceAvailable,
  notice: saveNotice,
  failure: showSaveFailure,
  capture: creating => ({
    script: sceneScript.captureSave(), repair: creating ? null : buildRepairController?.captureSave(),
  }),
  write: request => writeDoc({
    ...request, docApiUrl: DOC_API_URL, requestTimeoutMs: DATA_INDEX_REQUEST_TIMEOUT_MS,
    requestLabel: request.isCreate ? APP_REQUEST_LABELS.createDoc : APP_REQUEST_LABELS.saveDoc,
  }),
  conflict: (payload, current) => handleSaveConflict(getActiveDoc(), payload, current),
  receipt: (ticket, path, version) => sceneScript.saved(ticket.script, path, version),
  commit(command, version, ticket) {
    if (command.isCreate) return openCreatedDocument(command, version);
    const doc = getActiveDoc();
    buildRepairController?.saved(ticket.repair, getSourcePathKey(doc), version);
    doc._sourceRenderedText = command.content;
    state.activeEditSource = getSourcePath(doc);
    cacheEditorSource(doc, state.activeEditSource, { content: command.content, version });
    setEditSessionClean(command.content, version);
    setEditorStatus(APP_ERROR_MESSAGES.saveSuccess);
    applyEditMode(doc, true);
    documentView.content(doc);
    documentView.metadata(doc);
    return doc;
  },
  refresh: (doc, options) => rebuildIndexForDoc(doc, options),
  refreshFailed: showRefreshFailure,
});

function saveCurrentDoc() { return editorSave.save(); }

function showSaveFailure({ error, code, status }, creating) {
  if (creating && code === API_ERRORS.alreadyExists) return setEditorStatus(APP_ERROR_MESSAGES.createPathExists);
  if (status === 400 && code === API_ERRORS.missingContent) return setEditorStatus(APP_ERROR_MESSAGES.saveMissingContent);
  if (!creating && status === 404 && code === API_ERRORS.docNotFound) return setEditorStatus(APP_ERROR_MESSAGES.saveDocMissing);
  if (!creating && status === 409 && code === API_ERRORS.missingExpectedVersion) return setEditorStatus(APP_ERROR_MESSAGES.lockVersionMissing);
  const message = getFriendlyRequestError(error);
  if (!creating && status === 409) return setEditorStatus(`${APP_ERROR_MESSAGES.saveConflict}：${message}`);
  const label = creating ? APP_REQUEST_LABELS.createDoc : APP_REQUEST_LABELS.saveDoc;
  const detail = creating && (code === API_ERRORS.badPath || status === 400)
    ? message : logRuntimeErrorOrMessage(label, error) || message;
  setEditorStatus(t`${label}失败：${detail}`);
}

function openCreatedDocument({ pathValue: sourcePath, documentType, content }, version) {
  // Keep the persisted file usable even if rebuilding the catalog fails.
  const doc = normalizeDocFromIndex({
    path: sourcePath, sourcePath, name: sourcePath.split('/').pop(), category: documentType,
    content, _sourceCachedText: content, _sourceVersion: version,
  });
  const previous = getDocBySourcePath(sourcePath);
  state.docs = state.docs.filter(item => item !== previous).concat(doc);
  rebuildDocPathCaches(state.docs);
  state.activeCreatePath = sourcePath;
  state.isCreating = false;
  state.isEditing = true;
  state.activePath = doc.path;
  state.activeEditPath = doc.path;
  state.activeEditSource = sourcePath;
  setEditSessionClean(content, version);
  fillSourcePreview(doc, sourcePath);
  applyEditMode(doc, true);
  documentView.metadata(doc);
  setEditorStatus(APP_ERROR_MESSAGES.createSuccess);
  directory.clear();
  state.activeTab = 'all';
  return doc;
}

function showRefreshFailure(error) {
  const detail = logRuntimeErrorOrMessage(APP_REQUEST_LABELS.rebuildIndex, error) || getFriendlyRequestError(error);
  setEditorStatus(t`${APP_REQUEST_LABELS.rebuildIndex}失败：${detail}`);
}

function rebuildIndexForDoc(doc, options) { return editorPreview.rebuild(doc, options); }

function exitEditMode(options = {}) {
  if (isEditorWriteBusy()) return;
  if (!options.skipUnsavedConfirm && isInEditSession() && !confirmDiscardUnsavedChanges(APP_ERROR_MESSAGES.discardUnsavedEditExit)) {
    return;
  }

  if (state.isCreating) {
    state.isCreating = false;
    state.activeEditPath = '';
    state.activeEditSource = '';
    if (state.activePath) {
      const currentDoc = getDocByPath(state.activePath);
      if (currentDoc) {
        setEditorStatus('');
        applyEditMode(currentDoc, false);
        updateEditorForDoc(currentDoc);
        return;
      }
    }
  }

  const doc = getDocByPath(state.activePath);
  if (doc) {
    documentView.content(doc);
  }
  setEditorStatus('');
  applyEditMode(doc, false);
  if (doc) updateEditorForDoc(doc);
  else updateEmptyProject();
}

function updateEmptyProject() {
  if (!state.workspace || state.docs.length || isInEditSession()) return;
  const canCreate = isEditModeActive();
  setEditorPanelVisibility(canCreate);
  setEditButtons({ isEditing: false, isCreating: false, canEdit: false });
  if (editPathEl) editPathEl.textContent = '';
  if (titleEl) titleEl.textContent = state.workspace.name || t('新的作品');
  if (subtitleEl) subtitleEl.textContent = t('从第一份档案开始，建立你的角色、故事与世界。');
  if (contentEl) contentEl.textContent = canCreate ? t('点击“新建文档”，选择类型和模板开始写作。') : (hasEditableBackend() ? t('切换到“编辑”，即可新建第一份文档。') : t('这个项目还没有文档。'));
}

function cacheEditorSource(doc, sourcePath, sourceInfo) {
  doc._editorSource = sourcePath;
  doc._sourceCachedText = sourceInfo.content;
  doc._sourceLastModified = sourceInfo.lastModified || '';
  doc._sourceVersion = sourceInfo.version || '';
}

async function syncDocEditorSource(doc, { conflict = false, current = () => true } = {}) {
  const session = documentSession.token, sourcePath = getSourcePath(doc);
  if (!sourcePath) return null;
  const request = editorReads.source.begin();
  try {
    if (!request.current()) return null;
    const sourceInfo = await fetchEditableSource(sourcePath, request.signal);
    // Reloading the catalog may replace a row without changing its path.
    if (!request.current() || session !== documentSession.token || !isEditModeActive() || state.activePath !== doc.path
      || getDocByPath(doc.path) !== doc || getSourcePath(doc) !== sourcePath || !current()) return null;
    if (sourceInfo?.error) {
      return { error: logRuntimeErrorOrMessage(APP_REQUEST_LABELS.readSource, sourceInfo.error) };
    }
    if (conflict && !sourceInfo.version) return { error: APP_ERROR_MESSAGES.requestInvalidResponse };
    cacheEditorSource(doc, sourcePath, sourceInfo);
    return { sourcePath, content: sourceInfo.content, version: sourceInfo.version };
  } finally {
    request.finish();
  }
}

function updateEditorForDoc(doc) {
  const sourcePath = getSourcePath(doc);
  const canEdit = canUserEditDoc(doc);
  const isCurrentDocEditable = canEdit && isEditModeActive();

  setEditorPanelVisibility(isEditModeActive());
  if (isInEditSession() && (state.isCreating || state.activeEditPath === doc.path)) {
    refreshEditButtons();
    return;
  }
  setEditorStatus('');

  if (!isEditModeActive()) {
    if (editPathEl) {
      editPathEl.textContent = APP_RUNTIME_TEXTS.editPath.browseMode;
    }
    if (editEditorEl) {
      setSourceEditorContent('');
    }
    setEditButtons({
      isEditing: false,
      isCreating: false,
      canEdit: false,
    });
    return;
  }

  if (isCurrentDocEditable) {
    fillSourcePreview(doc, sourcePath);
  } else {
    if (editPathEl) {
      editPathEl.textContent = APP_RUNTIME_TEXTS.editPath.nonEditableDoc;
    }
    if (editEditorEl) {
      setSourceEditorContent('');
    }
  }

  setEditButtons({
    isEditing: state.isEditing && state.activeEditPath === doc.path,
    isCreating: false,
    canEdit,
  });
  syncDocListEditPermissions();
}

const documentView = createDocumentView({
  document, elements: domElements, workspace: () => state.workspace, getDocByPath, selectDoc, t,
  catalog: () => readCatalog(state.docs, state.workspace),
  text: APP_RUNTIME_TEXTS, labels: CATEGORY_LABELS, tags: CATEGORY_TAG,
  draw: {
    banner: renderDocumentBanner, labels: refreshDocumentBannerLabels, cards: getDocumentCards,
    images: getDocumentImages, image: applyImageFallbackChain, metadata: buildCommonCards,
    blocks: renderStructuredBlocks, visible: hasRenderableToken,
  },
  report(context, error) {
    const message = logRuntimeErrorOrMessage(context, error) || getFriendlyRequestError(error);
    setEditorStatus(LIST_UI_TEXT.labels.renderFailedStatus + '：' + message);
    return message;
  },
});

const documentList = createDocumentList({
  document, elements: domElements, state, labels: CATEGORY_LABELS, order: CATEGORY_ORDER,
  text: APP_RUNTIME_TEXTS, language: getLanguage, status: setStatusText,
  lookup: getDocByPath, select: selectDoc, owned: documentView.owned,
  editing: isEditModeActive, canEdit: canUserEditDoc,
  frame: callback => requestAnimationFrame(callback), cancelFrame: id => cancelAnimationFrame(id),
  buttons: {
    group: createDetailsGroup, create: createDocButton, mark: markActiveItem,
    all: getRenderedDocListButtons, reset: resetDocListButtonCache,
    meta: getDocListButtonMeta, version: getDocListButtonCacheVersion,
  },
  parseStatusCode, log: logRuntimeErrorOrMessage, describe: getFriendlyRequestError,
  retry: () => retryLoadData({ forceCacheBust: true }),
});

const indexLoad = createIndexLoadView({
  button: domElements.loadRetryBtnEl, text: LIST_UI_TEXT, list: documentList,
  status: setStatusText, describe: getFriendlyRequestError, refresh: options => loadData(options),
});

function retryLoadData(options) { return indexLoad.retry(options); }

const directory = createDocumentDirectory({
  state, elements: domElements, catalog: readCatalog, index: () => workspaceIndex, list: documentList,
  select: (path, options) => selectDoc(path, options), status: setStatusText, text: LIST_UI_TEXT.status,
  tabs: (counts, change) => renderDirectoryTabs({
    document, element: categoryTabsEl, state, t, defaults: TAB_DEFINITIONS, counts, change,
  }),
  schedule: setTimeout, cancel: clearTimeout,
  search: () => renderFilteredDocs('', { skipTabs: true }),
  loading: indexLoad.active,
});

function renderFilteredDocs(path, options) { directory.render(path, options); }
function syncDocListEditPermissions() { documentList.permissions(); }
function selectDoc(pathValue, options = {}) {
  const doc = getDocByPath(pathValue);
  if (!doc) {
    return;
  }

  const isDifferentDoc = state.activePath !== pathValue;
  if (isDifferentDoc && isEditorWriteBusy() && !options.allowDuringWrite) return;
  const shouldRefreshContent = isDifferentDoc || !documentView.current(doc);
  if (isDifferentDoc && isInEditSession() && !confirmDiscardUnsavedChanges(APP_ERROR_MESSAGES.discardUnsavedSwitchDoc)) {
    return;
  }
  state.activePath = doc.path;
  if (!options.preserveSidebar && window.matchMedia?.('(max-width: 760px)').matches) setEditorSidebarCollapsed(true);

  if (isDifferentDoc) {
    applyEditMode(null, false);
    setEditorStatus('');
  }

  if (!shouldRefreshContent) {
    markActiveItem();
    setModeUi();
    return;
  }

  if (!isInEditSession() && isEditModeActive() && isEditableSourcePath(getSourcePath(doc))) {
    if (doc._sourceCachedText === undefined && !options.deferSourceRead) {
      setEditorStatus(APP_ERROR_MESSAGES.loadingSource);
      syncDocEditorSource(doc)
        .then((result) => {
          if (!result || !isEditModeActive() || state.activePath !== doc.path || getDocByPath(doc.path) !== doc || isInEditSession()) {
            return;
          }
          if (result?.error) {
            setEditorStatus(result.error);
            return;
          }
          fillSourcePreview(doc, getSourcePath(doc));
          setEditorStatus('');
        })
        .catch((error) => {
          if (isEditModeActive() && state.activePath === doc.path && getDocByPath(doc.path) === doc && !isInEditSession()) {
            const message = logRuntimeErrorOrMessage(APP_REQUEST_LABELS.readSource, error) || getFriendlyRequestError(error);
            setEditorStatus(t`${APP_REQUEST_LABELS.readSource}失败：${message}`);
          }
        });
    }
  }

  try {
    documentView.show(doc);
    updateEditorForDoc(doc);
    setModeUi();
    markActiveItem();
  } catch (error) {
    documentView.failure(error);
  }
}

const projectLifecycle = createProjectLifecycle({
  reads: editorReads,
  mount: mountEditor,
  detect: async signal => normalizeEditBackendState(await detectEditBackendAvailability({
    capabilitiesUrl: DOC_CAPABILITIES_URL, healthUrl: DOC_HEALTH_URL, signal,
    requestTimeoutMs: CAPABILITIES_REQUEST_TIMEOUT_MS, requestLabel: APP_REQUEST_LABELS.detectEditCapability,
  })),
  capabilities(detection) {
    detectedEditBackendState = detection;
    state.editBackendAvailable = detection.available;
    studioSystem?.updateCapabilities(detection.payload);
    studioSystem?.refreshMedia();
  },
  loading: indexLoad.loading,
  async read({ forceCacheBust }, signal) {
    const { payload, lastError, attempts } = await loadDocIndexPayload({
      indexUrlCandidates: catalogUrls(DATA_INDEX_URL, location.href), signal, forceCacheBust: Boolean(forceCacheBust),
      requestTimeoutMs: DATA_INDEX_REQUEST_TIMEOUT_MS, requestLabel: APP_REQUEST_LABELS.loadDocIndex,
    });
    if (!payload) throw enrichRequestError(lastError, attempts, APP_RUNTIME_TEXTS.runtimeContext.indexLoadFailed);
    return payload;
  },
  // Conflict reloads verify the identity of the accepted catalog row.
  normalize: normalizeDocFromIndex,
  observe: () => ({
    workspace: state.workspace,
    creatingType: state.isCreating ? state.activeCreateType : '',
    protected: isInEditSession() || isEditorWriteBusy() || sceneScript.dirty,
    editingSource: state.isEditing && !state.isCreating ? state.activeEditSource || getSourcePath(getActiveDoc()) : '',
    activePath: state.activePath, activeEditPath: state.activeEditPath, blockDraftSourcePath: inputs.blockPath, baseline: documentSession.saved,
  }),
  restoreBaseline(doc, baseline) {
    doc._sourceCachedText = baseline.content;
    doc._sourceVersion = baseline.version;
  },
  invalidate(session) {
    if (session) invalidateEditorLoads();
    else {
      editorReads.source.cancel();
      editorReads.navigation.cancel();
    }
  },
  commit: commitProjectIndex,
  present: presentProjectIndex,
  error(code) {
    if (code === 'invalid-index') return new Error(APP_RUNTIME_TEXTS.runtimeContext.indexFormatInvalid);
    if (code === 'missing-type') return new Error(t('新目录中缺少正在使用的文档类型，已保留草稿。请恢复该类型或结束编辑后再刷新。'));
    if (code === 'workspace-mismatch') return new Error(workspaceMismatchMessage());
    return new Error(t('新目录中找不到正在编辑的文件，已保留当前内容。请结束编辑后重新加载。'));
  },
  failed(error, options) {
    indexLoad.failed(error, options);
    if (projectLifecycle.mismatch) {
      setEditorStatus(workspaceMismatchMessage());
      refreshEditButtons();
    }
    logRuntimeErrorOrMessage(APP_REQUEST_LABELS.loadDocIndex, error);
  },
});

// No callbacks between installing the project, the lookup tables and the
// selected row. Modules may synchronously request another refresh.
function commitProjectIndex({ workspace, docs, index, selection, generatedAt, switched }) {
  state.workspace = workspace;
  state.docs = docs;
  workspaceIndex = index;
  if (selection) {
    inputs.remap(selection.blockDraftSourcePath);
    state.activePath = selection.activePath;
    state.activeEditPath = selection.activeEditPath;
    state.activeEditSource = selection.activeEditSource;
  } else if (switched) {
    state.activePath = '';
    state.activeTab = 'all';
  }
  state.generatedAt = generatedAt;
  for (const key of Object.keys(CATEGORY_LABELS)) delete CATEGORY_LABELS[key];
  for (const type of workspace?.documentTypes || []) {
    Object.defineProperty(CATEGORY_LABELS, type.id, { value: type.label, configurable: true, enumerable: true, writable: true });
  }
  documentView.reset();
}

function presentProjectIndex(options, current, switched) {
  creation.refreshTemplates(current);
  if (!current()) return;
  inputs.cancelFields();
  if (!current()) return;
  directory.reset(switched);
  if (switched || (state.activePath && !state.docs.length && !isInEditSession())) {
    state.activePath = '';
    documentView.reset(true);
    setSourceEditorContent('');
    if (!current()) return;
  }
  state.generatedStatus = APP_ERROR_MESSAGES.generatedStatusTemplate(formatTime(state.generatedAt));
  indexLoad.ready();
  if (switched) diagnostics.clear();
  creation.options();
  studioSystem?.updateProject(state.workspace);
  if (!current()) return;
  renderFilteredDocs(switched ? '' : options.preferredPath || state.activePath, {
    preferredSourcePath: switched ? '' : options.preferredSourcePath, allowDuringWrite: options.allowDuringWrite,
  });
  updateEmptyProject();
  syncDocListEditPermissions();
}

function loadData(preferredPath = '', options = {}) {
  const args = preferredPath && typeof preferredPath === 'object' ? preferredPath : { preferredPath, ...options };
  return projectLifecycle.refresh({
    preferredPath: normalizeDisplayValue(args.preferredPath || ''),
    preferredSourcePath: normalizeDisplayValue(args.preferredSourcePath || ''),
    forceCacheBust: Boolean(args.forceCacheBust), isRetryAttempt: Boolean(args.isRetryAttempt),
    allowDuringWrite: args.allowDuringWrite === true, throwOnError: args.throwOnError,
  });
}

function initApp(options) {
  return projectLifecycle.start(options);
}

function editorTools() {
  const sourcePorts = createEditorSourcePorts({
    readEditor: readSceneEditor, digestBytes, writeDraft: sceneDrafts.writeDraft, focus: sceneDrafts.focus,
  });
  const behaviorSourceHost = createSceneBehaviorSourceHost({
    ...sourcePorts.behavior(() => ({
      available: projectLifecycle.has('sceneBehaviorAuthoring'), audioTracksAvailable: projectLifecycle.has('sceneAudioDirectory'),
      animationClipsAvailable: projectLifecycle.has('sceneAnimationDirectory'), referencesAvailable: projectLifecycle.has('sceneBehaviorReferences'),
    })),
    inspect: payload => inspectSceneBehaviorAuthoring(payload),
    inspectAudioDirectory: payload => inspectSceneAudioDirectory(payload),
    inspectReferenceDirectory: payload => inspectSceneBehaviorReferenceDirectory(payload),
    inspectAnimationDirectory: payload => inspectSceneAnimationDirectory(payload),
  });
  const audioSourceHost = createSceneAudioSourceHost({
    ...sourcePorts.audio(() => ({ available: true, resourcesAvailable: projectLifecycle.has('sceneAudioCreation'), usageAvailable: projectLifecycle.has('sceneAudioUsage') })),
    readAudioBytes: readSceneAudioBytes,
    inspect: payload => inspectSceneAudioCreation(payload),
    inspectUsage: payload => inspectSceneAudioUsage(payload),
  });
  const animationSourceHost = createSceneAnimationSourceHost({
    ...sourcePorts.animation(() => ({
      available: typeof supportsStudioCoreSceneAnimation === 'function' && supportsStudioCoreSceneAnimation(),
      targetsAvailable: projectLifecycle.has('sceneAnimationTargets'), usageAvailable: projectLifecycle.has('sceneAnimationUsage'),
    })),
    inspectTargets: payload => inspectSceneAnimationTargets(payload),
    inspectUsage: payload => inspectSceneAnimationUsage(payload),
  });
  const physicsSourceHost = createScenePhysics2DSourceHost({
    ...sourcePorts.physics(() => ({
      available: typeof supportsStudioCoreScenePhysics2D === 'function' && supportsStudioCoreScenePhysics2D(),
      targetsAvailable: projectLifecycle.has('scenePhysics2DTargets'), spaceAvailable: projectLifecycle.has('scenePhysics2DSpace'),
    })),
    inspectTargets: payload => inspectScenePhysics2DTargets(payload),
    inspectSpace: payload => inspectScenePhysics2DSpace(payload),
  });
  const animationStateScriptSourceHost = createAnimationStateScriptSourceHost({
    ...sourcePorts.animationStateScript(() => ({
      available: typeof supportsStudioCoreAnimationStateTable === 'function' && supportsStudioCoreAnimationStateTable(),
    })),
  });
  const scriptUsageSourceHost = createScriptUsageSourceHost({
    ...sourcePorts.scriptUsage(() => ({ available: projectLifecycle.has('scriptUsage') })),
    inspectUsage: payload => inspectScriptUsage(payload),
    navigateSource: (source, { isCurrent }) => openScriptUsageSource(source, { isCurrent }),
  });
  sceneScriptReturnHost = createSceneScriptReturnHost({ getContext: sceneScript.context, openSource: sceneScript.open });
  return {
    inputMap: { getContext: inputMapContext, applyDraft: applyInputMapDraft, assemblyReturn: { getContext: assemblyInputMapReturnContext } },
    scripts: {
      getContext: creation.context, createDraft: sceneCreators.script,
      editStateTable: animationStateScriptSourceHost, usage: scriptUsageSourceHost,
      sceneReturn: {
        host: sceneScriptReturnHost, inspect: inspectSceneBehaviorCreation,
        existing: {
          inspect: inspectSceneBehaviorDirectory,
          prepare: (request, options) => sceneScript.prepare(request, behaviorSourceHost, options),
          restore: sceneScript.restore, release: sceneScript.release,
        },
      },
    },
    compositionCreate: { getContext: creation.context, createDraft: sceneCreators.composition },
    sceneAudio: audioSourceHost,
    sceneAnimation: animationSourceHost,
    scenePhysics2D: physicsSourceHost,
    sceneBehaviors: { ...behaviorSourceHost, inspect: payload => inspectSceneBehaviorAuthoring(payload) },
  };
}

function mountFilmEditor() {
  if (editActionsEl && !filmEditor) filmEditor = setupFilmEpisodeEditor({
    host: editActionsEl,
    setRenderBusy(busy) { filmRenderBusy = busy; refreshEditButtons(); },
    getContext() {
      if (!isEditModeActive() || !isInEditSession() || state.editInputMode !== 'source') return null;
      const creating = state.isCreating, doc = getActiveDoc();
      if ((creating ? state.activeCreateType : doc?.category) !== 'episode') return null;
      return { creating, workspace: state.workspace, busy: isEditorBusy(false), filmRenderAvailable: projectLifecycle.has('filmRender'), filmDeliveryAvailable: projectLifecycle.has('filmDelivery'), content: getSourceEditorContent(),
        path: creating ? getCreateInputPath() : getSourcePathKey(doc), version: documentSession.baseline.version,
        baseline: documentSession.baseline.content, token: [documentSession.token, inputs.epoch, documentSession.epoch, documentSession.baseline.version].join(':') };
    },
    applyDraft(content) {
      setSourceEditorContent(content);
      refreshEditSessionDirtyState(); refreshEditButtons();
      setEditorStatus(t('单集已应用到原文草稿，请保存文档。'));
    },
  });
}

function editorModulePorts() {
  const drafts = sceneDraftPorts(sceneDrafts, editorPreview);
  const scene = {
    has: projectLifecycle.has, openAuthorSource,
    references: payload => inspectSceneBehaviorReferenceDirectory(payload),
    audio: payload => inspectSceneAudioDirectory(payload),
    animation: payload => inspectSceneAnimationDirectory(payload),
    getContext: () => ({
      workspace: state.workspace, editable: isEditModeActive() && !projectLifecycle.mismatch, dirty: state.editHasUnsavedChanges,
      creating: state.isCreating, busy: isEditorBusy(),
      nonWorldBusy: Boolean(filmRenderBusy || leselangBusy || state.isSaving || state.isRebuilding || state.isImportingMedia || state.isExporting
        || state.isConfiguringProject || state.isLoadingSource || state.isLoadingTemplate || state.isLoadingFields),
      path: canonicalizeSourcePath(getSourcePath(getActiveDoc())),
      sceneDraftPath: state.isEditing && !state.isCreating ? canonicalizeSourcePath(state.activeEditSource) : '',
      sceneDraftWritable: state.isEditing && !state.isCreating && state.editInputMode === 'source' && state.editHasUnsavedChanges,
      compositionSourceWritable: state.isEditing && !state.isCreating && state.editInputMode === 'source',
      sceneDraftToken: editorPreview.token(),
    }),
  };
  return createEditorModulePorts({
    tools: editorTools(), scene,
    spatial: drafts.spatial,
    setWorldBusy(busy) { state.isMutatingWorld = busy; refreshEditButtons(); },
    build: {
      ...drafts.build,
      applied: async result => {
        const sourcePath = result.changes?.[0]?.sourcePath || result.object?.documentRefs?.[0]?.sourcePath || '';
        await rebuildDocIndex({ rebuildUrl: DOC_REBUILD_URL, sourceFilter: result.changes?.length !== 1 || ['relation.add', 'resource.bind'].includes(result.changes[0]?.kind) ? '' : toRebuildFilter(sourcePath), requestTimeoutMs: DATA_INDEX_REQUEST_TIMEOUT_MS });
        await loadData(state.activePath, { preferredSourcePath: sourcePath, forceCacheBust: true, allowDuringWrite: true, throwOnError: true });
      },
      openSource: openBuildSource,
      connectRepair(openReview) {
        buildRepairController = setupBuildRepair({
          container: docEditorWrapEl, textarea: editEditorEl, openReview,
          clearDiagnostic: () => sourceDiagnosticController?.clear(),
          getContext: () => ({
            workspaceId: state.workspace?.id, path: canonicalizeSourcePath(state.activeEditSource),
            session: documentSession.token, epoch: documentSession.epoch, interaction: sourceInteractionEpoch, version: documentSession.baseline.version,
            editing: isEditModeActive() && state.isEditing && !state.isCreating && state.activeEditPath === state.activePath,
            sourceMode: state.editInputMode === 'source', dirty: state.editHasUnsavedChanges,
            busy: isEditorBusy(), saving: state.isSaving,
          }),
        });
        return buildRepairController;
      },
    },
    world: {
      // Initial load has no workspace yet. A legacy catalog may use null.
      isProjectReady: () => state.workspace !== undefined && !projectLifecycle.mismatch,
      openSource: sourceNavigator.openDocument, applied: handleWorldApplied,
    },
    control: {
      getContext: leselangControlContext,
      setBusy(busy) { leselangBusy = busy === true; refreshEditButtons(); },
      request: (payload, options) => requestLeselangControl(payload, options),
    },
    project: {
      getContext: () => ({
        workspace: state.workspace, editable: isEditModeActive() && !projectLifecycle.mismatch,
        dirty: state.editHasUnsavedChanges, creating: state.isCreating, busy: isEditorBusy(),
      }),
      document() {
        const doc = getActiveDoc();
        return { path: getSourcePath(doc), title: doc?.title || doc?.name || '' };
      },
      configuring(busy) { state.isConfiguringProject = busy; refreshEditButtons(); },
      exporting(busy) { state.isExporting = busy; refreshEditButtons(); },
      async refresh(rebuild) {
        if (rebuild) await rebuildDocIndex({ rebuildUrl: DOC_REBUILD_URL, sourceFilter: '', requestTimeoutMs: DATA_INDEX_REQUEST_TIMEOUT_MS });
        await loadData(state.activePath, { forceCacheBust: true, allowDuringWrite: rebuild, throwOnError: true });
      },
    },
    media: {
      isEditable: () => isInEditSession() && isEditModeActive(),
      isBusy: isEditorBusy,
      getContext: mediaDraftContext,
      setBusy: (busy) => { state.isImportingMedia = busy; refreshEditButtons(); },
      insertText: insertMediaText,
      replaceSource: replaceMediaDraftSource,
      changed: refreshEditSessionDirtyState,
      status: setEditorStatus,
    },
  });
}

function bindEditorPage() {
  onLanguageChange(refreshLanguageUi);
  renderEditorLabels(document, APP_RUNTIME_TEXTS, true);
  setStatusText(LIST_UI_TEXT.status.initializing);
  documentList.message(LIST_UI_TEXT.status.initializingList);
  if (editEditorEl) {
    const source = { textarea: editEditorEl, container: docEditorWrapEl, getContext: sourceEditorContext };
    setupSourceHistory(source);
    sourceIndentationController = setupSourceIndentation(source);
    sourcePositionController = setupSourcePosition(source);
    sourceSearchController = setupSourceSearch(source);
    sourceDiagnosticController = setupSourceDiagnostic({
      ...source, getContext: () => ({ ...sourceEditorContext(), visible: isEditModeActive() && isInEditSession() && state.editInputMode === 'source' }),
    });
  }
  bindEditorEvents({ window, document, elements: domElements }, {
    inSession: isInEditSession, sidebar: setEditorSidebarCollapsed,
    toggleSidebar: () => setEditorSidebarCollapsed(!state.isSidebarCollapsed),
    search: directory.input, beginComposition: directory.begin, endComposition: directory.end,
    clearSearch: directory.clearSearch,
    retry: retryLoadData, clearErrors: diagnostics.clear, inspectError: diagnostics.inspect,
    toggleEdit() {
      if (!isEditModeActive() || state.isCreating) return;
      const doc = getActiveDoc();
      if (!doc) return;
      if (state.isEditing && state.activeEditPath === doc.path) exitEditMode();
      else if (canUserEditDoc(doc)) void enterEditMode();
    },
    create: enterCreateMode, cancel: exitEditMode,
    save: () => { if (isEditModeActive()) void saveCurrentDoc(); },
    rebuild() {
      const doc = getActiveDoc();
      if (isEditModeActive() && doc && !state.isEditing) void rebuildIndexForDoc(doc);
    },
    async mode(mode) {
      if (mode === 'edit' && !state.editBackendAvailable) {
        setEditorStatus(getEditModeUnavailableText());
        if (!await detectEditBackend()) return;
        setModeUi();
        if (!state.editBackendAvailable) return setEditorStatus(getEditModeUnavailableText());
      }
      setMode(mode, { persist: true });
    },
    inputMode: inputs.change, typeChanged: creation.typeChanged, pathChanged: creation.pathChanged,
    pathKeydown: handleCreatePathKeydown, sourceChanged: handleSourceInput,
    blockChanged(target) {
      if (!isInEditSession()) return;
      inputView.resize(target);
      refreshEditSessionDirtyState();
    },
    conflict: resolveSaveConflictAction, interaction: markSourceInteraction,
    resize: resizeBlockEditors, keydown: handleWindowKeydown,
    error: error => logRuntimeErrorOrMessage(APP_RUNTIME_TEXTS.runtimeContext.globalError, error),
    rejection: error => logRuntimeErrorOrMessage(APP_RUNTIME_TEXTS.runtimeContext.unhandledPromise, error),
    pending: () => ({ dirty: state.editHasUnsavedChanges, parked: sceneScript.dirty, writing: isEditorWriteBusy() }),
  });
}

async function mountEditor(options) {
  const ports = editorModulePorts();
  mountFilmEditor();
  studioSystem = await setupStudioSystem({ settings: options.settings, features: options.features, ports });
  bindEditorPage();
  resetDocEditorState();
  creation.options(true);
  setEditorPanelVisibility(false);
  try {
    await detectEditBackend();
    setMode(resolveInitialMode());
    await loadData();
  } catch (error) {
    const message = logRuntimeErrorOrMessage(APP_RUNTIME_TEXTS.runtimeContext.init, error) || getFriendlyRequestError(error);
    setStatusText(`${LIST_UI_TEXT.status.initFailed}：${message}`);
    documentList.message(LIST_UI_TEXT.status.initListFailure);
    if (modeStateEl) {
      modeStateEl.textContent = LIST_UI_TEXT.status.initFailed;
    }
    console.error('[doc-site] initApp failed', error);
  }
  documentSession.observe(options.onDraftChange || null);
  return { captureDraft: captureEditorDraft, restoreDraft: restoreEditorDraft, isBusy: isEditorBusy };
}

// Read-only diagnostics for future workspace panels. The composition root
// detaches this DTO; callers receive no controller, port or author content.
function getStudioSystemSnapshot() { return studioSystem?.snapshot() ?? null; }

export { initApp, getStudioSystemSnapshot };
