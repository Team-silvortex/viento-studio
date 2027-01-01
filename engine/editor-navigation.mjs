import { canonicalizeSourcePath, getSourcePath } from './editor-workspace.mjs';
import { sourceLocationSelection } from './source-location.mjs';

const text = value => typeof value === 'string' ? value : '';

// Capture data now. Authority stays live through the caller's callbacks.
export function sourceTarget(path, { location, author, diagnostic } = {}) {
  const sourcePath = canonicalizeSourcePath(path);
  const range = location?.sourceRange;
  const mode = location?.previewDraft === true ? 'draft' : author ? 'author'
    : range || diagnostic ? 'saved' : 'document';
  return Object.freeze({
    mode, sourcePath,
    matches: mode === 'author' || sourcePath === canonicalizeSourcePath(location?.sourcePath),
    propertyPath: typeof location?.propertyPath === 'string' ? location.propertyPath : undefined,
    sourceRevision: text(author ? author.sourceRevision : location?.sourceRevision),
    sourceRange: range && Object.freeze({
      encoding: range.encoding, propertyPath: range.propertyPath, exact: range.exact, start: range.start, end: range.end,
    }),
    diagnostic: diagnostic && typeof diagnostic === 'object' ? Object.freeze({
      code: text(diagnostic.code), severity: text(diagnostic.severity) || 'error',
      messageKey: text(diagnostic.messageKey), detail: text(diagnostic.detail).slice(0, 8192),
    }) : null,
  });
}

function diagnosticAt(target, selection) {
  if (!target.diagnostic) return null;
  return Object.freeze({
    ...target.diagnostic, sourcePath: target.sourcePath, propertyPath: text(target.propertyPath),
    sourceRevision: /^sha256:[a-f0-9]{64}$/.test(target.sourceRevision) ? target.sourceRevision : '',
    status: selection.status,
    ...(selection.status === 'exact' ? { range: Object.freeze({ start: selection.start, end: selection.end }) } : {}),
  });
}

// A modal can temporarily block the handoff. Once focus begins, recheck the
// session because focus handlers may synchronously replace the document.
export function sourceFocus({ current, blocked, focus, reveal }) {
  let consumed = false;
  return () => {
    if (consumed || blocked() || !current()) return false;
    consumed = true;
    focus();
    if (blocked() || !current()) return false;
    reveal();
    return true;
  };
}

