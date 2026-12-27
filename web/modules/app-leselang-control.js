import { profileIssueKey } from './progress-profile-feedback.js';
import { createReadSlot } from '../../engine/editor-reads.mjs';
import { createLeselangControlSession } from '../../engine/leselang-control-session.mjs';
import { describeLeseProposal } from './leselang-proposal-review.js';
import { renderInputImpact } from './input-impact-view.js';
import { isLeselangProposalScope } from '../../engine/leselang-scopes.mjs';
import { consoleScopes, consoleHint, createConsoleDrafts } from './leselang-console.js';
import { t, translatePage, onLanguageChange } from '../i18n/index.js';

// Keep draft inputs, gestures, transport cancellation and presentation in the shell.
export function setupLeselangControl({ getContext = () => ({}), request = async () => null,
  applied = async () => {}, setBusy = () => {} } = {}) {
  const anchor = document.getElementById('worldBrowserBtn'), container = anchor?.parentElement || document.getElementById('docEditActions');
  if (!container) return { open: () => false, close: () => true, refresh() {}, dispose() {}, isBusy: () => false };
  const button = document.createElement('button'); button.id = 'leselangControlBtn'; button.type = 'button'; button.className = 'doc-btn doc-btn-ghost'; button.dataset.i18n = 'Lese 控制';
  if (anchor && typeof container.insertBefore === 'function') container.insertBefore(button, anchor.nextSibling); else container.append(button);
  if (!document.getElementById('leselangControlStyle')) {
    const style = document.createElement('link'); style.id = 'leselangControlStyle'; style.rel = 'stylesheet'; style.href = '/web/leselang-control.css';
    (document.head || document.body).append(style);
  }
  const dialog = document.createElement('dialog'); dialog.id = 'leselangControlDialog'; dialog.className = 'leselang-control-dialog';
  dialog.setAttribute('aria-labelledby', 'leselangControlTitle'); dialog.setAttribute('data-viento-close-guard', 'true');
  dialog.innerHTML = `<header class="leselang-control-header"><h2 id="leselangControlTitle" data-i18n="Lese 控制"></h2><button id="leselangControlClose" type="button" class="doc-btn doc-btn-ghost" data-i18n="关闭控制台"></button></header>
    <div class="leselang-control-body"><p data-i18n="使用原生 Rust 虚拟机控制 Studio 工程。运行只读取已保存的 World 或生成修改提案；应用提案前不会保存。"></p>
    <p class="leselang-control-note"><span id="leselangControlSdk"></span><span id="leselangControlWorld"></span></p><p id="leselangControlAvailability" role="status"></p>
    <div class="leselang-control-toolbar">
      <label><span data-i18n="操作范围"></span><select id="leselangControlScope"></select></label>
      <label><span data-i18n="控制示例"></span><select id="leselangControlExample"></select></label>
      <button id="leselangControlLoadExample" type="button" class="doc-btn doc-btn-ghost" data-i18n="载入示例"></button><button id="leselangControlRefresh" type="button" class="doc-btn doc-btn-ghost" data-i18n="重新读取操作目录"></button></div>
    <div class="leselang-control-editors"><label><span data-i18n="Lese 源码"></span><textarea id="leselangControlSource" rows="12" spellcheck="false" autocapitalize="off" aria-describedby="leselangControlDraftHint"></textarea></label>
    <label><span data-i18n="命名参数（JSON，可留空）"></span><textarea id="leselangControlArguments" rows="6" spellcheck="false" autocapitalize="off" aria-describedby="leselangControlDraftHint"></textarea></label></div>
    <p id="leselangControlDraftHint" class="leselang-control-note" data-i18n="参数对象最多包含 8 个文本值。关闭会保留草稿；修改输入或切换来源会撤销旧提案。"></p>
    <details id="leselangControlCatalog"><summary data-i18n="完整操作目录与权限"></summary><p data-i18n="操作由宿主显式提供；此控制台不调用模型，也不执行游戏脚本。"></p><pre id="leselangControlOperations" tabindex="0"></pre></details>
    <section id="leselangControlReport" hidden><h3 data-i18n="运行报告"></h3><pre id="leselangControlResult" tabindex="0"></pre></section>
    <section id="leselangControlReview" hidden><h3 id="leselangControlReviewTitle" tabindex="-1" data-i18n="字段修改提案审阅"></h3><p id="leselangControlReviewHint" data-i18n="请核对对象、字段、修改前后值和来源修订。仅点击应用提案才会保存。"></p><section id="leselangControlInputImpact" class="input-impact" hidden></section><dl id="leselangControlProposal"></dl><section id="leselangControlProposalContentSection" hidden><h4 id="leselangControlProposalContentTitle"></h4><pre id="leselangControlProposalContent" tabindex="0"></pre><h4 id="leselangControlProposalChangesTitle"></h4><pre id="leselangControlProposalChanges" tabindex="0"></pre></section></section>
    </div><div class="leselang-control-feedback"><p id="leselangControlStatus" role="status" aria-live="polite"></p><pre id="leselangControlDiagnostic" tabindex="0" hidden></pre></div>
    <footer class="leselang-control-footer"><button id="leselangControlRun" type="button" class="doc-btn" data-i18n="运行并审阅"></button><button id="leselangControlApply" type="button" class="doc-btn" data-i18n="应用提案"></button><button id="leselangControlCancel" type="button" class="doc-btn doc-btn-ghost" data-i18n="停止本次运行"></button></footer>`;
  document.body.append(dialog);
  const el = suffix => dialog.querySelector('#leselangControl' + suffix);
  function fillOptions(field, options) {
    field.replaceChildren(...Object.entries(options).map(([value, { title }]) => {
      const option = document.createElement('option');
      option.value = value;
      option.dataset.i18n = title;
      option.textContent = t(title);
      return option;
    }));
  }
  fillOptions(el('Scope'), consoleScopes);
  // Keep only inputs per scope. Never restore a prior report or proposal.
  const initialDrafts = createConsoleDrafts(), drafts = { ...initialDrafts };
  let scope = 'world';
  const readOnlyScope = () => scope !== 'world' && !isLeselangProposalScope(scope);
  const draft = () => ({ example: el('Example').value, source: el('Source').value, arguments: el('Arguments').value });
  function restoreDraft() {
    el('Scope').value = scope;
    fillOptions(el('Example'), consoleScopes[scope].examples);
    el('Example').value = drafts[scope].example;
    el('Source').value = drafts[scope].source; el('Arguments').value = drafts[scope].arguments;
  }
  restoreDraft();
  const session = createLeselangControlSession();
  const input = () => ({ context: getContext(), scope, ...draft() });
  const reads = createReadSlot();
  let disposed = false, busyOwned = false;
  let status = '读取目录后可运行控制代码。', diagnostic = '', opener = null;
  const hostBusy = value => { if (busyOwned !== value) { busyOwned = value; setBusy(value); } };
  const stringify = value => { const text = JSON.stringify(value, null, 2); return text === undefined ? '' : text; };
  const errorDetails = error => {
    const lines = [typeof error?.message === 'string' ? error.message : String(error)];
    for (const detail of (Array.isArray(error?.payload?.diagnostics) ? error.payload.diagnostics : []).slice(0, 8)) {
      try { lines.push((typeof detail === 'string' ? detail : stringify(detail)).slice(0, 4096)); } catch { /* Keep the original transport diagnostic. */ }
    }
    return lines.join('\n').slice(0, 16384);
  };
  function operationStatus(detail) {
    if (detail?.code === 'leselang_profile_assembly_invalid') return () => t('请选择当前作品中已保存的组装工程。');
    const issue = profileIssueKey(detail?.code);
    if (issue) return () => t(issue);
    if (detail?.code === 'leselang_input_binding_invalid') return () => t('请检查动作和按键。每个动作须保留 1 到 16 个不同的物理键。');
    if (detail?.code === 'leselang_input_action_invalid') return () => t('请使用未被占用的动作名和有效按键，并检查映射容量。');
    if (detail?.phase !== 'compile') return;
    switch (detail.code) {
      case 'unknown_operation': return () => t('当前操作目录中找不到 {0}。请检查名称或操作范围，草稿已保留。', detail.operation);
      case 'argument_type_mismatch': return () => t('{0} 的参数 {1} 需要 {2}，实际为 {3}。草稿已保留。', detail.operation, detail.parameter, detail.expected, detail.actual);
      case 'syntax_call_depth_exceeded': return () => t('调用嵌套过深，请拆分表达式。草稿已保留。');
      case 'control_source_rejected': return () => t('程序超过编译限制，请拆分后重试。草稿已保留。');
    }
  }
  function selectCompileError(error, source) {
    const detail = error?.payload?.diagnostics?.[0], field = el('Source');
    const { start, end } = detail?.utf16 ?? {};
    if (detail?.phase !== 'compile' || field.value !== source || typeof field.setSelectionRange !== 'function'
      || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end <= start || end > source.length) return;
    field.focus();
    field.setSelectionRange(start, end);
  }
  function revoke(message = '输入已变化，旧提案已撤销。', reset = false) {
    if (!session.revoke({ reset })) return;
    reads.cancel(); hostBusy(false);
    status = message; diagnostic = '';
  }
  const missingService = '运行环境已就绪，当前工程缺少此范围所需的服务。草稿已保留。';
  function render() {
    if (disposed) return;
    const { phase, catalog, report } = session;
    const state = input(), c = state.context, p = session.approved(state);
    const running = phase === 'catalog' || phase === 'run', writing = phase === 'apply';
    button.hidden = c.available !== true; button.disabled = writing;
    translatePage(dialog); button.textContent = t('Lese 控制');
    drafts[scope] = draft();
    dialog.dataset.dirty = String(session.hasReview || Object.entries(drafts).some(([key, value]) => {
      const initial = initialDrafts[key];
      return value.source !== initial.source || value.arguments !== initial.arguments;
    }));
    dialog.setAttribute('aria-busy', String(Boolean(phase)));
    el('Scope').disabled = writing; el('Apply').hidden = readOnlyScope();
    el('Source').disabled = writing; el('Arguments').disabled = writing; el('Example').disabled = writing; el('LoadExample').disabled = writing;
    el('Close').disabled = writing; el('Refresh').disabled = Boolean(phase) || !session.ready(state);
    el('Run').disabled = !session.canRun(state);
    el('Apply').disabled = !p;
    el('Cancel').disabled = !running;
    const sdk = catalog?.runtime?.sdkVersion;
    el('Sdk').textContent = sdk ? `LeseLang SDK ${sdk} · ` : '';
    el('World').textContent = catalog ? t('已保存 World：{0} · 修订：{1}', catalog.world.id, catalog.world.revision) : t('仅使用已保存的工程状态。');
    const hint = consoleHint(scope, el('Example').value, c.editable === true && catalog?.canPropose !== false);
    el('Availability').textContent = !session.ready(state) ? t('请先保存或取消当前编辑，并等待工程操作完成。')
      : catalog?.available === false ? t(catalog.runtime?.available ? missingService : 'LeseLang 运行环境尚未配置，请按设置指南准备后刷新。')
      : hint ? t(hint) : '';
    el('Operations').textContent = catalog ? stringify({ profile: catalog.profile, protocolVersion: catalog.protocolVersion, runtime: catalog.runtime, control: catalog.control, operations: catalog.operations, limits: catalog.limits }) : '';
    el('Report').hidden = !report; el('Result').textContent = report ? stringify(report) : '';
    el('Review').hidden = !p; el('Proposal').replaceChildren();
    const review = describeLeseProposal(p, t);
    renderInputImpact(el('InputImpact'), review.comparison, t, document);
    el('ReviewTitle').textContent = t(review.title);
    el('ReviewHint').textContent = t(review.hint);
    el('ProposalContentSection').hidden = !review.creation && !review.sourceChange;
    el('ProposalContentTitle').textContent = t(review.mapSource ? '输入映射原文（修改前）' : review.sourceChange ? '组装工程原文（修改前）' : '将创建的完整文档原文');
    el('ProposalChangesTitle').textContent = t(review.mapSource ? '输入映射原文（修改后）' : review.sourceChange ? '组装工程原文（修改后）' : '将提交的完整变更');
    el('ProposalContent').textContent = review.sourceChange ? p.beforeText : review.creation ? p.content : '';
    el('ProposalChanges').textContent = review.sourceChange ? p.content : review.creation ? stringify(p.changes) : '';
    if (p) {
      for (const [key, value] of review.rows) {
        const term = document.createElement('dt'), definition = document.createElement('dd'); term.textContent = t(key); definition.textContent = key === '提案有效期' && typeof value === 'number' && Number.isFinite(value) ? new Date(value).toISOString() : typeof value === 'string' ? value : stringify(value); el('Proposal').append(term, definition);
      }
    }
    el('Status').textContent = typeof status === 'function' ? status() : t(status); el('Diagnostic').hidden = !diagnostic; el('Diagnostic').textContent = diagnostic;
  }
  const staleMessage = '工程来源或编辑状态已变化。草稿已保留，请重新读取操作目录。';
  function refresh() {
    if (disposed) return;
    if (dialog.open && session.phase !== 'apply') {
      const state = input();
      if (!session.owns(state) || !session.ready(state)) revoke(staleMessage, true);
      else if (session.hasReview && !session.approved(state)) revoke();
    }
    render();
  }
  async function dispatch(action) {
    if (disposed || !dialog.open || session.phase) return;
    let command;
    try { command = session.begin(action, input()); }
    catch (error) {
      status = '无法运行。请检查源码与命名参数；草稿已保留。';
      diagnostic = error.field === 'arguments' ? t('命名参数必须是最多包含 8 个文本值的 JSON 对象。')
        : error.field === 'source' ? t('请输入 Lese 源码。') : error.message || '';
      render(); return;
    }
    if (!command) {
      if (action === 'apply' && session.hasReview) { revoke(); render(); }
      return;
    }
    const read = action === 'apply' ? null : reads.begin();
    status = action === 'catalog' ? '正在读取 Lese 操作目录…' : action === 'run' ? '正在原生虚拟机中运行…' : '正在应用已审阅提案…';
    diagnostic = ''; hostBusy(true); render();
    try {
      if (disposed || !session.current(command, input())) return;
      const next = await request(command, read ? { signal: read.signal } : {});
      if (disposed || (!dialog.open && action !== 'apply') || !session.accept(command, input(), next)) return;
      if (action === 'catalog') {
        status = !session.catalog.available
          ? (session.catalog.runtime?.available ? missingService : 'Lese 运行环境尚未准备。草稿已保留。')
          : consoleScopes[scope].loaded || '操作目录已读取。运行只读取或生成提案。';
      } else if (action === 'run') {
        status = session.hasReview ? '运行完成，尚未保存。请审阅提案后明确应用。' : '运行完成；未生成修改提案，也未保存。';
      } else {
        status = session.receipt.status === 'unchanged' ? '已确认字段未变化；未重复保存。' : '提案已保存。';
        if (session.owns(input())) {
          try {
            const change = session.reviewedSourceChange;
            const current = () => !disposed && dialog.open && session.current(command, input()) && session.owns(input());
            if (change) await applied(session.receipt.result, { change, current });
            else await applied(session.receipt.result);
            if (!disposed) session.refreshed(input());
          }
          catch (error) { status = '提案已保存，但界面刷新失败。请重新读取工程；不要重复应用。'; diagnostic = errorDetails(error); }
        } else status = '提案已保存到原工程；当前工程来源已变化，请重新读取。';
      }
    } catch (error) {
      if (!disposed && session.current(command, input())) {
        const refusal = session.applyRefusal(command, error);
        status = action === 'catalog' ? '无法读取操作目录。草稿已保留。'
          : action === 'run' ? '运行未完成。草稿已保留，未应用提案。'
          : refusal === 'changed' ? '工程内容已变化，本次提案未写入。请刷新目录并重新审阅。'
          : refusal === 'expired' ? '提案已过期，本次未写入。请刷新目录并重新审阅。'
          : refusal === 'forbidden' ? '当前不允许应用提案，本次未写入。请检查工程的编辑状态。'
          : '应用结果未确认。请重新读取工程核对；不会自动重试。';
        diagnostic = errorDetails(error);
        if (action === 'run' && dialog.open) {
          status = operationStatus(error?.payload?.diagnostics?.[0]) ?? status;
          selectCompileError(error, command.source);
        }
      }
    } finally {
      read?.finish();
      const stale = !disposed && !session.current(command, input());
      if (session.finish(command)) {
        if (stale) { session.revoke({ reset: true }); status = staleMessage; diagnostic = ''; }
        hostBusy(false);
        if (!disposed) {
          render();
          if (action === 'run' && !stale && session.hasReview && dialog.open) {
            const title = el('ReviewTitle');
            title.focus({ preventScroll: true });
            title.scrollIntoView?.({ block: 'start' });
          }
        }
      }
    }
  }
  function close() {
    if (session.phase === 'apply') return false;
    revoke(session.receipt ? status : '控制台已关闭。草稿已保留。', true);
    if (dialog.open) dialog.close(); if (opener?.focus) opener.focus(); return true;
  }
  function open() {
    if (disposed || session.phase || getContext().available !== true) return false;
    if (dialog.open) { el('Source').focus(); return true; }
    opener = document.activeElement || button; dialog.showModal(); el('Source').focus(); render(); dispatch('catalog'); return true;
  }
  function inputChanged() { if (session.phase === 'apply') return; revoke(); render(); }
  function changeScope() {
    const next = el('Scope').value;
    if (!dialog.open || session.phase === 'apply' || !Object.hasOwn(drafts, next) || next === scope) { el('Scope').value = scope; return; }
    drafts[scope] = draft();
    revoke('读取目录后可运行控制代码。', true);
    scope = next; restoreDraft(); render(); dispatch('catalog');
  }
  function loadExample() {
    if (session.phase === 'apply') return;
    const { examples } = consoleScopes[scope];
    if (!Object.hasOwn(examples, el('Example').value)) return;
    const example = examples[el('Example').value];
    if ((el('Source').value !== example.source || el('Arguments').value !== example.arguments) && !window.confirm(t('载入示例会替换当前源码和参数草稿，是否继续？'))) return;
    el('Source').value = example.source; el('Arguments').value = example.arguments; inputChanged(); el('Source').focus();
  }
  button.addEventListener('click', open); el('Close').addEventListener('click', close); el('Refresh').addEventListener('click', () => dispatch('catalog'));
  el('Run').addEventListener('click', () => dispatch('run')); el('Apply').addEventListener('click', () => dispatch('apply')); el('Cancel').addEventListener('click', () => { if (session.phase === 'catalog' || session.phase === 'run') { revoke('本次读取或运行已停止。草稿已保留，未应用提案。'); render(); } });
  el('Scope').addEventListener('change', changeScope);
  el('LoadExample').addEventListener('click', loadExample);
  for (const name of ['Source', 'Arguments']) el(name).addEventListener('input', inputChanged);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close', () => { if (!dialog.open && session.phase !== 'apply') { revoke(session.receipt ? status : '控制台已关闭。草稿已保留。', true); render(); } });
  dialog.addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key?.toLowerCase() === 's') { event.preventDefault(); event.stopPropagation(); } });
  function keepReviewVisible() {
    if (disposed || !dialog.open || !session.hasReview || document.activeElement !== el('ReviewTitle')) return;
    el('ReviewTitle').scrollIntoView?.({ block: 'start' });
  }
  const unsubscribe = onLanguageChange(() => { render(); keepReviewVisible(); });
  window.addEventListener?.('resize', keepReviewVisible);
  render();
  return { open, close, refresh, isBusy: () => Boolean(session.phase), dispose() {
    if (disposed) return; disposed = true; session.revoke({ reset: true }); reads.cancel(); hostBusy(false); unsubscribe?.();
    window.removeEventListener?.('resize', keepReviewVisible); button.remove(); dialog.remove();
  } };
}
