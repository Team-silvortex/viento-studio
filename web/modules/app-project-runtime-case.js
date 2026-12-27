import { t } from '../i18n/index.js';
import { errorLabels } from './project-build-labels.js';
import { validateSceneControlProgram } from '../../engine/scene-control-program.mjs';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { validateRuntimeCase, validateRuntimeCasePlan, evaluateRuntimeCase } from '../../engine/runtime-verification-case.mjs';
import { setupRuntimeCaseDocuments } from './app-runtime-case-documents.js';

export const runtimeCaseMarkup = `    <details id="projectBuildCaseEditor" class="build-control-editor" hidden><summary data-i18n="编辑运行验收"></summary>
    <p id="projectBuildCaseSceneHint" class="build-hint" data-i18n="按实例和步骤检查位置或状态；运行使用冻结构建，保存用例需明确操作。执行完成与验收通过分别显示。"></p>
    <p id="projectBuildCaseProjectHint" class="build-hint" data-i18n="用例绑定入口场景，可被使用该场景的其他项目复用。运行使用冻结场景；保存校验当前作者场景，两者可能不同。" hidden></p>
    <div id="projectBuildCaseDocuments"></div>
    <button id="projectBuildCaseGenerate" type="button" class="doc-btn doc-btn-ghost" data-i18n="从完整控制采样生成验收"></button>
    <p id="projectBuildCaseHint" class="build-hint" data-i18n="可以粘贴验收 JSON，或先完成一次控制回放，再明确生成最后一步的预期检查。生成会替换当前验收文本。"></p>
    <label for="projectBuildCaseProgram" data-i18n="验收定义（JSON）"></label><textarea id="projectBuildCaseProgram" spellcheck="false" maxlength="262144" rows="9" aria-describedby="projectBuildCaseHint projectBuildCaseError"></textarea>
    <p id="projectBuildCaseError" role="alert" hidden></p></details>`;
export const runtimeCaseResultMarkup = `    <section id="projectBuildCaseResult" class="build-case-result" hidden aria-labelledby="projectBuildCaseTitle"><h3 id="projectBuildCaseTitle" data-i18n="运行验收结果"></h3>
    <p id="projectBuildCaseSummary" role="status" aria-live="polite"></p><ul id="projectBuildCaseChecks"></ul></section>`;