// The caller owns a result until its dialog closes. The editor owns selection
// afterwards. Both phases must still refer to the same navigation and input.
export function createSourceNavigator(host) {
  let latest;
  function claim() {
    const id = Symbol(), interaction = host.interaction();
    latest = id;
    host.reads.cancel();
    return () => latest === id && host.interaction() === interaction;
  }

  function destination(path) {
    const doc = host.bySource(path);
    return doc && host.byPath(doc.path) === doc && canonicalizeSourcePath(getSourcePath(doc)) === path ? doc : null;
  }

  function openDocument(path) {
    const key = canonicalizeSourcePath(path), doc = destination(key);
    if (!doc) return false;
    const current = claim();
    if (!current() || destination(key) !== doc) return false;
    host.select(doc, false);
    return current() && host.active(doc) && destination(key) === doc;
  }

  async function draft(target, current, approved) {
    if (!target.matches || !current()) return false;
    const source = host.draft(target.sourcePath);
    if (!source) return false;
    if (!source.available) return host.notice('draft-mode');
    const owns = () => current() && source.current();
    const read = host.reads.begin();
    let revision;
    try {
      revision = await read.wait(() => host.revision(source.content));
      if (!read.current() || !approved() || !owns()) return false;
    } finally { read.finish(); }
    const selection = sourceLocationSelection(source.content, target, revision);
    if (selection.status !== 'exact') return host.notice(selection.status === 'stale' ? 'draft-stale' : 'draft-unavailable');
    return host.present(target, selection, null, owns);
  }

  function verify(path, current, read) {
    return read.wait(async () => {
      const info = await host.read(path, read.signal);
      if (!current() || info?.error || typeof info?.content !== 'string') return null;
      const revision = await host.revision(info.content);
      return current() ? { info, revision } : null;
    });
  }

  async function open(path, { location, author, diagnostic, isCurrent = () => true, stepCurrent, beforeSelect } = {}) {
    const target = sourceTarget(path, { location, author, diagnostic });
    const { objectId, lookup } = author ?? {};
    // A host may synchronously navigate while evaluating an approval.
    // A refused action must not cancel the request already in progress.
    const previous = latest;
    const approved = () => typeof isCurrent === 'function' && isCurrent();
    if (!approved() || previous !== latest || beforeSelect !== undefined
      && (!stepCurrent || !author || typeof beforeSelect !== 'function')) return false;
    if (target.mode === 'draft') return draft(target, claim(), approved);
    let doc = host.bySource(target.sourcePath);
    if (!doc && !stepCurrent) throw new Error('Source document is unavailable');
    if (doc ? destination(target.sourcePath) !== doc || objectId && doc.id !== objectId
      : !objectId || typeof lookup !== 'function' || typeof host.adopt !== 'function') return false;
    const sourcePath = doc ? getSourcePath(doc) : target.sourcePath, current = claim();
    const matches = () => current() && (doc ? (!objectId || doc.id === objectId)
      && destination(target.sourcePath) === doc && getSourcePath(doc) === sourcePath
      : !host.bySource(target.sourcePath));
    const valid = () => approved() && matches();
    let verified;
    if (stepCurrent) {
      // Do not retire the current editor until the next document is verified.
      // Retire this read before select() invalidates the previous edit session.
      const ready = () => stepCurrent() && valid() && host.ready(sourcePath) && !host.dirty();
      if (!target.matches || !ready()) return false;
      const read = host.reads.begin();
      try {
        // A registration can arrive after an external edit. Pin its row
        // first, then verify the file once before publishing either.
        let row;
        if (!doc) {
          row = structuredClone(await read.wait(() => lookup(read.signal)));
          if (!read.current() || !ready() || row?.id !== objectId || row.sourcePath !== sourcePath) return false;
        }
        verified = await verify(sourcePath, () => read.current() && ready(), read);
        if (!read.current() || !verified || verified.revision !== target.sourceRevision || !ready()) return false;
        // A projected default can change independently of the scene text.
        // Keep the previous editor until that dependency is verified too.
        if (beforeSelect && (await read.wait(beforeSelect) !== true || !read.current() || !ready())) return false;
        if (row) {
          doc = host.adopt(row, verified.info);
          if (!doc) return false;
        }
      } finally { read.finish(); }
    }
    if (!valid()) return false;
    host.select(doc, target.mode !== 'document');
    if (!valid() || !host.active(doc)) return false;
    if (target.mode === 'document') return true;
    const fail = reason => {
      host.notice(reason === 'dirty' ? 'dirty' : author ? 'author-unavailable' : 'unavailable');
      return !author;
    };
    if (host.dirty()) return fail('dirty');
    if (!target.matches || !host.ready(sourcePath)) return fail();

    const read = host.reads.begin();
    const editor = host.loading(read.signal);
    if (!editor) { read.finish(); return false; }
    const owns = () => matches() && host.active(doc) && editor.current();
    const live = () => approved() && read.current() && owns();
    try {
      if (!live()) return false;
      if (!verified) verified = await verify(sourcePath, () => live() && !host.dirty(), read);
      if (!live()) return false;
      if (host.dirty()) return fail('dirty');
      if (!verified || author && verified.revision !== target.sourceRevision) return fail();
      const { info, revision } = verified;
      const selection = author ? { status: 'source' } : sourceLocationSelection(info.content, target, revision);
      if (!editor.activate(doc, sourcePath, info, Boolean(stepCurrent))) return false;
      const unchanged = () => owns() && !host.dirty() && host.editing(doc, info.content);
      if (!live() || !unchanged()) return false;
      return host.present(target, selection, diagnosticAt(target, selection), unchanged);
    } catch {
      if (!live()) return false;
      return fail(host.dirty() ? 'dirty' : 'unavailable');
    } finally {
      read.finish();
      editor.finish();
    }
  }
  return Object.freeze({ claim, open, openDocument });
}
