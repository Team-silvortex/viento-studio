import { supportsStudioCoreScenePhysics2DResponse, supportsStudioCoreScenePhysics2DMotion, supportsStudioCoreScenePhysics2DOneWay, supportsStudioCoreScenePhysics2DPlatformMotion, supportsStudioCoreScenePhysics2DPlatformVertical } from '../../engine/studio-core.mjs';
import { createScenePhysics2DCreationBodiesDraft } from '../../engine/scene-physics2d-create-plan.mjs';
import { captureScenePhysics2DCreationContext, createScenePhysics2DCreationRequest, validateScenePhysics2DCreationResult, confirmScenePhysics2DCreation } from '../../engine/scene-physics2d-creation-contract.mjs';
import { getCreatePathError } from '../../engine/document-contract.mjs';
import { t, translatePage, onLanguageChange } from '../i18n/index.js';

// This controller owns a reviewed collection of initial physics bodies. Scene validation, atomic
// writes, source navigation and later body editing remain separate host ports.
export function setupScenePhysics2DCreate({ getContext = () => ({}), setBusy = () => {}, inspect = async () => null,
  command = async () => null, applied = async () => {}, openSource = async () => false } = {}) {
  if (!document.getElementById('scenePhysics2DCreateStyle')) {
    const style = document.createElement('link'); style.id = 'scenePhysics2DCreateStyle'; style.rel = 'stylesheet'; style.href = '/web/scene-physics2d-create.css';
    (document.head || document.body).append(style);
  }
  const dialog = document.createElement('dialog'); dialog.id = 'scenePhysics2DCreateDialog'; dialog.className = 'scene-physics2d-create-dialog';
  dialog.setAttribute('aria-labelledby', 'scenePhysics2DCreateTitle'); dialog.setAttribute('data-viento-close-guard', 'true');
  dialog.innerHTML = `<header class="scene-physics2d-create-header"><h2 id="scenePhysics2DCreateTitle" data-i18n="场景二维物理"></h2><button id="scenePhysics2DCreateClose" type="button" class="doc-btn doc-btn-ghost" data-i18n="返回编辑器"></button></header>
    <div class="scene-physics2d-create-body"><p data-i18n="为已保存的二维场景创建物理体。可逐个添加角色、静态体和传感器，统一审阅完整原文与关系后保存。"></p>
    <p id="scenePhysics2DCreateScene" class="scene-physics2d-create-note"></p><button id="scenePhysics2DCreateRefresh" type="button" class="doc-btn doc-btn-ghost" data-i18n="重新读取工程"></button>
    <section id="scenePhysics2DCreateExisting" hidden><h3 data-i18n="场景已有关联二维物理"></h3><p id="scenePhysics2DCreateManifest"></p><p data-i18n="已有二维物理文档不会重复创建。打开原文后，可使用独立物理字段编辑器。"></p></section>
    <p id="scenePhysics2DCreateEmpty" data-i18n="场景暂无可绑定物理体的实例。请先保存场景实例，再重新读取工程。" hidden></p>
    <fieldset id="scenePhysics2DCreateFields" hidden><legend data-i18n="新二维物理文档"></legend><div class="scene-physics2d-create-grid">
      <label><span data-i18n="文档类型"></span><select id="scenePhysics2DCreateType"></select></label>
      <label><span data-i18n="原文路径"></span><input id="scenePhysics2DCreatePath" type="text" maxlength="1024" spellcheck="false" /></label>
      <div class="scene-physics2d-create-wide scene-physics2d-create-bodies"><label><span id="scenePhysics2DCreateBodiesLabel"></span><select id="scenePhysics2DCreateBodies" size="4" aria-labelledby="scenePhysics2DCreateBodiesLabel"></select></label><div class="scene-physics2d-create-body-actions"><button id="scenePhysics2DCreateAdd" type="button" class="doc-btn doc-btn-ghost" data-i18n="添加初始物理体"></button><button id="scenePhysics2DCreateRemove" type="button" class="doc-btn doc-btn-ghost" data-i18n="移除所选物理体"></button></div></div>
      <p class="scene-physics2d-create-wide scene-physics2d-create-note" data-i18n="每个场景实例最多绑定一个物理体；添加与移除仅修改本次草稿，统一审阅后保存。"></p>
      <label class="scene-physics2d-create-wide"><span data-i18n="按场景实例名称选择"></span><select id="scenePhysics2DCreateInstance"></select></label>
      <p id="scenePhysics2DCreateTargetIdentity" class="scene-physics2d-create-wide scene-physics2d-create-note"></p>
      <label><span data-i18n="物理体类型"></span><select id="scenePhysics2DCreateKind"></select></label>
      <label><span data-i18n="碰撞形状"></span><select id="scenePhysics2DCreateShape"></select></label>
      <label id="scenePhysics2DCreateMotionField" hidden><span data-i18n="角色移动方式"></span><select id="scenePhysics2DCreateMotion" aria-describedby="scenePhysics2DCreateMotionBounds">
        <option value="free" data-i18n="自由平面"></option><option id="scenePhysics2DCreatePlatformer" value="platformer" data-i18n="重力与跳跃"></option></select></label>
      <label id="scenePhysics2DCreateResponseField"><span data-i18n="角色碰撞响应"></span><select id="scenePhysics2DCreateResponse" aria-describedby="scenePhysics2DCreateResponseHint scenePhysics2DCreateResponseUnavailable"><option value="stop" data-i18n="碰撞后停止"></option><option id="scenePhysics2DCreateSlide" value="slide" data-i18n="沿碰撞面滑动"></option></select></label>
      <p id="scenePhysics2DCreateResponseHint" class="scene-physics2d-create-wide scene-physics2d-create-note" data-i18n="停止会截断本步移动；滑动会保留沿碰撞面的移动。仅影响角色逻辑碰撞，不改写视觉偏移或运行空间图模拟。"></p>
      <p id="scenePhysics2DCreateResponseUnavailable" class="scene-physics2d-create-wide scene-physics2d-create-note" data-i18n="当前核心不支持角色滑动；已有停止行为及其他物理参数仍可编辑。" hidden></p>
      <p id="scenePhysics2DCreateMotionUnavailable" class="scene-physics2d-create-wide scene-physics2d-create-note" data-i18n="当前核心不支持此运动格式；旧格式的自由平面物理参数仍可编辑。" hidden></p>
      <div id="scenePhysics2DCreateMotionFields" class="scene-physics2d-create-grid scene-physics2d-create-wide" hidden>
        <label><span data-i18n="重力（单位/秒²）"></span><input id="scenePhysics2DCreateGravity" type="text" inputmode="decimal" maxlength="32" aria-describedby="scenePhysics2DCreateMotionBounds" /></label>
        <label><span data-i18n="起跳速度（单位/秒）"></span><input id="scenePhysics2DCreateJumpSpeed" type="text" inputmode="decimal" maxlength="32" aria-describedby="scenePhysics2DCreateMotionBounds" /></label>
        <label><span data-i18n="最大下落速度（单位/秒）"></span><input id="scenePhysics2DCreateMaxFallSpeed" type="text" inputmode="decimal" maxlength="32" aria-describedby="scenePhysics2DCreateMotionBounds" /></label>
        <p id="scenePhysics2DCreateMotionBounds" class="scene-physics2d-create-note" data-i18n="重力 1–20000，起跳速度 0–4000（0 禁用跳跃），最大下落速度 1–4000。自动启用滑动，水平速度和控制方式沿用场景实例。"></p>
      </div>
      <label id="scenePhysics2DCreateOneWayField" hidden><span data-i18n="静态碰撞方式"></span><select id="scenePhysics2DCreateOneWay" aria-describedby="scenePhysics2DCreateOneWayBounds">
        <option value="solid" data-i18n="普通碰撞"></option><option id="scenePhysics2DCreateOneWayOption" value="one-way" data-i18n="单向平台"></option></select></label>
      <label id="scenePhysics2DCreatePlatformMotionField" hidden><span data-i18n="平台移动方式"></span><select id="scenePhysics2DCreatePlatformMotion" aria-describedby="scenePhysics2DCreatePlatformBounds">
        <option value="none" data-i18n="保持静止"></option><option id="scenePhysics2DCreatePlatformHorizontal" value="horizontal" data-i18n="水平往返"></option><option id="scenePhysics2DCreatePlatformVertical" value="vertical" data-i18n="垂直往返"></option></select></label>
      <p id="scenePhysics2DCreateOneWayUnavailable" class="scene-physics2d-create-wide scene-physics2d-create-note" data-i18n="当前核心不支持单向平台格式；旧格式的物理参数仍可编辑。" hidden></p>
      <p id="scenePhysics2DCreatePlatformMotionUnavailable" class="scene-physics2d-create-wide scene-physics2d-create-note" data-i18n="当前核心不支持移动平台格式；旧格式的物理参数仍可编辑。" hidden></p>
      <p id="scenePhysics2DCreatePlatformVerticalUnavailable" class="scene-physics2d-create-wide scene-physics2d-create-note" data-i18n="当前核心不支持垂直平台；水平平台及其他受支持的参数仍可编辑。" hidden></p>
      <label id="scenePhysics2DCreateOneWayMarginField" hidden><span data-i18n="穿透容差（场景单位）"></span><input id="scenePhysics2DCreateOneWayMargin" type="text" inputmode="decimal" maxlength="32" aria-describedby="scenePhysics2DCreateOneWayBounds" /></label>
      <p id="scenePhysics2DCreateOneWayBounds" class="scene-physics2d-create-note" data-i18n="容差 1–64。角色可从下方穿过平台，从上方落到平台上。" hidden></p>
      <div id="scenePhysics2DCreatePlatformMotionFields" class="scene-physics2d-create-grid scene-physics2d-create-wide" hidden>
        <label id="scenePhysics2DCreatePlatformMotionXField"><span data-i18n="终点水平偏移（场景单位）"></span><input id="scenePhysics2DCreatePlatformMotionX" type="text" inputmode="decimal" maxlength="32" aria-describedby="scenePhysics2DCreatePlatformBounds" /></label>
        <label id="scenePhysics2DCreatePlatformMotionYField"><span data-i18n="终点垂直偏移（场景单位）"></span><input id="scenePhysics2DCreatePlatformMotionY" type="text" inputmode="decimal" maxlength="32" aria-describedby="scenePhysics2DCreatePlatformBounds" /></label>
        <label><span data-i18n="平台速度（单位/秒）"></span><input id="scenePhysics2DCreatePlatformMotionSpeed" type="text" inputmode="decimal" maxlength="32" aria-describedby="scenePhysics2DCreatePlatformBounds" /></label>
        <p id="scenePhysics2DCreatePlatformBounds" class="scene-physics2d-create-wide scene-physics2d-create-note" data-i18n="从场景实例位置出发，偏移绝对值为 1–8192，负值向左或向上。平台速度为 1–2000，场景实例速度保持为 0。"></p>
      </div>
      <label id="scenePhysics2DCreateWidthField"><span data-i18n="矩形宽度"></span><input id="scenePhysics2DCreateWidth" type="text" inputmode="decimal" maxlength="32" /></label>
      <label id="scenePhysics2DCreateHeightField"><span data-i18n="矩形高度"></span><input id="scenePhysics2DCreateHeight" type="text" inputmode="decimal" maxlength="32" /></label>
      <label id="scenePhysics2DCreateRadiusField"><span data-i18n="圆形半径"></span><input id="scenePhysics2DCreateRadius" type="text" inputmode="decimal" maxlength="32" /></label>
      <label><span data-i18n="碰撞偏移 X"></span><input id="scenePhysics2DCreateOffsetX" type="text" inputmode="decimal" maxlength="32" /></label>
      <label><span data-i18n="碰撞偏移 Y"></span><input id="scenePhysics2DCreateOffsetY" type="text" inputmode="decimal" maxlength="32" /></label>
      <label><span data-i18n="碰撞层位掩码"></span><input id="scenePhysics2DCreateLayer" type="text" inputmode="numeric" maxlength="32" /></label>
      <label><span data-i18n="碰撞检测位掩码"></span><input id="scenePhysics2DCreateMask" type="text" inputmode="numeric" maxlength="32" /></label></div>
      <p class="scene-physics2d-create-note" data-i18n="矩形宽高 1–8192，圆形半径 0.5–4096，偏移 ±8192，层与检测掩码为 0–65535 的整数。目录来自已保存场景，不包含草稿。"></p>
      <p class="scene-physics2d-create-note" data-i18n="静态体和传感器要求场景实例的有效控制为 none、速度为 0；工程构建预检会验证运动条件。此处不会修改场景运动设置。"></p>
      <p id="scenePhysics2DCreateIdentity" class="scene-physics2d-create-note"></p></fieldset>
    <section id="scenePhysics2DCreateReview" hidden><h3 data-i18n="新二维物理文档审阅"></h3><p data-i18n="保存会新建二维物理正文和登记，并更新场景的 physics2d 关系；场景正文和素材字节保持。"></p>
      <h4 data-i18n="将登记的双向关系"></h4><ul id="scenePhysics2DCreateRelations"></ul><h4 data-i18n="将创建的完整原文"></h4><pre id="scenePhysics2DCreateSourceText" tabindex="0"></pre></section></div>
    <div class="scene-physics2d-create-feedback"><p id="scenePhysics2DCreateStatus" role="status" aria-live="polite"></p><p id="scenePhysics2DCreateDetails" class="scene-physics2d-create-note"></p></div>
    <footer class="scene-physics2d-create-footer"><button id="scenePhysics2DCreateCheck" type="button" class="doc-btn doc-btn-ghost" data-i18n="审阅二维物理"></button><button id="scenePhysics2DCreateSave" type="button" class="doc-btn" data-i18n="保存物理与关系"></button><button id="scenePhysics2DCreateOpen" type="button" class="doc-btn" data-i18n="打开二维物理原文" hidden></button><button id="scenePhysics2DCreateCancel" type="button" class="doc-btn doc-btn-ghost" data-i18n="取消创建"></button></footer>`;
  document.body.append(dialog);
  const el = suffix => dialog.querySelector('#scenePhysics2DCreate' + suffix), copy = value => JSON.parse(JSON.stringify(value));
  const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
  const digest = async value => 'sha256:' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map(v => v.toString(16).padStart(2, '0')).join('');
  const fail = key => { throw Object.assign(new Error(t(key)), { uiKey: key }); };
  let enabled = false, disposed = false, epoch = 0, owner = null, catalog = null, draft = null, baseline = '', preview = null;
  let activeBodyId = '', allocatedBodyIds = new Set();
  let phase = '', pendingWrite = null, needsRefresh = false, busyOwned = false, message = '', details = '', opener = null;
  const defaults = { Kind: 'character', Response: 'stop', Shape: 'box', Width: '32', Height: '32', Radius: '16', OffsetX: '0', OffsetY: '0', Layer: '1', Mask: '1',
    Motion: 'free', Gravity: '980', JumpSpeed: '360', MaxFallSpeed: '1200', OneWay: 'solid', OneWayMargin: '1',
    PlatformMotion: 'none', PlatformMotionX: '120', PlatformMotionY: '120', PlatformMotionSpeed: '60' };
  const bodyFields = ['Instance', ...Object.keys(defaults)], fields = ['Type', 'Path', ...bodyFields];
  const kindLabels = { character: '角色物理体', static: '静态物理体', sensor: '传感器物理体' };
  const responseAvailable = () => typeof supportsStudioCoreScenePhysics2DResponse === 'function' && supportsStudioCoreScenePhysics2DResponse();
  const capabilities = () => {
    const response = responseAvailable();
    return { response, motion: response && typeof supportsStudioCoreScenePhysics2DMotion === 'function' && supportsStudioCoreScenePhysics2DMotion(),
      oneWay: typeof supportsStudioCoreScenePhysics2DOneWay === 'function' && supportsStudioCoreScenePhysics2DOneWay(),
      horizontal: typeof supportsStudioCoreScenePhysics2DPlatformMotion === 'function' && supportsStudioCoreScenePhysics2DPlatformMotion(),
      vertical: typeof supportsStudioCoreScenePhysics2DPlatformVertical === 'function' && supportsStudioCoreScenePhysics2DPlatformVertical() };
  };
  const staticBox = body => body.Kind === 'static' && body.Shape === 'box';
  function unavailable() {
    const support = capabilities();
    for (const body of draft.bodies) {
      if (body.Kind === 'character') {
        if (body.Response === 'slide' && !support.response) return '当前核心不支持角色滑动；已有停止行为及其他物理参数仍可编辑。';
        if (body.Motion === 'platformer' && !support.motion) return '当前核心不支持此运动格式；旧格式的自由平面物理参数仍可编辑。';
      }
      if (staticBox(body)) {
        if (body.OneWay === 'one-way' && !support.oneWay) return '当前核心不支持单向平台格式；旧格式的物理参数仍可编辑。';
        if (body.PlatformMotion === 'horizontal' && !support.horizontal) return '当前核心不支持移动平台格式；旧格式的物理参数仍可编辑。';
        if (body.PlatformMotion === 'vertical' && !support.vertical) return '当前核心不支持垂直平台；水平平台及其他受支持的参数仍可编辑。';
      }
    }
    return '';
  }
  const activeBody = () => draft?.bodies.find(body => body.bodyId === activeBodyId);
  const circle = () => el('Shape').value === 'circle';
  const raw = () => Object.fromEntries(fields.map(name => [name, el(name).value]));
  const signature = () => {
    const value = raw(), bodyValues = Object.fromEntries(bodyFields.map(name => [name, value[name]]));
    return JSON.stringify({ Type: value.Type, Path: value.Path, bodies: (draft?.bodies || []).map(body => {
      const row = body.bodyId === activeBodyId ? { ...body, ...bodyValues } : body;
      const { Response, Motion, Gravity, JumpSpeed, MaxFallSpeed, OneWay, OneWayMargin, PlatformMotion, PlatformMotionX, PlatformMotionY, PlatformMotionSpeed, ...captured } = row;
      if (row.Kind === 'character') return { ...captured, Response, Motion, ...(Motion === 'platformer' ? { Gravity, JumpSpeed, MaxFallSpeed } : {}) };
      if (staticBox(row)) return { ...captured, OneWay, ...(OneWay === 'one-way' ? { OneWayMargin } : {}), PlatformMotion,
        ...(PlatformMotion === 'horizontal' ? { PlatformMotionX, PlatformMotionSpeed } : PlatformMotion === 'vertical' ? { PlatformMotionY, PlatformMotionSpeed } : {}) };
      return captured;
    }) });
  };
  const eligible = () => { const c = getContext(); return Boolean(!disposed && enabled && c.editable && !c.dirty && !c.creating && !c.busy && c.visible === true && uuid(c.sceneId) && typeof c.session === 'string'); };
  const owns = (generation = epoch, acceptToken = false) => { const c = getContext(); return Boolean(generation === epoch && dialog.open && owner && !owner.invalidated && eligible()
    && c.sceneId === owner.sceneId && c.session === owner.session && (acceptToken || c.sourceToken === owner.sourceToken)); };
  const canEdit = () => Boolean(!phase && !pendingWrite && !needsRefresh && catalog?.status === 'empty' && draft && owns());
  const approval = () => preview && preview.catalog === catalog && preview.signature === signature() && !unavailable();
  const dirty = () => Boolean(pendingWrite || preview || draft && catalog?.status !== 'ready' && signature() !== baseline);
  const hostBusy = value => { if (busyOwned !== value) { busyOwned = value; setBusy(value); } };
  function capture() {
    if (!draft) return;
    const value = raw(); draft.Type = value.Type; draft.Path = value.Path;
    const body = activeBody(); if (body) Object.assign(body, Object.fromEntries(bodyFields.map(name => [name, value[name]])));
  }
  function nextTarget() { return catalog?.targets.find(target => !draft?.bodies.some(body => body.Instance === target.instanceId)); }
  function allocateBody(instanceId) {
    const bodyId = crypto.randomUUID(), used = new Set([draft?.objectId, catalog.scene.objectId, ...catalog.targets.flatMap(target => [target.instanceId, target.objectId]), ...allocatedBodyIds]);
    if (!uuid(bodyId) || used.has(bodyId)) throw Error('Invalid stable physics body identity.');
    allocatedBodyIds.add(bodyId);
    return { bodyId, Instance: instanceId, ...defaults };
  }
  function renderBodies() {
    options(el('Bodies'), draft.bodies.map((body, index) => {
      const target = catalog.targets.find(target => target.instanceId === body.Instance);
      const labels = [t(kindLabels[body.Kind] || '物理体类型')];
      if (body.Kind === 'character' && body.Motion === 'platformer') labels.push(t('重力与跳跃'));
      if (staticBox(body)) {
        if (body.OneWay === 'one-way') labels.push(t('单向平台'));
        if (body.PlatformMotion === 'horizontal') labels.push(t('水平往返'));
        if (body.PlatformMotion === 'vertical') labels.push(t('垂直往返'));
      }
      return [body.bodyId, t('{0} · {1} · {2}', index + 1, target?.name || body.Instance, labels.join(' · '))];
    }), activeBodyId);
    el('BodiesLabel').textContent = t('初始物理体（{0}/128）', draft.bodies.length);
  }
  function invalidate() { preview = null; message = '二维物理尚未保存，请先审阅原文和双向关系。'; details = ''; }
  function options(select, values, value) {
    select.replaceChildren();
    if (!values.some(([id]) => id === value)) { const placeholder = document.createElement('option'); placeholder.value = value || ''; placeholder.textContent = value ? t('已不可用：{0}', value) : t('请选择'); select.append(placeholder); }
    for (const [id, label] of values) { const option = document.createElement('option'); option.value = id; option.textContent = label; select.append(option); }
    select.value = value;
  }
  function renderFields() {
    if (!draft || catalog?.status !== 'empty') return;
    options(el('Type'), catalog.documentTypes.map(item => [item.id, item.label]), draft.Type);
    if (el('Path').value !== draft.Path) el('Path').value = draft.Path;
    renderBodies(); const body = activeBody();
    options(el('Instance'), catalog.targets.filter(target => target.instanceId === body?.Instance || !draft.bodies.some(other => other.bodyId !== activeBodyId && other.Instance === target.instanceId))
      .map(target => [target.instanceId, t('{0} · 实例 {1}', target.name, target.instanceId)]), body?.Instance || '');
    options(el('Kind'), Object.entries(kindLabels).map(([id, label]) => [id, t(label)]), body?.Kind || '');
    options(el('Shape'), [['box', t('矩形')], ['circle', t('圆形')]], body?.Shape || '');
    for (const name of bodyFields) if (el(name).value !== (body?.[name] || '')) el(name).value = body?.[name] || '';
  }
  function update() {
    if (disposed) return;
    translatePage(dialog); dialog.dataset.dirty = String(dirty()); dialog.setAttribute('aria-busy', String(Boolean(phase)));
    const existing = catalog?.status === 'ready';
    el('Fields').hidden = catalog?.status !== 'empty' || !draft; el('Fields').disabled = !canEdit();
    const body = activeBody(), canEditBody = canEdit() && Boolean(body);
    fields.forEach(name => { el(name).disabled = !canEdit() || bodyFields.includes(name) && !body; });
    el('Bodies').disabled = !canEdit() || !draft?.bodies.length;
    el('Add').disabled = !canEdit() || draft.bodies.length >= 128 || !nextTarget();
    el('Remove').disabled = !canEditBody;
    const support = capabilities(), character = el('Kind').value === 'character', platformer = character && el('Motion').value === 'platformer';
    el('ResponseField').hidden = !character; el('ResponseHint').hidden = !character || platformer;
    el('ResponseUnavailable').hidden = !character || support.response;
    el('Slide').disabled = !support.response;
    el('Response').disabled = !canEditBody || !character || platformer || !support.response && el('Response').value !== 'slide';
    el('MotionField').hidden = !character; el('MotionFields').hidden = !platformer;
    el('MotionUnavailable').hidden = !character || support.motion;
    // Keep the fallback choice available if the host loses a feature mid-draft.
    el('Platformer').disabled = !support.motion;
    el('Motion').disabled = !canEditBody || !character || !support.motion && !platformer;
    for (const name of ['Gravity', 'JumpSpeed', 'MaxFallSpeed']) el(name).disabled = !canEditBody || !platformer || !support.motion;
    const platform = el('Kind').value === 'static' && el('Shape').value === 'box', oneWay = platform && el('OneWay').value === 'one-way';
    const horizontal = platform && el('PlatformMotion').value === 'horizontal', vertical = platform && el('PlatformMotion').value === 'vertical';
    el('OneWayField').hidden = !platform; el('OneWayMarginField').hidden = !oneWay; el('OneWayBounds').hidden = !oneWay;
    el('OneWayUnavailable').hidden = !platform || support.oneWay; el('OneWayOption').disabled = !support.oneWay;
    el('OneWay').disabled = !canEditBody || !platform || !support.oneWay && !oneWay;
    el('OneWayMargin').disabled = !canEditBody || !oneWay || !support.oneWay;
    el('PlatformMotionField').hidden = !platform;
    el('PlatformHorizontal').disabled = !support.horizontal; el('PlatformVertical').disabled = !support.vertical;
    el('PlatformMotionUnavailable').hidden = !platform || support.horizontal || support.vertical;
    el('PlatformVerticalUnavailable').hidden = !platform || support.vertical || !support.horizontal;
    el('PlatformMotion').disabled = !canEditBody || !platform || !support.horizontal && !support.vertical && !horizontal && !vertical;
    el('PlatformMotionFields').hidden = !horizontal && !vertical;
    el('PlatformMotionXField').hidden = !horizontal; el('PlatformMotionYField').hidden = !vertical;
    el('PlatformMotionX').disabled = !canEditBody || !horizontal || !support.horizontal;
    el('PlatformMotionY').disabled = !canEditBody || !vertical || !support.vertical;
    el('PlatformMotionSpeed').disabled = !canEditBody || !(horizontal && support.horizontal || vertical && support.vertical);
    el('WidthField').hidden = circle(); el('HeightField').hidden = circle(); el('RadiusField').hidden = !circle();
    el('Width').disabled = !canEditBody || circle(); el('Height').disabled = !canEditBody || circle(); el('Radius').disabled = !canEditBody || !circle();
    el('TargetIdentity').textContent = body ? t('场景实例：{0}', body.Instance) : '';
    el('Existing').hidden = !existing; el('Manifest').textContent = existing ? `${catalog.manifest.sourcePath} · ${catalog.manifest.objectId}` : '';
    el('Empty').hidden = catalog?.status !== 'empty' || catalog.targets.length > 0;
    el('Scene').textContent = catalog ? t('场景：{0} · {1}', catalog.scene.sourcePath, catalog.scene.objectId) : '';
    el('Identity').textContent = draft ? t('新文档身份：{0} · 物理体身份：{1}', draft.objectId, body?.bodyId || '—') : '';
    if (preview && !pendingWrite) {
      const issue = unavailable();
      if (issue) { preview = null; message = issue; }
    }
    const reviewed = approval();
    el('Check').hidden = existing; el('Save').hidden = existing; el('Check').disabled = !canEdit() || !catalog.targets.length || !draft.bodies.length; el('Save').disabled = !canEdit() || !reviewed;
    el('Open').hidden = !existing; el('Open').disabled = Boolean(phase || pendingWrite || needsRefresh) || !existing || !owns();
    el('Refresh').disabled = Boolean(phase) || !owns(); el('Close').disabled = phase === 'apply'; el('Cancel').disabled = phase === 'apply';
    el('Review').hidden = !reviewed; el('SourceText').textContent = reviewed ? preview.request.content : ''; el('Relations').replaceChildren();
    if (reviewed) {
      const request = preview.request;
      const values = [`${catalog.scene.objectId} → references [physics2d] → ${request.objectId}`, `${request.objectId} → references → ${catalog.scene.objectId}`];
      for (const value of values) { const item = document.createElement('li'); item.textContent = value; el('Relations').append(item); }
    }
    el('Status').textContent = t(message); el('Details').textContent = details;
  }
  function stale() { preview = null; needsRefresh = true; message = '来源或会话已变化，请重新打开二维物理设置。'; }
  async function readContext(generation) {
    const value = await inspect({ sceneObjectId: owner.sceneId });
    return owns(generation) ? captureScenePhysics2DCreationContext(value, owner.sceneId) : null;
  }
  async function notifySaved(generation, next) {
    try { await applied(pendingWrite.result, pendingWrite.result ? undefined : { reconciled: true, catalog: next }); }
    finally { if (owns(generation, true)) owner.sourceToken = getContext().sourceToken; }
    if (!owns(generation)) return false;
    pendingWrite.notified = true; return true;
  }
  async function reload(generation) {
    if (pendingWrite?.result && !pendingWrite.notified && !await notifySaved(generation)) return;
    let next = await readContext(generation); if (!next) return;
    const observed = value => pendingWrite && confirmScenePhysics2DCreation(value, pendingWrite.request, pendingWrite.sourceRevision);
    if (pendingWrite && observed(next) && !pendingWrite.notified) {
      if (!await notifySaved(generation, next)) return;
      next = await readContext(generation); if (!next) return;
    }
    catalog = next; preview = null; needsRefresh = false;
    if (pendingWrite && observed(next) && pendingWrite.notified) { pendingWrite = null; draft = null; message = '二维物理与关系已确认保存。可打开原文继续编辑。'; }
    else if (pendingWrite) message = '二维物理保存结果尚未确认，请重新读取工程核对，勿重复创建。';
    else if (next.status === 'ready') { draft = null; message = '此场景已有二维物理文档，可打开原文继续编辑。'; }
    else {
      if (!draft) {
        const objectId = crypto.randomUUID(), used = new Set([next.scene.objectId, ...next.targets.flatMap(target => [target.instanceId, target.objectId])]);
        if (!uuid(objectId) || used.has(objectId)) throw Error('Invalid stable physics document identity.');
        const type = next.documentTypes.find(item => item.id === 'physics2d') || next.documentTypes.find(item => item.id === 'physics') || next.documentTypes.find(item => item.id === 'document') || next.documentTypes[0];
        draft = { objectId, Type: type.id, Path: `${next.documentRoot}/physics/new-physics2d.json`, bodies: [] };
        const body = allocateBody(next.targets[0].instanceId); draft.bodies.push(body); activeBodyId = body.bodyId;
        renderFields(); baseline = signature();
      } else renderFields();
      message = '添加并设置初始物理体，统一审阅后保存二维物理文档。';
    }
  }
  async function read() {
    if (phase || !owns()) return; capture(); const generation = epoch; preview = null; phase = 'read'; hostBusy(true); message = '正在读取场景二维物理目录…'; details = ''; update();
    try { await reload(generation); }
    catch (error) { if (owns(generation)) { preview = null; needsRefresh = true; message = '无法读取二维物理目录。设置已保留，请检查关系并重试。'; details = error.message || ''; } }
    finally { if (generation === epoch && !disposed) { phase = ''; hostBusy(false); if (!owns()) stale(); update(); } }
  }
  function number(value) {
    if (typeof value !== 'string' || !value.trim() || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value.trim()) || !Number.isFinite(Number(value))) fail('请输入完整的数字。');
    return Number(value);
  }
  function request() {
    capture();
    if (!catalog.documentTypes.some(type => type.id === draft.Type) || !draft.bodies.length || draft.bodies.length > 128
      || draft.bodies.some(body => !catalog.targets.some(target => target.instanceId === body.Instance))
      || new Set(draft.bodies.map(body => body.Instance)).size !== draft.bodies.length) fail('请选择当前工程中的文档类型和不重复的场景实例，至少保留一个物理体。');
    if (!draft.Path.startsWith(catalog.documentRoot + '/') || !/\.json$/.test(draft.Path) || getCreatePathError(draft.Path)) fail('请使用正文目录内可迁移的 JSON 文件路径。');
    const issue = unavailable(); if (issue) fail(issue);
    const bodies = draft.bodies.map(body => {
      if (!['character', 'static', 'sensor'].includes(body.Kind) || !['box', 'circle'].includes(body.Shape)) fail('请选择有效的物理体类型和碰撞形状。');
      const character = body.Kind === 'character', platform = staticBox(body);
      if (character && (!['stop', 'slide'].includes(body.Response) || !['free', 'platformer'].includes(body.Motion)
        || body.Motion === 'platformer' && body.Response !== 'slide')
        || platform && (!['solid', 'one-way'].includes(body.OneWay) || !['none', 'horizontal', 'vertical'].includes(body.PlatformMotion))) fail('请检查碰撞与运动设置，确认数值在允许范围内。');
      return { bodyId: body.bodyId, instanceId: body.Instance, kind: body.Kind,
        ...(character && body.Response === 'slide' ? { collisionResponse: body.Response } : {}),
        ...(character && body.Motion === 'platformer' ? { characterMotion: { kind: 'platformer', gravity: number(body.Gravity),
          jumpSpeed: number(body.JumpSpeed), maxFallSpeed: number(body.MaxFallSpeed) } } : {}),
        ...(platform && body.OneWay === 'one-way' ? { oneWay: { margin: number(body.OneWayMargin) } } : {}),
        ...(platform && body.PlatformMotion === 'horizontal' ? { platformMotion: { kind: 'horizontal', offsetX: number(body.PlatformMotionX), speed: number(body.PlatformMotionSpeed) } } : {}),
        ...(platform && body.PlatformMotion === 'vertical' ? { platformMotion: { kind: 'vertical', offsetY: number(body.PlatformMotionY), speed: number(body.PlatformMotionSpeed) } } : {}),
        shape: body.Shape === 'circle' ? { kind: 'circle', radius: number(body.Radius) } : { kind: 'box', size: [number(body.Width), number(body.Height)] },
        offset: [number(body.OffsetX), number(body.OffsetY)], layer: number(body.Layer), mask: number(body.Mask) };
    });
    const planned = createScenePhysics2DCreationBodiesDraft({ sceneObjectId: catalog.scene.objectId, bodies });
    if (!planned.ok) fail('请检查碰撞与运动设置，确认数值在允许范围内。');
    return createScenePhysics2DCreationRequest(catalog, { objectId: draft.objectId, documentType: draft.Type, sourcePath: draft.Path, content: planned.content });
  }
  async function run(mode) {
    if (!canEdit() || mode === 'apply' && !approval()) { if (!phase && preview && !approval()) { invalidate(); update(); } return; }
    let requested; try { requested = mode === 'apply' ? { ...copy(preview.request), mode } : request(); }
    catch (error) { preview = null; message = error.uiKey || '物理设置无效，请检查形状尺寸、偏移、层和检测掩码。'; details = error.message || ''; update(); return; }
    const generation = epoch, inputSignature = signature(), snapshot = catalog; phase = mode; hostBusy(true); details = ''; message = mode === 'apply' ? '正在保存二维物理文档与关系…' : '正在审阅二维物理文档与关系…'; update();
    try {
      const sourceRevision = await digest(requested.content); if (!owns(generation) || signature() !== inputSignature || catalog !== snapshot) return;
      // Hashing yields to other work. Recheck the optional rule capability before
      // publishing either command; an already published write still reconciles.
      const issue = unavailable();
      if (issue) { preview = null; message = issue; return; }
      if (mode === 'apply' && !approval()) { invalidate(); return; }
      if (mode === 'apply') pendingWrite = { request: copy(requested), sourceRevision, result: null, notified: false };
      const result = await command(requested); if (!owns(generation) || signature() !== inputSignature || catalog !== snapshot) return;
      const valid = validateScenePhysics2DCreationResult(result, requested, snapshot, sourceRevision);
      if (mode === 'preview') { preview = { request: copy(requested), signature: inputSignature, catalog: snapshot }; message = '二维物理创建已审阅，请确认完整原文和双向关系后保存。'; }
      else { pendingWrite.result = valid; preview = null; await reload(generation); }
    } catch (error) {
      if (generation !== epoch || disposed) return;
      preview = null; const code = error.errorCode || error.payload?.errorCode || error.payload?.data?.errorCode;
      const rejected = ['world_write_busy', 'world_revision_conflict', 'world_read_conflict', 'world_type_unknown', 'world_physics2d_invalid', 'world_physics2d_target_missing', 'world_create_path_invalid', 'world_create_path_conflict'];
      if (pendingWrite && !pendingWrite.result && rejected.includes(code)) pendingWrite = null;
      needsRefresh = !pendingWrite;
      message = pendingWrite ? '二维物理保存结果尚未确认，请重新读取工程核对，勿重复创建。' : error.uiKey || '二维物理请求未完成。设置已保留，请重新读取并审阅。'; details = error.message || '';
    } finally { if (generation === epoch && !disposed) { phase = ''; hostBusy(false); if (!owns()) stale(); update(); } }
  }
  function close(restoreFocus = true) {
    if (phase === 'apply') return false;
    if (dirty() && !window.confirm(t('丢弃本次二维物理创建设置？已保存的物理与关系会保留。'))) return false;
    epoch++; phase = ''; hostBusy(false); owner = null; catalog = null; draft = null; activeBodyId = ''; allocatedBodyIds.clear(); pendingWrite = null; preview = null; dialog.dataset.dirty = 'false'; dialog.close(); if (restoreFocus) opener?.focus(); return true;
  }
  async function navigate() {
    if (phase || pendingWrite || needsRefresh || catalog?.status !== 'ready' || !owns()) return;
    const generation = epoch, previous = catalog; phase = 'open'; hostBusy(true); message = '正在核对二维物理原文…'; details = ''; update();
    try {
      const next = await readContext(generation); if (!next) return; catalog = next;
      if (next.status !== 'ready' || next.worldId !== previous.worldId || next.manifest.objectId !== previous.manifest.objectId || next.manifest.sourceRevision !== previous.manifest.sourceRevision) {
        message = '二维物理文档或关系已变化，请确认目录后重新打开原文。'; return;
      }
      hostBusy(false);
      const isCurrent = () => { const c = getContext(); return Boolean(generation === epoch && dialog.open && !disposed && enabled && owner && !owner.invalidated
        && c.sceneId === owner.sceneId && c.session === owner.session && c.editable && !c.dirty && !c.creating); };
      if (!owns(generation)) return;
      const result = await openSource(next.manifest.sourcePath, { sourceRevision: next.manifest.sourceRevision, isCurrent });
      if (generation !== epoch || disposed) return;
      if (result !== false && isCurrent()) { phase = ''; close(false); result?.focus?.(); }
      else message = '二维物理原文未打开，请重新读取工程后重试。';
    } catch (error) { if (generation === epoch && !disposed) { message = '二维物理原文未打开，请重新读取工程后重试。'; details = error.message || ''; } }
    finally { if (generation === epoch && !disposed) { phase = ''; hostBusy(false); if (dialog.open && !owns()) stale(); update(); } }
  }
  fields.forEach(name => { for (const event of ['input', 'change']) el(name).addEventListener(event, () => {
    if (!canEdit()) return;
    if ((name === 'Kind' || name === 'Motion') && el('Kind').value === 'character' && el('Motion').value === 'platformer' && capabilities().motion) el('Response').value = 'slide';
    capture();
    invalidate();
    if (['Instance', 'Kind', 'Shape', 'Motion', 'OneWay', 'PlatformMotion'].includes(name)) renderBodies();
    update();
  }); });
  el('Bodies').addEventListener('change', () => {
    if (!canEdit()) return;
    capture(); const selected = el('Bodies').value;
    if (!draft.bodies.some(body => body.bodyId === selected)) { renderBodies(); return; }
    activeBodyId = selected; renderFields(); update();
  });
  el('Add').addEventListener('click', () => {
    if (!canEdit()) return;
    capture(); const target = nextTarget(); if (!target || draft.bodies.length >= 128) return;
    try {
      const body = allocateBody(target.instanceId); draft.bodies.push(body); activeBodyId = body.bodyId;
      invalidate(); renderFields(); update();
    } catch (error) { preview = null; message = '无法分配物理体身份；设置已保留，请关闭后重试。'; details = error.message || ''; update(); }
  });
  el('Remove').addEventListener('click', () => {
    if (!canEdit() || !activeBody()) return;
    capture(); const index = draft.bodies.findIndex(body => body.bodyId === activeBodyId); draft.bodies.splice(index, 1);
    activeBodyId = draft.bodies[Math.min(index, draft.bodies.length - 1)]?.bodyId || '';
    invalidate(); renderFields(); update();
  });
  el('Check').addEventListener('click', () => void run('preview')); el('Save').addEventListener('click', () => void run('apply')); el('Refresh').addEventListener('click', () => void read()); el('Open').addEventListener('click', () => void navigate());
  el('Close').addEventListener('click', () => close()); el('Cancel').addEventListener('click', () => close());
  dialog.addEventListener('cancel', event => { event.preventDefault(); if (!event.isComposing && !event.repeat) close(); });
  dialog.addEventListener('keydown', event => { event.stopPropagation(); if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') event.preventDefault(); });
  const unsubscribe = onLanguageChange(() => { if (dialog.open && !disposed) { capture(); renderFields(); update(); } });
  return Object.freeze({
    open(sceneId) {
      if (dialog.open || !eligible() || getContext().sceneId !== sceneId) return false;
      epoch++; const context = getContext(); owner = { session: context.session, sceneId, sourceToken: context.sourceToken }; opener = document.activeElement;
      catalog = null; draft = null; activeBodyId = ''; allocatedBodyIds = new Set(); baseline = ''; preview = null; pendingWrite = null; needsRefresh = false; message = ''; details = ''; phase = '';
      dialog.showModal(); update(); void read(); return true;
    },
    setAvailable(value, commands = []) { enabled = value === true && Array.isArray(commands) && commands.includes('physics2d.create'); if (dialog.open) { if (!enabled && owner) owner.invalidated = true; update(); } },
    dispose() { if (disposed) return; disposed = true; epoch++; hostBusy(false); phase = ''; owner = null; if (typeof unsubscribe === 'function') unsubscribe(); dialog.close(); dialog.remove(); },
  });
}
