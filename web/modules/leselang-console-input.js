import * as op from '../../engine/leselang-operations.mjs';
import { example } from './leselang-example.js';

const createMapArgs = { document_type: 'document', source_path: 'documents/inputs/keyboard.json',
  actions_json: JSON.stringify([{ name: 'pause', keys: ['KeyP'] }, { name: 'restart_game', keys: ['KeyR'] }]) };
const assembly = { assembly_object_id: '' }, mapSelection = { ...assembly, input_map_id: '' };
const addName = { object_id: '', action_name: 'continue_checkpoint' };
const addArgs = { ...addName, key:'KeyC' };
const bindingName = { object_id:'', action_name:'pause' };
const bindingArgs = { ...bindingName, key:'KeyT' };
const rebindArgs = { object_id: '', action_name: 'restart_game', old_key: 'KeyR', new_key: 'KeyT' };

export const inputScopes = {
  [op.LESELANG_INPUT_CREATE_SCOPE]: {
    title: '新建输入映射',
    hint: '先查询正文目录和文档类型。填写新的 JSON 路径及动作列表。确认应用后才会创建，已有文件不会被覆盖。',
    examples: {
      mapSetup: example('读取输入映射创建概况', 'input_map.creation.summary', {}),
      mapTypes: example('列出输入映射文档类型', 'input_map.creation.types.page', {}, true),
      mapKeys: example('列出物理按键', 'input_map.creation.keys.page', {}, true),
      mapPreview: example('预览新输入映射', 'input_map.creation.preview', createMapArgs),
      mapPropose: example('提出新建输入映射', 'input_map.propose_create', createMapArgs),
    },
  },
  [op.LESELANG_INPUT_SCOPE]: {
    title: '输入映射改键',
    hint: '填写已保存的输入映射对象编号。先核对动作和共享按键，应用提案只会替换一个已绑定的按键。',
    examples: {
      inputActions: example('列出映射动作', 'input_map.actions.page', { object_id: '' }, true),
      inputKeys: example('查询动作按键', 'input_map.keys', { object_id: '', action_name: 'restart_game' }),
      inputUses: example('查询按键用途', 'input_map.uses.page', { object_id: '', key: 'KeyT' }, true),
      inputPreview: example('预览按键替换', 'input_map.preview_rebind', rebindArgs),
      inputPropose: example('提出按键替换', 'input_map.propose_rebind', rebindArgs),
    },
  },
  [op.LESELANG_INPUT_ACTION_SCOPE]: {
    title: '新增输入动作',
    hint: '填写已保存的输入映射编号和新动作名。先查询空闲按键，再将选定的按键填入预览和提案。',
    examples: {
      actionSuggest: example('建议空闲按键', 'input_map.action.suggest', addName),
      actionPreview: example('预览新增动作', 'input_map.action.preview', addArgs),
      actionPropose: example('提出新增动作', 'input_map.action.propose_add', addArgs),
    },
  },
  [op.LESELANG_INPUT_BINDING_SCOPE]: {
    title: '动作按键管理',
    hint: '填写输入映射编号和已有动作名，查看当前按键。选择一个按键添加或移除，至少保留一个。',
    examples: {
      bindingInspect: example('查看动作的全部按键', 'input_map.binding.inspect', bindingName),
      bindingAddPreview: example('预览添加按键', 'input_map.binding.preview_add', bindingArgs),
      bindingRemovePreview: example('预览移除按键', 'input_map.binding.preview_remove', bindingArgs),
      bindingAdd: example('提出添加按键', 'input_map.binding.propose_add', bindingArgs),
      bindingRemove: example('提出移除按键', 'input_map.binding.propose_remove', bindingArgs),
    },
  },
  [op.LESELANG_ASSEMBLY_INPUT_SCOPE]: {
    title: '组装工程输入映射',
    hint: '先列出工程和映射，再填写对象编号。解除关联会让工程不再使用这份按键配置，两份文件都会保留。',
    examples: {
      assemblyList: example('列出可用组装工程', 'assembly.input.assemblies.page', {}, true),
      assemblyMaps: example('列出可用输入映射', 'assembly.input.maps.page', {}, true),
      assemblyMap: example('查看已关联的输入映射', 'assembly.input.summary', assembly),
      assemblyPreview: example('预览关联输入映射', 'assembly.input.preview', mapSelection),
      assemblyUnlinkPreview: example('预览解除关联', 'assembly.input.preview_clear', assembly),
      assemblyChanges: example('映射变化明细', 'assembly.input.changes.page', mapSelection, true),
      assemblyUnlinkChanges: example('解除关联影响明细', 'assembly.input.clear_changes.page', assembly, true),
      assemblyPropose: example('提出关联输入映射', 'assembly.input.propose_set', mapSelection),
      assemblyUnlink: example('提出解除关联', 'assembly.input.propose_clear', assembly),
    },
  },
  [op.LESELANG_PROFILE_DRAFT_SCOPE]: {
    title: '存档配置草稿',
    hint: '先列出组装工程，再填写编号、槽位名和字段名。内容版本在脚本中设置。仅生成配置，不读取存档。',
    loaded: '存档配置操作目录已读取。',
    examples: {
      profileList: example('列出可用组装工程', 'assembly.progress.assemblies.page', {}, true),
      profilePlan: example('生成存档配置', 'assembly.progress.profile', { ...assembly, slot_id: 'main', content_version: 1, fields: 'health, score' }),
    },
  },
};
