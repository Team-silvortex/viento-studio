import { captureSceneBehaviorCreateReferences, isSceneBehaviorCreateReferences, sceneBehaviorCreateReferencesMatchOrigin,
  listSceneBehaviorCreateStringParameters } from '../../engine/scene-behavior-create-references.mjs';
import { proposeSceneBehaviorCreateMenuButton, inspectSceneBehaviorCreateMenu, proposeSceneBehaviorCreateMenuMove, proposeSceneBehaviorCreateMenuTarget, proposeSceneBehaviorCreateMenuAppend, proposeSceneBehaviorCreateMenuValues } from '../../engine/scene-behavior-create-menu.mjs';
import { captureScriptParameterContract } from '../../engine/script-parameter-interface.mjs';
import { discoverGodotProjectMenuParameterContract } from '../../engine/godot-project-menu-parameters.mjs';
import { GODOT_PROJECT_MENU_SCRIPT } from '../../engine/godot-project-menu-script.mjs';
import { t } from '../i18n/index.js';
import { setupProjectMenuOrder, supportsProjectMenuOrder } from './app-project-menu-order.js';
import { setupProjectMenuStateValues } from './app-project-menu-state-values.js';

const official = JSON.stringify(discoverGodotProjectMenuParameterContract(GODOT_PROJECT_MENU_SCRIPT));
// Saved names contribute only to the selected binding's local items_json String.
// The parent retains the full source, review and explicit creation transaction.
export function setupSceneBehaviorCreateMenu({ container, getContext = () => ({}), getReferences, onUse = () => {}, onDirtyChange = () => {}, translate = t } = {}) {
  const document = container.ownerDocument;
  const node = (tag, value = '') => { const element = document.createElement(tag); element.textContent = value; return element; };
  const ownerKeys = ['session', 'catalog', 'source', 'bindingId', 'instanceId', 'backendId', 'language', 'epoch', 'readEpoch', 'editEpoch'];
  const sceneKeys = ['objectId', 'objectRevision', 'sourcePath', 'sourceRevision'];
  const contract = value => { try { return JSON.stringify(captureScriptParameterContract(value)); } catch { return ''; } };
  const sourceSignature = context => JSON.stringify([context.source?.objectId, context.source?.sourcePath, context.source?.sourceRevision, contract(context.source?.parameterContract)]);
  const sameOrigin = (a, b) => Boolean(a && b && a.worldId === b.worldId && a.baseRevision === b.baseRevision && a.scene && b.scene && sceneKeys.every(key => a.scene[key] === b.scene[key]));
  let valuesEditor = null;
  const dirty = () => Boolean(valuesEditor?.dirty() || view?.order?.dirty());
  let disposed = false, owner = null, view = null, catalog = null, generation = 0, loading = false;
  let assembly = '', item = '', target = '', newId = '', newLabel = '', command = '', message = '';
  const eligible = context => !disposed && context.available === true && context.current === true && typeof getReferences === 'function'
    && context.session && context.catalog && context.source && context.bindingId && context.instanceId && context.origin && typeof context.content === 'string'
    && context.backendId === 'org.viento.godot4' && context.language === 'gdscript' && contract(context.source.parameterContract) === official;
  const controls = context => context.controls || [];
  const nodesCurrent = (token, context) => controls(context).length === token.nodes.length && controls(context).every((element, index) => element === token.nodes[index][0]
    && element.value === token.nodes[index][1] && document.body.contains(element));
  function sameOwner(token, context = getContext()) {
    if (!token || token !== owner || token.revoked || !eligible(context)) return false;
    const current = ownerKeys.every(key => token[key] === context[key]) && sameOrigin(token.origin, context.origin)
      && token.content === context.content && token.sourceSignature === sourceSignature(context) && nodesCurrent(token, context);
    if (!current) token.revoked = true;
    return current;
  }
  const mutable = token => sameOwner(token) && !getContext().pending && !loading;
  const selectionCurrent = () => Boolean(view && [view.load, view.assembly.input, view.item.input, view.target.input, view.newId.input, view.newLabel.input, view.command.input, view.use, view.append]
    .every(element => container.contains(element) && document.body.contains(element)) && view.assembly.input.value === assembly && view.item.input.value === item
    && view.target.input.value === target && view.newId.input.value === newId && view.newLabel.input.value === newLabel && view.command.input.value === command);
  const usable = context => sameOwner(owner, context) && isSceneBehaviorCreateReferences(catalog) && sceneBehaviorCreateReferencesMatchOrigin(catalog, context.origin)
    && (catalog.selectedAssembly?.objectId || '') === assembly;
  function form(context) {
    try {
      const values = listSceneBehaviorCreateStringParameters(context.content);
      const mode = values.find(row => row.name === 'display_mode')?.value, itemsJson = values.find(row => row.name === 'items_json')?.value;
      return typeof itemsJson === 'string' && supportsProjectMenuOrder(mode, itemsJson) ? { mode, itemsJson } : null;
    } catch { return null; }
  }
  function shape() { try { return usable(getContext()) && catalog.selectedAssembly && form(getContext()) ? inspectSceneBehaviorCreateMenu({ content: getContext().content, catalog, origin: getContext().origin }) : null; } catch { return null; } }
  function options(select, values, selected) {
    const signature = JSON.stringify(values);
    if (select.__creationMenuOptions !== signature) { select.replaceChildren(); for (const [value, label] of values) { const option = node('option', label); option.value = value; select.append(option); } select.__creationMenuOptions = signature; }
    select.value = values.some(([value]) => value === selected) ? selected : '';
  }
  function clearDirectory() { catalog = null; assembly = ''; item = ''; target = ''; }
  function reset() { valuesEditor?.dispose(); valuesEditor = null; generation++; loading = false; owner = null; view = null; clearDirectory(); newId = ''; newLabel = ''; command = ''; message = ''; container.replaceChildren(); container.setAttribute('aria-busy', 'false'); }
  function invalidatePending() { generation++; loading = false; clearDirectory(); message = '菜单连接已失效；输入与审阅保持不变，请重试。'; }
  function createView(token) {
    const title = node('h4'), note = node('p'), load = node('button'), status = node('p'), source = node('p'), fields = node('div'), use = node('button'), append = node('button');
    const field = (suffix, tag = 'select') => { const label = node('label'), caption = node('span'), input = node(tag); input.id = 'sceneBehaviorCreateMenu' + suffix; label.append(caption, input); fields.append(label); return { label, caption, input }; };
    for (const [suffix, element] of [['Title', title], ['Note', note], ['Load', load], ['Status', status], ['Source', source], ['Use', use], ['Append', append]]) element.id = 'sceneBehaviorCreateMenu' + suffix;
    note.className = status.className = source.className = 'scene-behavior-create-note'; fields.className = 'scene-behavior-create-menu-fields'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    for (const button of [load, use, append]) { button.type = 'button'; button.className = 'doc-btn doc-btn-ghost'; }
    const result = { title, note, load, status, source, fields, use, append, assembly: field('Assembly'), item: field('Item'), target: field('Target'), newId: field('NewId', 'input'), newLabel: field('NewLabel', 'input'), command: field('Command') };
    result.newId.input.type = result.newLabel.input.type = 'text'; result.newId.input.spellcheck = result.newLabel.input.spellcheck = false; result.newId.input.maxLength = 48; result.newLabel.input.maxLength = 320;
    const order = node('section'), values = node('section'); result.values = values;
    container.append(title, note, load, source, fields, use, append, status, order, values);
    result.order = setupProjectMenuOrder({ container: order, prefix: 'sceneBehaviorCreateMenu', translate, isDirty: () => Boolean(valuesEditor?.dirty()),
      onDirtyChange: () => { if (sameOwner(token)) { refresh(); onDirtyChange(); } },
      onEdit: (action, input, guard) => editItem(token, input, guard, false, action),
      onMove: (input, guard) => editItem(token, input, guard, true) });
    valuesEditor = setupProjectMenuStateValues({ container: values, prefix: 'sceneBehaviorCreateMenuValues', translate,
      getContext: () => {
        const checked = shape();
        return { items: checked?.items || [], enabled: mutable(token) && !view?.order?.dirty() && Boolean(assembly && checked),
          itemsJson: checked ? form(getContext())?.itemsJson : '', members: catalog?.selectedAssembly?.members || [], sceneId: catalog?.scene?.objectId };
      },
      onDirtyChange: () => { if (sameOwner(token)) { refresh(); onDirtyChange(); } },
      onUse: (input, guard) => editItem(token, input, guard, false) });
    const changed = action => { if (loading && sameOwner(token)) { invalidatePending(); refresh(); return; } if (mutable(token) && !dirty()) action(); };
    load.addEventListener('click', () => { if (mutable(token)) void read(token, ''); });
    result.assembly.input.addEventListener('change', () => changed(() => { if (!usable(getContext())) return; const value = result.assembly.input.value; if (value && !catalog.assemblies.some(row => row.objectId === value)) { refresh(); return; } if (value !== assembly) void read(token, value); }));
    for (const [name, set] of [['item', value => { item = value; }], ['target', value => { target = value; }], ['newId', value => { newId = value; }], ['newLabel', value => { newLabel = value; }], ['command', value => { command = value; }]]) {
      result[name].input.addEventListener(name === 'newId' || name === 'newLabel' ? 'input' : 'change', () => changed(() => { set(result[name].input.value); refresh(); }));
    }
    use.addEventListener('click', () => { if (mutable(token)) void insert(token, false); });
    append.addEventListener('click', () => { if (mutable(token)) void insert(token, true); });
    return result;
  }
  function refresh(checkLoading = true) {
    if (disposed) return;
    const context = getContext();
    if (!eligible(context)) { reset(); container.hidden = true; return; }
    if (!sameOwner(owner, context)) { reset(); owner = { ...Object.fromEntries(ownerKeys.map(key => [key, context[key]])), content: context.content, sourceSignature: sourceSignature(context), origin: { worldId: context.origin.worldId, baseRevision: context.origin.baseRevision, scene: Object.fromEntries(sceneKeys.map(key => [key, context.origin.scene[key]])) }, nodes: controls(context).map(element => [element, element.value]), revoked: false }; view = createView(owner); }
    if (checkLoading && loading && (context.pending || !selectionCurrent())) invalidatePending();
    const ready = usable(context), checked = shape(), validForm = form(context), locked = loading || Boolean(context.pending) || !validForm || dirty();
    const paused = validForm?.mode === 'paused';
    const members = ready && catalog.selectedAssembly ? catalog.selectedAssembly.members.filter(row => row.objectId !== context.origin.scene.objectId) : [];
    if (!checked?.targets.some(row => row.id === item)) item = '';
    if (!members.some(row => row.objectId === target)) target = '';
    container.hidden = false; container.className = 'scene-behavior-create-menu'; container.setAttribute('aria-busy', String(loading)); container.dataset.status = loading ? 'loading' : ready ? 'ready' : message ? 'error' : 'idle';
    for (const field of [view.item, view.target, view.newId, view.newLabel, view.command]) field.label.hidden = Boolean(paused);
    view.use.hidden = view.append.hidden = view.values.hidden = Boolean(paused);
    view.title.textContent = translate(paused ? '调整暂停菜单按钮' : '按场景名称连接菜单按钮');
    view.note.textContent = translate('为新行为明确选择菜单目标，仅填入当前绑定的 items_json 文本；填入后仍需审阅新行为并保存。');
    view.note.hidden = Boolean(paused && checked);
    if (paused) view.note.textContent = translate('可修改按钮文字、添加操作或调整顺序。修改只填入当前草稿。');
    view.load.textContent = translate('读取菜单目标目录'); view.load.disabled = locked;
    view.assembly.caption.textContent = translate('用于菜单的项目组装'); options(view.assembly.input, [['', translate('请选择组装（不自动选择）')], ...(catalog?.assemblies || []).map(row => [row.objectId, `${row.name} · ${row.sourcePath} · ${row.objectId}`])], assembly);
    view.item.caption.textContent = translate('修改哪个现有跳转按钮'); options(view.item.input, [['', translate('请选择现有按钮')], ...(checked?.targets || []).map(row => [row.id, `${row.label} · ${row.id} · ${row.command}`])], item);
    view.target.caption.textContent = translate('目标成员场景'); options(view.target.input, [['', translate('请选择目标场景')], ...members.map(row => [row.objectId, `${row.name} · ${row.sourcePath} · ${row.objectId}`])], target);
    view.newId.caption.textContent = translate('新按钮标识'); view.newLabel.caption.textContent = translate('新按钮文字'); view.command.caption.textContent = translate('新按钮操作');
    options(view.command.input, [['', translate('请选择跳转操作')], ['scene', translate('切换场景（保留状态）')], ['retry', translate('重新尝试（默认空覆盖）')]], command);
    for (const input of [view.assembly.input, view.item.input, view.target.input, view.newId.input, view.newLabel.input, view.command.input]) input.disabled = locked || !ready || (paused && input !== view.assembly.input);
    view.source.textContent = ready ? translate('场景来源：{0}', catalog.scene.sourcePath) + (catalog.selectedAssembly ? '\n' + translate('组装来源：{0}', catalog.selectedAssembly.sourcePath) : '') : '';
    view.use.textContent = translate('填入所选按钮目标'); view.append.textContent = translate('追加跳转按钮');
    view.use.disabled = locked || !checked || !item || !target || !selectionCurrent(); view.append.disabled = locked || !checked?.canAppend || !target || !newId || !newLabel || !['scene', 'retry'].includes(command) || !selectionCurrent();
    const hint = !validForm ? '请保留唯一的 items_json 和 display_mode 文本参数，并检查菜单模式及按钮配置。'
      : !ready ? '读取目录并明确选择项目组装；选择不会修改参数。' : !catalog.selectedAssembly ? '请明确选择菜单所属的项目组装。'
        : !checked ? '当前菜单JSON或成员引用无效，请在原参数中检查；不会自动修复。' : paused ? '' : !members.length ? '当前组装没有其他成员场景；文本参数仍可手动编辑。'
          : !checked.canAppend ? '菜单已满8个按钮；仍可修改现有跳转目标。' : '选择不会修改参数；点击填入或追加后，仍需审阅新行为并保存。';
    view.order.refresh(checked?.items || [], loading || Boolean(context.pending) || !validForm, validForm?.mode);
    view.status.textContent = message || hint ? translate(message || hint) : ''; view.status.dataset.status = container.dataset.status; valuesEditor?.refresh();
  }
  const changedOriginMessage = '菜单目录与创建来源不一致；请在创建窗口重新读取工程，参数与审阅保持不变。';
  function captureDirectory(raw, context, assemblyId) {
    try { const result = captureSceneBehaviorCreateReferences(context.origin, raw); if (!isSceneBehaviorCreateReferences(result) || !sceneBehaviorCreateReferencesMatchOrigin(result, context.origin) || (result.selectedAssembly?.objectId || '') !== assemblyId) throw Error('Invalid menu directory.'); return result; }
    catch { throw Object.assign(new Error('Menu sources changed or are invalid.'), { uiKey: changedOriginMessage }); }
  }
  const readFailure = error => error && typeof error === 'object' && Object.getOwnPropertyDescriptor(error, 'uiKey')?.value === changedOriginMessage ? changedOriginMessage : '无法读取菜单目标；输入与审阅保持不变，可以重试。';
  async function read(token, assemblyId) {
    if (!mutable(token) || dirty() || !form(getContext())) return false;
    const request = ++generation; assembly = assemblyId; item = ''; target = ''; loading = true; message = '正在读取菜单目标目录…'; refresh(false);
    const owns = () => request === generation && sameOwner(token) && !getContext().pending && selectionCurrent() && assembly === assemblyId;
    try { const raw = await getReferences({ sceneObjectId: token.origin.scene.objectId, assemblyObjectId: assemblyId || null }); if (!owns()) return false;
      catalog = captureDirectory(raw, getContext(), assemblyId); message = ''; return true;
    } catch (error) { if (owns()) { clearDirectory(); message = readFailure(error); } return false; }
    finally { if (request === generation && !disposed) { loading = false; refresh(); } }
  }
  async function insert(token, append) {
    if (!mutable(token) || dirty() || !usable(getContext()) || !assembly || !shape() || !selectionCurrent() || form(getContext())?.mode !== 'scene') return false;
    const selected = { assembly, item, target, id: newId, label: newLabel, command }, original = catalog, fingerprint = JSON.stringify(catalog), before = getContext().content, request = ++generation;
    if (!catalog.selectedAssembly.members.some(row => row.objectId === target && row.objectId !== token.origin.scene.objectId) || (append ? !shape().canAppend || !newId || !newLabel || !['scene', 'retry'].includes(command) : !shape().targets.some(row => row.id === item))) return false;
    const owns = () => request === generation && sameOwner(token) && !getContext().pending && catalog === original && selectionCurrent()
      && assembly === selected.assembly && item === selected.item && target === selected.target && newId === selected.id && newLabel === selected.label && command === selected.command;
    loading = true; message = '正在核对菜单成员来源…'; refresh();
    try {
      const raw = await getReferences({ sceneObjectId: token.origin.scene.objectId, assemblyObjectId: selected.assembly }); if (!owns()) return false;
      const current = captureDirectory(raw, getContext(), selected.assembly);
      if (current.revision !== original.revision || JSON.stringify(current) !== fingerprint) { clearDirectory(); message = '菜单目标目录已变化，请重新读取；参数与审阅保持不变。'; return false; }
      const proposal = append ? proposeSceneBehaviorCreateMenuAppend({ content: before, catalog: current, origin: getContext().origin, id: selected.id, label: selected.label, command: selected.command, targetSceneId: selected.target })
        : proposeSceneBehaviorCreateMenuTarget({ content: before, catalog: current, origin: getContext().origin, itemId: selected.item, targetSceneId: selected.target });
      if (!owns()) return false; loading = false;
      if (proposal.changed) { message = '已填入菜单文本；仍需审阅新行为并保存。'; onUse(proposal, { isCurrent: owns }); }
      else message = '目标未变化；参数与审阅保持不变。';
      return true;
    } catch (error) { if (owns()) { if (error && typeof error === 'object' && Object.getOwnPropertyDescriptor(error, 'uiKey')?.value === changedOriginMessage) { clearDirectory(); message = changedOriginMessage; } else message = '菜单修改未填入；请检查条目、目标和文本长度，原参数与审阅保持不变。'; } return false; }
    finally { if (request === generation && !disposed) { loading = false; refresh(); } }
  }
  async function editItem(token, input, guard, moving, buttonAction = '') {
    if (!mutable(token) || !usable(getContext()) || !assembly || !shape() || !selectionCurrent() || !guard.isCurrent()) return false;
    const original = catalog, fingerprint = JSON.stringify(catalog), before = getContext().content, selectedAssembly = assembly, request = ++generation;
    const owns = () => request === generation && sameOwner(token) && !getContext().pending && catalog === original && assembly === selectedAssembly && selectionCurrent() && guard.isCurrent();
    loading = true; message = '正在核对菜单成员来源…'; refresh();
    try {
      const raw = await getReferences({ sceneObjectId: token.origin.scene.objectId, assemblyObjectId: selectedAssembly }); if (!owns()) return false;
      const current = captureDirectory(raw, getContext(), selectedAssembly);
      if (current.revision !== original.revision || JSON.stringify(current) !== fingerprint) { clearDirectory(); message = '菜单目标目录已变化，请重新读取；参数与审阅保持不变。'; return false; }
      const edit = buttonAction ? value => proposeSceneBehaviorCreateMenuButton(buttonAction, value)
        : moving ? proposeSceneBehaviorCreateMenuMove : proposeSceneBehaviorCreateMenuValues;
      const proposal = edit({ content: before, catalog: current, origin: getContext().origin, ...input });
      if (!owns()) return false; loading = false;
      if (!proposal.changed) { message = buttonAction ? '按钮未变化，原参数与审阅保持不变。' : '状态值未变化；参数与审阅保持不变。'; return true; }
      // The parent invalidates the review and replaces this view synchronously.
      // Keep the checked directory only for our own exact, same-binding edit.
      const previous = { item, target, newId, newLabel, command };
      message = '已填入菜单文本；仍需审阅新行为并保存。'; onUse(proposal, { isCurrent: owns });
      const context = getContext();
      if (sameOwner(owner, context) && !context.pending && context.content === proposal.content
        && ownerKeys.every(key => token[key] === context[key]) && sameOrigin(token.origin, context.origin)
        && sourceSignature(context) === token.sourceSignature && sceneBehaviorCreateReferencesMatchOrigin(current, context.origin)) {
        catalog = current; assembly = selectedAssembly;
        ({ item, target, newId, newLabel, command } = previous);
        view.newId.input.value = newId; view.newLabel.input.value = newLabel;
        message = moving ? '已调整按钮顺序，仍需审阅并保存。' : '已填入菜单文本；仍需审阅新行为并保存。';
        refresh(); view.order.restore(proposal.selectedId ?? input.itemId, moving || Boolean(buttonAction));
      }
      return true;
    } catch (error) {
      if (owns()) {
        if (readFailure(error) === changedOriginMessage) { clearDirectory(); message = changedOriginMessage; }
        else message = buttonAction ? '无法填入按钮，请检查内容和长度。原参数与审阅保持不变。'
          : moving ? '无法调整按钮顺序，原参数与审阅保持不变。' : '状态值未填入；原参数与审阅保持不变。';
      }
      return false;
    }
    finally {
      if (request === generation && !disposed) {
        if (message === '正在核对菜单成员来源…') message = '菜单连接已失效；输入与审阅保持不变，请重试。';
        loading = false; refresh();
      }
    }
  }
  refresh(); return Object.freeze({ refresh, reset, isDirty: dirty, dispose() { if (disposed) return; reset(); disposed = true; container.hidden = true; } });
}
