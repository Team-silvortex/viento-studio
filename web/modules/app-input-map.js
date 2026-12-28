import { t, translatePage, onLanguageChange } from '../i18n/index.js';
import { PROJECT_INPUT_MAP_KEYS, inspectProjectInputMap, validateProjectInputMap } from '../../engine/project-input-map.mjs';
import { replaceInputKey, otherInputActions } from '../../engine/input-map-source.mjs';
import { changedInputKeys, planBindingChange } from '../../engine/input-map-bindings.mjs';
import { CHECKPOINT_INPUT_ACTIONS, checkpointInputMapping, checkpointConflictBinding } from '../../engine/checkpoint-input.mjs';
import { suggestInputAction } from '../../engine/input-map-action.mjs';
import { reviewInputMap } from '../../engine/editor-input-map.mjs';

// The host owns the editor buffer. This view can only request an explicitly
// reviewed in-memory draft; it has no document save or build authority.
export function setupInputMap({ getContext, applyDraft }) {
  const button = document.createElement('button'); button.type = 'button'; button.id = 'inputMapBtn'; button.className = 'doc-btn doc-btn-ghost';
  (document.getElementById('modeSwitch') || document.body).append(button);
  const dialog = document.createElement('dialog'); dialog.id = 'inputMapDialog'; dialog.className = 'project-assembly'; dialog.dataset.vientoCloseGuard = 'true'; dialog.setAttribute('aria-labelledby', 'inputMapTitle');
  dialog.innerHTML = `<header><h2 id="inputMapTitle" data-i18n="输入映射编辑"></h2><button id="inputMapClose" type="button" class="doc-btn" data-i18n="返回编辑器"></button></header>
  <div class="project-assembly-body"><p data-i18n="动作使用物理键位置；不同动作可以共享按键。动作名称供脚本引用，不会自动修改已有脚本。"></p>
  <p data-i18n="同一按键可绑定多个动作，并会同时触发。方向键、空格、Enter 和 Tab 可能同时触发 Godot 默认 ui_* 动作；自定义动作不会替换这些默认键。"></p>
  <p id="inputMapEditSource" hidden><span data-i18n="当前输入映射"></span> <code id="inputMapSourcePath"></code></p>
  <div id="inputMapCreateFields" class="project-assembly-grid"><label for="inputMapPath" data-i18n="映射保存位置"></label><input id="inputMapPath" maxlength="1024" spellcheck="false"><label for="inputMapType" data-i18n="文档类型"></label><select id="inputMapType"></select></div>
  <div class="project-assembly-members"><section><label for="inputMapActions" data-i18n="输入动作"></label><select id="inputMapActions" size="8"></select><div class="project-assembly-actions"><button id="inputMapAddAction" type="button" class="doc-btn" data-i18n="添加动作"></button><button id="inputMapRemoveAction" type="button" class="doc-btn" data-i18n="移除动作"></button></div></section>
  <section><label for="inputMapName" data-i18n="动作名称"></label><input id="inputMapName" maxlength="64" autocomplete="off" spellcheck="false" aria-describedby="inputMapNameHint"><p id="inputMapNameHint" data-i18n="小写字母开头，可使用小写字母、数字和下划线；ui_ 前缀保留。"></p>
  <label for="inputMapKeys" data-i18n="已绑定物理键"></label><select id="inputMapKeys" size="6"></select><button id="inputMapRemoveKey" type="button" class="doc-btn" data-i18n="移除按键"></button>
  <label for="inputMapKeyChoice" data-i18n="新物理键"></label><select id="inputMapKeyChoice" aria-describedby="inputMapKeyUsage"></select>
  <p id="inputMapKeyUsage" role="status" aria-live="polite"></p>
  <div class="project-assembly-actions"><button id="inputMapReplaceKey" type="button" class="doc-btn" aria-describedby="inputMapKeyUsage"></button>
    <button id="inputMapAddKey" type="button" class="doc-btn" aria-describedby="inputMapKeyUsage" data-i18n="添加按键"></button></div></section></div>
  <p id="inputMapCheckpointWarning" role="status" hidden></p>
  <details id="inputMapReview" hidden open><summary id="inputMapReviewTitle" data-i18n="输入映射原文审阅"></summary>
    <div id="inputMapReviewSources">
      <div id="inputMapPrior"><h3 id="inputMapBeforeTitle" data-i18n="修改前的完整原文"></h3><pre id="inputMapBefore" aria-labelledby="inputMapBeforeTitle" tabindex="0"></pre></div>
      <div><h3 id="inputMapAfterTitle" data-i18n="应用后的完整原文"></h3><pre id="inputMapAfter" aria-labelledby="inputMapAfterTitle" tabindex="0"></pre></div>
    </div></details></div>
  <p id="inputMapStatus" role="status" aria-live="polite"></p><p id="inputMapError" role="alert" hidden></p>
  <footer><span data-i18n="应用只更新原文草稿；仍需在编辑器保存。"></span><button id="inputMapCheck" type="button" class="doc-btn" data-i18n="检查输入映射"></button><button id="inputMapApply" type="button" class="doc-btn" data-i18n="应用到原文草稿"></button><button id="inputMapCancel" type="button" class="doc-btn" data-i18n="取消修改"></button></footer>`;
  document.body.append(dialog);
  if (!document.querySelector('link[data-project-assembly]')) { const style = document.createElement('link'); style.rel = 'stylesheet'; style.href = '/web/project-assembly.css'; style.dataset.projectAssembly = 'true'; (document.head || document.body).append(style); }
  const el = id => dialog.querySelector('#inputMap' + id), copy = value => JSON.parse(JSON.stringify(value));
  let session = null, actions = [], selected = 0, baseline = '', review = null, error = '', message = '', opener = null, disposed = false, composing = false;
  const contextFor = forcedCreate => forcedCreate ? getContext({ create: true }) : getContext();
  const current = () => {
    if (!session || !dialog.open || disposed) return false;
    const now = contextFor(session.forcedCreate), valid = now.mode === session.mode && now.token === session.token;
    if (!valid) session.invalidated = true;
    return valid && !session.invalidated;
  };
  // Notification is not a save receipt. Revoke the session before invoking it;
  // a host callback failure cannot undo an already accepted ordinary draft.
  const notify = (callback, receipt) => { try { if (typeof callback === 'function') void Promise.resolve(callback(receipt)).catch(() => {}); } catch {} };
  const rawActions = () => actions.map((action, index) => index === selected ? { ...action, name: el('Name').value } : action);
  const sig = () => JSON.stringify({ actions: rawActions(), path: el('Path').value, type: el('Type').value });
  const dirty = () => session && sig() !== baseline;
  function options(select, rows, chosen) { select.replaceChildren(...rows.map(([value, label]) => { const option = document.createElement('option'); option.value = value; option.textContent = label; return option; })); select.value = chosen; }
  function render(selectedKey) {
    translatePage(dialog); button.textContent = t('输入映射'); button.hidden = button.disabled = !getContext().mode;
    if (!dialog.open || !session) return;
    const focused = document.activeElement;
    const valid = current(), row = actions[selected];
    options(el('Actions'), actions.map((action, index) => [String(index), action.name || t('未命名动作')]), String(selected));
    const preferredKey = typeof selectedKey === 'string' ? selectedKey : el('Keys').value;
    options(el('Keys'), (row?.keys || []).map(key => [key, key]), row?.keys.includes(preferredKey) ? preferredKey : row?.keys[0] || '');
    options(el('KeyChoice'), PROJECT_INPUT_MAP_KEYS.map(key => [key, key]), el('KeyChoice').value || PROJECT_INPUT_MAP_KEYS[0]);
    options(el('Type'), session.documentTypes.map(type => [type.id, t(type.label)]), el('Type').value || session.type || '');
    el('Name').value = row?.name || ''; el('CreateFields').hidden = session.mode !== 'create';
    el('EditSource').hidden = session.mode !== 'edit';
    el('SourcePath').textContent = session.mode === 'edit' ? session.path : '';
    for (const name of ['Name', 'Actions', 'Keys', 'KeyChoice']) el(name).disabled = !valid;
    el('Path').disabled = el('Type').disabled = !valid || session.mode !== 'create';
    el('AddAction').disabled = !valid || actions.length >= 64; el('RemoveAction').disabled = !valid || actions.length <= 1;
    const from = el('Keys').value, to = el('KeyChoice').value;
    const available = valid && row && PROJECT_INPUT_MAP_KEYS.includes(to) && !row.keys.includes(to);
    const shared = otherInputActions(actions, selected, to).map(name => name || t('未命名动作'));
    const usage = row?.keys.includes(to) ? t('此动作已绑定 {0}。', to) : '';
    el('KeyUsage').textContent = [usage, shared.length ? t('按下 {0} 还会触发 {1}。', to, shared.join(', ')) : ''].filter(Boolean).join(' ');
    const overlap = CHECKPOINT_INPUT_ACTIONS.some(name => checkpointInputMapping(actions, name).status === 'shared');
    el('CheckpointWarning').hidden = !overlap;
    el('CheckpointWarning').textContent = overlap ? t('有检查点按键冲突。使用官方检查点脚本时，保存和继续都会失效。') : '';
    el('ReplaceKey').textContent = t('将 {0} 替换为 {1}', from, to);
    el('ReplaceKey').disabled = !available || !row.keys.includes(from);
    el('AddKey').disabled = !available || row.keys.length >= 16;
    el('RemoveKey').disabled = !valid || !row || row.keys.length <= 1 || !el('Keys').value;
    el('Check').disabled = !valid; el('Apply').disabled = !valid || !review || review.signature !== sig();
    el('Prior').hidden = session.mode === 'create';
    // A successful handoff may synchronously refresh the host. Hide obsolete
    // source without dropping the receipt identity used by the caller below.
    const visibleReview = valid ? review : null;
    el('Review').hidden = !visibleReview; el('Before').textContent = visibleReview?.before || ''; el('After').textContent = visibleReview?.after || '';
    el('Status').textContent = t(valid ? message : '当前作者会话已变化，请返回后重新打开输入映射。'); el('Error').hidden = !error; el('Error').textContent = error ? t(error) : '';
    dialog.dataset.dirty = String(Boolean(dirty()));
    // A disabled control can lose focus immediately. Recover only when this
    // dialog owned focus before the refresh.
    if (focused?.disabled && dialog.contains(focused)) {
      if (!valid) el('Close').focus();
      else if (focused === el('Apply')) el('Check').focus();
    }
  }
  function changed(selectedKey) { review = null; error = ''; message = '检查后审阅原文，再应用到草稿。'; render(selectedKey); }
  function openSession(forcedCreate = false, continuation = null, prefill = null) {
    const context = contextFor(forcedCreate); if (disposed || dialog.open || !context.mode || forcedCreate && context.mode !== 'create') return false;
    try {
      const model = context.mode === 'edit' ? inspectProjectInputMap(context.content) : validateProjectInputMap({ format: 'viento-input-map', schemaVersion: 1, actions: [{ name: 'move_left', keys: ['KeyA'] }] });
      const hint = prefill?.hint;
      let removal;
      if (hint) {
        if (context.mode !== 'edit' || context.token !== hint.token || context.path !== hint.path || !hint.key) return false;
        if (prefill.remove) {
          if (!CHECKPOINT_INPUT_ACTIONS.includes(hint.checkpointAction)) return false;
          const conflict = checkpointConflictBinding(model.actions, hint.checkpointAction);
          if (!conflict || conflict.keyIndex === 0 || conflict.actionName !== hint.actionName || conflict.key !== hint.key) return false;
          removal = planBindingChange(context.content, 'remove', hint.actionName, hint.key);
        } else if (suggestInputAction(context.content, hint.actionName).key !== hint.key) return false;
      }
      session = { ...context, forcedCreate, continuation, invalidated: false, documentTypes: copy(context.documentTypes || []) }; actions = copy(model.actions); selected = 0; opener = document.activeElement;
      el('Path').value = context.mode === 'create' ? `${context.documentRoot}/input/input-map.json` : context.path;
      session.type = context.documentTypes?.find(type => type.id === 'document')?.id || context.documentTypes?.[0]?.id || ''; el('Type').value = session.type;
      el('Name').value = actions[selected].name; review = null; error = ''; message = '检查后审阅原文，再应用到草稿。'; dialog.showModal(); render(); baseline = sig();
      if (hint && current()) {
        if (removal) {
          selected = removal.index;
          actions[selected].keys = [...removal.keys];
          message = '已在表单中移除冲突的副键，主键保持不变。请检查后再应用并保存。';
        } else {
          actions.push({ name:hint.actionName, keys:[hint.key] });
          selected = actions.length - 1;
          message = '已填入缺失动作和空闲按键。检查后应用到原文草稿，再保存。';
        }
        el('Name').value = hint.actionName;
        el('KeyChoice').value = hint.key;
      }
      render();
      if (hint) el(removal ? 'Keys' : 'Name').focus();
      return true;
    } catch { return false; }
  }
  const open = () => openSession();
  const openMissing = hint => Boolean(hint) && openSession(false, null, { hint });
  const openRemoval = hint => Boolean(hint) && openSession(false, null, { hint, remove:true });
  const openCreate = ({ onCreated, onCancel } = {}) => openSession(true, { onCreated, onCancel });
  function close(force = false, cancel = true) {
    if (!force && dirty() && !window.confirm(t('丢弃未应用的输入映射修改？'))) return false;
    const callback = cancel ? session?.continuation?.onCancel : null;
    session = null; actions = []; review = null; composing = false; dialog.dataset.dirty = 'false'; if (dialog.open) dialog.close(); render(); opener?.focus?.(); notify(callback); return true;
  }
  function check() {
    if (!current()) { if (session) render(); return false; }
    // A browser can update a field without an input event. Review and
    // re-render the same visible name, including on validation failure.
    actions[selected].name = el('Name').value;
    review = null; error = '';
    try {
      const { before, after } = reviewInputMap(session, { actions: rawActions(), path: el('Path').value, type: el('Type').value });
      review = { signature: sig(), before, after }; message = '请审阅完整原文；应用后仍需普通保存。';
      el('Review').open = true;
      render();
      el('ReviewTitle').focus({ preventScroll: true });
      el('Review').scrollIntoView({ block: 'start' });
      return true;
    } catch { error = '输入映射无效：检查动作名称、重复按键和保存位置。'; render(); return false; }
  }
  function apply() {
    if (!current()) { if (session) render(); return false; }
    if (!review) return false;
    if (review.signature !== sig()) { actions[selected].name = el('Name').value; changed(); return false; }
    const owner = session, checked = review;
    const isCurrent = () => session === owner && review === checked && current() && checked.signature === sig();
    let result;
    try {
      result = applyDraft({ mode: owner.mode, token: owner.token, before: checked.before, content: checked.after,
        sourcePath: owner.mode === 'create' ? el('Path').value : owner.path, documentType: owner.mode === 'create' ? el('Type').value : '' }, { isCurrent });
      if (!result?.applied || result.content !== checked.after) throw Error('unconfirmed');
    } catch {
      if (session === owner) { error = '未能应用输入映射，当前修改已保留。'; review = null; render(); }
      return false;
    }
    if (session !== owner || review !== checked) return false;
    const callback = owner.continuation?.onCreated;
    close(true, false);
    try { result.focus?.(); } catch {}
    notify(callback, result); return true;
  }
  el('Actions').addEventListener('change', () => { if (!current()) return; const index = Number(el('Actions').value); if (Number.isInteger(index) && actions[index]) { selected = index; render(); } });
  el('Name').addEventListener('input', () => { if (current()) { actions[selected].name = el('Name').value; changed(); } });
  for (const name of ['Path', 'Type']) el(name).addEventListener(name === 'Path' ? 'input' : 'change', changed);
  el('KeyChoice').addEventListener('change', render); el('Keys').addEventListener('change', render);
  el('AddAction').addEventListener('click', () => { if (!current() || actions.length >= 64) return; actions.push({ name: '', keys: ['KeyA'] }); selected = actions.length - 1; changed(); el('Name').focus(); });
  el('RemoveAction').addEventListener('click', () => {
    if (!current() || actions.length <= 1) return;
    actions.splice(selected, 1);
    selected = Math.min(selected, actions.length - 1);
    changed(); el('Actions').focus();
  });
  el('ReplaceKey').addEventListener('click', () => {
    const row = actions[selected], from = el('Keys').value, to = el('KeyChoice').value;
    if (!current() || !row || !row.keys.includes(from) || row.keys.includes(to) || !PROJECT_INPUT_MAP_KEYS.includes(to)) return;
    row.keys = [...replaceInputKey(row.keys, from, to)];
    changed(to); el('Keys').focus();
  });
  function editKeys(operation, key) {
    if (!current() || !actions[selected]) return;
    const row = actions[selected];
    try { row.keys = [...changedInputKeys(row.keys, operation, key)]; } catch { return; }
    changed(operation === 'add' ? key : undefined);
    el('Keys').focus();
  }
  el('AddKey').addEventListener('click', () => editKeys('add', el('KeyChoice').value));
  el('RemoveKey').addEventListener('click', () => editKeys('remove', el('Keys').value));
  button.addEventListener('click', open); el('Check').addEventListener('click', check); el('Apply').addEventListener('click', apply);
  for (const name of ['Close', 'Cancel']) el(name).addEventListener('click', () => close());
  // Keep modal shortcuts inside this draft. In WebKit an IME Escape can also
  // cause a dialog cancel with no composition flag, so track composition here.
  dialog.addEventListener('compositionstart', () => { composing = true; });
  dialog.addEventListener('compositionend', () => { composing = false; });
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!composing && !event.isComposing && event.keyCode !== 229 && !event.repeat) close();
    } else if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === 's') event.preventDefault();
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); if (!composing && !event.isComposing && !event.repeat) close(); });
  const unsubscribe = onLanguageChange(() => { if (!disposed) render(); });
  function dispose() { if (disposed) return; close(true, false); disposed = true; unsubscribe?.(); button.remove(); dialog.remove(); }
  render(); return Object.freeze({ open, openCreate, openMissing, openRemoval, refresh: render, dispose });
}
