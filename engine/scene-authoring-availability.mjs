// Host offers and World commands are separate requirements. Neither implies
// workspace write access, a valid scene or permission to publish a change.
const ports = Object.freeze({
  'scene.update': null,
  'behavior.create': 'sceneBehaviorCreation',
  'audio.create': 'sceneAudioCreation',
  'animation.create': 'sceneAnimationCreation',
  'physics2d.create': 'scenePhysics2DCreation',
  'camera2d.create': 'sceneCamera2DAuthoring',
  'hud2d.create': 'sceneHUD2DAuthoring',
});
export const SCENE_AUTHOR_COMMANDS = Object.freeze(Object.keys(ports));

// The built-in document host and local CLI implement these same services.
// Other hosts supply their own explicit command list and inspection ports.
export function sceneAuthoringHost() {
  return { semanticProjection: true, semanticCommands: [
    'property.set', 'changeset.apply', 'object.create', 'scene.create', 'behavior.create', 'audio.create',
    'animation.create', 'physics2d.create', 'camera2d.create', 'hud2d.create', 'projection.create',
    'projection.update', 'scene.update', 'relation.add', 'resource.bind', 'world.recover',
  ], ...Object.fromEntries(Object.values(ports).filter(Boolean).map(key => [key, true])) };
}

export function sceneAuthoringAvailability(host, local = true) {
  const commands = host?.semanticProjection === true && Array.isArray(host.semanticCommands) ? host.semanticCommands : [];
  return SCENE_AUTHOR_COMMANDS.map(command => {
    const port = ports[command];
    let reason = null;
    if (!commands.includes(command)) reason = 'command-unavailable';
    else if (port && host[port] !== true) reason = 'service-unavailable';
    else if (!local && (command === 'camera2d.create' || command === 'hud2d.create')) reason = 'local-access-required';
    return { command, reason };
  });
}
