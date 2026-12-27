import { setupSceneCreate } from './app-scene-create.js';
import { setupSceneBehaviorCreate } from './app-scene-behavior-create.js';
import { setupSceneAudioCreate } from './app-scene-audio-create.js';
import { setupSceneAnimationCreate } from './app-scene-animation-create.js';
import { setupScenePhysics2DCreate } from './app-scene-physics2d-create.js';
import { setupSceneCamera2D } from './app-scene-camera2d.js';
import { setupSceneHUD2D } from './app-scene-hud2d.js';
import { inspectScenePhysics2DCreation, inspectSceneAnimationCreation, inspectSceneAudioCreation, inspectSceneBehaviorCreation } from './app-scene-inspection.js';
import { requestSceneAuthorDocument, requestWorldCommand } from './app-doc-service.js';

// One mounted dialog per author tool. Each launcher owns its own command list,
// busy state, navigation and post-save refresh. Borrowing a closed dialog does
// not transfer the other launcher's capabilities or any suspended script draft.
export function setupSceneAuthorTools() {
  const slots = new Map();
  function mount(owner, id, dialogId, setup, inspect) {
    if (!setup) return;
    const slot = { owner, id, dialogId, busy: false, suspended: false };
    const scene = id === 'scene.create';
    const documentRequest = payload => (slot.owner.ports.requestDocument ?? requestSceneAuthorDocument)(payload);
    function getContext() {
      const context = slot.owner.ports.getContext(slot.id);
      return { ...context, busy: slot.busy ? context.nonWorldBusy !== false : Boolean(context.busy) };
    }
    slot.editor = setup({
      getContext,
      setBusy(value) {
        slot.busy = value === true;
        slot.owner.ports.setBusy(slot.busy);
      },
      applied: result => slot.owner.ports.applied(result, slot.id, slot.sceneId || getContext().sceneId),
      openSource: (path, options) => slot.owner.ports.openSource?.(path, options) ?? false,
      command: payload => requestWorldCommand(payload),
      inspect: inspect || (sceneId => documentRequest({ action: id.split('.')[0] + '-inspect', sceneId })),
      request: documentRequest,
      get requestScriptCreation() { return slot.owner.ports.requestScriptCreation; },
      get getReferences() { return slot.owner.ports.getReferences; },
      get getAudioTracks() { return slot.owner.ports.getAudioTracks; },
      get getAnimationClips() { return slot.owner.ports.getAnimationClips; },
    });
    slots.set(id, slot);
    if (scene) slots.set('scene.update', slot);
    slot.refresh = () => {
      const commands = slot.owner.commands;
      const enabled = scene ? commands.includes('scene.create') || commands.includes('scene.update') : commands.includes(id);
      slot.editor.setAvailable(enabled, commands);
    };
  }

  function connect(ports) {
    const owner = { ports, commands: [] };
    if (!slots.size) {
      mount(owner, 'scene.create', 'sceneCreateDialog', setupSceneCreate);
      mount(owner, 'behavior.create', 'sceneBehaviorCreateDialog', typeof setupSceneBehaviorCreate === 'function' && setupSceneBehaviorCreate,
        input => inspectSceneBehaviorCreation(input));
      mount(owner, 'audio.create', 'sceneAudioCreateDialog', typeof setupSceneAudioCreate === 'function' && setupSceneAudioCreate,
        input => inspectSceneAudioCreation(input));
      mount(owner, 'animation.create', 'sceneAnimationCreateDialog', typeof setupSceneAnimationCreate === 'function' && setupSceneAnimationCreate,
        input => inspectSceneAnimationCreation(input));
      mount(owner, 'physics2d.create', 'scenePhysics2DCreateDialog', typeof setupScenePhysics2DCreate === 'function' && setupScenePhysics2DCreate,
        input => inspectScenePhysics2DCreation(input));
      mount(owner, 'camera2d.create', 'sceneCamera2DDialog', typeof setupSceneCamera2D === 'function' && setupSceneCamera2D);
      mount(owner, 'hud2d.create', 'sceneHUD2DDialog', typeof setupSceneHUD2D === 'function' && setupSceneHUD2D);
    }
    const editors = new Set(slots.values());
    const behavior = slots.get('behavior.create');
    function setAvailable(commands = []) {
      owner.commands = [...commands];
      for (const slot of editors) if (slot.owner === owner) slot.refresh();
    }
    function open(command, sceneId = '') {
      const slot = slots.get(command);
      if (!slot || !owner.commands.includes(command) || slot.suspended) return false;
      for (const editor of editors) if (editor.busy || document.getElementById(editor.dialogId)?.open) return false;
      const context = ports.getContext(command);
      if (!context.visible || !context.editable || context.dirty || context.creating || context.busy
        || command !== 'scene.create' && (!sceneId || context.sceneId !== sceneId)) return false;
      slot.owner = owner; slot.id = command; slot.sceneId = sceneId;
      slot.refresh();
      if (command === 'scene.create') return slot.editor.open();
      if (command === 'scene.update') return slot.editor.open(sceneId, { mode: 'edit' });
      return slot.editor.open(sceneId);
    }
    return Object.freeze({
      setAvailable, open,
      suspendForScript(intent) {
        if (behavior?.owner !== owner || !ports.requestScriptCreation) return false;
        const ticket = behavior.editor.suspendForScript(intent);
        if (ticket) behavior.suspended = true;
        return ticket;
      },
      async resumeFromScript(ticket, options) {
        if (behavior?.owner !== owner || !behavior.suspended) return false;
        const restored = await behavior.editor.resumeFromScript(ticket, options);
        if (restored) behavior.suspended = false;
        return restored;
      },
      discardSuspended(ticket) {
        if (behavior?.owner !== owner || !behavior.suspended || !behavior.editor.discardSuspended(ticket)) return false;
        behavior.suspended = false;
        return true;
      },
    });
  }
  return Object.freeze({ connect });
}
