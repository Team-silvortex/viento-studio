import { bindWorkloadFields } from './workload-fields.mjs';
import { createFieldRule } from './leselang-field-rule.mjs';
import { bindTemplateRules } from './template-rule-binding.mjs';
import { isRequestLimited } from './service-error.mjs';
import { createBlockDraft, serializeBlockDraft, serializeSourceDraft, insertedLineEndings } from './source-draft.mjs';
import { canonicalizeSourcePath, getSourcePath } from './editor-workspace.mjs';

// The active surface owns the live values. Keep the original line endings
// alongside them, even when a host normalizes every textarea to LF.
export function createEditorInput(host) {
  const { state, view, slot } = host;
  let original = '', epoch = 0, blocks = null, blockPath = '', fieldPath = '';
  let fieldReturn = null, blockReturn = null;
  const active = () => state.isEditing || state.isCreating;
  const canUseBlocks = doc => Boolean(doc && !state.isCreating && host.editable());
  let insertedLines = null;
  const encode = (value, hints = insertedLines) => serializeSourceDraft(original, value, undefined, hints);
  const source = () => encode(view.source());
  const target = () => canonicalizeSourcePath(state.isCreating ? host.createPath() : getSourcePath(host.doc()));
  const type = () => state.isCreating ? state.activeCreateType : host.doc()?.category;

  function replace(content) {
    original = content;
    insertedLines = null;
    blockReturn = null;
    epoch++;
    view.replace(content);
  }

  function content() {
    // A preview may sample the session before its field view is mounted.
    if (state.editInputMode === 'fields') return view.fields()?.content() ?? source();
    if (state.editInputMode === 'blocks' && blocks) return serializeBlockDraft(blocks, view.values());
    return source();
  }

  function commit(content) {
    // Save advances the session's revision, not the native undo history.
    // As long as this control produced the saved bytes, use the same
    // line-ending map for every undo/redo until the control is replaced.
    if (!active() || source() !== content) {
      original = content;
      insertedLines = null;
    }
    if (state.editInputMode === 'fields') view.fields()?.commit();
  }

  // A structured insertion may add a comma far from the new entries.
  // Express both changes as one native edit, leaving the undo baseline
  // intact. Only use it if the source control can reproduce the exact bytes.
  function mediaSourceEdit(content) {
    if (state.editInputMode !== 'source') return null;
    const before = view.source(), after = content.replace(/\r\n?/g, '\n');
    let start = 0, end = before.length, nextEnd = after.length;
    while (start < end && start < nextEnd && before[start] === after[start]) start++;
    while (end > start && nextEnd > start && before[end - 1] === after[nextEnd - 1]) { end--; nextEnd--; }
    const projected = encode(after);
    const hints = insertedLineEndings(projected, content, insertedLines, { before, after, start });
    let accept;
    if (projected !== content || hints !== insertedLines) {
      if (encode(after, hints) !== content || encode(before, hints) !== encode(before)) return null;
      const owner = epoch;
      accept = () => {
        if (epoch === owner && state.editInputMode === 'source' && view.source() === after) insertedLines = hints;
      };
    }
    return { start, end, text: after.slice(start, nextEnd), accept };
  }

  function renderBlocks(doc) {
    blocks = createBlockDraft(source());
    blockPath = doc.path;
    view.renderBlocks(blocks.blocks);
  }

  // A blank line typed inside a block is indistinguishable from a separator
  // after parsing. Keep the original inputs only while both views still agree.
  function canResumeBlocks(doc) {
    if (!blockReturn || !blocks || blockPath !== doc.path || blockReturn.session !== host.session()
      || blockReturn.path !== target() || blockReturn.bytes !== source()) return false;
    const values = view.values();
    return values.length === blocks.blocks.length && serializeBlockDraft(blocks, values) === blockReturn.bytes;
  }

  function reset() {
    state.editInputMode = 'source';
    blocks = null;
    blockReturn = null;
    fieldReturn = null;
    blockPath = fieldPath = '';
    view.clear();
  }

  function select(mode, options = {}) {
    if (!active()) {
      reset();
      host.status('');
      host.idle();
      return;
    }
    const doc = options.doc || host.doc();
    const previous = state.editInputMode;
    const showFields = mode === 'fields' && view.fields() && (options.fieldReady || previous === 'fields');
    const next = showFields ? 'fields' : mode === 'blocks' && canUseBlocks(doc) ? 'blocks' : 'source';
    if (previous === 'fields' && next !== previous) view.fields()?.stopRule?.();
    if (previous !== next && previous !== 'source') {
      // A visit without edits must not turn the pending source draft into
      // the newline baseline for native undo. Still retire old view tokens.
      const edited = content();
      if (previous === 'fields') {
        fieldReturn = { session: host.session(), path: fieldPath, documentType: type(), baseline: host.baseline(), bytes: edited };
      }
      if (edited === source()) epoch++;
      else replace(edited);
      // Source and Fields are both valid detours. An actual replacement
      // retires this snapshot, even if a later edit spells the same text.
      if (previous === 'blocks') {
        blockReturn = { session: host.session(), path: target(), bytes: edited };
      }
    }
    const resuming = next === 'blocks' && previous !== next && canResumeBlocks(doc);
    if (next === 'blocks') blockReturn = null;
    state.editInputMode = next;
    if (next === 'blocks' && !resuming && (previous !== next || blockPath !== doc.path || !blocks)) renderBlocks(doc);
    if (next === 'source') {
      host.status(mode === 'blocks' ? host.labels.granularEditUnavailable : '');
    }
    host.changed();
    host.controls();
    if (next === 'source' && options.focus !== false) view.focusSource();
    if (next === 'blocks') {
      view.resizeAll();
      if (resuming && options.focus !== false) view.focusBlock();
    }
  }

  function cancelFields() {
    if (!state.isLoadingFields) return;
    slot.cancel();
    state.isLoadingFields = false;
    host.status('');
    host.controls();
  }

  async function fields() {
    if (!active() || !host.editable() || host.busy() || state.editInputMode === 'fields') return;
    if (state.isCreating && !host.checkPath()) return;
    const path = target(), documentType = type(), bytes = content();
    const session = host.session(), mode = state.editInputMode, start = epoch;
    const request = slot.begin();
    // A new file can have identical bytes, even in a different parser.
    const current = () => request.current() && active() && host.editable() && host.session() === session
      && state.editInputMode === mode && epoch === start && path === target() && type() === documentType && bytes === content();
    if (!request.current()) return;
    state.isLoadingFields = true;
    host.controls();
    host.fieldStatus('loading');
    let opened = false;
    try {
      if (!current()) return;
      const model = await host.readFields(bytes, path, documentType, request.signal);
      if (!current()) return;
      // A save in another mode replaces the baseline even for identical bytes.
      const revisit = Boolean(fieldReturn && fieldReturn.session === session && fieldReturn.path === path
        && fieldReturn.documentType === documentType && fieldReturn.baseline === host.baseline());
      const reuse = revisit && fieldReturn.bytes === bytes;
      fieldReturn = null;
      view.loadFields(bytes, model, { revisit, reuse });
      fieldPath = path;
      select('fields', { fieldReady: true });
      opened = true;
      host.status('');
    } catch (error) {
      if (current()) host.fieldStatus('failed', error);
    } finally {
      if (request.finish()) {
        state.isLoadingFields = false;
        if (!opened) host.fieldStatus('finished');
        host.refresh();
        if (opened && state.editInputMode === 'fields') view.focusFields();
      }
    }
  }

  // The field surface retains its input identity and baselines. Only the
  // selected slots can be replaced in one synchronous handoff to that surface.
  function workload(passive = false) {
    const surface = view.fields(), session = host.session(), start = epoch;
    const creating = state.isCreating, baseline = host.baseline();
    const path = target(), documentType = type();
    const owner = () => active() && host.editable() && !host.busy() && state.editInputMode === 'fields'
      && creating === state.isCreating && baseline === host.baseline()
      && host.session() === session && start === epoch && fieldPath === path && path === target()
      && documentType === type() && surface === view.fields();
    if (!surface?.capture || !owner()) return null;
    const capture = surface.capture({ passive });
    if (!capture) return null;
    const current = () => owner() && capture.current();
    // A fresh source read never updates the editor cache or rebases an
    // author's dirty values. Saving still owns its normal lock and conflict UI.
    async function verifySource(signal) {
      if (creating) return true;
      const info = await host.readBaseline(path, signal);
      // A temporary request limit does not imply an external edit. The
      // author can explicitly retry, which reads the baseline again.
      if (isRequestLimited(info?.error)) throw info.error;
      return Boolean(info?.version && info.version === baseline.version && info.content === baseline.content);
    }
    const draft = bindWorkloadFields({ ...capture, current, verifySource,
      readFields: (content, signal) => host.readFields(content, path, documentType, signal) });
    const rules = bindTemplateRules(capture.model, draft);
    function follow({ binding, allowed, control, release }) {
      if (!current() || !allowed()) return null;
      if (binding.template) binding = rules.binding(binding.template.id);
      // A field edit invalidates this particular capture, but not the
      // document mount. Every pass binds a fresh, complete revision.
      return surface.follow?.(binding, notify => createFieldRule({
        binding, control, notify, current: () => owner() && allowed(),
        capture: indices => {
          const snapshot = workload(true);
          return binding.template ? snapshot?.rules?.select(binding.template.id) : snapshot?.select(indices);
        },
      }), release);
    }
    return Object.freeze({ ...draft, rules, focus: capture.focus, follow });
  }

  function change(mode) {
    if (!active() || !host.editable() || host.busy()) return;
    if (mode === 'fields') return fields();
    if (state.isCreating ? mode !== 'source' : !host.doc()) return;
    select(mode);
  }

  function pathChanged() {
    cancelFields();
    if (state.editInputMode === 'fields' && fieldPath !== target()) select('source', { focus: false });
  }

  return {
    content, source, commit, replace, select, change, fields, workload, reset, cancelFields, pathChanged, canUseBlocks,
    validate: (focus = true) => state.editInputMode !== 'fields' || Boolean(view.fields()?.validate(focus)),
    get epoch() { return epoch; },
    get blockPath() { return blockPath; },
    remap(path) { blockPath = path; },
    mediaSourceEdit,
    replaceMedia(value) {
      replace(value);
      if (state.editInputMode === 'blocks') { renderBlocks(host.doc()); view.resizeAll(); }
    },
  };
}
