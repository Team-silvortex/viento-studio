// One observer per mounted editor. The capability and the session can
// change independently of the displayed text. Keep only identity and
// revision markers here, never author text or a draft object.
export function createEditorControlContext({ state, session, inputEpoch, generation, available, editable, busy }) {
  let previous = null, serial = 0;
  return function read() {
    const draft = session.current();
    const granted = available(), canEdit = editable();
    // A passive preview fills the same textarea as the editor. Only an
    // active draft owns that input. Navigation and grants are always tracked.
    const draftInput = draft.editing || draft.creating ? inputEpoch() : null;
    const next = [generation(), state.workspace, state.activePath, state.activeEditPath, state.activeEditSource,
      state.mode, session.token, draftInput, draft.baseline.version, session.epoch, draft.epoch, granted, canEdit];
    if (!previous || next.some((value, index) => value !== previous[index])) {
      previous = next;
      serial++;
    }
    return {
      available: granted, editable: canEdit, busy: busy(),
      dirty: Boolean(state.editHasUnsavedChanges || draft.dirty), creating: Boolean(state.isCreating),
      sourceToken: 'leselang:' + serial,
    };
  };
}
