import { t } from '../i18n/index.js';
import { errorLabels } from './project-build-labels.js';
import { setupPhysicsReplayTargets } from './app-physics-replay-targets.js';
import { validateProjectPhysics2DInputReplay } from '../../engine/project-physics2d-input-replay.mjs';
import { validateProjectPhysics2DReplayCase } from '../../engine/project-physics2d-replay-case.mjs';
import { PROJECT_PHYSICS2D_INPUT_REPLAY_ACTIONS, setProjectPhysics2DInputReplayRange, convertProjectPhysics2DInputReplayToInstances } from '../../engine/project-physics2d-input-replay-edit.mjs';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { setupPhysicsReplayDocuments } from './app-physics-replay-documents.js';
import { setupPhysicsCaseDocuments } from './app-physics-case-documents.js';
import { samplePhysicsReplayCase, reviewPhysicsReplayCase } from '../../engine/project-physics2d-replay-review.mjs';

export const physicsReplayMarkup = `    <details id="projectBuildPhysicsReplayEditor" class="build-control-editor" hidden><summary data-i18n="编辑物理输入回放"></summary>
    <p class="build-hint" data-i18n="仅支持单场景的有限物理回放；全局输入共享动作，逐角色输入按实例独立。固定 30 步、每步 1/60 秒，末步释放。作者行为、声音和动画不参与此回放；运行不写入作品，可显式保存文档。完成只表示输入与采样结束，不表示玩法验收通过。"></p>
    <div id="projectBuildPhysicsDocuments"></div>
    <div id="projectBuildPhysicsReplayTargets"></div>
    <button id="projectBuildPhysicsReplayExample" type="button" class="doc-btn doc-btn-ghost" data-i18n="生成物理输入示例"></button>
    <p id="projectBuildPhysicsTimelineHint" class="build-hint" data-i18n="点击或按空格切换输入；方向键在时间轴中移动。第 30 步固定释放。JSON 不合法时保留原文并停用时间轴。"></p>
    <div class="build-physics-range" role="group" data-i18n-aria-label="批量编辑输入范围">
      <label for="projectBuildPhysicsRangeAction" data-i18n="动作"></label><select id="projectBuildPhysicsRangeAction">
        <option value="left" data-i18n="向左"></option><option value="right" data-i18n="向右"></option><option value="up" data-i18n="向上"></option><option value="down" data-i18n="向下"></option><option value="jump" data-i18n="跳跃"></option></select>
      <label for="projectBuildPhysicsRangeStart" data-i18n="起始步"></label><input id="projectBuildPhysicsRangeStart" type="number" min="1" max="30" value="1">
      <label for="projectBuildPhysicsRangeEnd" data-i18n="结束步"></label><input id="projectBuildPhysicsRangeEnd" type="number" min="1" max="30" value="1">
      <button id="projectBuildPhysicsRangePress" type="button" class="doc-btn doc-btn-ghost" data-i18n="范围内按下"></button><button id="projectBuildPhysicsRangeRelease" type="button" class="doc-btn doc-btn-ghost" data-i18n="范围内释放"></button>
    </div><p id="projectBuildPhysicsRangeError" role="alert" hidden></p>
    <div id="projectBuildPhysicsTimeline" class="build-physics-timeline" role="group" data-i18n-aria-label="物理输入时间轴" aria-describedby="projectBuildPhysicsTimelineHint"></div>
    <p id="projectBuildPhysicsTimelineInvalid" class="build-hint" role="status" hidden data-i18n="请先修正 JSON，时间轴不会覆盖当前文本。"></p>
    <label for="projectBuildPhysicsReplayProgram" data-i18n="物理输入步骤（JSON）"></label><textarea id="projectBuildPhysicsReplayProgram" spellcheck="false" maxlength="262144" rows="9" aria-describedby="projectBuildPhysicsReplayError"></textarea>
    <p id="projectBuildPhysicsReplayError" role="alert" hidden></p></details>
    <p id="projectBuildPhysicsReplayStatus" role="status" aria-live="polite" hidden></p>
    <details id="projectBuildPhysicsCaseEditor" class="build-control-editor" hidden><summary data-i18n="编辑物理验收"></summary>
    <p class="build-hint" data-i18n="验收使用独立的输入和预期；碰撞表示该步骤的运动扫掠，不代表着地或触发器。运行结果与验收结果分别显示。"></p>
    <div id="projectBuildPhysicsCaseDocuments"></div>
    <button id="projectBuildPhysicsCaseInput" type="button" class="doc-btn doc-btn-ghost" data-i18n="将当前输入复制到验收"></button>
    <button id="projectBuildPhysicsCaseUseInput" type="button" class="doc-btn doc-btn-ghost" data-i18n="将验收输入载入回放"></button>
    <button id="projectBuildPhysicsCaseSample" type="button" class="doc-btn doc-btn-ghost" data-i18n="从完整物理回放生成预期"></button>
    <p class="build-hint" data-i18n="生成会替换验收草稿；生成后请调整容差和预期。"></p>
    <fieldset class="build-physics-case-fields"><legend data-i18n="添加或替换检查"></legend>
    <label for="projectBuildPhysicsCaseInstance" data-i18n="角色实例编号"></label><input id="projectBuildPhysicsCaseInstance" type="text" maxlength="36" list="projectBuildPhysicsCaseInstances"><datalist id="projectBuildPhysicsCaseInstances"></datalist>
    <label for="projectBuildPhysicsCaseStep" data-i18n="检查步骤"></label><input id="projectBuildPhysicsCaseStep" type="number" min="1" max="30" value="30">
    <label><input id="projectBuildPhysicsCasePosition" type="checkbox"> <span data-i18n="检查位置"></span></label>
    <label for="projectBuildPhysicsCaseX" data-i18n="预期 X"></label><input id="projectBuildPhysicsCaseX" type="number" step="any" value="0">
    <label for="projectBuildPhysicsCaseY" data-i18n="预期 Y"></label><input id="projectBuildPhysicsCaseY" type="number" step="any" value="0">
    <label for="projectBuildPhysicsCaseToleranceX" data-i18n="X 容差"></label><input id="projectBuildPhysicsCaseToleranceX" type="number" min="0" step="any" value="0.01">
    <label for="projectBuildPhysicsCaseToleranceY" data-i18n="Y 容差"></label><input id="projectBuildPhysicsCaseToleranceY" type="number" min="0" step="any" value="0.01">
    <label for="projectBuildPhysicsCaseContact" data-i18n="扫掠碰撞"></label><select id="projectBuildPhysicsCaseContact"><option value="none" data-i18n="不检查"></option><option value="yes" data-i18n="有碰撞"></option><option value="no" data-i18n="无碰撞"></option></select>
    <label for="projectBuildPhysicsCaseBody" data-i18n="碰撞体编号（可选）"></label><input id="projectBuildPhysicsCaseBody" type="text" maxlength="36">
    <button id="projectBuildPhysicsCaseAdd" type="button" class="doc-btn doc-btn-ghost" data-i18n="应用检查"></button></fieldset>
    <label for="projectBuildPhysicsCaseProgram" data-i18n="物理验收定义（JSON）"></label><textarea id="projectBuildPhysicsCaseProgram" spellcheck="false" maxlength="262144" rows="9" aria-describedby="projectBuildPhysicsCaseError"></textarea>
    <p id="projectBuildPhysicsCaseError" role="alert" hidden></p></details>
    <section id="projectBuildPhysicsCaseResult" class="build-case-result" hidden aria-labelledby="projectBuildPhysicsCaseTitle"><h3 id="projectBuildPhysicsCaseTitle" data-i18n="物理验收结果"></h3>
    <p id="projectBuildPhysicsCaseSummary" role="status" aria-live="polite"></p><ul id="projectBuildPhysicsCaseChecks"></ul></section>
    <p id="projectBuildPhysicsCaseSelectionStatus" class="build-hint" role="status" aria-live="polite" hidden></p>`;

