import { validInputMapDestination, createInputMapSource } from './input-map-creation.mjs';
import { canonicalizeSourcePath, editorSourceSelection, getSourcePathKey } from './editor-workspace.mjs';
import { inspectProjectInputMap } from './project-input-map.mjs';
import { renderInputMap } from './input-map-source.mjs';
import { suggestBindingRemoval } from './input-map-bindings.mjs';
import { suggestMissingInput } from './input-map-action.mjs';

export function reviewInputMap(owner, { actions, path, type }) {
  if (owner.mode === 'create') return { before: '', after: createInputMapSource(owner, { actions, path, type }) };
  const before = owner.mode === 'edit' ? owner.content : '';
  if (owner.mode === 'edit' && !before) throw Error('Expected an existing input map.');
  return { before, after: renderInputMap(actions, before) };
}

function conflict() {
  throw Object.assign(Error('Input map no longer owns this editor session.'), { errorCode: 'input_map_authoring_conflict' });
}

// Keep bytes and row references private to the editor. The return panel
// needs only an opaque identity and readiness, never the source itself.
function observation(prefix) {
  let last, generation = 0;
  return values => {
    if (!last || values.some((value, index) => value !== last[index])) {
      last = values;
      generation++;
    }
    return prefix + generation;
  };
}

export function createEditorInputMap(host) {
  const mapToken = observation('input-map:'), returnToken = observation('assembly-return:');
  let applying = false;

  function identity(row) {
    return [row.generation, row.workspace, row.document, row.editPath, row.source, row.mode,
      row.loadToken, row.draftEpoch, row.contentEpoch, row.baseline.version, row.content];
  }

  function getContext({ create = false } = {}) {
    const row = host.readEditor(), form = host.creationContext();
    const { sourcePath, editable } = editorSourceSelection(row);
    let canEdit = false;
    if (!create && editable && !row.busy && sourcePath === getSourcePathKey(row.document) && /\.json$/i.test(sourcePath)) {
      try { inspectProjectInputMap(row.content); canEdit = true; } catch {}
    }
    const canCreate = row.canEdit && form.editable && !form.busy && !form.dirty && !form.creating;
    const mode = canEdit ? 'edit' : canCreate ? 'create' : '';
    // A toolbar refresh may observe Edit while the assembly picker observes
    // Create. They share an editor generation but cannot exchange approvals.
    const token = mapToken([...identity(row), form.sourceToken, sourcePath, row.canEdit]) + ':' + mode;
    return { mode, token, path: canEdit ? sourcePath : '', content: canEdit ? row.content : '',
      documentRoot: form.documentRoot, documentTypes: form.documentTypes };
  }

  // A repair can prefill the ordinary form only for the saved source that
  // owns this diagnostic. No authority to save travels with the suggestion.
  function suggestRepair(diagnostic, plan) {
    if (!diagnostic) return null;
    const owner = getContext(), row = host.readEditor();
    if (owner.mode !== 'edit' || row.dirty || row.busy || row.baseline?.version !== diagnostic.sourceRevision
      || owner.path !== diagnostic.sourcePath || row.baseline?.content !== owner.content) return null;
    const hint = plan(diagnostic, owner.content);
    if (!hint || getContext().token !== owner.token) return null;
    return Object.freeze({ token:owner.token, path:owner.path, actionName:hint.actionName, key:hint.key,
      ...(hint.checkpointAction ? { checkpointAction:hint.checkpointAction } : {}) });
  }
  const suggestMissing = diagnostic => diagnostic?.propertyPath === '/actions'
    ? suggestRepair(diagnostic, suggestMissingInput) : null;
  const suggestRemoval = diagnostic => diagnostic?.code?.endsWith('_shared')
    ? suggestRepair(diagnostic, suggestBindingRemoval) : null;

  function applyDraft(proposal, { isCurrent = () => true } = {}) {
    if (applying || !proposal || typeof isCurrent !== 'function') conflict();
    applying = true;
    try {
      // A host callback may synchronously change the editor or the supplied proposal.
      const { mode, token, before, content, sourcePath, documentType } = proposal;
      const owner = getContext({ create: mode === 'create' });
      if (!owner.mode || owner.mode !== mode || owner.token !== token) conflict();
      inspectProjectInputMap(content);
      if (mode === 'create') {
        if (before !== '' || !validInputMapDestination(owner, sourcePath, documentType)) conflict();
      } else if (before !== owner.content || sourcePath !== owner.path) conflict();
      if (isCurrent() !== true) conflict();
      const live = getContext({ create: mode === 'create' });
      if (live.token !== token || live.mode !== mode) conflict();
      if (mode === 'create') return host.prepare({ sourcePath, documentType, content });

      host.replace(content);
      const accepted = getContext().token;
      let focused = false;
      return Object.freeze({ applied: true, sourcePath, content, focus() {
        const now = getContext();
        if (focused || now.mode !== 'edit' || now.token !== accepted || now.path !== sourcePath || now.content !== content) return false;
        focused = true;
        host.focus();
        return true;
      } });
    } finally { applying = false; }
  }

  function returnContext() {
    const row = host.readEditor(), form = host.creationContext();
    // Own assembly reads toggle World busy. Independent editor work invalidates a return.
    return { editable: row.canEdit && form.editable, busy: form.busy, dirty: form.dirty, creating: form.creating,
      nonWorldBusy: host.nonWorldBusy(), workspaceId: row.workspace?.id || '',
      sourceToken: returnToken([...identity(row), canonicalizeSourcePath(row.source || getSourcePathKey(row.document))]) };
  }

  return Object.freeze({ getContext, applyDraft, suggestMissing, suggestRemoval, assemblyReturn: Object.freeze({ getContext: returnContext }) });
}
