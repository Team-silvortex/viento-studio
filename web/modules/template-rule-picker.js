// This dialog can ask for a local preview of one declaration. No argument
// values, editor controls or assistant connection are handed to it.
export const rulePathLabel = path => path.map(part => /[/"]/.test(part) ? JSON.stringify(part) : part).join(' / ');
export const ruleKind = (kind, t) => t({ string: '文本', number: '数值', boolean: '开关' }[kind]);

function issueText(rule, t) {
  switch (rule.issue) {
    case 'format': return t('这个文档的字段布局与模板不符。');
    case 'ambiguous': return t('{0} 对应多个同名字段，请先消除重名。', rule.slot);
    case 'kind': return t('{0} 的字段类型与模板不符。', rule.slot);
    case 'unavailable': return t('{0} 含有素材或不支持的内容。', rule.slot);
    case 'missing': return t('找不到 {0} 对应的唯一命名字段。', rule.slot);
    default: return '';
  }
}

export function openTemplateRulePicker({ document, visit, launcher, t, closed }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'templateRulePicker';
  dialog.className = 'template-rule-picker';
  dialog.setAttribute('aria-labelledby', 'templateRuleTitle');
  dialog.innerHTML = `<h2 id="templateRuleTitle"></h2>
    <div class="template-rule-body"><label for="templateRuleChoice"></label><select id="templateRuleChoice"></select>
    <ol class="template-rule-slots"></ol>
    <p role="status"></p><details open><summary></summary><pre tabindex="0"></pre></details></div>
    <label class="template-rule-grant"><input type="checkbox" id="templateRuleGrant"><span></span></label>
    <footer><button type="button" class="doc-btn doc-btn-ghost" id="templateRuleCancel"></button>
      <button type="button" class="doc-btn" id="templateRuleStart" disabled></button></footer>`;
  const find = selector => dialog.querySelector(selector);
  const choice = find('select'), grant = find('input'), start = find('#templateRuleStart');
  const message = find('[role=status]'), cancel = find('#templateRuleCancel');
  const entry = () => visit.entries[choice.selectedIndex];
  for (const rule of visit.entries) {
    const option = document.createElement('option');
    option.value = rule.id;
    option.textContent = rule.label + ' · ' + rule.id;
    choice.append(option);
  }
  let retired = false;
  function update() {
    if (retired) return;
    const current = visit.current();
    message.textContent = current ? issueText(entry(), t) : t('草稿已变化，请重新选择字段。');
    message.hidden = !message.textContent;
    grant.disabled = !current || Boolean(entry().issue);
    start.disabled = grant.disabled || !grant.checked;
  }
  function relabel() {
    const rule = entry();
    find('h2').textContent = t('模板联动');
    find('label').textContent = t('选择此类型的规则');
    find('ol').replaceChildren(...rule.slots.map(({ path, kind }, i) => {
      const item = document.createElement('li');
      const slot = 'f' + (i + 1);
      if (rule.slot === slot) item.className = 'has-rule-issue';
      item.textContent = slot + ' · ' + rulePathLabel(path) + ' · ' + ruleKind(kind, t);
      return item;
    }));
    find('summary').textContent = t('Lese 源码');
    find('pre').textContent = rule.source;
    find('span').textContent = t('允许在本机使用以上字段的当前值和后续修改。仅预览，不调用模型，不自动保存。');
    start.textContent = t('开始本地预览');
    cancel.textContent = t('取消');
    update();
  }
  function close(restore = false) {
    if (retired) return;
    retired = true;
    if (dialog.open) dialog.close();
    dialog.remove();
    closed();
    if (restore && !launcher.hidden && launcher.isConnected) launcher.focus();
  }
  choice.addEventListener('change', () => {
    grant.checked = false;
    relabel();
    find('.template-rule-body').scrollTop = find('pre').scrollTop = 0;
  });
  grant.addEventListener('change', update);
  dialog.addEventListener('keydown', event => event.stopPropagation());
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(true); });
  dialog.addEventListener('close', () => close(true));
  cancel.addEventListener('click', () => close(true));
  start.addEventListener('click', () => {
    update();
    if (retired || start.disabled) return;
    // Restore focus to the field panel only after leaving the modal.
    const id = entry().id;
    close();
    if (!visit.follow(id, { allowDraft: true, localInputs: true }) && !launcher.hidden) launcher.focus();
  });
  document.body.append(dialog);
  relabel();
  dialog.showModal();
  choice.focus();
  return { close, relabel, update };
}
