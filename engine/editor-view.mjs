import { editorActivity } from './editor-session.mjs';

const action = (visible, blocked) => ({ visible, enabled: visible && !blocked });

// Project editor state into a snapshot. No document text, controller, or
// project reference is needed by a view. A read may be interrupted by
// changing modes or cancelling creation. A write must keep those exits closed.
export function editorViewState(state, {
  hasDocument = false, canEdit = false, canUseBlocks = false,
  isEditing = state.isEditing, isCreating = state.isCreating,
  rendering = false, automation = false,
} = {}) {
  const { busy, writing } = editorActivity(state, rendering, automation);
  const available = Boolean(state.editBackendAvailable);
  const editMode = available && state.mode === 'edit';
  const creating = editMode && Boolean(isCreating);
  const editing = editMode && !creating && Boolean(isEditing);
  const session = editing || creating;
  const editable = editMode && Boolean(canEdit);
  const input = session ? state.editInputMode || 'source' : null;
  const modeStatus = !available ? 'unavailable' : !editMode ? 'browse'
    : !hasDocument ? 'editNoDoc' : editable ? 'editActive' : 'editDocReadonly';
  const progress = !writing ? null : rendering || state.isExporting ? 'export'
    : state.isImportingMedia ? 'media' : state.isRebuilding ? 'rebuild' : 'save';

  return {
    busy, writing, progress, editMode, modeStatus, session, editing, creating, input,
    collapsed: Boolean(state.isSidebarCollapsed),
    browseEnabled: !writing, editModeEnabled: available && !writing,
    create: action(editMode && !session, busy),
    edit: action(editable && !creating, busy),
    rebuild: action(editable && !session, busy),
    save: action(session, busy || (creating && !state.isCreatePathValid)),
    cancel: action(creating, writing),
    pathEnabled: creating && !busy,
    typeEnabled: creating && !writing,
    sourceEnabled: session && !busy,
    blocksEnabled: editing && !busy && Boolean(canUseBlocks),
    fieldsEnabled: session && !busy,
  };
}
