import { editorSourceSelection } from './editor-workspace.mjs';

// Read the editor once per observation. The private identity includes silent
// text replacements and catalog changes, even if the path and bytes match.
export function createSceneSource({ readEditor, digest }) {
  let previous, serial = 0;

  function observe() {
    const row = readEditor();
    const { document, loadToken, draftEpoch, editPath, creating, busy, content, dirty } = row;
    const { sourcePath, editable } = editorSourceSelection(row);
    const baseline = row.baseline?.content, version = row.baseline?.version;
    const identity = editable ? [
      row.workspace, row.generation, document, editPath, sourcePath,
      loadToken, row.contentEpoch, content, baseline, version, dirty,
    ] : null;
    if (identity ? !previous || identity.some((value, i) => value !== previous[i]) : previous) serial++;
    previous = identity;
    const token = [loadToken, draftEpoch, serial].join(':');
    return { document, loadToken, sourcePath, editable, creating, busy, content, baseline, version,
      dirty, sourceJSON: /\.json$/i.test(sourcePath), token, authorToken: 'author:' + token };
  }

  function context(author) {
    const s = observe();
    return { editable: s.editable, creating: s.creating, busy: s.busy,
      sourceJSON: s.sourceJSON, sourcePath: s.sourcePath, sourceToken: author ? s.authorToken : s.token };
  }

  const readable = s => s.editable && !s.busy;
  async function getScene3DSourceSnapshot() {
    const s = observe();
    if (!readable(s) || !s.sourceJSON) return null;
    return { sourcePath: s.sourcePath, token: s.token, content: s.content };
  }

  // A retained owner is internal to the editor. Only the smaller source
  // snapshots below cross a tool boundary.
  function capture(path, { spatial = false, dirty = false } = {}) {
    const s = observe();
    if (!readable(s) || (path !== undefined && path !== s.sourcePath)
      || spatial && !s.sourceJSON || dirty && !s.dirty) return null;
    return s;
  }

  function current(owner) {
    const s = capture(owner.sourcePath);
    return Boolean(s && s.authorToken === owner.authorToken);
  }

  async function verified(owner, spatial, owns = () => current(owner)) {
    const { sourcePath, content, baseline, version } = owner;
    const baseSourceRevision = 'sha256:' + await digest(baseline);
    if (!owns() || (version?.startsWith('sha256:') && version !== baseSourceRevision)) return null;
    if (!spatial) return { sourcePath, baseSourceRevision, content };
    const sourceRevision = 'sha256:' + await digest(content);
    if (!owns()) return null;
    return { sourcePath, token: owner.authorToken, baseSourceRevision, sourceRevision, content };
  }

  async function getScene3DTransformSourceSnapshot() {
    const owner = capture(undefined, { spatial: true });
    return owner && verified(owner, true);
  }

  return {
    scene3DSourceContext: () => context(false), getScene3DSourceSnapshot,
    scene3DTransformSourceContext: () => context(true), getScene3DTransformSourceSnapshot,
    capture, current, verified,
  };
}
