import { isSceneBehaviorReferences, sceneBehaviorReferencesMatchSource, sceneBehaviorReferenceValue } from '../../engine/scene-behavior-reference-directory.mjs';
import { planCheckpointProgress } from '../../engine/checkpoint-progress.mjs';
import { t } from '../i18n/index.js';

function downloadProfile(document, profile) {
  // The host owns the browser download. A click is a request, never proof
  // of a completed file write, and supplies no player storage access.
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([JSON.stringify(profile, null, 2) + '\n'], { type: 'application/json;charset=utf-8' }));
  try {
    link.href = url; link.download = profile.slotId + '.profile.json';
    document.body.append(link); link.click();
  } finally {
    link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// This panel discovers saved identities and inserts one ordinary String value.
// The surrounding behavior editor retains review, draft and Save authority.
export function setupSceneBehaviorReferences({ container, getContext = () => ({}), getReferences, onUse = () => {}, translate = t, requestDownload = downloadProfile } = {}) {
  const document = container.ownerDocument;
  const node = (tag, text = '') => { const element = document.createElement(tag); element.textContent = text; return element; };
  const sourceKeys = ['sourcePath', 'token', 'baseSourceRevision', 'sourceRevision', 'content'];
  const sceneKeys = ['objectId', 'sourcePath', 'sourceRevision'];
  const bindingKeys = ['bindingId', 'sourceObjectId', 'instanceId', 'projectId', 'contract', 'dependencyRevision'];
  let disposed = false, generation = 0, loading = false, owner = null, bindingOwner = null, view = null;
  let catalog = null, assembly = '', kind = 'instance', choice = '', parameter = '', message = '';
  let rowSequence = 0;
  const rowIds = new WeakMap();
  const eligible = context => !disposed && context.available === true && context.current === true && typeof getReferences === 'function'
    && context.source && sourceKeys.every(key => typeof context.source[key] === 'string') && context.scene
    && sceneKeys.every(key => typeof context.scene[key] === 'string');
  const sourceOwner = context => ({ source: context.source, fields: sourceKeys.map(key => context.source[key]), scene: sceneKeys.map(key => context.scene[key]) });
  const sameOwner = (token, context = getContext()) => Boolean(token && owner === token && eligible(context) && token.source === context.source
    && sourceKeys.every((key, index) => context.source[key] === token.fields[index]) && sceneKeys.every((key, index) => context.scene[key] === token.scene[index]));
  const mutable = token => sameOwner(token) && !getContext().pending && !loading;
  const binding = context => ({ rows: context.rows, fields: bindingKeys.map(key => context[key]) });
  const sameBinding = (token, context = getContext()) => Boolean(token && token.rows === context.rows && bindingKeys.every((key, index) => context[key] === token.fields[index]));
  const branded = (value, context, assemblyId) => Boolean(isSceneBehaviorReferences(value) && sceneBehaviorReferencesMatchSource(value, context.source)
    && sceneKeys.every(key => value.scene[key] === context.scene[key]) && (value.selectedAssembly?.objectId || '') === assemblyId);
  const usable = context => sameOwner(owner, context) && branded(catalog, context, assembly);
  const identity = row => { if (!rowIds.has(row)) rowIds.set(row, 'row-' + ++rowSequence); return rowIds.get(row); };
  const stringRows = context => (context.rows || []).filter(row => row.type?.value === 'string' && row.bindingId === context.bindingId
    && row.wrapper?.contains(row.key) && row.wrapper.contains(row.type) && row.wrapper.contains(row.value) && document.body.contains(row.wrapper));
  const checkpointScript = ({ contract }) => contract?.status === 'ready' && contract.backendId === 'org.viento.godot4'
    && contract.language === 'gdscript' && contract.parameters.length === 1 && contract.parameters[0].name === 'course_binding_id'
    && contract.parameters[0].type === 'string';
  const requestReferences = (context, assemblyId) => getReferences(context.source, { assemblyObjectId: assemblyId || null },
    checkpointScript(context) ? context.dependencyRevision : undefined);
  const rowsById = context => new Map(stringRows(context)
    .filter(row => kind !== 'checkpoint' || checkpointScript(context) && row.key.value === 'course_binding_id')
    .map(row => [identity(row), row]));
  const checkpoint = (directory, context) => checkpointScript(context)
    ? planCheckpointProgress(directory, context.projectId, context.instanceId) : null;
  function checkpointEntries() {
    const context = getContext(), plan = checkpoint(catalog, context);
    if (!plan) return [];
    const actor = catalog.instances.find(item => item.instanceId === plan.instanceId);
    const detail = plan.inputsReady
      ? translate('保存键 {0} · 继续键 {1}', ...plan.inputs.map(row => row.keys.join(' / ')))
      : translate('请在输入映射中为 {0} 分配独立按键。', plan.inputs.filter(row => row.status !== 'ready').map(row => row.name).join(', '));
    return [{ value: plan.courseBindingId, label: translate('检查点 · {0}', actor.name), detail, profile: plan.profile, inputsReady: plan.inputsReady }];
  }
  const entries = () => !catalog ? [] : kind === 'checkpoint' ? checkpointEntries() : kind === 'instance' ? catalog.instances.map((item, index) => ({ value: item.instanceId,
    label: translate('实例 {0} · {1} · {2}', index + 1, item.name, item.instanceId), detail: item.name + '\n' + translate('实例编号：{0}；定义编号：{1}；来源：{2}', item.instanceId, item.objectId, item.sourcePath) }))
    : kind === 'scene' ? (catalog.selectedAssembly?.members || []).map(item => ({ value: item.objectId,
      label: `${item.name} · ${item.objectId}`, detail: `${item.name} · ${item.objectId} · ${item.sourcePath}` }))
      : (catalog.selectedAssembly?.actions || []).map(item => ({ value: item.name,
        label: translate('动作 {0} · {1}', item.name, item.keys.join(' / ')), detail: translate('输入映射来源：{0}', catalog.selectedAssembly.inputMap?.sourcePath || '') }));
  const selectionCurrent = () => Boolean(view && view.assembly.select.value === assembly && view.kind.select.value === kind
    && view.choice.select.value === choice && view.parameter.select.value === parameter);
  function options(select, values, selected) {
    const signature = JSON.stringify(values);
    if (select.__referencesOptions !== signature) {
      select.replaceChildren();
      for (const [value, label] of values) { const option = node('option', label); option.value = value; select.append(option); }
      select.__referencesOptions = signature;
    }
    select.value = values.some(([value]) => value === selected) ? selected : '';
  }
  function reset() {
    generation++; loading = false; owner = null; bindingOwner = null; catalog = null;
    assembly = ''; kind = 'instance'; choice = ''; parameter = ''; message = ''; view = null;
    container.replaceChildren();
  }
  function createView(token) {
    const title = node('h4'), note = node('p'), load = node('button'), status = node('p'), source = node('p'), fields = node('div'), detail = node('p'), use = node('button');
    const makeField = (suffix, css) => {
      const label = node('label'), caption = node('span'), select = node('select');
      label.className = 'scene-behaviors-reference-' + css; select.id = 'sceneBehaviorsReferences' + suffix;
      label.append(caption, select); fields.append(label); return { label, caption, select };
    };
    for (const [suffix, element] of [['Title', title], ['Note', note], ['Load', load], ['Status', status], ['Source', source], ['Detail', detail], ['Use', use]]) element.id = 'sceneBehaviorsReferences' + suffix;
    note.className = status.className = source.className = detail.className = 'scene-behaviors-note';
    fields.className = 'scene-behaviors-reference-fields';
    status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    load.type = use.type = 'button'; load.className = use.className = 'doc-btn doc-btn-ghost';
    const profile = node('textarea'), explanation = node('p'), download = node('button');
    download.id = 'sceneBehaviorsReferencesDownload'; download.type = 'button'; download.className = use.className;
    download.addEventListener('click', () => { if (mutable(token)) void applyReference(token, true); });
    profile.id = 'sceneBehaviorsReferencesProfile'; profile.readOnly = true; profile.rows = 6;
    profile.spellcheck = false; explanation.className = 'scene-behaviors-note';
    const result = { title, note, load, status, source, fields, detail, use, profile, explanation, download,
      assembly: makeField('Assembly', 'assembly'), kind: makeField('Kind', 'kind'), choice: makeField('Choice', 'choice'), parameter: makeField('Parameter', 'parameter') };
    result.choice.select.setAttribute('aria-describedby', detail.id);
    container.append(title, note, load, status, source, fields, detail, use, explanation, profile, download);
    load.addEventListener('click', () => { if (mutable(token)) void read(token, ''); });
    result.assembly.select.addEventListener('change', () => {
      if (!mutable(token) || !usable(getContext())) return;
      const selected = result.assembly.select.value;
      if (selected && !catalog.assemblies.some(item => item.objectId === selected)) { refresh(); return; }
      if (selected !== assembly) void read(token, selected);
    });
    result.kind.select.addEventListener('change', () => {
      if (!mutable(token) || !['instance', 'scene', 'action'].includes(result.kind.select.value)
        && !(result.kind.select.value === 'checkpoint' && checkpointScript(getContext()))) return;
      kind = result.kind.select.value; choice = ''; message = ''; refresh();
    });
    result.choice.select.addEventListener('change', () => {
      if (!mutable(token) || !usable(getContext())) return;
      const value = result.choice.select.value;
      if (value && !entries().some(item => item.value === value)) { refresh(); return; }
      choice = value; message = ''; refresh();
    });
    result.parameter.select.addEventListener('change', () => {
      if (!mutable(token)) return;
      const value = result.parameter.select.value;
      if (value && !rowsById(getContext()).has(value)) { refresh(); return; }
      parameter = value; message = ''; refresh();
    });
    use.addEventListener('click', () => { if (mutable(token)) void applyReference(token, false); });
    return result;
  }
  function refresh() {
    if (disposed) return;
    const context = getContext();
    if (!eligible(context)) { reset(); container.hidden = true; return; }
    if (!sameOwner(owner, context)) { reset(); owner = sourceOwner(context); view = createView(owner); }
    if (!sameBinding(bindingOwner, context)) {
      if (checkpointScript(context)) { kind = 'checkpoint'; choice = ''; }
      generation++; loading = false; parameter = ''; bindingOwner = binding(context);
      if (message === '正在读取已保存的连接目录…' || message === '正在重新核对参数来源…') message = '';
    }
    if (context.pending && loading) { generation++; loading = false; message = '连接操作已失效；参数与审阅保持不变，请重试。'; }
    container.hidden = false; container.classList.add('scene-behaviors-reference-tools'); container.setAttribute('aria-busy', String(loading));
    const supportsCheckpoint = checkpointScript(context);
    if (!supportsCheckpoint && kind === 'checkpoint') { kind = 'instance'; choice = ''; parameter = ''; }
    const ready = usable(context), locked = loading || Boolean(context.pending), rows = rowsById(context);
    if (!rows.has(parameter)) parameter = '';
    const values = ready ? entries() : [];
    if (!values.some(item => item.value === choice)) choice = '';
    view.title.textContent = translate('按名称连接行为参数');
    view.note.textContent = translate('先选择参考项和文本参数，点击填入后仍需检查、审阅并普通保存。');
    view.load.textContent = translate('读取连接目录'); view.load.disabled = locked;
    view.assembly.caption.textContent = translate('用于参考的项目组装');
    options(view.assembly.select, [['', translate('请选择组装（不自动选择）')], ...(catalog?.assemblies || []).map(item => [item.objectId, `${item.name} · ${item.sourcePath} · ${item.objectId}`])], assembly);
    view.assembly.select.disabled = locked || !ready || !catalog.assemblies.length;
    view.kind.caption.textContent = translate('参考类型');
    options(view.kind.select, [['instance', translate('本场景实例')], ['scene', translate('组装成员场景')], ['action', translate('组装输入动作')],
      ...(supportsCheckpoint ? [['checkpoint', translate('当前角色的检查点')]] : [])], kind); view.kind.select.disabled = locked || !ready;
    view.choice.caption.textContent = translate('参考项');
    options(view.choice.select, [['', translate('请选择参考项')], ...values.map(item => [item.value, item.label])], choice); view.choice.select.disabled = locked || !ready || !values.length;
    view.parameter.caption.textContent = translate('写入哪个文本参数');
    options(view.parameter.select, [['', translate('请选择文本参数')], ...[...rows].map(([key, row]) => [key, translate('参数 {0} · {1}', row.index + 1, row.key.value)])], parameter);
    view.parameter.select.disabled = locked || !ready || !rows.size;
    view.source.textContent = ready ? translate('场景来源：{0}', catalog.scene.sourcePath) + (catalog.selectedAssembly ? '\n' + translate('组装来源：{0}', catalog.selectedAssembly.sourcePath) : '') : '';
    const entry = values.find(item => item.value === choice);
    view.detail.textContent = entry?.detail || '';
    const profile = entry?.profile;
    view.download.hidden = view.profile.hidden = view.explanation.hidden = !profile;
    view.download.textContent = translate('下载存档配置');
    const canDownload = profile && entry.inputsReady && rows.get(parameter)?.value.value === choice;
    view.download.disabled = locked || !ready || !canDownload || !selectionCurrent();
    view.download.title = canDownload ? '' : translate('填入检查点并分配独立按键后，可下载配置。');
    if (profile && !canDownload && !locked) view.detail.textContent += '\n' + view.download.title;
    view.explanation.textContent = profile ? translate('宿主存档配置预览。另存为独立 JSON 后，可在启动时明确指定。此处不会读取或写入玩家存档。') : '';
    view.profile.setAttribute('aria-label', translate('规划检查点存档'));
    const preview = profile ? JSON.stringify(profile, null, 2) : '';
    if (view.profile.value !== preview) view.profile.value = preview;
    let hint = '读取来源后再选择。';
    if (ready) {
      if (kind === 'checkpoint' && !rows.size) hint = '检查点存档需要一个名为 course_binding_id 的文本参数。';
      else if (kind === 'checkpoint' && !values.length) hint = '先将关卡检查点行为保存在当前角色上，再选择所在的项目组装。';
      else if (!rows.size) hint = '当前没有可选文本参数；数字和布尔值保持原样。';
      else if (kind !== 'instance' && !catalog.selectedAssembly) hint = '请选择项目组装后读取成员场景和输入动作。';
      else if (kind === 'action' && !catalog.selectedAssembly.inputMap) hint = '当前组装未声明输入映射；文本参数仍可直接编辑。';
      else if (!values.length) hint = '所选参考类型没有可用条目；文本参数仍可直接编辑。';
      else if (!catalog.assemblies.length) hint = '当前场景不属于任何已保存组装；仍可选择本场景实例。';
      else hint = '选择不会修改参数；点击填入才会更改文本值。';
    }
    view.status.textContent = translate(message || hint); view.status.dataset.status = loading ? 'loading' : ready ? 'ready' : message ? 'error' : 'idle';
    view.use.textContent = translate('填入参数值'); view.use.disabled = locked || !ready || !choice || !parameter || !selectionCurrent();
  }
  async function read(token, assemblyId) {
    if (!mutable(token)) return false;
    const context = getContext(), selectedBinding = binding(context), request = ++generation;
    const owns = () => request === generation && sameOwner(token) && sameBinding(selectedBinding);
    // Reflect the requested assembly immediately. Its predecessor must
    // not remain visible as the source of a profile while the read is pending.
    assembly = assemblyId; choice = '';
    loading = true; message = '正在读取已保存的连接目录…'; refresh();
    try {
      const value = await requestReferences(context, assemblyId);
      if (!owns()) {
        if (request === generation && sameOwner(token)) message = '连接操作已失效；参数与审阅保持不变，请重试。';
        return false;
      }
      if (!branded(value, getContext(), assemblyId)) throw Error('Invalid reference directory.');
      catalog = value; assembly = assemblyId; choice = ''; message = ''; return true;
    } catch {
      if (owns()) { catalog = null; assembly = ''; choice = ''; message = '无法读取连接目录；参数与审阅保持不变，可以重试。'; }
      return false;
    } finally { if (request === generation && sameOwner(token)) { loading = false; refresh(); } }
  }
  async function applyReference(token, exportProfile) {
    const context = getContext();
    if (!mutable(token) || !usable(context) || !selectionCurrent()) return false;
    const row = rowsById(context).get(parameter), selected = { assembly, kind, choice, parameter }, original = catalog;
    if (!row || !choice) return false;
    if (exportProfile && (kind !== 'checkpoint' || row.value.value !== choice || !checkpoint(original, context)?.inputsReady)) return false;
    const rowState = { identity: row.identity, key: row.key, type: row.type, value: row.value,
      name: row.key.value, scalar: row.value.value, bindingId: row.bindingId };
    const selectedBinding = binding(context), fingerprint = JSON.stringify(original), request = ++generation;
    const owns = () => request === generation && sameOwner(token) && sameBinding(selectedBinding) && !getContext().pending
      && catalog === original && assembly === selected.assembly && kind === selected.kind && choice === selected.choice && parameter === selected.parameter
      && selectionCurrent() && rowsById(getContext()).get(parameter) === row && row.identity === rowState.identity
      && row.key === rowState.key && row.type === rowState.type && row.value === rowState.value && row.bindingId === rowState.bindingId
      && row.key.value === rowState.name && row.type.value === 'string' && row.value.value === rowState.scalar;
    loading = true; message = '正在重新核对参数来源…'; refresh();
    try {
      const current = await requestReferences(context, selected.assembly);
      if (!owns()) {
        if (request === generation && sameOwner(token)) message = '连接操作已失效；参数与审阅保持不变，请重试。';
        return false;
      }
      if (!branded(current, getContext(), selected.assembly) || current.revision !== original.revision || JSON.stringify(current) !== fingerprint) {
        catalog = null; assembly = ''; choice = ''; message = '连接目录已变化，请重新读取；参数与审阅保持不变。'; return false;
      }
      const plan = selected.kind === 'checkpoint' ? checkpoint(current, getContext()) : null;
      const value = selected.kind === 'checkpoint' ? plan?.courseBindingId
        : sceneBehaviorReferenceValue(current, { kind: selected.kind, value: selected.choice });
      if (value !== selected.choice) return false;
      if (typeof value !== 'string' || !owns()) return false;
      if (exportProfile) {
        if (!plan?.inputsReady || rowState.scalar !== value || JSON.stringify(plan.profile, null, 2) !== view.profile.value) return false;
        try {
          requestDownload(document, plan.profile);
          message = '已请求下载配置。请检查下载结果，并在保存工程后重新构建。'; return true;
        } catch {
          message = '无法下载配置。可手动复制预览内容，草稿保持不变。'; return false;
        }
      }
      // No await separates the final ownership/row check and scalar insertion.
      loading = false; message = '已填入文本参数；仍需检查、审阅并普通保存。'; onUse(row, value); return true;
    } catch {
      if (owns()) { catalog = null; assembly = ''; choice = ''; message = '无法读取连接目录；参数与审阅保持不变，可以重试。'; }
      return false;
    } finally { if (request === generation && sameOwner(token)) { loading = false; refresh(); } }
  }
  refresh();
  return Object.freeze({ refresh, reset, dispose() { if (disposed) return; reset(); disposed = true; container.hidden = true; } });
}
