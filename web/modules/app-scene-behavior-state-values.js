import { PROJECT_SCENE_RETRY_LIMITS, parseProjectSceneRetryStateValues } from '../../engine/project-scene-retry-diagnostics.mjs';
import { behaviorStateValuesKind } from '../../engine/scene-behavior-state-contract.mjs';
import { behaviorStateScalar, inspectBehaviorStateValues, replaceBehaviorStateValues } from '../../engine/scene-behavior-state-values.mjs';
import { createStateValueRows } from './app-state-value-rows.js';
import { t } from '../i18n/index.js';

// One local table per selected binding. Creation supplies the raw parameter
// fragment. Saved forms pass a one-field envelope for the exact String row.
// Both parents keep dependency review, conflict handling and publication.
export function setupSceneBehaviorStateValues({ container, prefix, getContext, onUse, onDirtyChange, translate = t }) {
  const document = container.ownerDocument;
  const node = (tag, suffix = '') => {
    const element = document.createElement(tag);
    if (suffix) element.id = prefix + suffix;
    return element;
  };
  const title = node('h4', 'Title'), hint = node('p'), list = node('div', 'Rows');
  const actions = node('div'), status = node('p', 'Status');
  const add = node('button', 'Add'), clear = node('button', 'Clear');
  const apply = node('button', 'Apply'), discard = node('button', 'Discard');
  container.className = 'behavior-state-values'; actions.className = 'state-values-actions';
  status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  for (const button of [add, clear, apply, discard]) {
    button.type = 'button'; button.className = button === apply ? 'doc-btn doc-btn-success' : 'doc-btn doc-btn-ghost';
  }
  actions.append(add, clear, apply, discard);
  container.append(title, hint, list, actions, status);
  let owner = null, base = '', stale = false, disposed = false, applying = false, message = '';
  const { rows, addRow, replaceRows, refreshRows, rawValue } = createStateValueRows({
    node, list, translate, enabled, multiline: true, onEdit: edited,
  });
  function capture() {
    const c = getContext();
    if (!c?.current || !c.session || !c.catalog || !c.bindingId || !c.instanceId || !c.sourceObjectId
      || c.backendId !== 'org.viento.godot4' || c.language !== 'gdscript'
      || c.script?.objectId !== c.sourceObjectId || !c.script.sourceRevision) return null;
    const kind = behaviorStateValuesKind(c.script.parameterContract);
    if (!kind) return null;
    const signature = JSON.stringify([kind, c.bindingId, c.instanceId, c.sourceObjectId, c.script.sourcePath,
      c.script.sourceRevision, c.editSignature(), c.content]);
    return { ...c, kind, signature };
  }
  const same = c => Boolean(c && owner && c.session === owner.session && c.catalog === owner.catalog
    && c.script === owner.script && c.row === owner.row && c.signature === owner.signature
    && c.controls.length === owner.controls.length && c.controls.every((element, i) =>
      element === owner.controls[i] && document.body.contains(element)));
  const connected = () => document.body.contains(container) && [title, list, actions, add, clear, apply, discard, status]
    .every(element => container.contains(element)) && rows.every(row => list.contains(row.wrapper)
      && [row.key.input, row.type.input, row.value.input, row.remove].every(element => row.wrapper.contains(element)));
  const signature = () => JSON.stringify(rows.map(row => [row.key.input.value, row.type.input.value, rawValue(row)]));
  const isDirty = () => !disposed && Boolean(owner?.values) && signature() !== base;
  function enabled() {
    if (disposed || applying || stale || !owner?.values || !connected()) return false;
    const c = capture();
    return same(c) && !c.pending;
  }
  function input() {
    const values = Object.create(null);
    for (const row of rows) {
      const key = row.key.input.value;
      if (Object.hasOwn(values, key)) return null;
      values[key] = behaviorStateScalar(key, row.type.input.value, rawValue(row));
    }
    const json = JSON.stringify(values);
    parseProjectSceneRetryStateValues(json);
    return json;
  }
  function reset() {
    owner = null; base = ''; message = ''; stale = false;
    replaceRows({}); container.hidden = true;
  }
  function load(c) {
    reset();
    if (!c) return;
    owner = c;
    try { owner.values = inspectBehaviorStateValues(c.content).values; }
    catch { return; }
    replaceRows(owner.values); base = signature();
  }
  function refresh() {
    if (disposed || applying) return;
    const c = capture();
    if (!same(c)) {
      if (isDirty()) stale = true;
      else load(c);
    }
    container.hidden = !owner;
    if (!owner) return;
    title.textContent = translate(owner.kind === 'restart' ? '重开当前关时的状态' : '重试目标关时的状态');
    hint.textContent = translate('只改动列出的状态键。请按游戏规则确认生命值、分数等初始值，填入后再审阅并保存。');
    add.textContent = translate('添加状态值'); clear.textContent = translate('清空本次值草稿');
    apply.textContent = translate('填入状态参数'); discard.textContent = translate('放弃状态草稿');
    const pending = isDirty(), valid = Boolean(owner.values), locked = !valid || stale || !same(c) || c.pending || !connected();
    let json = null;
    if (valid) { try { json = input(); } catch { /* Keep invalid intermediate text editable. */ } }
    refreshRows(locked);
    hint.hidden = actions.hidden = list.hidden = !valid;
    add.disabled = locked || rows.length >= PROJECT_SCENE_RETRY_LIMITS.keys;
    clear.disabled = locked || !rows.length;
    apply.disabled = locked || !pending || json === null;
    discard.hidden = !pending; discard.disabled = !pending;
    status.dataset.warning = String(stale || !valid || json === null || Boolean(message));
    status.textContent = translate(stale ? '绑定或来源已变化，状态草稿仍保留。请先复制所需值，再放弃草稿并重新读取。'
      : !valid ? '请先补齐缺少的参数。重复、类型错误或内容无效的 state_values_json 需在原参数中修正。'
      : json === null ? '请检查状态键、重复项、值类型、有限数值及16键／4096字节限制；草稿保持不变。'
      : message || (!pending ? '编辑后选择“填入状态参数”，再检查整份行为。'
        : rows.length ? '尚未填入。放弃草稿会恢复已读取的状态值。' : '填入空表会移除全部初始值，保留游戏当前的共享状态。'));
  }
  let notified = false;
  function notifyParent() {
    const dirty = isDirty();
    if (dirty === notified) return;
    notified = dirty;
    onDirtyChange();
  }
  function edited() {
    if (disposed || applying) return;
    message = ''; refresh(); notifyParent();
  }
  add.addEventListener('click', () => {
    if (!enabled() || rows.length >= PROJECT_SCENE_RETRY_LIMITS.keys) return;
    const row = addRow(); edited(); row.key.input.focus();
  });
  clear.addEventListener('click', () => {
    if (!enabled()) return;
    replaceRows({}); edited(); add.focus();
  });
  discard.addEventListener('click', () => {
    if (!isDirty() || applying) return;
    reset(); refresh(); notifyParent(); if (!container.hidden && !actions.hidden) add.focus();
  });
  apply.addEventListener('click', () => {
    if (!isDirty() || !enabled()) { refresh(); return; }
    const previous = owner, expected = signature();
    let applied = false;
    const isCurrent = () => !disposed && !stale && owner === previous && connected() && signature() === expected
      && same(capture()) && !getContext().pending;
    try {
      const json = input();
      if (json === null) return;
      const proposed = replaceBehaviorStateValues(owner.content, json);
      if (!isCurrent()) return;
      applying = true;
      if (!proposed.changed || onUse(proposed, { isCurrent, row: owner.row }) === true) {
        applied = true; reset();
      } else message = '未填入状态参数。请核对来源与完整行为的大小，草稿仍保留。';
    } catch { message = '未填入状态参数。请核对来源与完整行为的大小，草稿仍保留。'; }
    finally {
      applying = false;
      if (!disposed) { refresh(); notifyParent(); }
      // The parameter stayed disabled until its parent released the draft.
      // A stale or replaced binding must never take focus.
      if (applied && enabled() && owner.session === previous.session && owner.bindingId === previous.bindingId
        && owner.catalog === previous.catalog && owner.script === previous.script
        && owner.target && owner.target === previous.target && !owner.target.disabled) owner.target.focus();
    }
  });
  return Object.freeze({ refresh, reset() { reset(); notified = false; }, isDirty, dispose() { disposed = true; reset(); container.replaceChildren(); } });
}
