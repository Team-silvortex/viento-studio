import { t } from '../i18n/index.js';
import { reviewedSceneChanges } from '../../engine/build-scene-changes.mjs';

const changeLabels = {
  source: '场景原文有改动', inputs: '关联输入有改动', added: '新加入组装', removed: '已移出组装', unchanged: '场景输入未变',
};
const mappingLabels = { added: '已添加输入映射', removed: '已移除输入映射', changed: '输入映射有改动' };
const inputLabels = {
  scenePath: '场景文件已移动或重命名', scene: '场景设置', actors: '角色数据', behaviors: '脚本与行为绑定', resources: '资源', audio: '音频设置',
  animation: '动画设置', physics: '物理设置', camera2d: '相机设置', hud2d: '界面显示', plan: '其他构建参数',
};
const element = (tag, text, className = '') => {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
};

// Keep disclosure state and keyboard focus while the same review is polled.
// Never resolve an old button by its position in a newer list.
export function setupProjectSceneChanges({ container, open }) {
  let signature = '', buttons = [];
  function render(job, { links, blocked, previousJobId } = {}) {
    let changes;
    try { changes = reviewedSceneChanges(job); }
    catch { changes = null; }
    const unavailable = Boolean(job?.plan?.sceneChanges && (!changes || previousJobId && changes.previousJobId !== previousJobId));
    const heading = t('与上次审查相比');
    const next = unavailable ? 'unavailable:' + heading : changes ? JSON.stringify([changes, links, heading]) : '';
    if (signature !== next) {
      signature = next;
      buttons = [];
      container.replaceChildren();
      if (unavailable) {
        const message = element('p', t('无法与原审查对比。请再次审查同一组装。'), 'build-hint');
        message.id = 'projectBuildSceneChangesTitle';
        container.append(message);
      }
      else if (changes) present(changes, links, heading);
    }
    container.hidden = !next;
    for (const button of buttons) button.disabled = Boolean(blocked);
  }

  function present(changes, links, heading) {
    const { scenes, previousEntrySceneId, entrySceneId, orderChanged, inputMapChange, assemblyChanged } = changes;
    const name = id => scenes.find(row => row.sceneId === id).title;
    const notes = [];
    if (assemblyChanged) notes.push(t('组装原文有改动'));
    if (changes.assemblyMoved) notes.push(t('组装文件已移动或重命名'));
    if (previousEntrySceneId !== entrySceneId) {
      const old = scenes.find(row => row.sceneId === previousEntrySceneId);
      const current = scenes.findIndex(row => row.sceneId === entrySceneId);
      notes.push(t('入口从 {0} 改为 {1}', '#' + (old.previousIndex + 1) + ' ' + changes.previousEntryTitle, '#' + (current + 1) + ' ' + name(entrySceneId)));
    }
    if (orderChanged) notes.push(t('场景顺序有改动'));
    if (inputMapChange !== 'unchanged') notes.push(t(mappingLabels[inputMapChange]));
    const count = scenes.filter(row => row.change !== 'unchanged').length;
    const label = element('h4', heading);
    label.id = 'projectBuildSceneChangesTitle';
    container.append(label);
    if (notes.length) container.append(element('p', notes.join(' · '), 'build-scene-scope'));
    container.append(element('p', t('仅对比已保存的场景和关联输入。实际运行效果需另行验证。'), 'build-hint'));
    for (const changed of [true, false]) {
      const total = changed ? count : scenes.length - count;
      if (!total) continue;
      const group = element('details', '');
      group.open = changed && total <= 6;
      const summary = element('summary', changed ? t('有变化的场景（{0}）', total) : t('输入未变的场景（{0}）', total));
      const list = element('ul', '');
      group.append(summary, list);
      for (const [index, row] of scenes.entries()) {
        if (changed !== (row.change !== 'unchanged')) continue;
        const removed = row.change === 'removed';
        const moved = orderChanged && row.previousIndex !== null && !removed && index !== row.previousIndex;
        const ordinal = (moved ? '#' + (row.previousIndex + 1) + ' → ' : '') + '#' + ((removed ? row.previousIndex : index) + 1);
        const label = ordinal + ' ' + row.title;
        const item = element('li', '');
        item.dataset.sceneId = row.sceneId;
        item.dataset.change = row.change;
        const info = element('div', '', 'build-scene-change-info');
        const pathOnly = row.change === 'inputs' && row.changedInputs.length === 1 && row.changedInputs[0] === 'scenePath';
        const badges = row.changedInputs.map(key => t(inputLabels[key]));
        if (!pathOnly) badges.unshift(t(changeLabels[row.change]));
        if (row.sceneId === entrySceneId) badges.push(t('入口场景'));
        info.append(element('strong', label), element('span', badges.join(' · ')));
        item.append(info);
        if (links && !removed) {
          const button = element('button', t('打开场景原文'), 'doc-btn doc-btn-ghost');
          button.type = 'button';
          button.setAttribute('aria-label', button.textContent + ' · ' + label);
          button.addEventListener('click', () => {
            if (!button.disabled && buttons.includes(button)) void open(changes.jobId, row.sceneId);
          });
          buttons.push(button);
          item.append(button);
        }
        list.append(item);
      }
      container.append(group);
    }
  }
  return { render };
}
