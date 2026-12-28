import { leselangErrorCode } from '../../engine/leselang-values.mjs';
import { translateDiagnostic } from '../i18n/diagnostics.js';
import { assistantFailure } from './leselang-suggestion-feedback.js';
import { compileFeedback, compileSelection } from './leselang-compile-feedback.js';
import { workloadReview } from './studio-assistant-workload.js';

// One local sample for the entire settings dialog. Editing, selecting a
// different type or closing the form immediately retires its presentation.
export function setupRuleTrial({ service, snapshot, preview, t }) {
  let active, shown;
  const current = job => active === job && !job.abort.signal.aborted && job.row.node.isConnected;
  function explain(error) {
    const code = leselangErrorCode(error);
    if (code === 'template_rule_invalid' || code === 'project_configuration') {
      return translateDiagnostic(error.payload?.userMessage, error.message);
    }
    if (code === 'leselang_execution_failed' || code === 'leselang_draft_unverified') {
      return t('未通过本地检查。请核对 Lese 语法、参数顺序和返回值。');
    }
    if (code === 'leselang_template_changed') return t('模板已变化，请重新试跑。');
    if (code === 'leselang_workload_forbidden') return t('当前环境未启用本机 Lese 字段输入。');
    return code ? assistantFailure(code) : error.message || t('试跑失败，模板未变。');
  }
  function reset(row) {
    row.button.textContent = t('用模板值在本机试跑');
    row.button.disabled = !service?.available();
    row.button.title = row.button.disabled ? t('当前环境未启用本机 Lese 字段输入。') : '';
  }
  function clear() {
    if (active) {
      const job = active;
      active = null;
      clearTimeout(job.timer);
      job.abort.abort();
      reset(job.row);
    }
    if (shown) {
      shown.output.replaceChildren();
      shown.output.hidden = true;
      shown = null;
    }
  }
  function attach(row) {
    const { button, output } = row;
    if (!service) { button.hidden = true; return () => {}; }
    button.addEventListener('click', async () => {
      if (active?.row === row) { clear(); return; }
      const draft = snapshot();
      if (!draft || !service.available()) return;
      clear();
      const rule = row.value();
      const payload = { ...draft, type: { ...draft.type, fieldRules: [rule] }, includeRuleSample: true };
      const job = { row, abort: new AbortController() };
      active = job; shown = row;
      button.textContent = t('停止试跑');
      output.hidden = false;
      output.textContent = t('正在本机检查模板示例…');
      job.timer = setTimeout(() => {
        if (!current(job)) return;
        clear();
        shown = row;
        output.hidden = false;
        output.textContent = t('本地预览超时，草稿未变。');
      }, 15000);
      try {
        const checked = await service.run({ rule, workspaceId: draft.workspaceId, typeId: draft.type.id,
          source: draft.content, signal: job.abort.signal, current: () => current(job), allowDraft: true, localInputs: true,
          async parse(content, signal) {
            const result = await preview({ ...payload, content }, signal);
            if (!result.ruleSample) throw Error(t('当前后端不支持模板联动。'));
            return result.ruleSample;
          },
        });
        if (!current(job)) return;
        const { result, original } = checked;
        if (result.phase === 'keep') output.textContent = t('保持草稿原样') + ' · ' + result.note;
        else if (result.values.every((value, index) => value === original[index])) output.textContent = t('与当前草稿一致');
        else {
          output.textContent = t('试跑通过。以下建议未写入模板。');
          output.append(workloadReview(checked, result.values, true, true));
        }
      } catch (error) {
        if (!current(job)) return;
        const detail = error?.payload?.dispatched === false ? error.payload.diagnostics?.[0] : undefined;
        output.textContent = compileFeedback(detail, t)?.() ?? explain(error);
        const select = compileSelection(row.program, rule.source, detail);
        if (select) {
          const locate = output.ownerDocument.createElement('button');
          locate.type = 'button';
          locate.className = 'project-rule-locate';
          locate.textContent = t('定位错误');
          locate.addEventListener('click', () => {
            if (shown === row && output.contains(locate)) select();
          });
          output.append(locate);
        }
      } finally {
        clearTimeout(job.timer);
        if (active === job) {
          active = null;
          reset(row);
          output.scrollIntoView({ block: 'nearest' });
        }
      }
    });
    return () => { if (active?.row !== row) reset(row); };
  }
  return { attach, clear };
}
