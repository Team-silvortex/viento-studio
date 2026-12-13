// The desktop and mobile libraries submit one explicit, native package ID.
// Preset definitions and expansion stay in the host. No template is merged here.
export function setupProjectTemplatePicker(document, translate) {
  const base = document.getElementById('projectTemplate');
  const field = document.getElementById('projectPresetField');
  const preset = document.getElementById('projectPreset');
  const description = document.getElementById('templateDescription');
  let catalog, busy = false;
  const templates = () => catalog?.templates || [];
  const presets = () => (catalog?.presets || []).filter(item => item.baseTemplate === base.value);
  function option(id, label) {
    const element = document.createElement('option');
    element.value = id;
    element.textContent = translate(label);
    return element;
  }
  function selected() {
    const template = templates().find(item => item.packageId === base.value);
    if (!template || !preset.value) return template;
    return presets().find(item => item.packageId === preset.value);
  }
  function describe() {
    const current = selected();
    description.textContent = current ? translate(current.description) : '';
  }
  function lock(value) {
    busy = value;
    base.disabled = busy || !templates().length;
    preset.disabled = busy || field.hidden;
  }
  function showPresets(preferred = '') {
    const choices = presets();
    field.hidden = !choices.length;
    preset.replaceChildren(option('', '通用'), ...choices.map(item => option(item.packageId, item.label)));
    preset.value = choices.some(item => item.packageId === preferred) ? preferred : '';
    lock(busy);
    describe();
  }
  function render(next) {
    const previous = base.value, preferred = preset.value;
    catalog = next;
    base.replaceChildren(...templates().map(item => option(item.packageId, item.label)));
    base.value = templates().some(item => item.packageId === previous) ? previous : catalog?.defaultTemplate || '';
    showPresets(previous === base.value ? preferred : '');
  }
  base.addEventListener('change', () => showPresets());
  preset.addEventListener('change', describe);
  return Object.freeze({ render, lock, selectedId: () => selected()?.packageId });
}