export function setupProjectPhysicsReplay(el, { node, getScope, canRun, run, refresh,
  getContext, getDocumentState, documentRequest, physicsReplayJob, physicsObservation, selectSample, canInspect }) {
  const defaultPhysicsReplay = () => ({ format: 'viento-physics2d-input-replay', schemaVersion: 1, fixedDelta: 1 / 60,
    steps: Array.from({ length: 30 }, (_, index) => ({ left: false, right: index < 18, up: false, down: false, jump: index === 6 })) });
  el('projectBuildPhysicsReplayProgram').value = JSON.stringify(defaultPhysicsReplay(), null, 2);
  let physicsReplayError = '', physicsDocuments = null;
  let physicsCaseError = '', physicsCaseDocuments = null, physicsCaseSelectionRevision = 0;
  const physicsTargets = setupPhysicsReplayTargets({ container: el('projectBuildPhysicsReplayTargets'), getProgram: readPhysicsReplay,
    onSelect: () => renderPhysicsReplay(),
    onConvert: ids => {
      if (!canRun() || !getScope().supported) return;
      if (physicsDocuments && !physicsDocuments.confirmReplace()) return;
      let program; try { program = convertProjectPhysics2DInputReplayToInstances(readPhysicsReplay(), ids); } catch { return; }
      el('projectBuildPhysicsReplayProgram').value = JSON.stringify(program, null, 2);
      physicsCaseSelectionRevision++; physicsDocuments?.changed(); physicsReplayError = ''; renderPhysicsReplay(); renderPhysicsCase();
    },
  });
  // Construct once: polling and language changes must not replace the focused cell.
  const physicsTimeline = el('projectBuildPhysicsTimeline');
  const physicsActionLabels = { left: '向左', right: '向右', up: '向上', down: '向下', jump: '跳跃' };
  const physicsTimelineCells = [];
  let physicsTimelineFocus = 0;
  for (const action of PROJECT_PHYSICS2D_INPUT_REPLAY_ACTIONS) {
    const row = document.createElement('div'); row.className = 'build-physics-timeline-row';
    const label = document.createElement('span'); label.className = 'build-physics-timeline-label'; row.append(label);
    const cells = [];
    for (let step = 0; step < 30; step++) {
      const cell = document.createElement('button'); cell.type = 'button'; cell.className = 'build-physics-timeline-cell';
      cell.dataset.action = action; cell.dataset.step = String(step); cell.textContent = String(step + 1);
      cell.addEventListener('click', () => {
        if (step === 29) return;
        let program; try { program = readPhysicsReplay(); } catch { return; }
        if (!physicsTargets.canEdit(program)) return;
        const updated = setProjectPhysics2DInputReplayRange(program, action, step, step, !physicsTargets.stepInput(program, step)[action], physicsTargets.selectedInstance(program));
        el('projectBuildPhysicsReplayProgram').value = JSON.stringify(updated, null, 2);
        physicsReplayError = ''; physicsCaseSelectionRevision++; physicsDocuments?.changed(); renderPhysicsReplay(); renderPhysicsCase();
      });
      cell.addEventListener('focus', () => { physicsTimelineFocus = PROJECT_PHYSICS2D_INPUT_REPLAY_ACTIONS.indexOf(action) * 30 + step; });
      cell.addEventListener('keydown', event => {
        let index = physicsTimelineFocus;
        if (event.key === 'ArrowLeft') index = Math.max(index - 1, Math.floor(index / 30) * 30);
        else if (event.key === 'ArrowRight') index = Math.min(index + 1, Math.floor(index / 30) * 30 + 29);
        else if (event.key === 'ArrowUp') index = Math.max(index - 30, index % 30);
        else if (event.key === 'ArrowDown') index = Math.min(index + 30, 120 + index % 30);
        else if (event.key === 'Home') index = Math.floor(index / 30) * 30;
        else if (event.key === 'End') index = Math.floor(index / 30) * 30 + 29;
        else return;
        event.preventDefault(); physicsTimelineFocus = index; renderPhysicsTimeline();
        const target = physicsTimelineCells[Math.floor(index / 30)].cells[index % 30];
        target.focus(); target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
      row.append(cell); cells.push(cell);
    }
    physicsTimeline.append(row); physicsTimelineCells.push({ label, cells, action });
  }
  window.addEventListener('resize', () => {
    if (getScope().open && physicsTimeline.contains(document.activeElement)) document.activeElement.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  function renderPhysicsTimeline() {
    let program = null; try { program = readPhysicsReplay(); } catch { /* Retain invalid JSON verbatim. */ }
    el('projectBuildPhysicsTimelineInvalid').hidden = Boolean(program);
    if (!el('projectBuildPhysicsRangeError').hidden) el('projectBuildPhysicsRangeError').textContent = t('请输入有效的 1–30 步范围；按下范围不能包含第 30 步。');
    el('projectBuildPhysicsRangePress').disabled = !physicsTargets.canEdit(program); el('projectBuildPhysicsRangeRelease').disabled = !physicsTargets.canEdit(program);
    physicsTimelineCells.forEach(({ label, cells, action }, row) => {
      label.textContent = t(physicsActionLabels[action]);
      cells.forEach((cell, step) => {
        const pressed = Boolean(physicsTargets.stepInput(program, step)[action]);
        cell.disabled = !physicsTargets.canEdit(program);
        cell.tabIndex = row * 30 + step === physicsTimelineFocus ? 0 : -1;
        cell.setAttribute('aria-pressed', String(pressed));
        cell.setAttribute('aria-disabled', String(step === 29));
        cell.setAttribute('aria-label', t('第 {0} 步：{1}，{2}', step + 1, t(physicsActionLabels[action]), t(step === 29 ? '固定释放' : pressed ? '按下' : '释放')));
      });
    });
  }
  function readPhysicsReplay() {
    let value;
    try { value = JSON.parse(el('projectBuildPhysicsReplayProgram').value); }
    catch { throw Object.assign(new Error('Invalid physics replay JSON.'), { errorCode: 'runtime_physics2d_input_json' }); }
    return validateProjectPhysics2DInputReplay(value);
  }
  function renderPhysicsReplay() {
    const scope = getScope(), { available: supported, build } = scope;
    el('projectBuildPhysicsReplay').hidden = !supported;
    el('projectBuildPhysicsReplayEditor').hidden = !supported;
    el('projectBuildPhysicsReplay').disabled = !scope.supported || !canRun() || Boolean(physicsDocuments && !physicsDocuments.runAllowed());
    el('projectBuildPhysicsReplayExample').disabled = !scope.supported || !canRun();
    physicsTargets.setState({ visible: supported, supported: scope.instances, targets: build?.physicsReplayTargets,
      editable: supported && scope.editable, owner: `${scope.backendId}:${build?.id}:${build?.snapshotId}` });
    renderPhysicsTimeline();
    physicsDocuments?.render();
    el('projectBuildPhysicsReplayError').hidden = !physicsReplayError;
    el('projectBuildPhysicsReplayError').textContent = physicsReplayError ? t(physicsReplayError) : '';
    const status = el('projectBuildPhysicsReplayStatus');
    const job = physicsReplayJob(), replay = job?.physicsControl;
    status.hidden = true; status.textContent = '';
    if (!supported || !job
      || !replay || typeof replay !== 'object' || Array.isArray(replay)
      || Object.keys(replay).length !== 3 || !['program', 'sha256', 'complete'].every(key => Object.hasOwn(replay, key))
      || typeof replay.complete !== 'boolean' || !/^sha256:[a-f0-9]{64}$/.test(replay.sha256 || '')) return;
    try { validateProjectPhysics2DInputReplay(replay.program); }
    catch { return; }
    const result = job.status === 'running' ? '进行中' : job.status === 'succeeded' && replay.complete ? '已完成' : '未完成';
    status.textContent = t('物理输入回放：{0} · 30 步 · {1}。完成只表示输入流程与采样结束，不表示玩法验收通过。', t(result), replay.sha256);
    status.hidden = false;
  }
  function physicsCaseRead() {
    const text = el('projectBuildPhysicsCaseProgram').value;
    if (new TextEncoder().encode(text).length > 262144) throw new Error('too large');
    return validateProjectPhysics2DReplayCase(JSON.parse(text));
  }
  function sampledPhysicsCase() {
    const { supported, build, targetId } = getScope();
    const job = supported && physicsReplayJob();
    if (!job) return null;
    try { return samplePhysicsReplayCase({ job, build, targetId, input: readPhysicsReplay() }); }
    catch { return null; }
  }

  // Acceptance facts and the current drafts are checked again at each click.
  // The observer receives only a sample identity, never an acceptance verdict.
  function checkedPhysicsCaseResult() {
    const { supported, build, targetId, session, backendIdentity } = getScope();
    const job = supported && physicsReplayJob(), context = getContext();
    const verification = job?.physicsVerification;
    if (!verification || context.dirty || context.creating || context.busy
      || physicsDocuments && !physicsDocuments.runAllowed() || physicsCaseDocuments && !physicsCaseDocuments.runAllowed()) return null;
    try {
      const caseText = el('projectBuildPhysicsCaseProgram').value, inputText = el('projectBuildPhysicsReplayProgram').value;
      const result = reviewPhysicsReplayCase({ job, build, targetId, draft: physicsCaseRead(), input: readPhysicsReplay() });
      if (!result || result.unlocatable) return result;
      const { definition, evaluation, samples, observation } = result;
      const observed = observation ? physicsObservation() : null;
      const owner = JSON.stringify([session, backendIdentity, targetId, job.id, build.id, build.snapshotId,
        context.path || '', context.sceneDraftToken || '', physicsCaseSelectionRevision, caseText, inputText, verification.sha256, job.physicsControl.sha256,
        observed?.sessionOwner || '', observed?.owner || '', evaluation, samples]);
      return { job, build, targetId, definition, evaluation, samples, observed, owner };
    } catch { return null; }
  }
  let physicsCaseRowsOwner = '', physicsCaseRowsEpoch = 0, physicsCaseRows = [];
  function clearPhysicsCaseRows() {
    if (physicsCaseRowsOwner || physicsCaseRows.length) physicsCaseRowsEpoch++;
    physicsCaseRowsOwner = ''; physicsCaseRows = [];
    if (el('projectBuildPhysicsCaseChecks').children.length) el('projectBuildPhysicsCaseChecks').replaceChildren();
  }
  const isBusy = () => Boolean(physicsDocuments?.isBusy() || physicsCaseDocuments?.isBusy());
  const physicsCaseSelectionAllowed = () => canInspect() && !isBusy();
  function renderPhysicsCase() {
    const { supported } = getScope();
    physicsCaseDocuments?.render();
    el('projectBuildPhysicsCaseEditor').hidden = !supported;
    el('projectBuildPhysicsCaseRun').hidden = !supported;
    el('projectBuildPhysicsCaseRun').disabled = !supported || !canRun() || Boolean(physicsCaseDocuments && !physicsCaseDocuments.runAllowed());
    el('projectBuildPhysicsCaseSample').disabled = !supported || !canRun() || !sampledPhysicsCase();
    el('projectBuildPhysicsCaseError').hidden = !physicsCaseError;
    el('projectBuildPhysicsCaseError').textContent = physicsCaseError ? t(physicsCaseError) : '';
    const list = el('projectBuildPhysicsCaseChecks'), result = el('projectBuildPhysicsCaseResult');
    const status = el('projectBuildPhysicsCaseSelectionStatus'); status.hidden = true; status.textContent = '';
    result.hidden = true;
    const targets = el('projectBuildPhysicsCaseInstances'); targets.replaceChildren();
    const sampled = sampledPhysicsCase();
    for (const check of sampled?.checks || []) {
      const option = document.createElement('option'); option.value = check.instanceId; targets.append(option);
    }
    const checked = checkedPhysicsCaseResult();
    if (!checked || checked.unlocatable) {
      clearPhysicsCaseRows();
      if (checked?.unlocatable) { status.hidden = false; status.textContent = t('物理样本不可定位：验收未完成或记录不完整。'); }
      return;
    }
    const { evaluation, samples, observed } = checked;
    if (physicsCaseRowsOwner !== checked.owner) {
      clearPhysicsCaseRows(); physicsCaseRowsOwner = checked.owner;
      const epoch = physicsCaseRowsEpoch;
      physicsCaseRows = evaluation.checks.map((check, index) => {
        const item = node('li', '', 'build-case-check'), label = node('p'); item.append(label);
        item.dataset.instanceId = check.instanceId; item.dataset.stepIndex = String(check.stepIndex); item.dataset.passed = String(check.passed);
        const position = check.positionAfter ? node('p', '', 'build-monospace') : null;
        const contact = check.contact ? node('p', '', 'build-monospace') : null;
        if (position) item.append(position); if (contact) item.append(contact);
        let button = null;
        const sample = samples[index];
        if (sample && observed && typeof selectSample === 'function') {
          button = node('button', '', 'doc-btn doc-btn-ghost build-physics-case-sample'); button.type = 'button'; item.append(button);
          const owner = checked.owner;
          const request = { sessionOwner: observed.sessionOwner, navigationOwner: observed.owner,
            backendId: checked.job.backendId, jobId: checked.job.id, buildId: checked.build.id, snapshotId: checked.build.snapshotId,
            assemblyId: checked.targetId, visitIndex: sample.visitIndex, sceneId: sample.sceneId,
            instanceId: sample.instanceId, stepIndex: sample.stepIndex, sequence: sample.sequence };
          button.addEventListener('click', () => {
            // Detached buttons and a previous context never regain authority,
            // even if a later draft or task returns to identical bytes (ABA).
            if (epoch !== physicsCaseRowsEpoch || !list.contains(button) || !physicsCaseSelectionAllowed()) return;
            const current = checkedPhysicsCaseResult();
            if (!current || current.unlocatable || current.owner !== owner || physicsCaseRowsOwner !== owner) {
              clearPhysicsCaseRows();
              if (getScope().open) { status.hidden = false; status.textContent = t('当前物理样本已变化，请刷新验收结果后重试。'); }
              return;
            }
            if (epoch !== physicsCaseRowsEpoch || !list.contains(button)) return;
            if (selectSample(request) !== true) {
              status.hidden = false; status.textContent = t('当前物理样本已变化，请刷新验收结果后重试。');
            }
          });
        }
        list.append(item); return { check, item, label, position, contact, button };
      });
    }
    el('projectBuildPhysicsCaseSummary').textContent = t({ passed: '物理验收通过', failed: '物理验收未通过', incomplete: '物理验收未完成' }[evaluation.status]);
    for (const row of physicsCaseRows) {
      const { check } = row;
      row.label.textContent = t('实例 {0} · 第 {1} 步 · {2}', check.instanceId, check.stepIndex, t(check.passed ? '检查通过' : '检查未通过'));
      if (row.position) row.position.textContent = t('位置：预期 {0} ± {1}，实际 {2} · {3}',
        JSON.stringify(check.positionAfter.expected), JSON.stringify(check.positionAfter.tolerance), JSON.stringify(check.positionAfter.actual),
        t(check.positionAfter.passed ? '检查通过' : '检查未通过'));
      if (row.contact) row.contact.textContent = t('扫掠碰撞（{0}）：预期 {1}，实际 {2} · {3}', check.contact.bodyId || t('任意碰撞体'),
        t(check.contact.exists ? '有碰撞' : '无碰撞'), t(check.contact.actual ? '有碰撞' : '无碰撞'), t(check.contact.passed ? '检查通过' : '检查未通过'));
      if (row.button) { row.button.textContent = t('查看本步物理样本'); row.button.disabled = !physicsCaseSelectionAllowed(); }
    }
    if (evaluation.status === 'incomplete' || physicsCaseRows.some(row => !row.button)) {
      status.hidden = false; status.textContent = t('物理样本不可定位：验收未完成或记录不完整。');
    }
    result.hidden = false;
  }

  function documentState(other) {
    const state = getDocumentState();
    const { build, available, backendId } = getScope();
    return { ...state, sceneId: available ? build?.entrySceneId || '' : '',
      buildIdentity: JSON.stringify([build?.id || '', build?.snapshotId || '', backendId || '']),
      available: state.available && available, active: state.active || other?.isBusy() };
  }
  const documentChanged = () => { physicsCaseSelectionRevision++; refresh(); };
  physicsDocuments = setupPhysicsReplayDocuments({
    container: el('projectBuildPhysicsDocuments'),
    getState: () => documentState(physicsCaseDocuments),
    getText: () => el('projectBuildPhysicsReplayProgram').value,
    setText: text => { physicsCaseSelectionRevision++; el('projectBuildPhysicsReplayProgram').value = text; physicsReplayError = ''; },
    request: documentRequest('管理物理回放文档'), onChange: documentChanged,
  });
  physicsCaseDocuments = setupPhysicsCaseDocuments({
    container: el('projectBuildPhysicsCaseDocuments'),
    getState: () => documentState(physicsDocuments),
    getText: () => el('projectBuildPhysicsCaseProgram').value,
    setText: text => { physicsCaseSelectionRevision++; el('projectBuildPhysicsCaseProgram').value = text; physicsCaseError = ''; },
    request: documentRequest('管理物理验收文档'), onChange: documentChanged,
  });

  function prepareCase() {
    if (!getScope().supported || !physicsCaseDocuments.runAllowed()) { refresh(); return; }
    try {
      const physicsReplayCase = physicsCaseRead();
      if (canonicalJson(physicsReplayCase.program) !== canonicalJson(readPhysicsReplay())) throw new Error('input mismatch');
      if (!physicsTargets.accepts(physicsReplayCase.program)) throw Object.assign(new Error('target'), { errorCode: 'runtime_physics2d_input_target_invalid' });
      physicsCaseError = '';
      const physicsReplaySceneId = physicsCaseDocuments.boundSceneId();
      return physicsReplaySceneId ? { physicsReplayCase, physicsReplaySceneId } : { physicsReplayCase };
    } catch {
      physicsCaseError = '物理验收格式或输入不匹配，请检查定义并明确复制当前输入。';
      el('projectBuildPhysicsCaseEditor').open = true; renderPhysicsCase(); el('projectBuildPhysicsCaseProgram').focus(); return;
    }
  }
  function prepareReplay() {
    if (!getScope().supported || !physicsDocuments.runAllowed()) { refresh(); return; }
    try {
      const physicsControlProgram = readPhysicsReplay();
      if (!physicsTargets.accepts(physicsControlProgram)) throw Object.assign(new Error('target'), { errorCode: 'runtime_physics2d_input_target_invalid' });
      physicsReplayError = '';
      const physicsReplaySceneId = physicsDocuments.boundSceneId();
      return physicsReplaySceneId ? { physicsControlProgram, physicsReplaySceneId } : { physicsControlProgram };
    } catch (error) {
      physicsReplayError = error.errorCode === 'runtime_physics2d_input_target_invalid' ? '逐角色输入含当前冻结工程不可用的目标，请修正 JSON 后再运行。' : error.errorCode === 'runtime_physics2d_input_json' ? '物理输入步骤不是有效的 JSON，请检查后重试。'
        : errorLabels[error.errorCode] || errorLabels.runtime_physics2d_input_invalid;
      el('projectBuildPhysicsReplayEditor').open = true; renderPhysicsReplay(); el('projectBuildPhysicsReplayProgram').focus(); return;
    }
  }

  el('projectBuildPhysicsReplay').addEventListener('click', () => run(prepareReplay));
  el('projectBuildPhysicsCaseRun').addEventListener('click', () => run(prepareCase));
  el('projectBuildPhysicsCaseProgram').addEventListener('input', () => { physicsCaseError = ''; physicsCaseSelectionRevision++; physicsCaseDocuments?.changed(); renderPhysicsCase(); });
  el('projectBuildPhysicsCaseInput').addEventListener('click', () => {
    try {
      const current = el('projectBuildPhysicsCaseProgram').value;
      let value = current.trim() ? JSON.parse(current) : { format: 'viento-physics2d-replay-case', schemaVersion: 1, checks: [] };
      if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.checks)) throw new Error('invalid');
      value.program = readPhysicsReplay(); el('projectBuildPhysicsCaseProgram').value = JSON.stringify(value, null, 2);
      physicsCaseSelectionRevision++; physicsCaseDocuments?.changed(); physicsCaseError = ''; renderPhysicsCase();
    } catch { physicsCaseError = '物理验收格式或输入不匹配，请检查定义并明确复制当前输入。'; renderPhysicsCase(); }
  });
  el('projectBuildPhysicsCaseUseInput').addEventListener('click', () => {
    try {
      const value = physicsCaseRead();
      if (physicsDocuments && !physicsDocuments.confirmReplace()) return;
      el('projectBuildPhysicsReplayProgram').value = JSON.stringify(value.program, null, 2);
      physicsCaseSelectionRevision++; physicsDocuments?.generated(); physicsReplayError = ''; physicsCaseError = ''; refresh();
    } catch { physicsCaseError = '物理验收格式或输入不匹配，请检查定义并明确复制当前输入。'; renderPhysicsCase(); }
  });
  el('projectBuildPhysicsCaseSample').addEventListener('click', () => {
    const value = sampledPhysicsCase();
    if (!value || !canRun()) return;
    if (el('projectBuildPhysicsCaseProgram').value.trim() && !window.confirm(t('生成会替换验收草稿，继续吗？'))) return;
    el('projectBuildPhysicsCaseProgram').value = JSON.stringify(value, null, 2); physicsCaseSelectionRevision++; physicsCaseDocuments?.generated(); physicsCaseError = ''; renderPhysicsCase();
  });
  el('projectBuildPhysicsCaseAdd').addEventListener('click', () => {
    try {
      let value = JSON.parse(el('projectBuildPhysicsCaseProgram').value);
      if (!Array.isArray(value.checks)) throw new Error('invalid');
      const number = id => { const raw = el(id).value; if (!raw.trim() || !Number.isFinite(Number(raw))) throw new Error('invalid'); return Number(raw); };
      const check = { instanceId: el('projectBuildPhysicsCaseInstance').value.trim(), stepIndex: number('projectBuildPhysicsCaseStep') };
      if (el('projectBuildPhysicsCasePosition').checked) check.positionAfter = { value: [number('projectBuildPhysicsCaseX'), number('projectBuildPhysicsCaseY')], tolerance: [number('projectBuildPhysicsCaseToleranceX'), number('projectBuildPhysicsCaseToleranceY')] };
      const contact = el('projectBuildPhysicsCaseContact').value;
      if (contact === 'yes' || contact === 'no') { check.contact = { exists: contact === 'yes' }; const body = el('projectBuildPhysicsCaseBody').value.trim(); if (body) check.contact.bodyId = body; }
      value.checks = value.checks.filter(row => row.instanceId !== check.instanceId || row.stepIndex !== check.stepIndex).concat(check);
      value = validateProjectPhysics2DReplayCase(value);
      el('projectBuildPhysicsCaseProgram').value = JSON.stringify(value, null, 2); physicsCaseSelectionRevision++; physicsCaseDocuments?.changed(); physicsCaseError = ''; renderPhysicsCase();
    } catch { physicsCaseError = '检查无效，请核对实例、步骤、位置、容差和碰撞体编号。'; renderPhysicsCase(); }
  });
  el('projectBuildPhysicsReplayExample').addEventListener('click', () => {
    if (!canRun() || !getScope().supported) { refresh(); return; }
    if (physicsDocuments && !physicsDocuments.confirmReplace()) return;
    const input = el('projectBuildPhysicsReplayProgram'); input.value = JSON.stringify(defaultPhysicsReplay(), null, 2);
    physicsCaseSelectionRevision++; physicsDocuments?.generated(); physicsReplayError = ''; renderPhysicsReplay(); renderPhysicsCase(); input.focus(); input.selectionStart = input.selectionEnd = 0;
  });
  function editPhysicsRange(pressed) {
    let program; try { program = readPhysicsReplay(); } catch { renderPhysicsReplay(); return; }
    if (!physicsTargets.canEdit(program)) return;
    const action = el('projectBuildPhysicsRangeAction').value;
    const startText = el('projectBuildPhysicsRangeStart').value, endText = el('projectBuildPhysicsRangeEnd').value;
    const start = Number(startText), end = Number(endText), error = el('projectBuildPhysicsRangeError');
    if (!PROJECT_PHYSICS2D_INPUT_REPLAY_ACTIONS.includes(action) || !/^\d+$/.test(startText) || !/^\d+$/.test(endText)
      || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || end > 30 || start > end || (pressed && end === 30)) {
      error.hidden = false; error.textContent = t('请输入有效的 1–30 步范围；按下范围不能包含第 30 步。'); return;
    }
    const updated = setProjectPhysics2DInputReplayRange(program, action, start - 1, end - 1, pressed, physicsTargets.selectedInstance(program));
    if (JSON.stringify(program) !== JSON.stringify(updated)) {
      el('projectBuildPhysicsReplayProgram').value = JSON.stringify(updated, null, 2);
      physicsCaseSelectionRevision++; physicsDocuments?.changed();
    }
    physicsReplayError = ''; error.hidden = true; renderPhysicsReplay(); renderPhysicsCase();
  }
  el('projectBuildPhysicsRangePress').addEventListener('click', () => editPhysicsRange(true));
  el('projectBuildPhysicsRangeRelease').addEventListener('click', () => editPhysicsRange(false));
  el('projectBuildPhysicsReplayProgram').addEventListener('input', () => { physicsReplayError = ''; physicsCaseSelectionRevision++; physicsDocuments?.changed(); renderPhysicsReplay(); renderPhysicsCase(); });
  return {
    isBusy,
    render() { renderPhysicsReplay(); renderPhysicsCase(); },
    closed() { physicsDocuments.closed(); physicsCaseDocuments.closed(); },
  };
}
