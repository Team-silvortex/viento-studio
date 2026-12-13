import path from 'node:path';

// The preview workflows must run with zero execution tools, even when the
// parent is running the engine suite. serve() merges the parent's environment
// a second time, so deleting keys only from this copy would reintroduce them.
export function previewEnvironment(appRoot, root, temporary) {
  const env = { ...process.env, VIENTO_APP_ROOT: appRoot, VIENTO_WORKSPACE_ROOT: root,
    XDG_CACHE_HOME: path.join(temporary, 'cache'), XDG_CONFIG_HOME: path.join(temporary, 'config'),
    XDG_DATA_HOME: path.join(temporary, 'data'), VIENTO_EXECUTION_BACKEND: undefined,
    VIENTO_GODOT_BIN: undefined, VIENTO_BEVY_BIN: undefined, VIENTO_BEVY_RUST_CARGO: undefined };
  delete env.VIENTO_SESSION_TOKEN;
  delete env.VIENTO_PREFERENCES_PATH;
  return env;
}
