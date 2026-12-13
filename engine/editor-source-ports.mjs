// Each tool gets a fresh observation. Its own host still checks ownership,
// dependencies and revisions before a draft handoff. Keep the row identity
// for stale-response checks, but never expose the editor session or baseline.
import { editorSourceSelection } from './editor-workspace.mjs';

export function createEditorSourcePorts({ readEditor, digestBytes, writeDraft, focus }) {
  const digest = value => digestBytes(new TextEncoder().encode(value));
  function observe() {
    const row = readEditor();
    const { document, creating, busy, loadToken, draftEpoch, contentEpoch, generation, content, baseline } = row;
    const token = [loadToken, draftEpoch, generation, contentEpoch].filter(value => value !== undefined).join(':');
    return {
      ...editorSourceSelection(row), document, token, content, baseline: baseline.content, version: baseline.version,
      creating, busy,
    };
  }

  // Optional capabilities are live and specific to a host. Never merge the
  // supplied object into the observation or let it override source ownership.
  function reader(format, capabilities, keys) {
    return {
      digest,
      getState() {
        const state = observe(), flags = capabilities();
        if (format === 'json') state.sourceJSON = /\.json$/i.test(state.sourcePath);
        else state.sourceTXT = /\.txt$/i.test(state.sourcePath);
        for (const key of keys) state[key] = flags[key] === true;
        return state;
      },
    };
  }
  const draft = (tool, port) => ({ ...port, writeDraft: content => writeDraft(tool, content), focus });
  return {
    behavior: flags => draft('behavior', reader('json', flags, ['available', 'audioTracksAvailable', 'animationClipsAvailable', 'referencesAvailable'])),
    audio: flags => draft('audio', { ...reader('json', flags, ['available', 'resourcesAvailable', 'usageAvailable']), digestBytes }),
    animation: flags => draft('animation', reader('json', flags, ['available', 'targetsAvailable', 'usageAvailable'])),
    physics: flags => draft('physics', reader('json', flags, ['available', 'targetsAvailable', 'spaceAvailable'])),
    animationStateScript: flags => draft('animation', reader('txt', flags, ['available'])),
    scriptUsage: flags => reader('txt', flags, ['available']),
  };
}
