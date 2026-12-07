import { inspectSceneBehaviorCreateScalarParameters, proposeSceneBehaviorCreateScalarSet,
  proposeSceneBehaviorCreateScalarRemove } from '../../engine/scene-behavior-create-scalar-parameters.mjs';

// Local typed input only. The creator retains the raw fragment and owns review
// and Save; a stale or unfinished form never edits that fragment implicitly.
export function setupSceneBehaviorCreateScalars({ container, getContext = () => ({}), onUse = () => {},
  onDirtyChange = () => {}, translate = value => value } = {}) {
  const document = container.ownerDocument, prefix = 'sceneBehaviorCreateScalars';
  const baseKeys = ['session', 'catalog', 'epoch', 'readEpoch'];
  const ownerKeys = [...baseKeys, 'source', 'bindingId', 'backendId', 'language'];
  const sourceKeys = ['objectId', 'sourcePath', 'sourceRevision'];
  let disposed = false, base = null, owner = null, state = null, view = null, generation = 0;
  let drafts = [], busy = false, composing = false, lastDirty = false, pendingGuard = null;
  const form = () => ({ name: '', type: '', value: '' });
  const signature = value => JSON.stringify([value.name, value.type, value.value]);
  const dirty = value => Boolean(value?.mode && signature(value.form) !== value.baseline);
  const isDirty = () => !disposed && drafts.some(dirty);
  function notify() {
    const next = isDirty(); if (next === lastDirty) return;
    lastDirty = next; try { onDirtyChange(next); } catch { /* A notification cannot change author input. */ }
  }
  const identity = context => context && context.session && context.catalog && context.source && context.bindingId
    && typeof context.content === 'string';
  const sourceSnapshot = source => Object.fromEntries(sourceKeys.map(key => [key, source?.[key]]));
  const sameSource = (snapshot, source) => sourceKeys.every(key => snapshot[key] === source?.[key]);
  const same = (token, context = getContext()) => Boolean(token && token === owner && identity(context)
    && ownerKeys.every(key => token[key] === context[key]) && sameSource(token.sourceIdentity, context.source));
  const connected = token => Boolean(view && token === owner && document.body.contains(container)
    && Object.values(view.nodes).every(element => container.contains(element)));
  const writable = token => same(token) && connected(token) && getContext().current === true
    && !getContext().pending && getContext().editable !== false && getContext().readonly !== true;
  const mutable = token => !disposed && !busy && !composing && writable(token);
  const inspect = content => { try { return inspectSceneBehaviorCreateScalarParameters({ content }); } catch { return null; } };
  function reset() {
    generation++; owner = null; base = null; state = null; drafts = []; busy = false; composing = false; pendingGuard = null;
    view = null; container.replaceChildren(); container.hidden = true; notify();
  }
  function options(select, values, selected) {
    const fingerprint = JSON.stringify(values);
    if (select.__scalarOptions !== fingerprint) {
      select.replaceChildren(); for (const [value, label] of values) { const option = document.createElement('option'); option.value = value; option.textContent = label; select.append(option); }
      select.__scalarOptions = fingerprint;
    }
    select.value = selected;
  }
  function showForm() {
    if (!view || !state) return;
    view.nodes.Name.value = state.form.name; view.nodes.Type.value = state.form.type;
    const previous = view.nodes.Value, element = document.createElement(state.form.type === 'boolean' ? 'select' : 'textarea');
    element.id = prefix + 'Value'; element.spellcheck = false;
    if (state.form.type === 'boolean') {
      const values = [['', translate('请选择布尔值')], ['true', translate('真')], ['false', translate('假')]];
      if (state.form.value && !['true', 'false'].includes(state.form.value)) values.push([state.form.value, state.form.value]);
      options(element, values, state.form.value);
    } else { element.rows = state.form.type === 'number' ? 2 : 3; element.inputMode = state.form.type === 'number' ? 'decimal' : 'text'; element.value = state.form.value; }
    previous.parentElement.replaceChildren(view.valueCaption, element); view.nodes.Value = element;
    view.valueDisplay = { raw: state.form.value, displayed: element.value };
    bindInput(element, 'value', view.token);
  }
  function bindInput(element, key, token) {
    const active = () => view?.nodes[key === 'name' ? 'Name' : 'Value'] === element && container.contains(element);
    const capture = event => {
      if (!active() || !writable(token) || busy || !state?.mode) return;
      state.form[key] = key === 'value' && element.value === view.valueDisplay.displayed ? view.valueDisplay.raw : element.value; state.message = ''; if (event.isComposing) composing = true;
      notify(); refresh();
    };
    element.addEventListener('input', capture); element.addEventListener('change', capture);
    element.addEventListener('compositionstart', () => { if (active() && writable(token) && !busy) { composing = true; refresh(); } });
    element.addEventListener('compositionend', event => { if (active() && writable(token) && !busy) { composing = false; capture(event); } });
  }
  function createView(token) {
    container.innerHTML = `<h4 id="${prefix}Title"></h4><p id="${prefix}Note" class="scene-behavior-create-note"></p>
      <div class="scene-behavior-create-scalars-tools"><label><span id="${prefix}SelectCaption"></span><select id="${prefix}Select"></select></label>
      <button id="${prefix}Load" type="button" class="doc-btn doc-btn-ghost"></button><button id="${prefix}New" type="button" class="doc-btn doc-btn-ghost"></button></div>
      <fieldset id="${prefix}Form" hidden><legend id="${prefix}Legend"></legend><div class="scene-behavior-create-scalars-fields">
      <label><span id="${prefix}NameCaption"></span><input id="${prefix}Name" type="text" spellcheck="false" maxlength="64"></label>
      <label><span id="${prefix}TypeCaption"></span><select id="${prefix}Type"></select></label>
      <label class="scene-behavior-create-scalars-value"><span id="${prefix}ValueCaption"></span><textarea id="${prefix}Value"></textarea></label></div>
      <p id="${prefix}Validation" class="scene-behavior-create-note"></p><div class="scene-behavior-create-scalars-actions">
      <button id="${prefix}Use" type="button" class="doc-btn doc-btn-ghost"></button><button id="${prefix}Remove" type="button" class="doc-btn doc-btn-ghost"></button>
      <button id="${prefix}Discard" type="button" class="doc-btn doc-btn-ghost"></button></div></fieldset>
      <button id="${prefix}DiscardAll" type="button" class="doc-btn doc-btn-ghost"></button>
      <p id="${prefix}Status" class="scene-behavior-create-note" role="status" aria-live="polite"></p>`;
    const keys = ['Title','Note','SelectCaption','Select','Load','New','Form','Legend','NameCaption','Name','TypeCaption','Type','Value','Validation','Use','Remove','Discard','DiscardAll','Status'];
    const nodes = Object.fromEntries(keys.map(key => [key, container.querySelector('#' + prefix + key)]));
    view = { token, nodes, valueCaption: container.querySelector('#' + prefix + 'ValueCaption') };
    bindInput(nodes.Name, 'name', token);
    nodes.Type.addEventListener('change', () => { if (!mutable(token) || !state.mode) return; state.form.type = nodes.Type.value; state.message = ''; showForm(); notify(); refresh(); });
    nodes.Select.addEventListener('change', () => { if (!mutable(token)) return; state.choice = nodes.Select.value; state.message = ''; refresh(); });
    nodes.Load.addEventListener('click', () => {
      if (!mutable(token)) return; const rows = inspect(getContext().content), row = rows?.parameters.find(item => item.name === state.choice); if (!row) return;
      state.mode = 'edit'; state.form = { ...row }; state.baseline = signature(state.form); state.baseContent = getContext().content;
      state.loadedName = row.name; state.stale = false; state.message = ''; showForm(); notify(); refresh();
    });
    nodes.New.addEventListener('click', () => {
      const rows = inspect(getContext().content); if (!mutable(token) || !rows || rows.parameters.length >= rows.limit) return;
      state.mode = 'new'; state.choice = ''; state.form = form(); state.baseline = signature(state.form); state.baseContent = getContext().content;
      state.loadedName = ''; state.stale = false; state.message = ''; showForm(); notify(); refresh(); nodes.Name.focus();
    });
    nodes.Discard.addEventListener('click', () => {
      if (!mutable(token)) return; state.mode = ''; state.form = form(); state.baseline = signature(state.form); state.stale = false;
      state.loadedName = ''; state.message = '已放弃当前参数表单；原参数 JSON 保持不变。'; showForm(); notify(); refresh();
    });
    nodes.DiscardAll.addEventListener('click', () => {
      if (!mutable(token)) return;
      for (const draft of drafts) { draft.mode = ''; draft.form = form(); draft.baseline = signature(draft.form); draft.stale = false; draft.loadedName = ''; draft.message = ''; }
      showForm(); notify(); refresh();
    });
    nodes.Use.addEventListener('click', () => { if (mutable(token)) void use(token, false); });
    nodes.Remove.addEventListener('click', () => { if (mutable(token)) void use(token, true); });
    showForm();
  }
  const visibleMatches = () => view && state && signature(state.form) === signature({ name: view.nodes.Name.value, type: view.nodes.Type.value, value: view.nodes.Value.value === view.valueDisplay.displayed ? view.valueDisplay.raw : view.nodes.Value.value }) && state.choice === view.nodes.Select.value;
  function proposal(remove = false) {
    if (!visibleMatches() || !state?.mode || state.stale || getContext().content !== state.baseContent) return null;
    const rows = inspect(getContext().content); if (!rows) return null;
    if (state.mode === 'new' && rows.parameters.some(item => item.name === state.form.name)) return null;
    if (state.mode === 'edit' && (state.form.name !== state.loadedName || !rows.parameters.some(item => item.name === state.loadedName))) return null;
    try { return remove ? state.mode === 'edit' ? proposeSceneBehaviorCreateScalarRemove({ content: state.baseContent, name: state.loadedName }) : null
      : proposeSceneBehaviorCreateScalarSet({ content: state.baseContent, ...state.form }); } catch { return null; }
  }
  async function use(token, remove) {
    if (!mutable(token)) return;
    const proposed = proposal(remove); if (!proposed) return;
    if (!proposed.changed) { state.baseline = signature(state.form); state.message = '所选值与当前参数相同，参数与审阅保持不变。'; notify(); refresh(); return; }
    const request = ++generation, local = state, before = getContext().content, input = signature(local.form), choice = local.choice;
    let revoked = false;
    const isCurrent = () => {
      const valid = !revoked && !disposed && request === generation && writable(token) && state === local && !composing
        && getContext().content === before && signature(local.form) === input && local.choice === choice && !local.stale && visibleMatches();
      if (!valid) revoked = true; return valid;
    };
    busy = true; pendingGuard = isCurrent; refresh();
    try {
      if (!isCurrent()) return;
      try { await onUse(proposed, { isCurrent }); } catch { /* A completed local handoff is checked below even if a notification fails. */ }
      if (!disposed && request === generation && same(token) && state === local && getContext().content === proposed.content) {
        local.baseContent = proposed.content; local.stale = false; local.baseline = signature(local.form);
        if (remove) { local.mode = ''; local.choice = ''; local.loadedName = ''; local.form = form(); local.baseline = signature(local.form); showForm(); }
        else { local.mode = 'edit'; local.loadedName = local.form.name; local.choice = local.form.name; }
        local.message = remove ? '已从参数草稿移除此项；仍需审阅新行为并保存。' : '已填入参数草稿；仍需审阅新行为并保存。'; notify();
      } else if (!disposed && request === generation && same(token)) local.message = '参数未填入；类型化输入已保留，请检查来源后重试。';
    } catch { if (!disposed && request === generation && same(token)) local.message = '参数未填入；类型化输入已保留，请检查来源后重试。'; }
    finally { if (!disposed && request === generation) { busy = false; pendingGuard = null; refresh(); } }
  }
  function refresh() {
    if (disposed) return;
    if (pendingGuard) pendingGuard();
    const context = getContext();
    if (!identity(context)) { generation++; owner = null; busy = false; pendingGuard = null; composing = false; container.hidden = true; return; }
    if (!base || !baseKeys.every(key => base[key] === context[key])) {
      generation++; drafts = []; base = Object.fromEntries(baseKeys.map(key => [key, context[key]])); owner = null;
    }
    if (!same(owner, context)) {
      generation++; busy = false; composing = false; pendingGuard = null;
      owner = { ...Object.fromEntries(ownerKeys.map(key => [key, context[key]])), sourceIdentity: sourceSnapshot(context.source) };
      state = drafts.find(item => item.bindingId === context.bindingId && item.source === context.source && sameSource(item.sourceIdentity, context.source)
        && item.backendId === context.backendId && item.language === context.language);
      if (!state) { state = { bindingId: context.bindingId, source: context.source, sourceIdentity: sourceSnapshot(context.source), backendId: context.backendId,
        language: context.language, mode: '', choice: '', loadedName: '', form: form(), baseline: signature(form()), stale: false, message: '' }; drafts.push(state); }
      createView(owner); notify();
    }
    if (state.mode && context.content !== state.baseContent) state.stale = true;
    const nodes = view.nodes, rows = inspect(context.content), locked = !mutable(owner), ready = Boolean(rows);
    container.hidden = context.current !== true; container.className = 'scene-behavior-create-scalars'; container.setAttribute('aria-busy', String(busy));
    container.dataset.status = !ready ? 'invalid' : state.stale ? 'stale' : context.pending ? 'pending' : 'ready';
    nodes.Title.textContent = translate('类型化行为参数'); nodes.Note.textContent = translate('适用于自定义脚本。先新建或读取参数，明确填入才修改参数 JSON；仍需审阅和保存。');
    nodes.SelectCaption.textContent = translate('已有参数'); options(nodes.Select, [['', translate('请选择参数')], ...(rows?.parameters || []).map(row => [row.name, row.name + ' · ' + translate({ string: '文本', number: '数字', boolean: '布尔值' }[row.type])])], state.choice);
    nodes.Load.textContent = translate('读取所选参数'); nodes.New.textContent = translate('新建参数');
    nodes.NameCaption.textContent = translate('参数名称'); nodes.TypeCaption.textContent = translate('参数类型'); view.valueCaption.textContent = translate('参数值');
    options(nodes.Type, [['', translate('请选择参数类型')], ['string', translate('文本')], ['number', translate('数字')], ['boolean', translate('布尔值')]], state.form.type);
    if (nodes.Value.tagName === 'SELECT') for (const option of nodes.Value.children) {
      if (['', 'true', 'false'].includes(option.value)) option.textContent = translate(option.value === 'true' ? '真' : option.value === 'false' ? '假' : '请选择布尔值');
    }
    nodes.Legend.textContent = translate(state.mode === 'edit' ? '编辑已读取参数' : '新参数表单'); nodes.Form.hidden = !state.mode;
    nodes.Name.readOnly = state.mode === 'edit';
    for (const element of [nodes.Name, nodes.Type, nodes.Value]) element.disabled = !writable(owner) || busy || !state.mode || !ready;
    const valid = !composing && proposal(), collision = state.mode === 'new' && rows?.parameters.some(row => row.name === state.form.name);
    nodes.Validation.textContent = translate(collision ? '同名参数已存在；请选择并读取该参数后编辑，不会覆盖已有值。'
      : !ready ? '参数 JSON 尚未有效，辅助不会修改原文；请继续手工编辑。'
        : state.stale ? '参数 JSON 已变化；类型化输入已保留。请重新读取或新建参数后再填入。'
          : state.mode && !valid ? '请检查参数名称、类型和完整有限数值；最多32项，输入保持不变。' : '');
    nodes.Use.textContent = translate('填入参数草稿'); nodes.Remove.textContent = translate('移除此参数'); nodes.Discard.textContent = translate('放弃当前参数表单');
    nodes.Select.disabled = locked || !ready; nodes.Load.disabled = locked || !ready || !rows.parameters.some(row => row.name === state.choice);
    nodes.New.disabled = locked || !ready || rows.parameters.length >= rows.limit;
    nodes.Use.disabled = locked || !valid; nodes.Remove.disabled = locked || !proposal(true); nodes.Discard.disabled = locked || !state.mode;
    nodes.DiscardAll.textContent = translate('放弃全部未填入参数表单'); nodes.DiscardAll.hidden = !isDirty(); nodes.DiscardAll.disabled = locked || !isDirty();
    const other = drafts.filter(item => item !== state && dirty(item)).length;
    nodes.Status.textContent = translate(state.message || (composing ? '文字输入尚未结束；完成输入后可填入。' : dirty(state) ? '类型化参数尚未填入；原参数 JSON 与审阅保持不变。' : '选择或读取参数不会修改原文。'))
      + (other ? ' ' + translate('其他绑定或脚本仍有 {0} 份未填入参数草稿。', other) : '');
  }
  if (!document.getElementById(prefix + 'Style')) {
    const style = document.createElement('link'); style.id = prefix + 'Style'; style.rel = 'stylesheet'; style.href = '/web/scene-behavior-create-scalars.css'; (document.head || document.body).append(style);
  }
  refresh();
  return Object.freeze({ refresh, reset, isDirty, dispose() { if (disposed) return; reset(); disposed = true; } });
}
