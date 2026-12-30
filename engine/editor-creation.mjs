import { getSourcePath } from './editor-workspace.mjs';
import { createEditorTemplates } from './editor-templates.mjs';

// One creation session serves the chooser, recovered files and prepared
// script/composition drafts. The ordinary save coordinator owns publication.
export function createDocumentCreation(host) {
  const { state, paths, form, session, inputs } = host;
  let generation = 0, previous;
  const path = () => paths.normalizeCreatePathValue(form.value());
  const complete = value => paths.ensureMarkdownLikeExtension(value, state.activeCreateType);

  const templates = createEditorTemplates({
    slot: host.slot,
    source: type => ({ path: paths.getCreateTemplateContentPath(type), content: paths.getCreateTemplate(type)?.content }),
    read: host.read,
    current: type => state.isCreating && state.activeCreateType === type && !session.current().dirty,
    busy(value) {
      state.isLoadingTemplate = value;
      if (value) host.controls();
      else host.refresh();
    },
    apply(type, content, error) {
      inputs.replace(content);
      host.clean(content);
      host.notice(error ? 'template-error' : 'template', error);
    },
    failed: error => host.notice('read-error', error),
  });

  // Keep the original new-document or recovery caller waiting for the
  // current template, even if the retired transport ignores cancellation.
  let pending;
  function applyTemplate(type) {
    const attempt = { type, token: session.token };
    pending = attempt;
    return new Promise((resolve, reject) => {
      attempt.resume = resolve;
      templates.apply(type).then(resolve, reject);
    }).finally(() => {
      if (pending === attempt) pending = null;
    });
  }

  function refreshTemplates(current) {
    const attempt = state.isLoadingTemplate && pending;
    templates.reset();
    if (attempt && pending === attempt && current() && session.token === attempt.token
      && state.isCreating && state.activeCreateType === attempt.type && !session.current().dirty) {
      attempt.resume(applyTemplate(attempt.type));
    }
  }

  function options(initial = false) {
    const preferred = initial ? form.stored() : form.selected();
    const type = paths.normalizeCreateType(state.isCreating ? state.activeCreateType : preferred || state.activeCreateType);
    state.activeCreateType = type;
    form.options(type);
  }

  function reset() {
    state.activeCreatePath = '';
    state.isCreatePathValid = true;
    state.activeCreateType = paths.getCreateTypeDisplayList()[0];
    form.reset(state.activeCreateType);
  }

  function assign(value, options) {
    const result = paths.validateCreatePath(value, state.activeCreateType);
    state.activeCreatePath = result.value;
    state.isCreatePathValid = result.isValid;
    form.path(state.activeCreateType, result, options);
    return result;
  }

  function validate(showStatus = false, saving = false, options) {
    if (!state.isCreating) return { isValid: true, value: path(), message: '' };
    const before = state.activeCreatePath;
    const value = path();
    const result = assign(saving && paths.validateCreatePath(value, state.activeCreateType).isValid ? complete(value) : value, options);
    if (showStatus) host.pathStatus(result, before !== result.value);
    form.saveEnabled(host.saveEnabled());
    host.changed();
    if (before !== result.value) host.media();
    return result;
  }

  function pathChanged(typing = false) {
    if (!state.isCreating) return;
    inputs.pathChanged();
    // Validate the eventual target on each keystroke without trimming the
    // space between two words before the author can type the second one.
    validate(true, false, { preserveInput: typing });
  }

  function choose(type, value) {
    state.activeCreateType = type;
    form.showType(type);
    assign(value, { newDraft: true });
  }

  function initialize(type, value) {
    host.invalidate();
    inputs.reset();
    state.isEditing = state.isCreating = true;
    state.activeEditPath = '__new__';
    state.activeEditSource = state.activeEditSourceVersion = '';
    choose(type, value);
    // Never expose the previously selected document as a recovery draft
    // while the new template is in flight.
    inputs.replace('');
    host.clean('');
    form.open();
    host.open();
  }

  async function select(rawType, { referenceSourcePath, loadTemplate = true } = {}) {
    if (!state.isCreating || host.writing()) return null;
    const type = paths.normalizeCreateType(rawType);
    const reference = referenceSourcePath || getSourcePath(host.doc());
    const value = paths.getSuggestedCreatePath(reference, type);
    inputs.cancelFields();
    if (state.editInputMode !== 'source') inputs.select('source', { focus: false });
    choose(type, value);
    if (loadTemplate) {
      inputs.replace('');
      host.clean('');
      if (!await applyTemplate(type)) return null;
    }
    if (!state.isCreating || state.activeCreateType !== type) return null;
    form.remember(type);
    return { type, path: value };
  }

  async function enter() {
    if (!host.editable() || host.busy() || state.isCreating) return;
    if (state.isEditing) {
      if (!host.discard('create')) return;
      host.close();
    }
    const doc = host.doc();
    const type = paths.getCreateDefaultTypeFromActiveContext({
      tab: state.activeTab, category: doc?.category, stored: form.stored(),
    });
    const reference = host.canEdit(doc) ? getSourcePath(doc) : '';
    initialize(type, paths.getSuggestedCreatePath(reference, type));
    const opened = session.token;
    if (!await applyTemplate(type) || opened !== session.token || !state.isCreating || state.activeCreateType !== type) return;
    form.remember(type);
    validate();
    form.start();
    return opened;
  }

  function typeChanged() {
    if (!state.isCreating) return;
    host.changed();
    if (host.writing() || !host.discard('type')) return form.showType(state.activeCreateType);
    return select(form.selected());
  }

  function context() {
    const content = state.isCreating || state.isEditing ? inputs.content() : '';
    const documentRoot = paths.getProjectDocumentsPath();
    const documentTypes = (state.workspace?.documentTypes || []).map(({ id, label }) => ({ id, label }));
    const editable = host.editable() && state.editBackendAvailable && [2, 3].includes(state.workspace?.version);
    const dirty = Boolean(state.editHasUnsavedChanges || (state.isCreating || state.isEditing) && content !== session.baseline.content);
    const busy = Boolean(host.busy()), creating = Boolean(state.isCreating);
    const observed = [state.workspace, host.doc(), state.activePath, state.activeEditPath, state.editInputMode,
      session.token, content, session.baseline.content, session.baseline.version, creating && path(), state.activeCreateType,
      editable, busy, dirty, creating, documentRoot, JSON.stringify(documentTypes)];
    if (!previous || observed.some((value, index) => value !== previous[index])) {
      generation++;
      previous = observed;
    }
    return { editable, busy, dirty, creating, sourceToken: 'create:' + generation, documentRoot, documentTypes };
  }

  function prepared({ sourcePath, documentType, content }, message) {
    // The caller has already verified its proposal. Generated content must
    // remain dirty relative to a blank file until the author saves it.
    initialize(documentType, sourcePath);
    form.remember(documentType);
    inputs.replace(content);
    validate();
    host.refresh();
    host.status(message);
    form.start();
    const receipt = context().sourceToken;
    let focused = false;
    return Object.freeze({ applied: true, sourcePath, content, focus() {
      if (focused || context().sourceToken !== receipt || !host.editable() || !state.isCreating || host.busy()
        || inputs.content() !== content || path() !== sourcePath || state.activeCreateType !== documentType) return false;
      focused = form.focus();
      return focused;
    } });
  }

  return {
    path, complete, assign, validate, options, reset, pathChanged, typeChanged, select, enter, context, prepared,
    refreshTemplates,
    load: type => templates.load(paths.normalizeCreateType(type)),
    relabel: () => form.relabel(state.activeCreateType, state.isCreating),
  };
}
