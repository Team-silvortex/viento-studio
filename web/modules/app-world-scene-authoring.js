import { t } from '../i18n/index.js';

const sceneLabels = {
  'scene.update': '编辑二维场景', 'behavior.create': '添加场景行为', 'audio.create': '场景声音设置',
  'animation.create': '场景动画', 'physics2d.create': '场景物理', 'camera2d.create': '运行主相机', 'hud2d.create': '场景 HUD',
};
const unavailable = {
  'command-unavailable': '此工程未启用该命令', 'service-unavailable': '缺少对应的编辑服务',
  'local-access-required': '仅限本机编辑器',
};

// A launcher can offer a dialog, never bypass its read, review or save checks.
// Retain the saved selection independently of the editor's transient busy flag.
export function setupWorldSceneAuthoring({ sceneAuthorTools, getState, getContext, setBusy, refresh, openAuthorSource,
  getReferences, getAudioTracks, getAnimationClips, close, create, node }) {
  let commands = [], offers = [], session = 0, owner = null;
  const current = () => {
    const state = getState(), context = getContext();
    return owner && state.visible && state.generation === owner.generation && state.world?.id === owner.worldId
      && state.world.revision === owner.revision && context.workspace === owner.workspace
      && (owner.command === 'scene.create' || state.selectedId === owner.sceneId);
  };
  const tools = sceneAuthorTools?.connect({
    getReferences, getAudioTracks, getAnimationClips,
    getContext(command) {
      const context = getContext(), state = getState();
      return { ...context, session: String(session), visible: Boolean(current() && command === owner.command),
        sceneId: state.selectedId, sourceToken: context.sceneDraftToken,
        dirty: Boolean(context.dirty || state.draft), nonWorldBusy: Boolean(context.nonWorldBusy || state.busy),
        busy: Boolean(context.busy || state.busy) };
    },
    setBusy,
    async applied(result, command, sceneId) {
      const active = owner;
      if (!current()) throw new Error('The World selection changed.');
      const target = command === 'scene.create' ? result?.object?.id || result?.changes?.[0]?.objectId : sceneId;
      await refresh(result, target);
      const state = getState();
      if (owner !== active || !state.visible || state.generation !== active.generation
        || state.world?.id !== active.worldId || state.selectedId !== target) throw new Error('Refresh the saved scene.');
      active.revision = state.world.revision;
      active.workspace = getContext().workspace;
    },
    async openSource(path, options = {}) {
      const active = owner;
      const isCurrent = () => active === owner && current() && (options.isCurrent?.() ?? true);
      if (!openAuthorSource || !isCurrent()) return false;
      const opened = await openAuthorSource(path, { ...options, isCurrent });
      if (!opened || !isCurrent()) return false;
      close();
      opened.focus?.();
      return true;
    },
  });
  function reason(command) {
    if (!commands.includes(command)) return 'command-unavailable';
    if (command === 'scene.create') return null;
    const offer = offers.find(item => item.command === command);
    return offer ? offer.reason : 'service-unavailable';
  }
  function canOpen() {
    const state = getState(), context = getContext();
    return tools && state.visible && !state.busy && !state.draft && [2, 3].includes(state.world?.sourceWorkspaceVersion)
      && (!context.workspace || context.workspace.id === state.world?.projectId)
      && context.editable && !context.busy && !context.dirty && !context.creating;
  }
  function open(command, sceneId = '') {
    const state = getState();
    if (!canOpen() || reason(command) || sceneId && sceneId !== state.selectedId) return;
    session++;
    owner = { command, generation: state.generation, sceneId, worldId: state.world.id,
      revision: state.world.revision, workspace: getContext().workspace };
    void tools.open(command, sceneId);
  }
  function updateCreate() {
    create.hidden = !tools || !commands.includes('scene.create') || !getContext().editable;
    create.disabled = !canOpen();
  }
  create.addEventListener('click', () => open('scene.create'));
  function configure(nextCommands, rows) {
    commands = nextCommands;
    offers = rows;
    tools?.setAvailable(commands.filter(command => (command === 'scene.create' || Object.hasOwn(sceneLabels, command)) && !reason(command)));
    updateCreate();
  }
  function render(panel, result, owns) {
    if (!tools || !result.authoring.length) return;
    const heading = node('h4', t('场景创作'));
    const group = node('div', '', 'world-scene-tools');
    for (const item of result.authoring) {
      const blocked = item.reason || reason(item.command);
      const label = t(sceneLabels[item.command]);
      const button = node('button', label, 'doc-btn doc-btn-ghost');
      button.type = 'button'; button.dataset.authorCommand = item.command;
      button.disabled = Boolean(blocked || !canOpen());
      if (blocked) button.append(node('small', t(unavailable[blocked])));
      button.addEventListener('click', () => {
        if (!blocked && owns()) open(item.command, result.objectId);
      });
      group.append(button);
    }
    panel.append(heading, group);
    if (!canOpen()) panel.append(node('p', t('请进入编辑模式，并先处理当前草稿或待提交的修改。')));
  }
  return { configure, updateCreate, render };
}
