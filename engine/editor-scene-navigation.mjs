import { createScene3DSourceLocation, scene3DSourceDisplaySelection } from './scene3d-navigation.mjs';
import { sourceFocus } from './editor-navigation.mjs';

// The preview can move the selection. It receives no proposal validator,
// draft replacement, save or backend operation.
export function createSceneNavigation(source, view) {
  return async function locateScene3DSource(snapshot, { instanceId, isCurrent = () => true } = {}) {
    const owner = source.capture(undefined, { spatial: true });
    if (!owner || typeof isCurrent !== 'function') return false;
    let location;
    try { location = createScene3DSourceLocation(snapshot, instanceId); } catch { return false; }
    const matches = row => row && row.sourcePath === location.sourcePath && row.token === location.token
      && row.content === location.content;
    const value = view.value();
    if (!matches(owner) || typeof value !== 'string') return false;

    const claimed = view.claim();
    const owns = () => claimed() && source.current(owner) && view.value() === value;
    const approved = () => isCurrent() === true && owns();
    if (!approved()) return false;
    const snapshotNow = await source.getScene3DSourceSnapshot();
    if (!approved() || !matches(snapshotNow)) return false;

    let selection;
    try { selection = scene3DSourceDisplaySelection(location, value); } catch { return false; }
    const row = value.slice(0, selection.start).split('\n').length - 1;
    const reveal = view.selection(selection, row);
    if (!approved()) return false;
    reveal();
    view.located(location.propertyPath);
    return Object.freeze({ located: true, focus: sourceFocus({
      current: owns, blocked: view.blocked, focus: view.focus, reveal() { reveal(); view.scroll(); },
    }) });
  };
}
