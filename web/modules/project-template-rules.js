import { MAX_TEMPLATE_RULES, MAX_TEMPLATE_SLOTS } from '../../engine/template-rules.mjs';
import { serializeSourceDraft } from './app-editor-draft.js';
import { ruleKind, rulePathLabel } from './template-rule-picker.js';
import { setupRuleTrial } from './project-rule-trial.js';
import { setupRuleCopy } from './project-rule-copy.js';

// Settings edits declarations only. Slot discovery parses the current
// template draft with its unsaved parser options. It cannot start the VM.
export function setupTemplateRules({ container, transfer, service, snapshot, preview, readSlots, changed, t }) {
  const document = container.ownerDocument;
  const trial = setupRuleTrial({ service, snapshot, preview, t });
  container.innerHTML = `<summary></summary><p class="project-rule-help"></p>
    <div class="project-rules"></div>
    <div class="project-rule-buttons"><button type="button" id="projectRuleAdd"></button>
      <button type="button" id="projectRuleUse" hidden></button>
      <button type="button" id="projectRuleClear" hidden></button></div>
    <p class="project-rule-status" role="status"></p>
    <details id="projectRuleReuse" hidden></details>`;
  const find = selector => container.querySelector(selector);
  const list = find('.project-rules'), message = find('[role=status]'), add = find('#projectRuleAdd');
  const use = find('#projectRuleUse'), clear = find('#projectRuleClear');
  let rows = [], pending, catalog;
  const copy = setupRuleCopy({ panel: find('#projectRuleReuse'), discover, insert, t });
  const staged = () => rows.some(row => row.staged);
  function status() {
    find('summary').textContent = t('模板联动 ({0})', rows.length);
    add.disabled = use.disabled = rows.length >= MAX_TEMPLATE_RULES;
    copy.limit(add.disabled);
    use.hidden = clear.hidden = !pending || staged();
    message.textContent = pending && !staged() ? t('有一条从字段编辑器暂存的规则。请检查源码中是否含有不宜共享的文字。')
      : rows.length >= MAX_TEMPLATE_RULES ? t('每个类型最多保存 8 条规则。') : '';
  }
  function nextId() {
    let n = 1;
    while (rows.some(row => row.value().id === 'rule-' + n)) n++;
    return 'rule-' + n;
  }
  function append(data, fromEditor = false) {
    const node = document.createElement('section');
    node.className = 'project-rule';
    node.innerHTML = `<div class="project-type-properties">
      <label><span class="rule-name-caption"></span><input class="project-rule-label"></label>
      <label><span class="rule-id-caption"></span><input class="project-rule-id" spellcheck="false"></label></div>
      <div class="project-rule-params"></div>
      <div class="project-rule-buttons">
        <button type="button" class="project-rule-refresh"></button>
        <select class="project-rule-fields"></select>
        <button type="button" class="project-rule-bind"></button>
      </div>
      <p class="project-rule-hint"></p>
      <label><span class="rule-code-caption"></span><textarea rows="6" class="project-rule-program" spellcheck="false"></textarea></label>
      <div class="project-rule-buttons">
        <button type="button" class="project-rule-test"></button>
        <button type="button" class="project-rule-remove"></button>
      </div>
      <div class="project-rule-result" role="status" hidden></div>`;
    const get = selector => node.querySelector(selector);
    const id = get('.project-rule-id'), label = get('.project-rule-label'), program = get('textarea');
    const options = get('select'), refresh = get('.project-rule-refresh'), bind = get('.project-rule-bind');
    const remove = get('.project-rule-remove'), params = get('.project-rule-params');
    const slots = [...data.slots];
    let format = data.format;
    id.value = data.id && !rows.some(row => row.value().id === data.id) ? data.id : nextId();
    label.value = data.label || '';
    program.value = data.source;
    const value = () => ({ id: id.value.trim(), label: label.value.trim(), format, slots: slots.slice(),
      source: serializeSourceDraft(data.source, program.value) });
    function renderSlots() {
      params.replaceChildren();
      for (const [index, slot] of slots.entries()) {
        const line = document.createElement('div'), name = document.createElement('span'), unbind = document.createElement('button');
        const ordinal = 'f' + (index + 1);
        name.textContent = ordinal + ' · ' + rulePathLabel(slot.path) + ' · ' + ruleKind(slot.kind, t);
        unbind.type = 'button';
        unbind.textContent = t('移除');
        unbind.setAttribute('aria-label', t('移除参数 {0}', ordinal));
        unbind.addEventListener('click', () => {
          slots.splice(index, 1);
          renderSlots(); changed();
          (params.children[index]?.querySelector('button') ?? refresh).focus();
        });
        line.append(name, unbind);
        params.append(line);
      }
      const available = catalog?.fields.filter(field => !slots.some(slot => JSON.stringify(field.path) === JSON.stringify(slot.path))) ?? [];
      options.replaceChildren();
      for (const field of available) {
        const option = document.createElement('option');
        option.textContent = rulePathLabel(field.path) + ' · ' + ruleKind(field.kind, t);
        option.value = JSON.stringify(field.path);
        options.append(option);
      }
      options.hidden = bind.hidden = !catalog;
      options.disabled = bind.disabled = !available.length || slots.length >= MAX_TEMPLATE_SLOTS || slots.length && catalog.format !== format;
      get('.project-rule-hint').textContent = catalog && slots.length && catalog.format !== format ? t('模板格式已更改，请移除旧参数后重新选择。')
        : catalog && !catalog.fields.length ? t('没有可绑定的唯一命名字段。请先检查模板正文。')
        : t('按添加顺序传入 f1 至 f8，所有参数均为 string。');
    }
    function relabel() {
      get('.rule-name-caption').textContent = t('规则名称');
      get('.rule-id-caption').textContent = t('规则标识');
      get('.rule-code-caption').textContent = t('Lese 源码');
      refresh.textContent = t('读取模板字段');
      options.setAttribute('aria-label', t('选择模板字段'));
      bind.textContent = t('添加参数');
      remove.textContent = t('移除规则');
      refreshTrial();
      renderSlots();
    }
    const refreshTrial = trial.attach({ node, value, program, button: get('.project-rule-test'), output: get('.project-rule-result') });
    const row = { value, relabel, node, staged: fromEditor, label, renderSlots, refreshTrial };
    refresh.addEventListener('click', () => discover(() => options.disabled ? refresh.focus() : options.focus()));
    bind.addEventListener('click', () => {
      if (bind.disabled || !catalog || !options.value) return;
      const slot = catalog.fields.find(field => JSON.stringify(field.path) === options.value);
      if (!slot) return;
      if (!slots.length) format = catalog.format;
      slots.push(slot);
      renderSlots(); changed();
      (options.disabled ? program : options).focus();
    });
    remove.addEventListener('click', () => {
      rows = rows.filter(item => item !== row);
      node.remove(); status(); changed(); add.focus();
    });
    rows.push(row);
    list.append(node);
    relabel();
    return row;
  }
  function discover(done) {
    readSlots(fields => {
      catalog = fields;
      for (const row of rows) row.renderSlots();
      done(fields);
    });
  }
  function insert(data, staged) {
    if (rows.length >= MAX_TEMPLATE_RULES) return;
    const row = append(data, staged);
    status(); changed();
    row.label.focus();
  }
  add.addEventListener('click', () => discover(() => insert({ format: catalog.format, slots: [], source: '' }, false)));
  use.addEventListener('click', () => {
    if (pending && !staged()) discover(() => insert(pending, true));
  });
  clear.addEventListener('click', () => { transfer?.clear(); pending = undefined; status(); add.focus(); });
  function relabel() {
    trial.clear();
    copy.relabel();
    find('.project-rule-help').textContent = t('规则随工程保存。打开文档不会运行。请在字段编辑器里检查源码并手动开启本地预览。');
    add.textContent = t('添加 Lese 规则');
    use.textContent = t('添加暂存的规则');
    clear.textContent = t('清除暂存');
    rows.forEach(row => row.relabel());
    status();
  }
  function load(workspace, type, entries) {
    trial.clear();
    copy.load(entries, type.id);
    catalog = undefined;
    pending = transfer?.read(workspace, type.id);
    rows = [];
    list.replaceChildren();
    for (const rule of type.fieldRules ?? []) append(rule);
    container.open = Boolean(pending);
    relabel();
  }
  function invalidate() {
    copy.clear();
    if (!catalog) return;
    catalog = undefined;
    rows.forEach(row => row.renderSlots());
  }
  return { load, relabel, invalidate, stopTrial: trial.clear, value: () => rows.map(row => row.value()),
    refreshTrial() { rows.forEach(row => row.refreshTrial()); },
    saved() { if (staged()) transfer.clear(); } };
}
