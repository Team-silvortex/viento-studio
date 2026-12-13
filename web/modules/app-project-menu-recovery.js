import { recoveryMember, mergeMenuRecoveryValues } from '../../engine/project-menu-recovery.mjs';

// A convenience editor for the same local rows. Availability follows the
// loaded button's destination, never the scene currently open on the canvas.
export function setupMenuRecovery({ container, node, field, translate, context, currentItem, valuesJson, stage, changed }) {
  const title = node('h5'); container.append(title);
  const actor = field(container, 'RecoveryActor', 'select');
  const mode = field(container, 'RecoveryMode', 'select'), use = node('button', 'RecoveryUse'), hint = node('p');
  container.className = 'project-menu-recovery';
  use.type = 'button'; use.className = 'doc-btn doc-btn-ghost';
  container.append(use, hint);
  let instanceId = '', selectedMode = '', memberSignature = '', locked = true;
  const nodes = [actor.input, mode.input, use];
  const connected = () => nodes.every(control => container.contains(control));
  const fingerprint = () => [memberSignature, actor.input.value, mode.input.value];
  const destination = () => {
    const { members, sceneId } = context();
    return recoveryMember(currentItem(), members, sceneId);
  };
  const signature = member => JSON.stringify([currentItem()?.id, member?.objectId, member?.sourceRevision, member?.recovery]);
  const current = () => !locked && connected() && signature(destination()) === memberSignature;
  function options(input, choices, selected) {
    const signature = JSON.stringify(choices);
    if (input.__recoveryChoices !== signature) {
      input.replaceChildren();
      for (const [value, label] of choices) {
        const option = node('option');
        option.value = value; option.textContent = label; input.append(option);
      }
      input.__recoveryChoices = signature;
    }
    input.value = selected;
  }
  function proposal() {
    const json = valuesJson();
    if (json === null || !instanceId || !selectedMode) return null;
    const { members, sceneId } = context();
    try {
      return mergeMenuRecoveryValues(currentItem(), members, sceneId, JSON.parse(json), {
        instanceId, health: ['health', 'both'].includes(selectedMode), checkpoint: ['checkpoint', 'both'].includes(selectedMode),
      });
    } catch { return null; }
  }
  actor.input.addEventListener('change', () => {
    if (!current()) return;
    instanceId = actor.input.value; selectedMode = ''; changed();
  });
  mode.input.addEventListener('change', () => {
    if (!current()) return;
    selectedMode = mode.input.value; changed();
  });
  use.addEventListener('click', () => {
    if (!current() || actor.input.value !== instanceId || mode.input.value !== selectedMode) return;
    const next = proposal();
    if (next) stage(next);
  });
  function refresh(enabled) {
    const member = destination(), choices = member?.recovery || [];
    const source = signature(member);
    if (source !== memberSignature) { memberSignature = source; instanceId = ''; selectedMode = ''; }
    container.hidden = !member;
    locked = !enabled || !member;
    title.textContent = translate('角色复活');
    actor.caption.textContent = translate('目标场景中的角色');
    mode.caption.textContent = translate('恢复方式');
    use.textContent = translate('加入状态草稿');
    const selected = choices.find(row => row.instanceId === instanceId);
    const modes = [];
    if (selected?.healthKey && selected.courseBindingId) modes.push(['both', translate('回到检查点并恢复满血')]);
    if (selected?.courseBindingId) modes.push(['checkpoint', translate('回到检查点')]);
    if (selected?.healthKey) modes.push(['health', translate('恢复满血') + ' · ' + selected.maxHealth]);
    if (!modes.some(([id]) => id === selectedMode)) selectedMode = modes[0]?.[0] || '';
    options(actor.input, [['', translate('选择角色')], ...choices.map((row, index) => {
      const name = choices.filter(other => other.name === row.name).length > 1 ? row.name + ' · #' + (index + 1) : row.name;
      return [row.instanceId, name];
    })], instanceId);
    options(mode.input, modes, selectedMode);
    actor.input.disabled = locked || !choices.length;
    mode.input.disabled = locked || modes.length < 2;
    use.disabled = locked || !proposal();
    hint.textContent = !member ? '' : !choices.length
      ? translate('目标场景没有可用角色。请先保存检查点或生命值行为，再重新读取。')
      : !selected ? member.name + ' · ' + translate('按保存的角色行为生成状态值，已有的其他状态会保留。')
        : use.disabled && enabled ? translate('请检查现有状态值和数量限制，草稿未更改。')
          : [member.name, selectedMode !== 'checkpoint' && translate('生命上限') + ' ' + selected.maxHealth,
            selectedMode !== 'health' && translate('未激活检查点时返回起点')].filter(Boolean).join(' · ');
  }
  return { refresh, connected, fingerprint, reset() { instanceId = ''; selectedMode = ''; } };
}
