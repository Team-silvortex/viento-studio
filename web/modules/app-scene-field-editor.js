import { sceneEditValue } from '../../engine/scene-identity.mjs';
import { t, translatePage, onLanguageChange } from '../i18n/index.js';
import { isComposingInput } from './app-keyboard.js';

const fields = {
  speed: ['速度', '速度（像素／秒）', '请输入 0 到 2000 之间的速度。'],
  color: ['颜色', '对象颜色（十六进制）', '请输入 #RRGGBB 或 #RRGGBBAA 格式的颜色。'],
  controls: ['控制', '移动控制', '请选择方向键或无内置控制。'],
};
const origins = { projection: '继承自投影', override: '此实例覆盖了投影值', scene: '场景中的值' };
const conflict = '场景或投影已变化。请取消修改并刷新预览后重试。';
const failure = '无法完成实例字段编辑，请核对原文草稿。';
const tooLarge = '场景原文或修改结果超过 128 KiB，请改用原文编辑器。';
const conflicts = ['world_revision_conflict', 'world_read_conflict', 'scene_field_edit_conflict'];

// Scene preview and projection review share the same dialog, but closing
// either parent must not dismiss a visit opened by the other parent.
const sceneFieldEditors = new WeakMap();
export function setupSceneFieldEditor() {
  let editor = sceneFieldEditors.get(document);
  if (!editor) {
    editor = createSceneFieldEditor();
    sceneFieldEditors.set(document, editor);
  }
  const client = {};
  return { open: options => editor.open(client, options), close: () => editor.dismiss(client),
    retire: () => editor.retire(client) };
}

