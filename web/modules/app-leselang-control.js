import { LESELANG_MENU_SCOPE, LESELANG_FILM_SCOPE } from '../../engine/leselang-control.mjs';
import { t, translatePage, onLanguageChange } from '../i18n/index.js';

// The host owns the Rust VM, saved World and proposal ledger. This controller
// owns an editable draft and the explicit review/apply gesture only.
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
    <p id="leselangControlWorld" class="leselang-control-note"></p><p id="leselangControlAvailability" role="status"></p>
    <div class="leselang-control-toolbar">
      <label><span data-i18n="操作范围"></span><select id="leselangControlScope"><option value="world" data-i18n="工程控制"></option><option value="${LESELANG_MENU_SCOPE}" data-i18n="菜单编辑（只读）"></option><option value="${LESELANG_FILM_SCOPE}" data-i18n="影视单集（只读）"></option></select></label>
      <label><span data-i18n="控制示例"></span><select id="leselangControlExample"></select></label>
      <button id="leselangControlLoadExample" type="button" class="doc-btn doc-btn-ghost" data-i18n="载入示例"></button><button id="leselangControlRefresh" type="button" class="doc-btn doc-btn-ghost" data-i18n="重新读取操作目录"></button></div>
    <div class="leselang-control-editors"><label><span data-i18n="Lese 源码"></span><textarea id="leselangControlSource" rows="12" spellcheck="false" autocapitalize="off" aria-describedby="leselangControlDraftHint"></textarea></label>
    <label><span data-i18n="命名参数（JSON，可留空）"></span><textarea id="leselangControlArguments" rows="6" spellcheck="false" autocapitalize="off" aria-describedby="leselangControlDraftHint"></textarea></label></div>
    <p id="leselangControlDraftHint" class="leselang-control-note" data-i18n="参数对象最多包含 8 个文本值。关闭会保留草稿；修改输入或切换来源会撤销旧提案。"></p>
    <details id="leselangControlCatalog"><summary data-i18n="完整操作目录与权限"></summary><p data-i18n="操作由宿主显式提供；此控制台不调用模型，也不执行游戏脚本。"></p><pre id="leselangControlOperations" tabindex="0"></pre></details>
    <section id="leselangControlReport" hidden><h3 data-i18n="运行报告"></h3><pre id="leselangControlResult" tabindex="0"></pre></section>
    <section id="leselangControlReview" hidden><h3 id="leselangControlReviewTitle" data-i18n="字段修改提案审阅"></h3><p id="leselangControlReviewHint" data-i18n="请核对对象、字段、修改前后值和来源修订。仅点击应用提案才会保存。"></p><dl id="leselangControlProposal"></dl><section id="leselangControlProposalContentSection" hidden><h4 data-i18n="将创建的完整行为原文"></h4><pre id="leselangControlProposalContent" tabindex="0"></pre><h4 data-i18n="将提交的完整变更"></h4><pre id="leselangControlProposalChanges" tabindex="0"></pre></section></section>
    </div><div class="leselang-control-feedback"><p id="leselangControlStatus" role="status" aria-live="polite"></p><pre id="leselangControlDiagnostic" tabindex="0" hidden></pre></div>
    <footer class="leselang-control-footer"><button id="leselangControlRun" type="button" class="doc-btn" data-i18n="运行并审阅"></button><button id="leselangControlApply" type="button" class="doc-btn" data-i18n="应用提案"></button><button id="leselangControlCancel" type="button" class="doc-btn doc-btn-ghost" data-i18n="停止本次运行"></button></footer>`;
  document.body.append(dialog);
  const el = suffix => dialog.querySelector('#leselangControl' + suffix);
  function readExample(operation, args, page = false) {
    // Named runtime inputs are text. Keep typed frame and rate literals in the program.
    const inputs = Object.fromEntries(Object.entries(args).filter(([, value]) => typeof value === 'string'));
    const params = Object.keys(inputs).map(key => key + ': string').join(', ');
    const call = Object.entries(args).map(([key, value]) => key + ': ' + (typeof value === 'number' ? value : key));
    if (page) call.push('offset: 0');
    return { source: `fn main(${params}) = studio.${operation}(${call.join(', ')})`,
      arguments: JSON.stringify(inputs, null, 2) };
  }
  const menuExample = (operation, values, page) =>
    readExample('behavior.creation.menu.' + operation, { scene_object_id: '', assembly_object_id: '', ...values }, page);
  const examples = {
    episodes: readExample('film.episodes.page', {}, true),
    episode: readExample('film.episode.summary', { episode_object_id: '' }),
    issues: readExample('film.episode.diagnostics', { episode_object_id: '' }, true),
    shots: readExample('film.shots.page', { episode_object_id: '' }, true),
    shot: readExample('film.shot.summary', { episode_object_id: '', shot_id: 'S01' }),
    shotMove: readExample('film.shot.move', { episode_object_id: '', shot_id: 'S01', direction: 'down' }),
    cuts: readExample('film.cuts.page', { episode_object_id: '' }, true),
    cut: readExample('film.cut.summary', { episode_object_id: '', cut_id: '' }),
    cutIssues: readExample('film.cut.diagnostics', { episode_object_id: '', cut_id: '' }, true),
    clips: readExample('film.clips.page', { episode_object_id: '', cut_id: '' }, true),
    clip: readExample('film.clip.summary', { episode_object_id: '', cut_id: '', clip_id: 'V001' }),
    cutCreate: readExample('film.cut.create', { episode_object_id: '', numerator: 24, denominator: 1 }),
    clipTrim: readExample('film.clip.trim', { episode_object_id: '', clip_id: 'V001', source_in: 0, source_out: 24 }),
    clipMove: readExample('film.clip.move', { episode_object_id: '', clip_id: 'V001', direction: 'down' }),
    clipReplace: readExample('film.clip.replace', { episode_object_id: '', clip_id: 'V001', asset_id: '' }),
    clipSplit: readExample('film.clip.split', { episode_object_id: '', clip_id: 'V001', at: 12 }),
    cutFrame: readExample('film.cut.frame', { episode_object_id: '', cut_id: '', frame: 0 }),
    cutAudio: readExample('film.cut.audio.page', { episode_object_id: '', cut_id: '', frame: 0 }, true),
    recovery: menuExample('recovery.page', { member_scene_id: '' }, true),
    character: menuExample('recovery.summary', { member_scene_id: '', instance_id: '' }),
    move: menuExample('move', { parameters: '', item_id: 'retry', direction: 'up' }),
    recover: menuExample('recover', { parameters: '', item_id: 'retry', instance_id: '', mode: 'both' }),
    summary: { source: 'fn main() = studio.world.summary()', arguments: '' },
    objects: { source: 'fn main() = studio.objects.page(search: "", type_ref: "", offset: 0)', arguments: '' },
    property: { source: 'fn main(object_id: string, property_path: string, value: string) = studio.property.propose_set(object_id: object_id, property_path: property_path, value: value)', arguments: '{\n  "object_id": "",\n  "property_path": "",\n  "value": ""\n}' },
    behavior: { source: 'fn main(scene_object_id: string, document_type: string, source_path: string, content: string) = studio.behavior.propose_create(scene_object_id: scene_object_id, document_type: document_type, source_path: source_path, content: content)',
      arguments: JSON.stringify({ scene_object_id: '', document_type: '', source_path: 'documents/behaviors/new-behavior.json',
        content: JSON.stringify({ format: 'viento-scene-behaviors', schemaVersion: 1, sceneObjectId: '', bindings: [{ bindingId: '', instanceId: '',
          implementation: { backendId: 'org.viento.godot4', language: 'gdscript', sourceObjectId: '' }, parameters: { clip_id: '' }, events: [] }] }, null, 2) }, null, 2) },
  };
  const labels = {
    world: { summary: '读取工程概况', objects: '列出对象', property: '提出字段修改', behavior: '创建行为提案' },
    [LESELANG_FILM_SCOPE]: { episodes: '列出单集', episode: '查看单集概况', issues: '检查单集问题', shots: '列出镜头顺序',
      shot: '查看镜头与声音提示', shotMove: '预览镜头调序',
      cuts: '列出剪辑版本',
      cut: '查看剪辑概况',
      cutIssues: '检查剪辑问题',
      clips: '列出片段顺序',
      clip: '查看片段与帧范围',
      cutCreate: '从分镜预览粗剪',
      clipTrim: '预览裁剪片段',
      clipMove: '预览片段调序',
      clipReplace: '预览替换画面素材',
      clipSplit: '预览拆分片段',
      cutFrame: '定位剪辑帧与源帧',
      cutAudio: '列出指定帧的声音提示',
    },
    [LESELANG_MENU_SCOPE]: { recovery: '列出可恢复的角色', character: '读取角色复活配置', move: '移动菜单按钮', recover: '填入复活配置' },
  };
  // Keep only input drafts per scope. Never restore a prior report, catalog or proposal.
  const defaults = { world: 'summary', [LESELANG_MENU_SCOPE]: 'recovery', [LESELANG_FILM_SCOPE]: 'episodes' };
  const drafts = Object.fromEntries(Object.entries(defaults).map(([key, example]) => [key, { example, ...examples[example] }]));
  let scope = 'world';
  const readOnlyScope = () => scope !== 'world';
  const draft = () => ({ example: el('Example').value, source: el('Source').value, arguments: el('Arguments').value });
  function restoreDraft() {
    el('Scope').value = scope;
    el('Example').replaceChildren(...Object.entries(labels[scope]).map(([value, key]) => {
      const option = document.createElement('option'); option.value = value; option.dataset.i18n = key; option.textContent = t(key); return option;
    }));
    el('Example').value = drafts[scope].example;
    el('Source').value = drafts[scope].source; el('Arguments').value = drafts[scope].arguments;
  }
  restoreDraft();
  let disposed = false, phase = '', busyOwned = false, epoch = 0, abort = null, owner = null, catalog = null, review = null, report = null;
  let status = '读取目录后可运行控制代码。', diagnostic = '', opener = null, receipt = null;
  const snapshot = () => ({ sourceToken: getContext().sourceToken });
  const sameOwner = () => owner && getContext().sourceToken === owner.sourceToken;
  const contextReady = () => { const c = getContext(); return !disposed && c.available === true && !c.dirty && !c.creating && !c.busy; };
  const signature = () => JSON.stringify([scope, el('Source').value, el('Arguments').value]);
  const current = generation => !disposed && dialog.open && generation === epoch && sameOwner() && contextReady();
  const worldReady = () => catalog?.supported === true && catalog.scope === (readOnlyScope() ? scope : undefined) && typeof catalog.world?.id === 'string' && catalog.world.id.length > 0 && typeof catalog.world?.revision === 'string' && catalog.world.revision.length > 0;
  const approved = () => !readOnlyScope() && review && sameOwner() && review.signature === signature() && worldReady()
    && review.worldId === catalog.world.id && review.revision === catalog.world.revision;
  const hostBusy = value => { if (busyOwned !== value) { busyOwned = value; setBusy(value); } };
  const stringify = value => { const text = JSON.stringify(value, null, 2); return text === undefined ? '' : text; };
  const errorDetails = error => {
    const lines = [typeof error?.message === 'string' ? error.message : String(error)];
    for (const detail of (Array.isArray(error?.payload?.diagnostics) ? error.payload.diagnostics : []).slice(0, 8)) {
      try { lines.push((typeof detail === 'string' ? detail : stringify(detail)).slice(0, 4096)); } catch { /* Keep the original transport diagnostic. */ }
    }
    return lines.join('\n').slice(0, 16384);
  };
  function validateProposal(p, world) {
    const nonempty = value => typeof value === 'string' && value.length > 0;
    if (!p || !['property.set', 'behavior.create', 'physics2d.create'].includes(p.command) || !['id', 'objectId', 'sourcePath'].every(key => nonempty(p[key]))
      || p.baseRevision !== world.revision || !(typeof p.expiresAt === 'number' && Number.isFinite(p.expiresAt) && p.expiresAt > 0 || nonempty(p.expiresAt))) throw Error('Invalid Lese control proposal.');
    if (p.command === 'property.set') {
      if (!['propertyPath', 'objectRevision', 'sourceRevision'].every(key => nonempty(p[key])) || !Object.hasOwn(p, 'beforeValue') || !Object.hasOwn(p, 'afterValue')) throw Error('Invalid Lese property proposal.');
      return;
    }
    if (!['sceneObjectId', 'documentType', 'content', 'sceneObjectRevision', 'sceneSourceRevision'].every(key => nonempty(p[key])) || !Array.isArray(p.changes) || p.changes.length !== 2) throw Error('Invalid Lese creation proposal.');
    const [creation, relation] = p.changes;
    if (creation?.kind !== p.command || creation.objectId !== p.objectId || creation.sourcePath !== p.sourcePath || creation.beforeText !== null || creation.beforeSourceRevision !== null
      || creation.afterText !== p.content || !nonempty(creation.afterSourceRevision) || !nonempty(creation.recordPath) || creation.record?.id !== p.objectId
      || creation.record.sourcePath !== p.sourcePath || creation.record.documentType !== p.documentType || !Array.isArray(creation.record.relations)
      || relation?.kind !== 'relation.add' || relation.objectId !== p.sceneObjectId || !nonempty(relation.sourcePath) || relation.targetObjectId !== p.objectId || relation.targetSourcePath !== p.sourcePath
      || relation.relation?.kind !== (p.command === 'physics2d.create' ? 'references' : 'behavior') || relation.relation.targetId !== p.objectId) throw Error('Incomplete Lese creation changes.');
    if (p.command === 'physics2d.create' && (relation.relation.slot !== 'physics2d' || creation.record.relations.length !== 1
      || creation.record.relations[0]?.kind !== 'references' || creation.record.relations[0].targetId !== p.sceneObjectId || creation.record.relations[0].slot !== ''
      || !Array.isArray(creation.record.assetBindings) || creation.record.assetBindings.length !== 0)) throw Error('Incomplete Lese physics relationships.');
  }
  function revoke(message = '输入已变化，旧提案已撤销。') {
    review = null; report = null;
    if (phase !== 'apply') { ++epoch; abort?.abort(); abort = null; phase = ''; hostBusy(false); }
    status = message; diagnostic = '';
  }
  function render() {
    if (disposed) return;
    const c = getContext(), running = phase === 'catalog' || phase === 'run', writing = phase === 'apply';
    button.hidden = c.available !== true; button.disabled = writing;
    translatePage(dialog); button.textContent = t('Lese 控制');
    drafts[scope] = draft();
    dialog.dataset.dirty = String(Boolean(review) || Object.entries(drafts).some(([key, value]) => {
      const initial = examples[defaults[key]];
      return value.source !== initial.source || value.arguments !== initial.arguments;
    }));
    dialog.setAttribute('aria-busy', String(Boolean(phase)));
    el('Scope').disabled = writing; el('Apply').hidden = readOnlyScope();
    el('Source').disabled = writing; el('Arguments').disabled = writing; el('Example').disabled = writing; el('LoadExample').disabled = writing;
    el('Close').disabled = writing; el('Refresh').disabled = Boolean(phase) || !contextReady();
    el('Run').disabled = Boolean(phase) || !contextReady() || !sameOwner() || !worldReady() || catalog.available !== true;
    el('Apply').disabled = Boolean(phase) || !contextReady() || c.editable !== true || !approved();
    el('Cancel').disabled = !running;
    el('World').textContent = worldReady() ? t('已保存 World：{0} · 修订：{1}', catalog.world.id, catalog.world.revision) : t('仅使用已保存的工程状态。');
    el('Availability').textContent = !contextReady() ? t('请先保存或取消当前编辑，并等待工程操作完成。')
      : catalog?.available === false ? t('LeseLang 运行环境尚未配置，请按设置指南准备后刷新。')
      : scope === LESELANG_FILM_SCOPE ? t('影视操作只读取已保存的单集。调序和剪辑预览不会保存。查询帧和声音不会移动播放头或发声。')
      : scope === LESELANG_MENU_SCOPE ? t('菜单编辑只返回查询结果或参数文本，不会创建提案或保存工程。')
      : c.editable !== true ? t('当前工程为只读；可查询，但不能应用修改提案。') : '';
    el('Operations').textContent = catalog ? stringify({ profile: catalog.profile, protocolVersion: catalog.protocolVersion, runtime: catalog.runtime, control: catalog.control, operations: catalog.operations, limits: catalog.limits }) : '';
    el('Report').hidden = !report; el('Result').textContent = report ? stringify(report) : '';
    el('Review').hidden = !approved(); el('Proposal').replaceChildren();
    const physics = approved() && review.proposal.command === 'physics2d.create';
    const behavior = approved() && review.proposal.command === 'behavior.create', creation = behavior || physics;
    el('ReviewTitle').textContent = t(physics ? '新二维物理文档审阅' : behavior ? '新行为创建提案审阅' : '字段修改提案审阅');
    el('ReviewHint').textContent = t(physics ? '保存会新建二维物理正文和登记，并更新场景的 physics2d 关系；场景正文和素材字节保持。' : behavior ? '请核对场景、文档身份、路径、完整原文和全部登记变更。应用会创建行为正文、文档登记及场景关系。' : '请核对对象、字段、修改前后值和来源修订。仅点击应用提案才会保存。');
    el('ProposalContentSection').hidden = !creation; el('ProposalContent').textContent = creation ? review.proposal.content : ''; el('ProposalChanges').textContent = creation ? stringify(review.proposal.changes) : '';
    if (approved()) {
      const p = review.proposal;
      const values = creation
        ? [[physics ? '对象编号' : '新行为文档编号', p.objectId], ['所属场景编号', p.sceneObjectId], ['文档类型', p.documentType], ['原文路径', p.sourcePath], ['场景原文路径', p.changes[1].sourcePath], ['World 来源修订', p.baseRevision], ['场景对象来源修订', p.sceneObjectRevision], ['场景原文来源修订', p.sceneSourceRevision], ['提案有效期', p.expiresAt]]
        : [['对象编号', p.objectId], ['字段名称', p.label], ['字段路径', p.propertyPath], ['原文路径', p.sourcePath], ['修改前', p.beforeValue], ['修改后', p.afterValue], ['World 来源修订', p.baseRevision], ['对象来源修订', p.objectRevision], ['原文来源修订', p.sourceRevision], ['提案有效期', p.expiresAt]];
      for (const [key, value] of values) {
        const term = document.createElement('dt'), definition = document.createElement('dd'); term.textContent = t(key); definition.textContent = key === '提案有效期' && typeof value === 'number' && Number.isFinite(value) ? new Date(value).toISOString() : typeof value === 'string' ? value : stringify(value); el('Proposal').append(term, definition);
      }
    }
    el('Status').textContent = t(status); el('Diagnostic').hidden = !diagnostic; el('Diagnostic').textContent = diagnostic;
  }
  function refresh() {
    if (disposed) return;
    if (dialog.open && phase !== 'apply' && (!sameOwner() || !contextReady())) {
      revoke('工程来源或编辑状态已变化。草稿已保留，请重新读取操作目录。'); catalog = null;
    }
    render();
  }
  async function readCatalog() {
    if (disposed || phase || !dialog.open || !contextReady()) return;
    revoke('正在读取 Lese 操作目录…'); owner = snapshot(); catalog = null; receipt = null;
    const generation = epoch; abort = new AbortController(); phase = 'catalog'; hostBusy(true); render();
    try {
      const next = await request(readOnlyScope() ? { action: 'catalog', scope } : { action: 'catalog' }, { signal: abort.signal });
      if (!current(generation)) return;
      if (next?.supported !== true || next.scope !== (readOnlyScope() ? scope : undefined) || (readOnlyScope() && next.canPropose !== false)
        || !Array.isArray(next.operations) || typeof next.available !== 'boolean' || typeof next.world?.id !== 'string' || !next.world.id || typeof next.world?.revision !== 'string' || !next.world.revision) throw Error('Invalid Lese control catalog.');
      catalog = next; status = !next.available ? 'Lese 运行环境尚未准备。草稿已保留。'
        : scope === LESELANG_FILM_SCOPE ? '影视操作目录已读取。'
        : scope === LESELANG_MENU_SCOPE ? '菜单操作目录已读取。' : '操作目录已读取。运行只读取或生成提案。';
    } catch (error) { if (current(generation)) { status = '无法读取操作目录。草稿已保留。'; diagnostic = errorDetails(error); } }
    finally { if (generation === epoch && !disposed) { phase = ''; abort = null; hostBusy(false); render(); } }
  }
  function parseArguments() {
    const raw = el('Arguments').value.trim(), value = raw ? JSON.parse(raw) : {};
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length > 8 || Object.values(value).some(item => typeof item !== 'string')) throw Error(t('命名参数必须是最多包含 8 个文本值的 JSON 对象。'));
    return value;
  }
  async function run() {
    if (phase || !dialog.open || !contextReady() || !sameOwner() || !worldReady() || catalog.available !== true) return;
    let args;
    try { args = parseArguments(); if (!el('Source').value.trim()) throw Error(t('请输入 Lese 源码。')); }
    catch (error) { review = null; report = null; status = '无法运行。请检查源码与命名参数；草稿已保留。'; diagnostic = error.message || ''; render(); return; }
    revoke('正在原生虚拟机中运行…'); receipt = null; const generation = epoch, input = signature(), world = { ...catalog.world };
    abort = new AbortController(); phase = 'run'; hostBusy(true); render();
    try {
      const next = await request({ action: 'run', source: el('Source').value, arguments: args, expectedWorldId: world.id, expectedRevision: world.revision,
        ...(readOnlyScope() ? { scope } : { allowProposals: getContext().editable === true }) }, { signal: abort.signal });
      if (!current(generation) || signature() !== input) return;
      if (next?.status !== 'verified' || next.scope !== (readOnlyScope() ? scope : undefined) || next.world?.id !== world.id || next.world?.revision !== world.revision || !Array.isArray(next.proposals) || next.proposals.length > 1 || !next.report || typeof next.report !== 'object') throw Error('Invalid Lese control report.');
      if (next.proposals.length) {
        if (readOnlyScope() || getContext().editable !== true) throw Error('A read-only run cannot create a proposal.');
        const p = next.proposals[0];
        validateProposal(p, world);
        review = { proposal: JSON.parse(JSON.stringify(p)), signature: input, worldId: world.id, revision: world.revision };
      }
      report = next.report; status = review ? '运行完成，尚未保存。请审阅提案后明确应用。' : '运行完成；未生成修改提案，也未保存。';
    } catch (error) { if (current(generation)) { review = null; report = null; status = '运行未完成。草稿已保留，未应用提案。'; diagnostic = errorDetails(error); } }
    finally { if (generation === epoch && !disposed) { phase = ''; abort = null; hostBusy(false); render(); } }
  }
  async function apply() {
    if (phase || !dialog.open || !contextReady() || getContext().editable !== true) return;
    if (!approved()) { if (review) { revoke(); render(); } return; }
    const proposal = review.proposal; review = null; phase = 'apply'; hostBusy(true); status = '正在应用已审阅提案…'; diagnostic = ''; render();
    try {
      const next = await request({ action: 'apply', proposalId: proposal.id }, {});
      if (disposed) return;
      if (!['applied', 'unchanged'].includes(next?.status) || next.proposalId !== proposal.id || !next.result || typeof next.result !== 'object') throw Error('Invalid Lese apply receipt.');
      receipt = next; catalog = null; report = next; status = next.status === 'unchanged' ? '已确认字段未变化；未重复保存。' : '提案已保存。';
      if (sameOwner()) {
        try { await applied(next.result); if (!disposed) owner = snapshot(); }
        catch (error) { status = '提案已保存，但界面刷新失败。请重新读取工程；不要重复应用。'; diagnostic = errorDetails(error); }
      } else status = '提案已保存到原工程；当前工程来源已变化，请重新读取。';
    } catch (error) {
      if (!disposed) { catalog = null; status = '应用结果未确认。请重新读取工程核对；不会自动重试。'; diagnostic = errorDetails(error); }
    } finally { phase = ''; hostBusy(false); if (!disposed) render(); }
  }
  function close() {
    if (phase === 'apply') return false;
    revoke(receipt ? status : '控制台已关闭。草稿已保留。');
    if (dialog.open) dialog.close(); if (opener?.focus) opener.focus(); return true;
  }
  function open() {
    if (disposed || phase || getContext().available !== true) return false;
    if (dialog.open) { el('Source').focus(); return true; }
    opener = document.activeElement || button; owner = snapshot(); dialog.showModal(); el('Source').focus(); render(); readCatalog(); return true;
  }
  function inputChanged() { if (phase === 'apply') return; revoke(); render(); }
  function changeScope() {
    const next = el('Scope').value;
    if (!dialog.open || phase === 'apply' || !Object.hasOwn(drafts, next) || next === scope) { el('Scope').value = scope; return; }
    drafts[scope] = draft();
    revoke('读取目录后可运行控制代码。'); catalog = null; receipt = null;
    scope = next; restoreDraft(); render(); readCatalog();
  }
  function loadExample() {
    if (phase === 'apply') return;
    if (!Object.hasOwn(labels[scope], el('Example').value)) return;
    const example = examples[el('Example').value];
    if ((el('Source').value !== example.source || el('Arguments').value !== example.arguments) && !window.confirm(t('载入示例会替换当前源码和参数草稿，是否继续？'))) return;
    el('Source').value = example.source; el('Arguments').value = example.arguments; inputChanged(); el('Source').focus();
  }
  button.addEventListener('click', open); el('Close').addEventListener('click', close); el('Refresh').addEventListener('click', readCatalog);
  el('Run').addEventListener('click', run); el('Apply').addEventListener('click', apply); el('Cancel').addEventListener('click', () => { if (phase === 'catalog' || phase === 'run') { revoke('本次读取或运行已停止。草稿已保留，未应用提案。'); render(); } });
  el('Scope').addEventListener('change', changeScope);
  el('LoadExample').addEventListener('click', loadExample);
  for (const name of ['Source', 'Arguments']) el(name).addEventListener('input', inputChanged);
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close', () => { if (!dialog.open && phase !== 'apply') { revoke(receipt ? status : '控制台已关闭。草稿已保留。'); render(); } });
  dialog.addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key?.toLowerCase() === 's') { event.preventDefault(); event.stopPropagation(); } });
  const unsubscribe = onLanguageChange(() => render()); render();
  return { open, close, refresh, isBusy: () => Boolean(phase), dispose() {
    if (disposed) return; disposed = true; ++epoch; abort?.abort(); abort = null; review = null; hostBusy(false); unsubscribe?.(); button.remove(); dialog.remove();
  } };
}