export function setupProjectRuntimeCase(el, { node, getScope, canRun, run, refresh, getBinding, getDocumentState, request }) {
  let caseError = '';
  // Temporary project cases must never inherit or overwrite a saved scene case.
  const caseDrafts = new Map();
  let caseDraftOwner = null;
  function selectCaseDraft() {
    const owner = getBinding().contextKey;
    if (owner === caseDraftOwner) return;
    const input = el('projectBuildCaseProgram');
    if (caseDraftOwner !== null) caseDrafts.set(caseDraftOwner, { text: input.value, start: input.selectionStart, end: input.selectionEnd });
    const draft = caseDrafts.get(owner);
    input.value = draft?.text || '';
    if (draft) { input.selectionStart = draft.start; input.selectionEnd = draft.end; }
    caseDraftOwner = owner; caseError = '';
  }

  function readRuntimeCase(scope) {
    const text = el('projectBuildCaseProgram').value;
    if (new TextEncoder().encode(text).length > 262144) throw Object.assign(new Error('Runtime case input is too large.'), { errorCode: 'runtime_case_limit' });
    let value;
    try { value = JSON.parse(text); }
    catch { throw Object.assign(new Error('Invalid verification JSON.'), { errorCode: 'runtime_case_json' }); }
    const definition = validateRuntimeCase(value), frozenPlan = scope.casePlan;
    if (!frozenPlan || definition.program.schemaVersion === 2 && !scope.instances) {
      throw Object.assign(new Error('Runtime verification is not supported by this build.'), { errorCode: 'runtime_case_unsupported' });
    }
    return validateRuntimeCasePlan(frozenPlan, definition);
  }
  function sampledRuntimeCase({ job, build, casePlan: frozenPlan, backendId }) {
    if (!frozenPlan || job?.kind !== 'run' || job.status !== 'succeeded' || job.buildId !== build?.id
      || job.backendId !== backendId || job.snapshotId !== build.snapshotId || job.runtime?.phase !== 'finished'
      || !Array.isArray(job.control?.samples)) return null;
    try {
      const program = validateSceneControlProgram(job.control.program), samples = job.control.samples;
      if (samples.length !== program.steps.length) return null;
      const last = samples.at(-1);
      const definition = validateRuntimeCasePlan(frozenPlan, { format: 'viento-runtime-case', schemaVersion: 1, program,
        checks: last.actors.map(actor => ({ instanceId: actor.instanceId, stepIndex: last.stepIndex,
          position: { value: actor.position, tolerance: 0.0001 }, state: actor.state })) });
      return evaluateRuntimeCase(frozenPlan, definition, samples, { complete: true }).status === 'passed' ? definition : null;
    } catch { return null; }
  }
  function renderRuntimeCase() {
    selectCaseDraft();
    const scope = getScope();
    const { job, build, casePlan, project, cases, scene, backendId } = scope;
    const permitted = canRun() && Boolean(casePlan);
    el('projectBuildCaseRun').hidden = !cases;
    el('projectBuildCaseRun').disabled = !permitted || !caseDocuments.runAllowed();
    el('projectBuildCaseEditor').hidden = !scene || project && !cases;
    el('projectBuildCaseSceneHint').hidden = project;
    el('projectBuildCaseProjectHint').hidden = !project;
    el('projectBuildCaseDocuments').hidden = project && !cases;
    el('projectBuildCaseGenerate').disabled = !permitted || !sampledRuntimeCase(scope);
    el('projectBuildCaseError').hidden = !caseError;
    el('projectBuildCaseError').textContent = caseError ? t(caseError) : '';
    const verification = job?.verification, list = el('projectBuildCaseChecks');
    list.replaceChildren();
    el('projectBuildCaseResult').hidden = job?.kind !== 'run' || !verification || job.buildId !== build?.id || job.snapshotId !== build?.snapshotId || job.backendId !== backendId;
    if (el('projectBuildCaseResult').hidden) return;
    try {
      const definition = validateRuntimeCasePlan(casePlan, verification.definition);
      if (canonicalJson(validateSceneControlProgram(job.control?.program)) !== canonicalJson(definition.program)) throw new Error('Verification program mismatch.');
      const evaluation = evaluateRuntimeCase(casePlan, definition, job.control?.samples || [],
        { complete: job.status === 'succeeded' && verification.evaluation?.complete === true });
      if (canonicalJson(evaluation) !== canonicalJson(verification.evaluation)) throw new Error('Invalid verification result.');
      const statuses = { passed: '验收通过', failed: '验收未通过', incomplete: '验收未完成' };
      el('projectBuildCaseSummary').textContent = t('{0} · 通过 {1} · 未通过 {2} · 无样本 {3}',
        t(statuses[evaluation.status]), evaluation.passedChecks, evaluation.failedChecks, evaluation.unavailableChecks);
      for (const check of evaluation.checks) {
        const item = node('li', '', 'build-case-check');
        item.append(node('p', t('实例 {0} · 第 {1} 步 · {2}', check.instanceId, check.stepIndex + 1,
          t({ passed: '检查通过', failed: '检查未通过', unavailable: '缺少有效样本' }[check.status]))));
        item.append(node('p', t('预期：{0}', JSON.stringify(check.expected)), 'build-monospace'));
        item.append(node('p', check.actual ? t('实际：{0}', JSON.stringify(check.actual)) : t('缺少有效样本'), 'build-monospace'));
        list.append(item);
      }
    } catch { el('projectBuildCaseSummary').textContent = t('验收结果不可读取，请刷新状态。'); }
  }

  function prepare() {
    if (!caseDocuments.runAllowed()) { refresh(); return; }
    const scope = getScope();
    try {
      const runtimeCase = readRuntimeCase(scope);
      caseError = '';
      if (scope.project) return { runtimeCase, runtimeCaseSceneId: scope.build.controlSceneId, expectedSnapshotId: scope.build.snapshotId };
      const sceneId = caseDocuments.boundSceneId();
      return sceneId ? { runtimeCase, runtimeCaseSceneId: sceneId } : { runtimeCase };
    } catch (error) {
      caseError = error.errorCode === 'runtime_case_json' ? '验收定义不是有效的 JSON，请检查后重试。'
        : errorLabels[error.errorCode] || errorLabels.runtime_case_invalid;
      el('projectBuildCaseEditor').open = true; renderRuntimeCase(); el('projectBuildCaseProgram').focus(); return;
    }
  }

  const caseDocuments = setupRuntimeCaseDocuments({
    container: el('projectBuildCaseDocuments'),
    getState: () => {
      const state = getDocumentState(), binding = getBinding();
      return { ...state, ...binding, available: state.available && (!binding.project || Boolean(getScope().casePlan)) };
    },
    getText: () => el('projectBuildCaseProgram').value,
    setText: text => { el('projectBuildCaseProgram').value = text; caseError = ''; },
    request, onChange: refresh,
  });
  el('projectBuildCaseRun').addEventListener('click', () => run(prepare));
  el('projectBuildCaseGenerate').addEventListener('click', () => {
    if (!canRun()) { refresh(); return; }
    const definition = sampledRuntimeCase(getScope());
    if (!definition) { renderRuntimeCase(); return; }
    const input = el('projectBuildCaseProgram'); input.value = JSON.stringify(definition, null, 2);
    caseDocuments.generated();
    caseError = ''; el('projectBuildCaseEditor').open = true; renderRuntimeCase(); input.focus(); input.selectionStart = input.selectionEnd = 0;
  });
  el('projectBuildCaseProgram').addEventListener('input', () => { caseError = ''; caseDocuments.changed(); renderRuntimeCase(); });
  return {
    selectDraft() { selectCaseDraft(); caseDocuments.render(); },
    render: renderRuntimeCase,
    isBusy: () => caseDocuments.isBusy(),
    closed: () => caseDocuments.closed(),
  };
}