function createSceneFieldEditor() {
  const dialog = document.createElement('dialog');
  dialog.id = 'sceneFieldDialog'; dialog.className = 'project-build';
  dialog.setAttribute('aria-labelledby', 'sceneFieldTitle');
  dialog.setAttribute('aria-describedby', 'sceneFieldActor sceneFieldContext sceneFieldInstance sceneFieldNote');
  document.body.append(dialog);
  let active = null;
  function close(handoff = false) {
    const owner = active;
    if (!owner) return;
    active = null; owner.unsubscribe?.();
    if (!handoff) owner.pending?.abort();
    if (dialog.open) dialog.close();
    if (!active) dialog.replaceChildren();
    if (!handoff) {
      owner.onCancel?.({ stale: owner.stale === true });
      if (!active && document.body.contains(owner.opener)) owner.opener?.focus?.({ preventScroll: true });
    }
  }
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  dialog.addEventListener('close', () => { if (!dialog.open) close(); });
  dialog.addEventListener('keydown', event => {
    event.stopPropagation();
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') event.preventDefault();
  });

  function open(client, { field, actorName, instanceId, origin, value, isCurrent, preview, apply, onCancel, note, describeContext }) {
    if (dialog.open || !Object.hasOwn(fields, field) || !Object.hasOwn(origins, origin) || !isCurrent()) return false;
    if (active) close();
    const owner = active = { client, opener: document.activeElement, pending: null, onCancel };
    const [title, label, invalid] = fields[field], select = field === 'controls';
    // Give each visit a fresh control so native Undo cannot cross between instances.
    dialog.innerHTML = `<h2 id="sceneFieldTitle"></h2>
      <p id="sceneFieldActor"></p><p id="sceneFieldContext" class="build-hint" hidden></p>
      <p id="sceneFieldInstance" class="build-monospace"></p>
      <dl class="build-summary"><dt data-i18n="修改前"></dt><dd id="sceneFieldBefore"></dd>
        <dt data-i18n="修改后"></dt><dd id="sceneFieldAfter"></dd></dl>
      <label id="sceneFieldReset"><input type="checkbox" id="sceneFieldInherit"><span data-i18n="恢复继承"></span></label>
      <div class="scene-field"><label for="sceneFieldValue" id="sceneFieldLabel"></label>
        ${select ? '<select id="sceneFieldValue" aria-describedby="sceneFieldMessage"><option value="arrows" data-i18n="方向键"></option><option value="none" data-i18n="无内置控制"></option></select>'
          : '<input id="sceneFieldValue" type="text" autocomplete="off" spellcheck="false" aria-describedby="sceneFieldMessage">'}
      </div>
      <p id="sceneFieldMessage" role="status" aria-live="polite"></p>
      <p class="build-hint" id="sceneFieldNote" data-i18n="应用只更新原文草稿；仍需在编辑器保存。"></p>
      <footer class="build-actions">
        <button id="sceneFieldCheck" type="button" class="doc-btn doc-btn-ghost" data-i18n="预览修改"></button>
        <button id="sceneFieldApply" type="button" class="doc-btn" data-i18n="应用到原文草稿"></button>
        <button id="sceneFieldCancel" type="button" class="doc-btn doc-btn-ghost" data-i18n="取消修改"></button>
      </footer>`;
    const el = id => dialog.querySelector('#sceneField' + id);
    if (note) el('Note').dataset.i18n = note;
    const input = el('Value'), inherit = el('Inherit'), check = el('Check'), accept = el('Apply');
    el('Actor').textContent = actorName;
    el('Reset').hidden = origin !== 'override';
    if (field === 'speed') input.inputMode = 'decimal';
    input.value = String(value);
    let composing = false, reviewed = null, message = '', stale = false;
    const owns = () => active === owner && dialog.open;
    const inheriting = () => origin === 'override' && inherit.checked;
    const signature = () => inheriting() ? null : input.value;
    const describe = row => `${select ? t(row.value === 'arrows' ? '方向键' : '无内置控制') : row.value} · ${t(origins[row.origin])}`;
    function refresh() {
      if (!owns()) return;
      if (!isCurrent()) stale = true;
      owner.stale = stale;
      const bad = !composing && !inheriting() && sceneEditValue(field, input.value) === undefined;
      if (stale || reviewed && reviewed.raw !== signature()) { reviewed = null; message = ''; }
      input.disabled = inheriting() || Boolean(select && owner.retired);
      if (owner.retired && select) el('Note').textContent = t('草稿：{0}', input.value);
      input.setAttribute('aria-invalid', String(bad));
      check.disabled = stale || composing || bad || Boolean(owner.pending);
      accept.disabled = check.disabled || !reviewed?.receipt.changed;
      el('After').textContent = reviewed ? describe(reviewed.receipt.after) : t('预览后显示');
      el('Message').textContent = t(owner.retired ? '编辑会话已变化。仅可查看和复制原草稿。' : stale ? conflict : bad ? invalid : message || (origin === 'projection'
        ? '即使与投影值相同，应用后此实例也会保留自己的设置。' : '请先预览，再确认修改。'));
      el('Message').className = stale || bad || message === failure || message === tooLarge ? 'scene-field-error' : '';
    }
    function translate() {
      if (active !== owner) return;
      translatePage(dialog);
      el('Title').textContent = t('仅修改此实例的{0}', t(title));
      el('Context').hidden = !describeContext;
      el('Context').textContent = describeContext?.() || '';
      el('Instance').textContent = `${t('实例身份')} · ${instanceId}`;
      el('Before').textContent = describe({ value, origin });
      el('Label').textContent = t(label);
      refresh();
    }
    function edited() {
      if (!owns()) return;
      reviewed = null; message = '';
      const previous = owner.pending; owner.pending = null;
      previous?.abort(); refresh();
    }
    async function run(applying) {
      if (!owns() || owner.pending || composing) return;
      refresh();
      if (check.disabled || applying && accept.disabled) return;
      const button = applying ? accept : check, focused = document.activeElement === button;
      const raw = signature(), request = owner.pending = new AbortController();
      const pending = () => owns() && owner.pending === request;
      const current = () => pending() && !stale && raw === signature() && isCurrent();
      const options = { signal: request.signal, isCurrent: current };
      if (!applying) reviewed = null;
      message = applying ? '正在应用到原文草稿…' : '正在预览修改…'; refresh();
      try {
        if (applying) {
          await apply(reviewed.receipt, { ...options, closeForHandoff() {
            if (!current()) return false;
            close(true); return true;
          } });
          if (pending()) throw new Error('Missing source handoff');
        } else {
          const receipt = await preview(raw === null ? { action: 'inherit' } : { action: 'set', value: raw }, options);
          if (!current()) return;
          reviewed = { raw, receipt };
          message = receipt.changed ? '请核对修改前后的值和来源。' : '值和来源均未变化。';
        }
      } catch (error) {
        if (!pending()) return;
        reviewed = null;
        const code = error?.errorCode || error?.code || error?.payload?.errorCode || error?.payload?.data?.errorCode;
        if (conflicts.includes(code)) stale = true;
        message = error?.name === 'AbortError' ? '操作已取消，请重新预览。'
          : code === 'scene_field_edit_content_limit' ? tooLarge : failure;
      } finally {
        if (pending()) {
          owner.pending = null;
          if (raw !== signature()) message = '';
          refresh();
          if (focused && [button, dialog, document.body].includes(document.activeElement)) {
            (stale ? el('Cancel') : check).focus();
          }
        }
      }
    }
    input.addEventListener(select ? 'change' : 'input', edited);
    input.addEventListener('compositionstart', () => { composing = true; edited(); });
    input.addEventListener('compositionend', () => { composing = false; edited(); });
    input.addEventListener('keydown', event => {
      if (!select && event.key === 'Enter' && !event.repeat && !isComposingInput(event)) { event.preventDefault(); void run(false); }
    });
    inherit.addEventListener('change', edited);
    check.addEventListener('click', () => void run(false));
    accept.addEventListener('click', () => void run(true));
    el('Cancel').addEventListener('click', () => { if (owns()) close(); });
    // Passive loss of access must not act like the author pressed Escape.
    owner.retire = () => {
      if (!owns()) return false;
      if (owner.retired) return true;
      owner.retired = true;
      stale = true;
      inherit.disabled = true;
      if (!select) input.readOnly = true;
      el('Note').hidden = !select;
      const pending = owner.pending; owner.pending = null;
      pending?.abort();
      refresh();
      return true;
    };
    owner.unsubscribe = onLanguageChange(translate);
    translate(); dialog.showModal(); refresh(); dialog.scrollTop = 0;
    input.focus(); if (!select) input.select();
    return true;
  }
  return { open, dismiss(client) { if (client === active?.client) close(); },
    retire(client) { return active?.client === client && active.retire(); } };
}
