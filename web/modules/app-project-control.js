import { t } from '../i18n/index.js';
import { errorLabels } from './project-build-labels.js';
import { validateSceneControlProgram, validateSceneControlPlan } from '../../engine/scene-control-program.mjs';

export const controlEditorMarkup = `    <details id="projectBuildControlEditor" class="build-control-editor" hidden><summary data-i18n="编辑控制回放"></summary>
    <p id="projectBuildControlProjectHint" class="build-hint" hidden data-i18n="项目回放仅作用于冻结工程的启动场景，不切换场景，也不使用项目键盘输入映射。"></p>
    <p class="build-hint" data-i18n="方向键按固定步长逐步回放；仅用于本次无头测试，不写入作品文件。"></p>
    <div class="build-control-target"><label for="projectBuildControlTarget" data-i18n="输入示例的目标"></label><select id="projectBuildControlTarget"></select>
    <button id="projectBuildControlExample" type="button" class="doc-btn doc-btn-ghost" data-i18n="生成输入示例"></button></div>
    <p id="projectBuildControlTargetHint" class="build-hint" hidden data-i18n="实例输入按步骤独立生效；某一步未列出的实例会释放方向键，不延续上一步输入。"></p>
    <label for="projectBuildControlProgram" data-i18n="控制步骤（JSON）"></label><textarea id="projectBuildControlProgram" spellcheck="false" maxlength="262144" rows="9" aria-describedby="projectBuildControlBudget projectBuildControlError"></textarea>
    <p id="projectBuildControlBudget" class="build-hint"></p><p id="projectBuildControlError" role="alert" hidden></p></details>`;

export function setupProjectControl(el, { node, getScope, canRun, run, refresh }) {
  const released = () => ({ left: false, right: false, up: false, down: false });
  const defaultControlProgram = () => ({ format: 'viento-runtime-control', schemaVersion: 1, fixedDelta: 0.25,
    steps: [{ ...released(), right: true }, released(), { ...released(), left: true }, released()] });
  el('projectBuildControlProgram').value = JSON.stringify(defaultControlProgram(), null, 2);
  let controlError = '', controlTarget = '', controlTargetOwner = '';
  function readControlProgram(scope) {
    let input;
    try { input = JSON.parse(el('projectBuildControlProgram').value); }
    catch { throw Object.assign(new Error('Invalid control JSON.'), { errorCode: 'runtime_control_json' }); }
    const program = validateSceneControlProgram(input);
    if (program.schemaVersion === 2) {
      if (!scope.controlPlan) throw Object.assign(new Error('Instance replay is not supported by this frozen build.'), { errorCode: 'runtime_control_unsupported' });
      validateSceneControlPlan(scope.controlPlan, program);
    }
    const { actorCount } = scope;
    if (Number.isSafeInteger(actorCount) && actorCount * program.steps.length > 1024) {
      throw Object.assign(new Error('Control sample budget exceeded.'), { errorCode: 'runtime_control_limit' });
    }
    return program;
  }

  function renderControlProgram() {
    const scope = getScope();
    const { control: supported, project, controlTargets: targets, owner, sceneSupported } = scope;
    const enabled = canRun() && sceneSupported;
    el('projectBuildControl').hidden = !supported;
    el('projectBuildControl').disabled = !enabled || !supported;
    el('projectBuildControlEditor').hidden = !supported;
    el('projectBuildControlProjectHint').hidden = !supported || !project;
    const targetPicker = el('projectBuildControlTarget');
    if (controlTargetOwner !== owner) { controlTargetOwner = owner; controlTarget = ''; }
    if (controlTarget && !targets.some(target => target.instanceId === controlTarget)) controlTarget = '';
    const signature = JSON.stringify([owner, targets, t('全部方向键实例（全局）')]);
    if (targetPicker.dataset.targets !== signature) {
      targetPicker.replaceChildren();
      const global = node('option', t('全部方向键实例（全局）')); global.value = ''; targetPicker.append(global);
      for (const target of targets) {
        const name = target.name.slice(0, 160);
        const option = node('option', `${target.instanceId.slice(-8)} · ${name}`);
        option.value = target.instanceId; option.title = `${name} · ${target.instanceId}`; targetPicker.append(option);
      }
      targetPicker.dataset.targets = signature;
    }
    targetPicker.value = controlTarget;
    targetPicker.disabled = !enabled;
    el('projectBuildControlExample').disabled = !enabled
      || Boolean(controlTarget && !targets.some(target => target.instanceId === controlTarget));
    let instanceProgram = Boolean(controlTarget);
    try { instanceProgram ||= JSON.parse(el('projectBuildControlProgram').value)?.schemaVersion === 2; } catch { /* Local partial JSON is retained. */ }
    el('projectBuildControlTargetHint').hidden = !instanceProgram;
    let budget = t('步长大于 0 且不超过 0.25 秒；1–64 步，总时长不超过 8 秒，最后一步释放全部方向键。每次最多 1024 个对象样本。');
    try {
      const program = readControlProgram(scope);
      budget = t('{0} 步 · 每步 {1} 秒 · 共 {2} 秒', program.steps.length, program.fixedDelta,
        Number((program.steps.length * program.fixedDelta).toFixed(6)));
    } catch { /* Keep local input and its selection intact while polling. */ }
    el('projectBuildControlBudget').textContent = budget;
    el('projectBuildControlError').hidden = !controlError;
    el('projectBuildControlError').textContent = controlError ? t(controlError) : '';
  }

  function prepare() {
    const scope = getScope();
    if (!scope.control || !scope.sceneSupported) { refresh(); return; }
    try {
      const controlProgram = readControlProgram(scope);
      controlError = '';
      return { controlProgram };
    } catch (error) {
      controlError = error.errorCode === 'runtime_control_json' ? '控制步骤不是有效的 JSON，请检查后重试。'
        : errorLabels[error.errorCode] || errorLabels.runtime_control_invalid;
      el('projectBuildControlEditor').open = true; renderControlProgram(); el('projectBuildControlProgram').focus(); return;
    }
  }

  el('projectBuildControl').addEventListener('click', () => run(prepare));
  el('projectBuildControlTarget').addEventListener('change', () => {
    controlTarget = el('projectBuildControlTarget').value; renderControlProgram();
  });
  el('projectBuildControlExample').addEventListener('click', () => {
    const scope = getScope();
    if (!canRun() || !scope.control || !scope.sceneSupported) { refresh(); return; }
    const target = controlTarget && scope.controlTargets.find(item => item.instanceId === controlTarget);
    if (controlTarget && !target) { renderControlProgram(); return; }
    const example = defaultControlProgram();
    if (target) {
      example.schemaVersion = 2;
      example.steps = example.steps.map(step => ({ inputs: [{ instanceId: target.instanceId, ...step }] }));
    }
    const input = el('projectBuildControlProgram'); input.value = JSON.stringify(validateSceneControlProgram(example), null, 2);
    controlError = ''; renderControlProgram(); input.focus(); input.selectionStart = input.selectionEnd = 0;
  });
  el('projectBuildControlProgram').addEventListener('input', () => { controlError = ''; renderControlProgram(); });
  return { render: renderControlProgram };
}
