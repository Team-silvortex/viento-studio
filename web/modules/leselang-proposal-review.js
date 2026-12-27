// Display only accepted session data. Keep the two-file map review independent
// from scene proposals, which also describe an owning scene and its relation.
import { assemblyInputComparison } from '../../engine/assembly-input-review.mjs';
import { sharedInputMapKeys } from '../../engine/input-map-creation.mjs';

const sceneTitles = {
  'animation.create': ['新动画文档审阅', '请核对所有轨道、场景和双向关系。应用后将创建动画文档并关联到场景。'],
  'physics2d.create': ['新二维物理文档审阅', '保存会新建二维物理正文和登记，并更新场景的 physics2d 关系；场景正文和素材字节保持。'],
  'behavior.create': ['新行为创建提案审阅', '请核对场景、文档身份、路径、完整原文和全部登记变更。应用会创建行为正文、文档登记及场景关系。'],
};

export function describeLeseProposal(p, t) {
  const field = { title: '字段修改提案审阅', hint: '请核对对象、字段、修改前后值和来源修订。仅点击应用提案才会保存。', rows: [] };
  if (!p) return field;
  const id = ['对象编号', p.objectId], path = ['原文路径', p.sourcePath], type = ['文档类型', p.documentType];
  const base = ['World 来源修订', p.baseRevision], expires = ['提案有效期', p.expiresAt];
  const original = [base, ['对象来源修订', p.objectRevision], ['原文来源修订', p.sourceRevision], expires];
  const values = [['修改前', p.beforeValue], ['修改后', p.afterValue]];
  const list = items => items.length ? items.join(', ') : t('无');
  if (p.inputKeyChange) {
    const { operation, actionName, key, beforeKeys, keys, sharedWith, checkpointOverlap, afterSourceRevision } = p.inputKeyChange;
    const removing = operation === 'remove';
    return { title: removing ? '审阅移除按键' : '审阅添加按键', sourceChange:true, mapSource:true,
      hint: checkpointOverlap ? '有检查点按键冲突。使用官方检查点脚本时，保存和继续都会失效。'
        : '请确认修改前后的按键列表。应用仅更新这个动作的一个绑定。',
      rows: [['动作名称', actionName], [removing ? '移除的按键' : '添加的按键', key],
        ['原有按键', list(beforeKeys)], ['更新后的按键', list(keys)], ['使用该键的其他动作', list(sharedWith)],
        path, id, base, ['原文来源修订', p.sourceRevision], ['新原文修订', afterSourceRevision], expires] };
  }
  if (p.inputAction) {
    const { actionName, key, sharedWith, checkpointOverlap, afterSourceRevision } = p.inputAction;
    return { title: '审阅新增输入动作', sourceChange: true, mapSource: true,
      hint: checkpointOverlap ? '有检查点按键冲突。使用官方检查点脚本时，保存和继续都会失效。'
        : '请核对新动作和物理键。应用会在当前映射末尾新增一个动作，已有动作保留。',
      rows: [['动作名称', actionName], ['物理键', key], ['共用新按键的其他动作', list(sharedWith)],
        path, id, base, ['原文来源修订',p.sourceRevision], ['新原文修订',afterSourceRevision], expires] };
  }
  if (p.inputSelection) {
    const { previous, next, afterSourceRevision } = p.inputSelection;
    return { title: next ? '审阅输入映射关联' : '审阅解除输入映射关联',
      hint: next ? '请核对原映射和新映射。应用只会更新组装工程，场景和输入映射文件保持不变。' : '解除后，依赖此映射的按键可能失效。映射文件会保留，可以重新关联。',
      sourceChange: true, comparison: assemblyInputComparison(p), rows: [path, ['当前输入映射', previous?.path ?? t('无')], ['应用后的输入映射', next?.path ?? t('无')],
        ...(previous ? [['原映射编号', previous.id], ['原映射修订', previous.version]] : []),
        ...(next ? [['新映射编号', next.id], ['新映射修订', next.version]] : []),
        id, type, base, ['原文来源修订', p.sourceRevision], ['新原文修订', afterSourceRevision], expires] };
  }
  if (p.inputCreation) {
    const shared = sharedInputMapKeys(JSON.parse(p.content).actions);
    return { title: '审阅新输入映射', hint: '请核对动作、按键和完整原文。应用后会新增文件和登记，工程组装保持不变。', creation: true,
      rows: [id, type, path, ['登记路径', p.changes[0].recordPath], ['多个动作共用的按键', list(shared)],
        base, ['新原文修订', p.inputCreation.sourceRevision], expires] };
  }
  if (p.inputBinding) {
    const binding = p.inputBinding;
    return { title: '审阅按键替换', hint: '请核对动作、原按键、新按键及共用该键的动作。明确应用后才会保存。',
      rows: [['动作名称', binding.actionName], ...values, ['共用新按键的其他动作', list(binding.sharedWith)],
        path, ['按键位置', binding.sourceRange.propertyPath], id, ...original] };
  }
  if (Object.hasOwn(sceneTitles, p.command)) {
    const [title, hint] = sceneTitles[p.command];
    return { title, hint, creation: true,
      rows: [p.command === 'behavior.create' ? ['新行为文档编号', p.objectId] : id, ['所属场景编号', p.sceneObjectId],
        type, path, ['场景原文路径', p.changes[1].sourcePath], base, ['场景对象来源修订', p.sceneObjectRevision],
        ['场景原文来源修订', p.sceneSourceRevision], expires] };
  }
  return { ...field, rows: [id, ['字段名称', p.label], ['字段路径', p.propertyPath], path, ...values, ...original] };
}
