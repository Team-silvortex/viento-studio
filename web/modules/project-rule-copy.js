import { planTemplateRuleCopy } from '../../engine/template-rules.mjs';
import { ruleKind, rulePathLabel } from './template-rule-picker.js';

// Offers the saved definitions from the settings snapshot only. The mapping
// stays outside the form payload until the author asks for an editable copy.
export function setupRuleCopy({ panel, discover, insert, t }) {
  const document = panel.ownerDocument;
  panel.innerHTML = `<summary></summary><div class="project-rule-buttons">
    <select id="projectRuleFrom"></select><button type="button" id="projectRuleMatch"></button>
    </div><div class="project-rule-mapping" hidden><p class="project-rule-origin"></p>
    <div class="project-rule-targets"></div><p role="status"></p>
    <button type="button" id="projectRuleCopy"></button></div>`;
  const get = selector => panel.querySelector(selector);
  const from = get('select'), match = get('#projectRuleMatch'), copy = get('#projectRuleCopy');
  const mapping = get('.project-rule-mapping'), targets = get('.project-rule-targets'), help = get('[role=status]');
  let sources = [], plan, owner, inputs = [];
  function clear() {
    plan = undefined;
    owner = undefined;
    inputs = [];
    targets.replaceChildren();
    mapping.hidden = true;
  }
  function declaration() {
    if (owner !== sources[from.selectedIndex]) return;
    return plan?.resolve(inputs.map(({ select, choices }) => choices[select.selectedIndex - 1]?.path));
  }
  function update() {
    copy.disabled = !declaration();
    help.textContent = copy.disabled ? t('请为每个参数选择不同的同类型字段。')
      : t('复制后可以单独编辑和试跑。原规则保持不变。');
  }
  function relabel() {
    get('summary').textContent = t('复用其他类型的规则');
    from.setAttribute('aria-label', t('选择工程中已保存的规则'));
    match.textContent = t('匹配模板字段');
    copy.textContent = t('复制为草稿');
    for (const [i, { caption, slot, select, choices }] of inputs.entries()) {
      caption.textContent = 'f' + (i + 1) + ' · ' + rulePathLabel(slot.path) + ' · ' + ruleKind(slot.kind, t);
      select.options[0].textContent = choices.length ? t('选择模板字段') : t('没有同类型的字段');
    }
    update();
  }
  function load(entries, id) {
    clear();
    sources = entries.flatMap(({ type }) => type.id === id ? [] : (type.fieldRules ?? []).map(rule => ({ type, rule })));
    panel.hidden = !sources.length;
    panel.open = false;
    from.replaceChildren();
    for (const { type, rule } of sources) {
      const option = document.createElement('option');
      option.value = type.id + '/' + rule.id;
      option.textContent = type.label + ' / ' + rule.label + ' · ' + option.value;
      from.append(option);
    }
  }
  from.addEventListener('change', clear);
  match.addEventListener('click', () => {
    const source = sources[from.selectedIndex];
    if (!source) return;
    clear();
    discover(catalog => {
      if (source !== sources[from.selectedIndex]) return;
      owner = source;
      get('.project-rule-origin').textContent = from.selectedOptions[0].textContent;
      plan = planTemplateRuleCopy(source.rule, catalog);
      for (const { slot, choices, suggested } of plan.parameters) {
        const label = document.createElement('label'), caption = document.createElement('span');
        const select = document.createElement('select'), empty = document.createElement('option');
        empty.value = '';
        select.append(empty);
        for (const { path } of choices) {
          const option = document.createElement('option');
          option.value = JSON.stringify(path);
          option.textContent = rulePathLabel(path);
          option.selected = path === suggested;
          select.append(option);
        }
        select.disabled = !choices.length;
        select.addEventListener('change', update);
        label.append(caption, select);
        targets.append(label);
        inputs.push({ select, slot, choices, caption });
      }
      mapping.hidden = false;
      relabel();
      (inputs.find(input => !input.select.disabled)?.select ?? match).focus();
    });
  });
  copy.addEventListener('click', () => {
    const value = declaration();
    if (!value || copy.disabled) return;
    const { rule } = sources[from.selectedIndex];
    clear();
    panel.open = false;
    insert({ ...value, id: rule.id, label: rule.label });
  });
  return { load, relabel, clear, limit(full) { match.disabled = full; if (full) clear(); } };
}
