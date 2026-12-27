import * as op from '../../engine/leselang-operations.mjs';
import { example } from './leselang-example.js';

const stateExample = (title, operation, args = {}) => example(title, 'behavior.state_values.' + operation, {
  source_object_id: '', parameters: JSON.stringify({ action_name: 'ui_accept', state_values_json: '{"score":0,"health":100}' }), ...args,
});
const menuExample = (title, operation, values, page) =>
  example(title, 'behavior.creation.menu.' + operation, { scene_object_id: '', assembly_object_id: '', ...values }, page);
// Use a local fragment as a starting point. The author supplies the scene
// and assembly IDs and can replace the fragment with an existing menu.
function buttonExample(title, operation, args, pair = false) {
  const items = [{ id: 'finish', label: 'Exit', command: 'finish' }];
  if (pair) items.push({ id: 'resume', label: 'Continue', command: 'resume' });
  return example(title, 'behavior.menu.' + operation, {
    scene_object_id: '', assembly_object_id: '',
    parameters: JSON.stringify({ display_mode: 'paused', items_json: JSON.stringify(items) }), ...args,
  });
}

export const sceneScopes = {
  [op.LESELANG_ANIMATION_SCOPE]: {
    title: '动画创建',
    hint: '只读取已保存的场景。创建提案前请核对实例编号，确认应用后才会保存。',
    requiresEditHint: true,
    examples: {
      animation: example('读取动画创建概况', 'animation.creation.summary', { scene_object_id: '' }),
      animationTypes: example('列出动画文档类型', 'animation.creation.types.page', { scene_object_id: '' }, true),
      animationTargets: example('列出动画目标实例', 'animation.creation.targets.page', { scene_object_id: '' }, true),
      animationTracks: example('列出已保存的动画轨道', 'animation.creation.tracks.page', { scene_object_id: '' }, true),
      animationCreate: example('提出动画创建方案', 'animation.propose_create', {
        scene_object_id: '', document_type: 'animation', source_path: 'documents/animations/new-animation.json',
        settings: JSON.stringify({ durationSeconds: 2, loop: true, tracks: [
          { instanceId: '', property: 'rotation2d', endValue: 360 },
          { instanceId: '', property: 'offset2d', endValue: [0, -12] },
        ] }),
      }),
    },
  },
  [op.LESELANG_MENU_SCOPE]: {
    title: '菜单编辑（只读）',
    hint: '菜单编辑只返回查询结果或参数文本，不会创建提案或保存工程。',
    loaded: '菜单操作目录已读取。',
    examples: {
      recovery: menuExample('列出可恢复的角色', 'recovery.page', { member_scene_id: '' }, true),
      character: menuExample('读取角色复活配置', 'recovery.summary', { member_scene_id: '', instance_id: '' }),
      checkpoint: example('规划检查点存档', 'behavior.checkpoint.plan', { scene_object_id: '', assembly_object_id: '', instance_id: '' }),
      move: menuExample('移动菜单按钮', 'move', { parameters: '', item_id: 'retry', direction: 'up' }),
      recover: menuExample('填入复活配置', 'recover', { parameters: '', item_id: 'retry', instance_id: '', mode: 'both' }),
      buttonLabel: buttonExample('修改按钮文字', 'set_label', { item_id: 'finish', label: 'Exit preview' }),
      buttonAppend: buttonExample('添加操作按钮', 'append_action', { item_id: 'resume', label: 'Continue', command: 'resume' }),
      buttonMove: buttonExample('移动草稿中的按钮', 'move', { item_id: 'resume', direction: 'up' }, true),
      buttonRemove: buttonExample('移除按钮', 'remove', { item_id: 'finish' }, true),
    },
  },
  [op.LESELANG_STATE_SCOPE]: {
    title: '重试与重开状态（只读）',
    hint: '请填写已保存的重试或重开脚本标识。运行只返回初始值或参数文本，不会保存或重开关卡。',
    loaded: '重试与重开状态操作目录已读取。',
    examples: {
      stateRead: stateExample('读取重试与重开状态', 'read'),
      stateSet: stateExample('设置一个状态值', 'set', { key: 'health', value_type: 'number', value: '3' }),
      stateRemove: stateExample('移除一个状态值', 'remove', { key: 'score' }),
      stateReplace: stateExample('替换本次状态值', 'replace', { values_json: '{"score":0,"health":3,"door_open":false}' }),
    },
  },
};
