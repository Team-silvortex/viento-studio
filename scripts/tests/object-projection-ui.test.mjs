import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, webcrypto } from 'node:crypto';
import fs from 'node:fs/promises';
import { createWorldProjection } from '../../engine/world-projection.mjs';
import { getProjectionTemplates, lockProjectionTemplate, deriveProjectionTemplate, projectionRegistration } from '../../engine/object-projection.mjs';
import { queryWorldProjection, WORLD_API_PATH } from '../../engine/world-query.mjs';
import { canSetObjectProperty, canRelateObject, MAX_CHANGESET_COMMANDS } from '../../engine/world-command-contract.mjs';
import { preparePropertySet, propertySetPreview } from '../../engine/world-commands.mjs';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { deferred } from './editor-harness.mjs';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const ids = ['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'];
const assetId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const digest = value => createHash('sha256').update(value).digest('hex');
async function fixture(version = 3) {
  const root = version === 3 ? 'documents' : 'design-data', templates = getProjectionTemplates();
  const documents = [{ sourcePath: `${root}/notes/core.md`, record: { id: ids[0], documentType: 'notes' }, content: '# Traveller\nBackground: Original life story\n', sourceRevision: `sha256:${'a'.repeat(64)}` }];
  for (const [index, snapshot] of [templates[0], templates[1], templates[3]].entries()) {
    const configuration = Object.fromEntries(snapshot.fields.map(field => [field.id, field.default]));
    if (index < 2) { configuration.speed = index ? 0 : 250; configuration.image = assetId; }
    const content = { format: 'viento-object-projection', schemaVersion: 1, title: ['Playable', 'Shopkeeper', 'Literary'][index], sourceObjectId: ids[0], template: await lockProjectionTemplate(snapshot, { digest }), configuration };
    const record = projectionRegistration({ id: ids[index + 1], documentType: 'notes' }, content);
    documents.push({ record, sourcePath: `${root}/projections/${index}.json`, content: JSON.stringify(content), sourceRevision: `sha256:${digest(JSON.stringify(content))}` });
  }
  return createWorldProjection({ workspace: { id: 'projection-ui', version, name: 'Projection UI' },
    definition: { documentTypes: [{ id: 'notes', label: 'Notes', directory: 'notes', parserProfile: 'structured' }] }, documents,
    assets: [{ availability: 'present-unverified', record: { id: assetId, kind: 'image', name: 'Portrait', location: { store: 'main', path: 'portrait.png' }, content: { sha256: 'c'.repeat(64), size: 50 } } }],
  }, { digest });
}
async function harness(options = {}) {
  let world = options.world || await fixture(options.version), readError = null, locale = 'zh-CN';
  const calls = [], current = { editable: true, dirty: false, creating: false, busy: false }, languages = [];
  const h = await dialogHarness(options.worldBrowser ? 'app-world-browser' : options.scene ? 'app-scene-create' : 'app-object-projection', {
    crypto: webcrypto, WORLD_API_PATH, queryWorldProjection, canSetObjectProperty, canRelateObject, MAX_CHANGESET_COMMANDS,
    t: (key, ...args) => (locale === 'en' ? en[key] || key : locale === 'ja' ? ja[key] || key : key).replace(/\{(\d+)\}/g, (_, i) => String(args[i])),
    onLanguageChange(callback) {
      languages.push(callback);
      return () => { const index = languages.indexOf(callback); if (index >= 0) languages.splice(index, 1); };
    },
    fetchJsonApiRequest: async (url, init) => {
      if (options.readUses && url.startsWith(WORLD_API_PATH + '?')) return options.readUses(url, init);
      if (readError) { const error = readError; readError = null; throw error; }
      return { payload: world };
    },
    requestWorldCommand: request => { const waiting = deferred(); calls.push({ request, ...waiting }); return waiting.promise; },
  });
  const settings = { getContext: () => current, setBusy: value => { current.busy = value; }, applied: options.applied, openSource: options.openSource,
    projectionEdit: options.projectionEdit };
  const controller = options.worldBrowser ? h.runtime.setupWorldBrowser(settings) : options.scene ? h.runtime.setupSceneCreate(settings) : h.runtime.setupObjectProjection(settings);
  if (options.worldBrowser) { controller.setAvailable(true, options.commands || ['property.set', 'projection.create', 'projection.update']); h.element('worldBrowserBtn').click(); }
  else { controller.setAvailable(true, options.commands || (options.scene ? ['scene.create'] : ['projection.create', 'projection.update'])); controller.open(options.edit ? options.objectId || ids[1] : options.sourceId || ids[0], { mode: options.edit ? 'edit' : 'create' }); }
  await flushDialogs();
  const set = (id, value, event = 'input') => { const element = h.element(id); if (element.type === 'checkbox') element.checked = value; else element.value = value; element.dispatch(event); };
  const preview = async () => {
    const count = calls.length; h.element(options.scene ? 'sceneCreateCheck' : 'objectProjectionCheck').click();
    for (let n = 0; n < 100 && calls.length === count; n++) await new Promise(resolve => setTimeout(resolve, 1));
    assert.equal(calls.length, count + 1, 'preview request submitted');
    const call = calls.at(-1);
    call.resolve(call.request.command === 'projection.update' ? updatePreview(world, call.request) : { status: 'preview' });
    await flushDialogs();
  };
  return { ...h, controller, current, calls, set, preview, world, setWorld: value => { world = value; }, failRead: error => { readError = error; }, setLanguage: value => { locale = value; languages.forEach(callback => callback()); } };
}

const chooseTemplate = (h, name) => h.set('objectProjectionTemplate', 'builtin:org.viento.projection.' + name, 'change');

test('creation starts without a template and never submits before an explicit choice', async () => {
  const h = await harness();
  for (const locale of ['zh-CN', 'en', 'ja']) {
    h.setLanguage(locale);
    const picker = h.element('objectProjectionTemplate');
    assert.equal(picker.value, '');
    assert.equal(picker.children[0].textContent, ({ en, ja })[locale]?.['请选择投影子模板'] || '请选择投影子模板');
    assert.equal(h.element('objectProjectionConfigurationTitle').hidden, true);
    assert.equal(h.element('objectProjectionConfiguration').children.length, 0);
    assert.equal(h.element('objectProjectionDialog').dataset.dirty, 'false');
    assert.equal(h.element('objectProjectionCheck').disabled, true);
    assert.equal(h.element('objectProjectionSave').disabled, true);
    h.element('objectProjectionCheck').dispatch('click');
    h.element('objectProjectionForm').requestSubmit();
    await flushDialogs();
    assert.equal(h.calls.length, 0);
  }
  h.set('objectProjectionName', 'The narrator');
  h.set('objectProjectionPath', 'documents/custom/narrator.json');
  h.element('objectProjectionRefresh').click(); await flushDialogs();
  assert.equal(h.element('objectProjectionTemplate').value, '');
  h.element('objectProjectionTemplate').focus();
  chooseTemplate(h, 'literature');
  assert.equal(h.document.activeElement, h.element('objectProjectionTemplate'));
  assert.equal(h.element('objectProjectionConfigurationTitle').hidden, false);
  h.set('objectProjectionField-voice', 'First person');
  h.setLanguage('en'); await h.preview();
  const request = h.calls[0].request, content = JSON.parse(request.content);
  assert.equal(request.sourcePath, 'documents/custom/narrator.json');
  assert.equal(content.title, 'The narrator');
  assert.equal(content.template.snapshot.family, 'literature');
  assert.deepEqual(content.configuration, { role: '', arc: '', voice: 'First person' });
  h.set('objectProjectionTemplate', '', 'change');
  h.element('objectProjectionForm').requestSubmit();
  assert.equal(h.calls.length, 1);
  assert.equal(h.element('objectProjectionCheck').disabled, true);
  assert.equal(h.element('objectProjectionSave').disabled, true);
  assert.equal(h.element('objectProjectionConfiguration').children.length, 0);
  chooseTemplate(h, 'drama');
  await h.preview();
  assert.equal(JSON.parse(h.calls[1].request.content).template.snapshot.family, 'drama');
  h.element('objectProjectionCancel').click(); await flushDialogs();
  assert.ok(h.controller.open(ids[0])); await flushDialogs();
  assert.equal(h.element('objectProjectionTemplate').value, '');
  assert.equal(h.element('objectProjectionDialog').dataset.dirty, 'false');
});

test('a project with several custom types cannot silently save a projection under the first type', async () => {
  const world = await fixture();
  world.types.unshift({ definition: { id: 'document' }, label: 'Notes' });
  const h = await harness({ world });
  chooseTemplate(h, 'drama');
  assert.equal(h.element('objectProjectionType').value, '');
  assert.deepEqual(h.element('objectProjectionType').children.slice(1).map(option => option.textContent), ['Notes · document', 'Notes · notes']);
  assert.equal(h.element('objectProjectionCheck').disabled, true);
  h.set('objectProjectionType', 'notes', 'change');
  h.setLanguage('ja');
  await h.preview();
  assert.equal(h.calls[0].request.documentType, 'notes');
});

test('projection creator supports custom document types, v2 paths, typed configuration and stable preview/apply identities', async () => {
  const h = await harness({ version: 2 }); chooseTemplate(h, 'rpg-player');
  assert.equal(h.element('objectProjectionPath').value, 'design-data/projections/new-projection.json');
  assert.equal(h.element('objectProjectionType').value, 'notes');
  assert.deepEqual(h.element('objectProjectionField-controls').children.map(option => option.textContent), ['方向键', '无内置控制']);
  h.set('objectProjectionTemplate', 'builtin:org.viento.projection.rpg-npc', 'change');
  h.set('objectProjectionField-interactable', false, 'change'); h.set('objectProjectionField-health', '0');
  h.set('objectProjectionField-image', assetId, 'change'); await h.preview();
  const request = h.calls[0].request, content = JSON.parse(request.content);
  assert.equal(request.command, 'projection.create'); assert.equal(content.sourceObjectId, ids[0]);
  assert.equal(content.configuration.interactable, false); assert.equal(content.configuration.health, 0); assert.equal(content.configuration.image, assetId);
  assert.equal(content.template.digest, `sha256:${digest((await import('../../engine/world-projection.mjs')).canonicalJson(content.template.snapshot))}`);
  h.element('objectProjectionForm').requestSubmit(); assert.equal(h.calls[1].request.objectId, request.objectId); assert.equal(h.calls[1].request.content, request.content);
  h.calls[1].resolve({ status: 'applied' }); await flushDialogs();
  assert.equal(h.element('objectProjectionSave').disabled, true); assert.equal(h.element('objectProjectionDialog').dataset.dirty, 'false');
});

test('controls without built-in input retain their raw value through all interface languages and preview', async () => {
  const h = await harness(); chooseTemplate(h, 'rpg-player');
  h.set('objectProjectionField-controls', 'none', 'change');
  for (const [locale, label] of [['zh-CN', '无内置控制'], ['en', 'No built-in controls'], ['ja', '組み込み操作なし']]) {
    h.setLanguage(locale);
    const select = h.element('objectProjectionField-controls');
    assert.equal(select.value, 'none');
    assert.equal(select.children.find(option => option.value === 'none').textContent, label);
  }
  await h.preview();
  assert.equal(JSON.parse(h.calls.at(-1).request.content).configuration.controls, 'none');
});

test('switching subtemplates invalidates preview and existing projections become independent defaults with the chosen core source', async () => {
  const h = await harness(); chooseTemplate(h, 'rpg-player'); await h.preview();
  h.set('objectProjectionTemplate', `object:${ids[1]}`, 'change'); assert.equal(h.element('objectProjectionSave').disabled, true);
  assert.equal(h.element('objectProjectionField-speed').value, '250'); assert.equal(h.element('objectProjectionField-image').value, '');
  h.set('objectProjectionField-speed', '500'); await h.preview();
  const content = JSON.parse(h.calls.at(-1).request.content);
  assert.equal(content.sourceObjectId, ids[0]); assert.equal(content.template.snapshot.fields.find(field => field.id === 'speed').default, 250);
  assert.equal(content.configuration.speed, 500); assert.equal(h.world.objects.find(object => object.id === ids[1]).provenance.authoredProjection.configuration.speed, 250);
  assert.ok(content.template.snapshot.lineage.some(item => item.id === 'org.viento.projection.rpg-player'));
});

test('projection template, type, fields and safe-path checks invalidate preview and preserve blank numeric drafts', async () => {
  const h = await harness(); chooseTemplate(h, 'rpg-player'); await h.preview(); h.set('objectProjectionField-speed', '');
  h.element('objectProjectionCheck').click(); assert.equal(h.calls.length, 1); assert.equal(h.element('objectProjectionSave').disabled, true);
  h.element('objectProjectionDiagnostics').querySelector('button').click(); assert.equal(h.document.activeElement, h.element('objectProjectionField-speed'));
  h.set('objectProjectionField-speed', '0'); h.set('objectProjectionPath', 'documents/../escape.json'); h.element('objectProjectionCheck').click(); assert.equal(h.calls.length, 1);
  h.set('objectProjectionPath', 'documents/projections/safe.json'); await h.preview(); h.set('objectProjectionType', 'notes', 'change'); assert.equal(h.element('objectProjectionSave').disabled, true);
});

test('failed reads and revision conflicts retain projection values and never reuse stale previews', async () => {
  const h = await harness(); chooseTemplate(h, 'rpg-player'); h.set('objectProjectionName', 'Custom projection'); await h.preview();
  const id = h.calls[0].request.objectId; h.failRead(new Error('offline')); h.element('objectProjectionRefresh').click(); await flushDialogs();
  assert.equal(h.element('objectProjectionSave').disabled, true); assert.equal(h.element('objectProjectionContent').textContent, ''); assert.equal(h.element('objectProjectionName').value, 'Custom projection');
  h.element('objectProjectionRefresh').click(); await flushDialogs(); await h.preview(); h.element('objectProjectionForm').requestSubmit();
  h.calls.at(-1).reject(Object.assign(new Error('conflict'), { payload: { errorCode: 'world_revision_conflict' } })); await flushDialogs();
  assert.equal(h.element('objectProjectionSave').disabled, true); h.element('objectProjectionRefresh').click(); await flushDialogs(); await h.preview();
  assert.equal(h.calls.at(-1).request.objectId, id); assert.equal(h.element('objectProjectionName').value, 'Custom projection');
});

test('uncertain saves require reconciliation and successful writes stay successful when refreshing the index fails', async () => {
  const h = await harness({ applied: async () => { throw new Error('index failed'); } }); chooseTemplate(h, 'rpg-player'); await h.preview();
  h.element('objectProjectionForm').requestSubmit(); h.calls.at(-1).reject(new Error('response lost')); await flushDialogs();
  assert.equal(h.element('objectProjectionFields').disabled, true); assert.equal(h.element('objectProjectionCheck').disabled, true);
  h.element('objectProjectionRefresh').click(); await flushDialogs(); await h.preview(); h.element('objectProjectionForm').requestSubmit();
  h.calls.at(-1).resolve({ status: 'applied' }); await flushDialogs(); assert.match(h.element('objectProjectionMessage').textContent, /已创建.*勿重复创建/);
  h.element('objectProjectionForm').requestSubmit(); assert.equal(h.calls.length, 4); assert.equal(h.element('objectProjectionDialog').dataset.dirty, 'false');
});

test('projection dialog guards draft dismissal and preserves translated fields, focus and selection', async () => {
  const h = await harness(); h.set('objectProjectionName', '名前 / Name'); const input = h.element('objectProjectionName'); input.focus(); input.selectionStart = 2; input.selectionEnd = 4;
  h.setLanguage('ja'); assert.equal(h.element('objectProjectionName').value, '名前 / Name'); assert.equal(h.document.activeElement, h.element('objectProjectionName')); assert.equal(h.document.activeElement.selectionStart, 2);
  h.runtime.window.confirm = () => false; h.element('objectProjectionDialog').dispatch('cancel'); assert.equal(h.element('objectProjectionDialog').open, true);
  h.runtime.window.confirm = () => true; h.element('objectProjectionCancel').click(); assert.equal(h.element('objectProjectionDialog').open, false); assert.equal(h.element('objectProjectionDialog').dataset.dirty, 'false');
});

test('creation is capability and draft gated, and existing or broken projections cannot become source cores', async () => {
  const h = await harness({ sourceId: ids[1] }); chooseTemplate(h, 'rpg-player'); assert.equal(h.element('objectProjectionCheck').disabled, true); assert.equal(h.calls.length, 0);
  h.element('objectProjectionClose').click(); h.current.dirty = true; assert.equal(h.controller.open(ids[0]), false);
  h.current.dirty = false; h.controller.setAvailable(false); assert.equal(h.controller.open(ids[0]), false);
  const world = await fixture(); world.objects[0].provenance.authoredProjection = null;
  const broken = await harness({ world }); chooseTemplate(broken, 'rpg-player'); assert.equal(broken.element('objectProjectionCheck').disabled, true);
});

test('World exposes multiple projections of the same core, returns to it and guards opening projection source', async () => {
  let allowOpen = false; const opened = []; const h = await harness({ worldBrowser: true, openSource: path => { opened.push(path); return allowOpen; } });
  assert.equal(h.element('worldProjectionList').querySelectorAll('button').length, 3);
  assert.equal(h.element('worldProjectionCreate').disabled, false);
  h.element('worldProjectionList').querySelectorAll('button')[0].click(); assert.equal(h.element('worldProjectionCreate'), null);
  h.element('worldProjectionEditSource').click(); assert.equal(h.element('worldBrowserDialog').open, true);
  h.element('worldProjectionSource').click(); assert.equal(h.element('worldProjectionList').querySelectorAll('button').length, 3);
  h.element('worldProjectionCreate').click(); await flushDialogs(); assert.equal(h.element('objectProjectionDialog').open, true);
  h.element('objectProjectionClose').click(); await flushDialogs(); h.element('worldProjectionList').querySelectorAll('button')[0].click();
  allowOpen = true; h.element('worldProjectionEditSource').click(); assert.equal(h.element('worldBrowserDialog').open, false); assert.equal(opened.length, 2);
});

test('scene picks compatible projections and submits inherited defaults separately from complete explicit overrides', async () => {
  const h = await harness({ scene: true }); const picker = h.element('sceneActor0Object');
  assert.equal(picker.children.some(option => option.value === ids[3]), false); assert.equal(picker.children.some(option => option.value === ids[1]), true);
  const instanceId = h.element('sceneActor0Instance').value;
  assert.match(instanceId, /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
  h.set('sceneActor0Object', ids[1], 'change'); assert.equal(h.element('sceneActor0UseProjection').checked, true);
  assert.equal(h.element('sceneActor0Speed').value, '250'); assert.equal(h.element('sceneActor0Speed').disabled, true); assert.equal(h.element('sceneActor0position0').disabled, false);
  h.set('sceneActor0position0', '32'); await h.preview();
  const inherited = JSON.parse(h.calls.at(-1).request.content).actors[0]; assert.deepEqual(inherited, { instanceId, objectId: ids[1], position: [32, 220], useProjectionDefaults: true });
  assert.equal(JSON.parse(h.calls.at(-1).request.content).schemaVersion, 2);
  h.set('sceneActor0UseProjection', false, 'change'); assert.equal(h.element('sceneCreateSave').disabled, true); assert.equal(h.element('sceneActor0Speed').disabled, false);
  h.set('sceneActor0Speed', '0'); await h.preview(); const explicit = JSON.parse(h.calls.at(-1).request.content).actors[0];
  assert.equal(explicit.instanceId, instanceId); assert.equal(explicit.objectId, ids[1]);
  assert.equal(explicit.useProjectionDefaults, undefined); assert.equal(explicit.speed, 0); assert.deepEqual(explicit.size, [80, 80]); assert.equal(explicit.imageResourceId, assetId);
  h.set('sceneActor0UseProjection', true, 'change'); assert.equal(h.element('sceneActor0Speed').value, '250');
});

test('all projection dialog and built-in template messages are translated into English and Japanese', async () => {
  const source = (await Promise.all(['app-object-projection', 'projection-review', 'projection-return'].map(name =>
    fs.readFile(new URL('../../web/modules/' + name + '.js', import.meta.url), 'utf8')))).join('\n');
  const keys = [...source.matchAll(/(?:'([^'\n]*[\p{Script=Han}][^'\n]*)'|data-i18n="([^"\n]+)")/gu)].map(match => match[1] || match[2]);
  for (const template of getProjectionTemplates()) keys.push(template.label, ...template.fields.map(field => field.label));
  for (const key of keys) { assert.equal(typeof en[key], 'string', `English: ${key}`); assert.equal(typeof ja[key], 'string', `Japanese: ${key}`); }
});

test('World edits scalar projection configuration without exposing locked identity, snapshot or image targets', async () => {
  const h = await harness({ worldBrowser: true }); h.element('worldProjectionList').querySelectorAll('button')[0].click();
  const inspector = h.element('worldInspector');
  assert.equal(inspector.querySelector('[aria-label="修改属性：sourceObjectId"]'), null);
  assert.equal(inspector.querySelector('[aria-label="修改属性：template"]'), null);
  assert.equal(inspector.querySelector('[aria-label="修改属性：图片"]'), null);
  const edit = inspector.querySelector('[aria-label="修改属性：生命值"]'); assert.ok(edit); edit.click();
  h.set('worldPropertyValue', '-1'); h.element('worldPropertyPreview').click();
  assert.equal(h.calls.at(-1).request.command, 'property.set');
  h.calls.at(-1).reject(Object.assign(new Error('Invalid health'), { payload: { errorCode: 'world_projection_invalid', diagnostics: [{ propertyPath: '/configuration/health' }] } })); await flushDialogs();
  assert.match(h.element('worldPropertyMessage').textContent, /投影配置无效/); assert.equal(h.element('worldPropertyValue').value, '-1');
  assert.equal(h.element('worldPropertyApply').disabled, true);
});

test('World projection creation refreshes to the saved object and releases busy controls immediately', async () => {
  const h = await harness({ worldBrowser: true }); h.element('worldProjectionCreate').click(); await flushDialogs(); chooseTemplate(h, 'rpg-player'); await h.preview();
  const request = h.calls.at(-1).request, content = JSON.parse(request.content), next = structuredClone(h.world);
  next.objects.push({ ...next.objects[1], id: request.objectId, name: content.title, documentRefs: [{ sourcePath: request.sourcePath }],
    provenance: { ...next.objects[1].provenance, authoredProjection: { sourceObjectId: ids[0], template: content.template, configuration: content.configuration } } });
  h.setWorld(next); h.element('objectProjectionForm').requestSubmit(); h.calls.at(-1).resolve({ status: 'applied', object: { id: request.objectId }, changes: [{ sourcePath: request.sourcePath }] }); await flushDialogs();
  h.element('objectProjectionClose').click(); await flushDialogs(); assert.equal(h.current.busy, false);
  assert.equal(h.element('worldProjectionSource').disabled, false); h.element('worldProjectionSource').click(); assert.equal(h.element('worldProjectionList').querySelectorAll('button').length, 4);
  h.element('worldProjectionCreate').click(); await flushDialogs(); assert.equal(h.element('objectProjectionPath').value, 'documents/projections/new-projection-2.json');
});

test('generic projection image fields accept GIF and large images while Scene2D mappings retain runtime limits', async () => {
  const world = await fixture(), gifId = 'ffffffff-ffff-4fff-8fff-ffffffffffff', largeId = '11111111-1111-4111-8111-111111111111';
  world.resources.push({ id: gifId, availability: 'present-unverified', descriptor: { kind: 'image', name: 'Animated portrait', location: { path: 'portrait.gif' }, content: { sha256: 'b'.repeat(64), size: 100 } } },
    { id: largeId, availability: 'present-unverified', descriptor: { kind: 'image', name: 'Large illustration', location: { path: 'large.png' }, content: { sha256: 'b'.repeat(64), size: 40 * 1024 * 1024 } } });
  const h = await harness({ world }); chooseTemplate(h, 'rpg-player');
  assert.equal(h.element('objectProjectionField-image').children.some(option => [gifId, largeId].includes(option.value)), false);
  h.set('objectProjectionTemplate', 'builtin:org.viento.projection.visual-novel', 'change');
  assert.equal(h.element('objectProjectionField-image').children.some(option => option.value === gifId), true);
  assert.equal(h.element('objectProjectionField-image').children.some(option => option.value === largeId), true);
  h.set('objectProjectionField-image', gifId, 'change'); await h.preview(); assert.equal(JSON.parse(h.calls.at(-1).request.content).configuration.image, gifId);
  h.set('objectProjectionTemplate', 'builtin:org.viento.projection.rpg-player', 'change'); h.set('objectProjectionField-image', gifId, 'change');
  h.element('objectProjectionCheck').click(); assert.equal(h.calls.length, 1); assert.match(h.element('objectProjectionDiagnostics').textContent, /configuration\/image/);
});

test('projection summaries localize title, control enums and booleans while edits keep raw contract values', async () => {
  const h = await harness({ worldBrowser: true }); h.element('worldProjectionList').querySelectorAll('button')[1].click();
  const rows = () => h.element('worldInspector').querySelector('table').querySelectorAll('tr');
  assert.ok(rows().some(row => row.children[0].textContent === '标题'));
  assert.equal(rows().find(row => row.children[0].textContent === '移动控制').children[1].textContent, '无内置控制');
  assert.equal(rows().find(row => row.children[0].textContent === '可交互').children[1].textContent, '是');
  h.element('worldInspector').querySelector('[aria-label="修改属性：移动控制"]').click(); assert.equal(h.element('worldPropertyValue').value, 'none');
  h.element('worldPropertyCancel').click(); h.setLanguage('en');
  assert.equal(rows().find(row => row.children[0].textContent === en['移动控制']).children[1].textContent, 'No built-in controls');
  assert.equal(rows().find(row => row.children[0].textContent === en['可交互']).children[1].textContent, 'Yes');
  h.element('worldInspector').querySelector(`[aria-label="${en['修改属性：{0}'].replace('{0}', en['可交互'])}"]`).click(); assert.equal(h.element('worldPropertyValue').value, 'true');
});

test('projection summaries leave unrelated enum values untouched', async () => {
  const world = await fixture(), npc = world.objects.find(object => object.id === ids[2]);
  npc.provenance.authoredProjection.template.snapshot.fields.push({ id: 'displayMode', label: 'Display mode', type: 'enum', options: ['none', 'arrows'] });
  npc.properties['field-custom'] = { label: 'Display mode', group: 'configuration', kind: 'string', value: 'none' };
  npc.propertyBindings.push({ ...structuredClone(npc.propertyBindings[0]), propertyPath: '/properties/field-custom' });
  const h = await harness({ worldBrowser: true, world });
  h.element('worldProjectionList').querySelectorAll('button')[1].click();
  for (const locale of ['zh-CN', 'en', 'ja']) {
    h.setLanguage(locale);
    const rows = h.element('worldInspector').querySelector('table').querySelectorAll('tr');
    assert.equal(rows.find(row => row.children[0].textContent === 'Display mode').children[1].textContent, 'none');
    const controlLabel = locale === 'zh-CN' ? '移动控制' : locale === 'en' ? en['移动控制'] : ja['移动控制'];
    const controlValue = locale === 'zh-CN' ? '无内置控制' : locale === 'en' ? 'No built-in controls' : '組み込み操作なし';
    assert.equal(rows.find(row => row.children[0].textContent === controlLabel).children[1].textContent, controlValue);
  }
});

function updatePreview(world, request) {
  const object = world.objects.find(item => item.id === request.objectId);
  const before = object.provenance.authoredProjection.configuration, after = JSON.parse(request.content);
  const changedPaths = Object.keys(before).filter(id => before[id] !== after.configuration[id]).map(id => '/configuration/' + id);
  if (object.name !== after.title) changedPaths.unshift('/title');
  return { status: 'preview', worldId: world.world.id, baseRevision: world.world.revision,
    changes: [{ kind: request.command, objectId: object.id, sourcePath: object.documentRefs[0].sourcePath,
      beforeSourceRevision: object.documentRefs[0].sourceRevision, changedPaths, afterText: request.content }] };
}

function editedWorld(world, request) {
  const next = structuredClone(world), content = JSON.parse(request.content), object = next.objects.find(item => item.id === request.objectId);
  object.name = content.title;
  object.provenance.authoredProjection = { sourceObjectId: content.sourceObjectId, template: content.template, configuration: content.configuration };
  object.revision = `sha256:${'1'.repeat(64)}`; object.documentRefs[0].sourceRevision = `sha256:${'2'.repeat(64)}`; next.world.revision = `sha256:${'3'.repeat(64)}`;
  return next;
}

test('projection editing loads current values and submits only title/config changes with locked identity, template and source versions', async () => {
  const h = await harness({ edit: true, objectId: ids[2], version: 2 }), object = h.world.objects.find(item => item.id === ids[2]);
  assert.equal(h.element('objectProjectionName').value, 'Shopkeeper');
  assert.equal(h.element('objectProjectionField-image').value, assetId); assert.equal(h.element('objectProjectionField-speed').value, '0');
  assert.equal(h.element('objectProjectionReuseHint').hidden, true); assert.equal(h.element('objectProjectionRetention').hidden, false);
  for (const id of ['objectProjectionIdentity', 'objectProjectionTemplate', 'objectProjectionType', 'objectProjectionPath']) assert.equal(h.element(id).readOnly, true, id);
  assert.equal(h.element('objectProjectionTemplate').tagName, 'INPUT');
  h.set('objectProjectionPath', 'documents/hijack.json'); h.set('objectProjectionType', 'unknown'); h.set('objectProjectionTemplate', 'fake', 'change');
  h.set('objectProjectionName', 'Revised shopkeeper'); h.set('objectProjectionField-health', '0'); h.set('objectProjectionField-interactable', false, 'change');
  h.set('objectProjectionField-image', '', 'change'); await h.preview();
  const request = h.calls[0].request, content = JSON.parse(request.content);
  assert.deepEqual(Object.keys(request).sort(), ['command', 'mode', 'worldId', 'baseRevision', 'actorRef', 'objectId', 'objectRevision', 'sourceRevision', 'content'].sort());
  assert.equal(request.command, 'projection.update'); assert.equal(request.objectId, ids[2]); assert.equal(request.objectRevision, object.revision); assert.equal(request.sourceRevision, object.documentRefs[0].sourceRevision);
  assert.equal(content.sourceObjectId, ids[0]); assert.deepEqual(content.template, object.provenance.authoredProjection.template);
  assert.equal(content.title, 'Revised shopkeeper'); assert.equal(content.configuration.health, 0); assert.equal(content.configuration.interactable, false); assert.equal(content.configuration.image, '');
  h.element('objectProjectionForm').requestSubmit(); assert.equal(h.calls[1].request.content, request.content); assert.equal(h.calls[1].request.objectRevision, request.objectRevision);
  h.calls[1].resolve({ status: 'applied' }); await flushDialogs(); assert.equal(h.element('objectProjectionDialog').dataset.dirty, 'false'); assert.match(h.element('objectProjectionMessage').textContent, /配置已保存/);
});

test('projection editing keeps the template lock frozen, invalidates changed previews and shows the server-preserved source', async () => {
  const h = await harness({ edit: true }); h.set('objectProjectionField-speed', '500'); await h.preview();
  h.set('objectProjectionField-image', '', 'change'); assert.equal(h.element('objectProjectionSave').disabled, true);
  h.set('objectProjectionField-speed', ''); h.element('objectProjectionCheck').click(); assert.equal(h.calls.length, 1);
  h.set('objectProjectionField-speed', '0'); h.element('objectProjectionCheck').click(); await flushDialogs();
  const response = updatePreview(h.world, h.calls.at(-1).request);
  const preserved = '\uFEFF' + response.changes[0].afterText.replaceAll('\n', '\r\n');
  response.changes[0].afterText = preserved;
  h.calls.at(-1).resolve(response); await flushDialogs();
  assert.equal(h.element('objectProjectionContent').textContent, preserved);
  assert.deepEqual(JSON.parse(h.calls.at(-1).request.content).template, JSON.parse(h.calls[0].request.content).template);
  h.element('objectProjectionForm').requestSubmit(); h.calls.at(-1).resolve({ status: 'unchanged' }); await flushDialogs();
  assert.equal(h.element('objectProjectionSave').disabled, true); assert.equal(h.element('objectProjectionDialog').dataset.dirty, 'false');
});

test('edit conflicts and failed reloads preserve draft values and require a new preview with refreshed revisions', async () => {
  const h = await harness({ edit: true }); h.set('objectProjectionName', 'Keep this draft'); await h.preview();
  h.element('objectProjectionForm').requestSubmit(); h.calls.at(-1).reject(Object.assign(new Error('conflict'), { payload: { errorCode: 'world_revision_conflict' } })); await flushDialogs();
  assert.equal(h.element('objectProjectionCheck').disabled, true); assert.equal(h.element('objectProjectionName').value, 'Keep this draft');
  h.set('objectProjectionName', 'More typing'); assert.match(h.element('objectProjectionMessage').textContent, /重新读取工程/);
  h.set('objectProjectionName', 'Keep this draft');
  h.failRead(new Error('offline')); h.element('objectProjectionRefresh').click(); await flushDialogs(); assert.equal(h.element('objectProjectionSave').disabled, true);
  const next = structuredClone(h.world), object = next.objects.find(item => item.id === ids[1]);
  object.revision = `sha256:${'4'.repeat(64)}`; object.documentRefs[0].sourceRevision = `sha256:${'5'.repeat(64)}`; object.name = 'Changed externally'; next.world.revision = `sha256:${'6'.repeat(64)}`;
  h.setWorld(next); h.element('objectProjectionRefresh').click(); await flushDialogs();
  assert.equal(h.element('objectProjectionCheck').disabled, true);
  assert.equal(h.element('objectProjectionSave').disabled, true);
  h.element('objectProjectionCheck').dispatch('click'); h.element('objectProjectionForm').requestSubmit();
  assert.equal(h.calls.length, 2);
  const choices = h.element('objectProjectionChoices');
  assert.deepEqual(choices.querySelectorAll('span').map(node => node.textContent), ['已保存：Changed externally', '草稿：Keep this draft']);
  choices.querySelector('[data-choice="draft"]').click();
  await h.preview();
  assert.equal(h.calls.at(-1).request.objectRevision, object.revision); assert.equal(h.calls.at(-1).request.sourceRevision, object.documentRefs[0].sourceRevision);
  assert.equal(JSON.parse(h.calls.at(-1).request.content).title, 'Keep this draft'); assert.equal(h.calls.length, 3);
});

test('a second read, a locale switch and detached form events cannot settle overlapping edits', async () => {
  const h = await harness({ edit: true }), el = h.element;
  const oldName = el('objectProjectionName');
  h.set('objectProjectionName', 'My title'); h.set('objectProjectionField-speed', '0');
  const target = h.world.objects.find(o => o.id === ids[1]);
  const updated = { title: 'Other title', ...structuredClone(target.provenance.authoredProjection) };
  updated.configuration.speed = 140;
  const refresh = async () => { el('objectProjectionRefresh').click(); await flushDialogs(); };
  h.setWorld(editedWorld(h.world, { objectId: ids[1], content: JSON.stringify(updated) })); await refresh();
  const choices = el('objectProjectionChoices'), stale = choices.querySelector('[data-choice="saved"]');
  assert.equal(choices.children.length, 2);
  await refresh(); stale.click(); oldName.value = 'abandoned'; oldName.dispatch('input');
  assert.equal(choices.children.length, 2);
  assert.equal(el('objectProjectionName').value, 'My title');
  const choose = (index, choice) => choices.children[index].querySelector('[data-choice="' + choice + '"]');
  choose(1, 'saved').focus(); h.setLanguage('ja');
  assert.equal(choices.ownerDocument.activeElement, choose(1, 'saved'));
  choose(1, 'saved').click();
  assert.equal(el('objectProjectionField-speed').value, '140');
  assert.equal(el('objectProjectionCheck').disabled, true);
  choose(0, 'draft').click(); assert.equal(el('objectProjectionSave').disabled, true);
  await h.preview();
  const content = JSON.parse(h.calls[0].request.content);
  assert.equal(content.title, 'My title'); assert.equal(content.configuration.speed, 140);
  assert.equal(el('objectProjectionDiff').children.length, 1);
  assert.equal(el('objectProjectionImpact').hidden, true);
});

test('matching external values converge, a blank number remains in the draft and an unrelated World cannot rebase it', async () => {
  const h = await harness({ edit: true }), el = h.element;
  h.set('objectProjectionName', 'Same title'); h.set('objectProjectionField-speed', '250.0');
  h.set('objectProjectionField-health', '');
  const target = h.world.objects.find(o => o.id === ids[1]);
  const updated = { title: 'Same title', ...structuredClone(target.provenance.authoredProjection) };
  updated.configuration.speed = 60;
  const next = editedWorld(h.world, { objectId: ids[1], content: JSON.stringify(updated) });
  h.setWorld(next); el('objectProjectionRefresh').click(); await flushDialogs();
  assert.equal(el('objectProjectionChoices').children.length, 0);
  assert.equal(el('objectProjectionField-speed').value, '60');
  assert.equal(el('objectProjectionField-health').value, '');
  el('objectProjectionCheck').click(); await flushDialogs(); assert.equal(h.calls.length, 0);
  h.set('objectProjectionField-health', '100');
  assert.equal(el('objectProjectionDialog').dataset.dirty, 'false');
  h.set('objectProjectionField-health', '0');
  const other = structuredClone(next); other.world.id += '-other';
  h.setWorld(other); el('objectProjectionRefresh').click(); await flushDialogs();
  assert.equal(el('objectProjectionField-health').value, '0');
  assert.equal(el('objectProjectionCheck').disabled, true);
  h.setWorld(next); el('objectProjectionRefresh').click(); await flushDialogs();
  await h.preview(); assert.equal(JSON.parse(h.calls[0].request.content).configuration.health, 0);
});

test('a summary differing from the returned source, scope or field set never enables Save', async () => {
  for (const alter of [row => { row.afterText = '{}'; }, row => { row.objectId = ids[2]; }, row => { row.changedPaths = ['/title']; }]) {
    const h = await harness({ edit: true }); h.set('objectProjectionField-speed', '17');
    h.element('objectProjectionCheck').click(); await flushDialogs();
    const result = updatePreview(h.world, h.calls[0].request);
    alter(result.changes[0]); h.calls[0].resolve(result); await flushDialogs();
    assert.equal(h.element('objectProjectionCheck').disabled, true);
    assert.equal(h.element('objectProjectionPreview').hidden, true);
    assert.equal(h.element('objectProjectionField-speed').value, '17');
    h.element('objectProjectionForm').requestSubmit(); assert.equal(h.calls.length, 1);
  }
});

async function usageHarness(options = {}) {
  const view = queryWorldProjection(await fixture()), reads = [];
  const projection = view.objects.find(row => row.id === ids[1]), sceneId = '11111111-1111-4111-8111-111111111111';
  const sceneRevision = 'sha256:' + 'f'.repeat(64);
  view.objects.push({ id: sceneId, name: 'Old Lane', provenance: { identity: 'registered' },
    documentRefs: [{ sourcePath: 'documents/maps/lane.json', sourceRevision: sceneRevision }] });
  view.relations.push({ sourceObjectId: sceneId, targetObjectId: projection.id });
  const directory = { worldId: view.worldId, revision: view.revision, objectId: projection.id,
    sourceRevision: projection.documentRefs[0].sourceRevision, unresolved: 0, limited: false,
    instances: [['color', 'speed'], ['height'], []].map((keys, i) => ({ sceneId, sceneRevision, actorIndex: i + 3, instanceId: ids[i], keys })) };
  const h = await harness({ edit: true, world: view, ...options, readUses: (url, init) => {
    const pending = deferred(); reads.push({ url, init, ...pending }); return pending.promise;
  } });
  return { ...h, directory, reads };
}

test('World scalar previews use the mapped property, fence Apply and Stage and discard responses after new input', async () => {
  const h = await usageHarness({ worldBrowser: true, commands: ['property.set', 'changeset.apply'] });
  const { element: el, world, calls, reads, directory } = h;
  const target = world.objects.find(row => row.id === ids[1]);
  const content = JSON.stringify({ format: 'viento-object-projection', schemaVersion: 1, title: target.name,
    ...target.provenance.authoredProjection });
  const path = '/properties/' + Object.keys(target.properties).find(key => target.properties[key].configurationId === 'speed');
  el('worldProjectionList').querySelector('button').click();
  const edit = el('worldInspector').querySelector('[data-property-path="' + path + '"]');
  assert.ok(edit); edit.click();
  async function preview(value) {
    h.set('worldPropertyValue', value); el('worldPropertyPreview').click();
    const { request, resolve } = calls.at(-1);
    assert.equal(request.propertyPath, path);
    const plan = await preparePropertySet(world, content, request, { digest });
    resolve(propertySetPreview(request, plan, editedWorld(world, { objectId: ids[1], content: plan.afterContent })));
    await flushDialogs();
  }
  await preview('250.00');
  assert.equal(reads.length, 0); assert.equal(el('worldPropertyImpact'), null);
  await preview('10');
  assert.equal(el('worldPropertyStage').disabled, true); assert.equal(el('worldPropertyApply').disabled, true);
  assert.match(el('worldPropertyMessage').textContent, /正在核对使用/);
  h.set('worldPropertyValue', '23'); assert.equal(reads[0].init.signal.aborted, true);
  reads[0].resolve({ payload: directory }); await flushDialogs();
  assert.equal(el('worldPropertyValue').value, '23'); assert.equal(el('worldPropertyDiff').hidden, true);
  await preview('30');
  reads[1].reject(Object.assign(new Error('conflict'), { payload: { errorCode: 'world_read_conflict' } })); await flushDialogs();
  assert.equal(el('worldPropertyApply').disabled, true);
  assert.match(el('worldPropertyMessage').textContent, /工程版本已变化/);
  assert.equal(el('worldPropertyValue').value, '30');
  await preview('31');
  reads[2].resolve({ payload: directory }); await flushDialogs();
  assert.equal(el('worldPropertyApply').disabled, false);
  assert.match(el('worldPropertyImpact').textContent, /跟随修改的实例：1 · 保持原值的实例：2/);
  assert.equal(el('worldPropertyImpact').querySelector('code').textContent, ids[0]);
  assert.equal(el('worldPropertyImpact').querySelector('b').textContent, 'Old Lane · 实例 4');
  el('worldPropertyStage').click();
  assert.equal(el('worldBatch').querySelector('code').textContent, ids[0]);
  assert.deepEqual(calls.map(row => row.request.mode), ['preview', 'preview', 'preview', 'preview']);
});

test('projection usage review counts occurrences once, cancels superseded reads and never applies on Enter in a field', async () => {
  const { element: el, calls, reads, set, preview, world, directory } = await usageHarness();
  set('objectProjectionField-speed', '88'); await preview();
  const first = reads[0];
  assert.deepEqual(Object.fromEntries(new URL(first.url, 'http://localhost').searchParams),
    { command: 'scene.projection_uses', objectId: ids[1], expectedRevision: world.revision });
  assert.equal(el('objectProjectionSave').disabled, true);
  el('objectProjectionForm').requestSubmit(); assert.equal(calls.length, 1);
  set('objectProjectionField-color', '#008844'); assert.equal(first.init.signal.aborted, true);
  await preview();
  reads[1].resolve({ payload: directory }); await flushDialogs();
  first.reject(Object.assign(new Error('late'), { errorCode: 'world_revision_conflict' })); await flushDialogs();
  const panel = el('objectProjectionImpact');
  assert.equal(panel.querySelectorAll('li').length, 1);
  assert.match(panel.textContent, /跟随修改的实例：1 · 保持原值的实例：2/);
  assert.match(panel.textContent, /lane\.json/); assert.equal(panel.querySelector('code').textContent, ids[0]);
  assert.equal(el('objectProjectionSave').disabled, false);
  assert.equal(el('objectProjectionName').dispatch('keydown', { key: 'Enter', bubbles: true }).defaultPrevented, true);
  assert.equal(el('objectProjectionSave').dispatch('keydown', { key: 'Enter', repeat: true, bubbles: true }).defaultPrevented, true);
  assert.equal(calls.length, 2);
  el('objectProjectionForm').requestSubmit(); assert.equal(calls[2].request.content, calls[1].request.content);
  calls[2].resolve({ status: 'applied' }); await flushDialogs();
});

test('usage review marks partial and unavailable results, fences a different revision and discards late replies after close', async () => {
  const { element: el, calls, reads, set, preview, directory } = await usageHarness();
  const panel = el('objectProjectionImpact');
  set('objectProjectionField-speed', '0'); await preview();
  reads[0].resolve({ payload: { ...directory, limited: true } }); await flushDialogs();
  assert.match(panel.textContent, /清单不完整/);
  await preview(); reads[1].reject(new Error('offline')); await flushDialogs();
  assert.match(panel.textContent, /无法核对/); assert.doesNotMatch(panel.textContent, /实例：0/);
  await preview(); reads[2].resolve({ payload: { ...directory, revision: 'sha256:' + '9'.repeat(64) } }); await flushDialogs();
  assert.equal(el('objectProjectionSave').disabled, true); assert.equal(el('objectProjectionCheck').disabled, true);
  assert.equal(el('objectProjectionPreview').hidden, true); assert.equal(el('objectProjectionField-speed').value, '0');
  el('objectProjectionRefresh').click(); await flushDialogs(); await preview();
  el('objectProjectionClose').click();
  assert.equal(reads[3].init.signal.aborted, true);
  reads[3].resolve({ payload: directory }); await flushDialogs();
  assert.equal(el('objectProjectionDialog').open, false); assert.equal(panel.hidden, true);
  assert.equal(calls.length, 4);
});

test('restoring projection access or switching to an identical workspace cannot revive an old approval', async () => {
  for (const interrupt of ['permission', 'workspace', 'update', 'editable']) {
    const { element: el, current, controller, calls, set, preview, world } = await harness({ edit: true });
    set('objectProjectionField-speed', '162'); await preview();
    assert.equal(el('objectProjectionSave').disabled, false);
    if (interrupt === 'workspace') current.workspace = { id: world.world.projectId };
    if (interrupt === 'editable') current.editable = false;
    if (interrupt === 'permission') controller.setAvailable(false, []);
    if (interrupt === 'update') controller.setAvailable(true, ['projection.create']);
    controller.refreshAccess();
    current.workspace = undefined; current.editable = true;
    controller.setAvailable(true, ['projection.update']);
    assert.equal(el('objectProjectionPreview').hidden, true);
    for (const id of ['Check', 'Save', 'Refresh']) assert.equal(el('objectProjection' + id).disabled, true);
    el('objectProjectionForm').requestSubmit(); el('objectProjectionRefresh').dispatch('click'); await flushDialogs();
    assert.equal(calls.length, 1);
    assert.match(el('objectProjectionMessage').textContent, /编辑会话已变化/);
    assert.equal(el('objectProjectionField-speed').value, '162');
    el('objectProjectionClose').click(); assert.equal(controller.open(ids[1], { mode: 'edit' }), true);
    await flushDialogs(); assert.equal(el('objectProjectionCheck').disabled, false);
  }
});

test('retiring a pending projection review cancels the lookup and a late save never refreshes another workspace', async () => {
  const applied = [], h = await usageHarness({ applied: result => applied.push(result) });
  h.set('objectProjectionField-speed', '162'); await h.preview();
  h.controller.setAvailable(false, []); h.controller.setAvailable(true, ['projection.update']);
  assert.equal(h.reads[0].init.signal.aborted, true);
  h.reads[0].resolve({ payload: h.directory }); await flushDialogs();
  assert.equal(h.element('objectProjectionSave').disabled, true);
  h.element('objectProjectionClose').click();
  h.controller.open(ids[1], { mode: 'edit' }); await flushDialogs();
  h.set('objectProjectionName', 'Draft'); await h.preview();
  h.element('objectProjectionForm').requestSubmit();
  assert.equal(h.calls.at(-1).request.mode, 'apply');
  h.current.workspace = { id: 'another-project' };
  h.calls.at(-1).resolve({ status: 'applied' }); await flushDialogs();
  assert.equal(h.element('objectProjectionDialog').dataset.dirty, 'true');
  assert.equal(h.element('objectProjectionName').value, 'Draft');
  assert.match(h.element('objectProjectionMessage').textContent, /勿重复提交/);
  assert.equal(h.element('objectProjectionRefresh').disabled, true);
  h.element('objectProjectionForm').requestSubmit();
  assert.deepEqual(applied, []); assert.equal(h.calls.length, 3);
});

test('a speed draft after conflict keeps external changes to color, zero health, false interaction and a cleared image', async () => {
  const objectId = ids[2], h = await harness({ edit: true, objectId });
  h.set('objectProjectionField-speed', '37.5'); await h.preview();
  h.element('objectProjectionForm').requestSubmit();
  h.calls.at(-1).reject(Object.assign(new Error('conflict'), { payload: { errorCode: 'world_revision_conflict' } }));
  await flushDialogs();

  const object = h.world.objects.find(item => item.id === objectId);
  const external = { title: object.name, ...structuredClone(object.provenance.authoredProjection) };
  Object.assign(external.configuration, { color: '#124578', health: 0, interactable: false, image: '' });
  const next = editedWorld(h.world, { objectId, content: JSON.stringify(external) });
  h.setWorld(next); h.element('objectProjectionRefresh').click(); await flushDialogs();
  assert.equal(h.element('objectProjectionSave').disabled, true);
  assert.equal(h.calls.length, 2);
  const visible = { speed: h.element('objectProjectionField-speed').value, color: h.element('objectProjectionField-color').value,
    health: h.element('objectProjectionField-health').value, interactable: h.element('objectProjectionField-interactable').checked,
    image: h.element('objectProjectionField-image').value };
  await h.preview(); h.element('objectProjectionForm').requestSubmit();
  assert.equal(h.calls.length, 4);
  const [preview, apply] = h.calls.slice(2).map(call => call.request);
  h.calls.at(-1).resolve({ status: 'applied' }); await flushDialogs();
  assert.deepEqual([preview.mode, apply.mode], ['preview', 'apply']);
  assert.equal(preview.baseRevision, next.world.revision);
  assert.equal(preview.sourceRevision, next.objects.find(item => item.id === objectId).documentRefs[0].sourceRevision);
  const expected = { ...external.configuration, speed: 37.5 };
  assert.deepEqual({ visible, preview: JSON.parse(preview.content).configuration, apply: JSON.parse(apply.content).configuration }, {
    visible: { speed: '37.5', color: '#124578', health: '0', interactable: false, image: '' },
    preview: expected, apply: expected,
  });
});

test('repeated refresh follows external speed changes across a failed read without losing the local title', async () => {
  const h = await harness({ edit: true }), objectId = ids[1], title = 'Local title';
  const refresh = async () => { h.element('objectProjectionRefresh').click(); await flushDialogs(); };
  const speed = () => h.element('objectProjectionField-speed').value;
  h.set('objectProjectionName', title);
  const first = structuredClone(h.world), object = first.objects.find(item => item.id === objectId);
  object.provenance.authoredProjection.configuration.speed = 175;
  object.revision = 'sha256:' + '4'.repeat(64); object.documentRefs[0].sourceRevision = 'sha256:' + '5'.repeat(64);
  first.world.revision = 'sha256:' + '6'.repeat(64);
  h.setWorld(first); await refresh();
  const initial = speed();
  await h.preview();
  const external = { title: object.name, ...structuredClone(object.provenance.authoredProjection) };
  external.configuration.speed = 0;
  const next = editedWorld(first, { objectId, content: JSON.stringify(external) });
  h.setWorld(next); h.failRead(new Error('offline')); await refresh();
  const failed = speed();
  assert.equal(h.element('objectProjectionName').value, title);
  assert.equal(h.element('objectProjectionSave').disabled, true);
  h.element('objectProjectionForm').requestSubmit(); assert.equal(h.calls.length, 1);
  await refresh();
  assert.equal(h.element('objectProjectionSave').disabled, true);
  const latest = speed();
  await h.preview(); h.element('objectProjectionForm').requestSubmit();
  assert.equal(h.calls.length, 3);
  h.calls.at(-1).resolve({ status: 'applied' }); await flushDialogs();
  assert.deepEqual(h.calls.map(({ request }) => {
    const content = JSON.parse(request.content);
    return [request.mode, request.baseRevision, content.title, content.configuration.speed];
  }), [['preview', first.world.revision, title, 175], ['preview', next.world.revision, title, 0], ['apply', next.world.revision, title, 0]]);
  assert.deepEqual([initial, failed, latest], ['175', '175', '0']);
});

test('an uncertain edit cannot be mistaken for success just because its existing object is found', async () => {
  const h = await harness({ edit: true }); h.set('objectProjectionField-speed', '500'); await h.preview();
  h.element('objectProjectionForm').requestSubmit(); h.calls.at(-1).reject(new Error('lost reply')); await flushDialogs();
  assert.equal(h.element('objectProjectionFields').disabled, true); assert.equal(h.element('objectProjectionSave').disabled, true);
  h.failRead(new Error('still offline')); h.element('objectProjectionRefresh').click(); await flushDialogs(); assert.equal(h.element('objectProjectionFields').disabled, true);
  h.element('objectProjectionRefresh').click(); await flushDialogs(); assert.equal(h.calls.length, 2);
  assert.equal(h.element('objectProjectionDialog').dataset.dirty, 'true'); assert.equal(h.element('objectProjectionField-speed').value, '500');
  assert.equal(h.element('objectProjectionCheck').disabled, false); assert.equal(h.element('objectProjectionSave').disabled, true);
  assert.match(h.element('objectProjectionMessage').textContent, /与上次提交不同/);
  await h.preview(); assert.equal(h.calls.at(-1).request.objectId, ids[1]); assert.equal(JSON.parse(h.calls.at(-1).request.content).configuration.speed, 500);
});

test('an uncertain edit reconciles matching persisted content as success and refreshes without resubmitting', async () => {
  const receipts = [], h = await harness({ edit: true, applied: async result => receipts.push(result) });
  h.set('objectProjectionField-image', '', 'change'); h.set('objectProjectionName', 'Verified save'); await h.preview(); h.element('objectProjectionForm').requestSubmit();
  const request = h.calls.at(-1).request; h.calls.at(-1).reject(new Error('reply lost after commit')); await flushDialogs();
  h.setWorld(editedWorld(h.world, request)); h.element('objectProjectionRefresh').click(); await flushDialogs();
  assert.equal(h.calls.length, 2); assert.equal(receipts.length, 1); assert.equal(receipts[0].object.id, ids[1]); assert.equal(receipts[0].changes[0].kind, 'projection.update');
  assert.match(h.element('objectProjectionMessage').textContent, /已核对/); assert.equal(h.element('objectProjectionDialog').dataset.dirty, 'false');
  h.element('objectProjectionForm').requestSubmit(); assert.equal(h.calls.length, 2); assert.equal(h.element('objectProjectionSave').disabled, true);
});

test('changed immutable template or source location never silently rebases an existing projection draft', async () => {
  for (const change of [object => { object.provenance.authoredProjection.template.version = '9.0.0'; }, object => { object.documentRefs[0].sourcePath = 'documents/moved.json'; }, object => { object.provenance.authoredProjection.sourceObjectId = ids[2]; }]) {
    const h = await harness({ edit: true }); h.set('objectProjectionName', 'Keep draft'); await h.preview();
    const next = structuredClone(h.world); change(next.objects.find(item => item.id === ids[1])); h.setWorld(next);
    h.element('objectProjectionRefresh').click(); await flushDialogs(); assert.equal(h.element('objectProjectionName').value, 'Keep draft');
    assert.equal(h.element('objectProjectionCheck').disabled, true); assert.equal(h.element('objectProjectionSave').disabled, true);
    assert.match(h.element('objectProjectionMessage').textContent, /来源、模板或位置已变化/);
  }
});

test('edit drafts preserve language, caret and cancellation guards, while successful refresh errors cannot repeat the update', async () => {
  const h = await harness({ edit: true, applied: async () => { throw new Error('index unavailable'); } });
  h.set('objectProjectionName', '編集した名前'); const name = h.element('objectProjectionName'); name.focus(); name.selectionStart = 1; name.selectionEnd = 4; h.setLanguage('ja');
  assert.equal(h.element('objectProjectionName').value, '編集した名前'); assert.equal(h.document.activeElement.selectionStart, 1); assert.equal(h.element('objectProjectionPath').readOnly, true);
  h.runtime.window.confirm = () => false; h.element('objectProjectionDialog').dispatch('cancel'); assert.equal(h.element('objectProjectionDialog').open, true);
  await h.preview(); h.element('objectProjectionForm').requestSubmit(); h.element('objectProjectionClose').click(); assert.equal(h.element('objectProjectionDialog').open, true);
  h.calls.at(-1).resolve({ status: 'applied' }); await flushDialogs(); assert.equal(h.element('objectProjectionDialog').dataset.dirty, 'false');
  assert.equal(h.element('objectProjectionMessage').textContent, ja['投影配置已保存，但目录刷新失败。请刷新核对，勿重复提交。']);
  h.element('objectProjectionForm').requestSubmit(); assert.equal(h.calls.length, 2); h.element('objectProjectionClose').click(); assert.equal(h.element('objectProjectionDialog').open, false);
});

const visitCommands = ['projection.update', 'scene.update'];
async function returnHarness({ lookup, fieldPreview, commands = visitCommands, ready = true, multi = false } = {}) {
  const state = { status: 'ready', visits: [], released: 0, applied: 0 };
  const h = await usageHarness({ worldBrowser: true, commands, projectionEdit: {
    available: () => ready,
    async visit(input, options) {
      state.visits.push({ input, options });
      await lookup?.(input, options);
      return { actorName: 'Player', instanceId: input.occurrence.instanceId, field: input.field,
        value: 250, origin: 'projection', preview: fieldPreview || (async () => ({ changed: true, after: { value: 250, origin: 'override' } })),
        apply(receipt, owner) {
          assert.ok(owner.closeForHandoff());
          state.applied++;
          state.status = 'dirty';
          h.current.dirty = true;
          h.controller.refreshEntry();
        } };
    },
    park({ sourcePath, sceneId }) {
      assert.equal(sourcePath, 'documents/maps/lane.json');
      assert.equal(sceneId, h.directory.instances[0].sceneId);
      return { status: () => state.status, release: () => { state.released++; } };
    },
  } });
  const el = h.element;
  el('worldProjectionList').querySelector('button').click();
  el('worldProjectionEdit').click(); await flushDialogs();
  if (multi) h.set('objectProjectionField-color', '#446688');
  h.set('objectProjectionField-speed', '320'); await h.preview();
  h.reads[0].resolve({ payload: h.directory }); await flushDialogs();
  const pick = () => el('objectProjectionImpact').querySelector('[data-projection-field="speed"]');
  const refresh = status => {
    state.status = status; h.current.dirty = status === 'dirty'; h.controller.refreshEntry();
  };
  async function interrupt() {
    pick().click(); await flushDialogs();
    assert.equal(el('sceneFieldValue').value, '250');
    assert.match(el('sceneFieldContext').textContent, /documents\/maps\/lane.json · 实例 4\n共享草稿 · 速度 320/);
    el('sceneFieldCheck').click(); await flushDialogs();
    el('sceneFieldApply').click(); await flushDialogs();
    assert.equal(state.applied, 1); assert.equal(el('sceneFieldDialog').open, false);
    assert.equal(el('worldBrowserDialog').open, false); assert.equal(el('objectProjectionDialog').open, false);
    assert.equal(el('objectProjectionDialog').dataset.dirty, 'true');
    assert.equal(el('objectProjectionContent').textContent, '');
    assert.equal(el('objectProjectionSave').disabled, true);
    assert.equal(el('projectionReturnTools').hidden, false);
    assert.match(el('projectionReturnField').textContent, /320/);
    el('objectProjectionForm').requestSubmit();
    assert.equal(h.calls.length, 1);
  }
  return { ...h, el, pick, state, interrupt, refresh };
}

test('the impact list keeps one Tab stop and lets the author move to another field without starting a visit', async () => {
  const h = await returnHarness({ multi: true });
  const buttons = [...h.el('objectProjectionImpact').querySelectorAll('[data-projection-field]')];
  assert.deepEqual(buttons.map(b => [b.dataset.projectionField, b.tabIndex]), [['speed', 0], ['color', -1]]);
  const [speed, color] = buttons;
  speed.focus();
  speed.dispatch('keydown', { key: 'ArrowDown', bubbles: true, isComposing: true });
  assert.ok(h.document.activeElement === speed);
  speed.dispatch('keydown', { key: 'ArrowDown', bubbles: true });
  assert.ok(h.document.activeElement === color);
  color.dispatch('keydown', { key: 'Home', bubbles: true });
  assert.ok(h.document.activeElement === speed);
  assert.equal(h.state.visits.length, 0);
});

test('instance detours need the scene grant and native editor, then cancel only their own outstanding lookup', async () => {
  for (const options of [{ commands: ['projection.update'] }, { ready: false }]) {
    const h = await returnHarness(options);
    assert.ok(!h.pick());
    assert.equal(h.el('objectProjectionSave').disabled, false);
  }
  const first = deferred(), second = deferred();
  let reads = 0;
  const h = await returnHarness({ lookup: () => ++reads === 1 ? first.promise : second.promise });
  const { el, pick, document, state } = h;
  pick().focus(); h.setLanguage('ja'); assert.ok(document.activeElement === pick());
  pick().click();
  const stop = el('objectProjectionImpact').querySelector('[data-projection-cancel]');
  assert.ok(stop && stop === document.activeElement);
  assert.equal(el('objectProjectionSave').disabled, true);
  el('objectProjectionForm').requestSubmit(); assert.equal(h.calls.length, 1);
  stop.click();
  assert.equal(state.visits[0].options.signal.aborted, true);
  assert.ok(document.activeElement === pick());
  pick().click(); stop.dispatch('click');
  first.resolve(); await flushDialogs();
  assert.ok(!el('sceneFieldDialog')); assert.equal(state.visits[1].options.signal.aborted, false);
  second.resolve(); await flushDialogs();
  assert.equal(el('sceneFieldDialog').open, true);
  el('sceneFieldCancel').click(); await flushDialogs();
  assert.ok(document.activeElement === pick()); assert.equal(el('objectProjectionField-speed').value, '320');
  assert.equal(el('objectProjectionSave').disabled, false);
  assert.equal(state.applied, 0); assert.equal(el('projectionReturnTools').hidden, true);
});

test('a conflict during the nested field preview also retires the enclosing shared approval', async () => {
  const h = await returnHarness({ fieldPreview() { throw Object.assign(new Error(), { errorCode: 'world_revision_conflict' }); } });
  h.pick().click(); await flushDialogs();
  h.el('sceneFieldCheck').click(); await flushDialogs();
  assert.match(h.el('sceneFieldMessage').textContent, /已变化/);
  h.el('sceneFieldCancel').click(); await flushDialogs();
  assert.equal(h.el('objectProjectionField-speed').value, '320');
  assert.equal(h.el('objectProjectionPreview').hidden, true);
  assert.equal(h.el('objectProjectionSave').disabled, true);
  assert.equal(h.el('objectProjectionCheck').disabled, true);
  assert.equal(h.el('objectProjectionRefresh').disabled, false);
  assert.match(h.el('objectProjectionMessage').textContent, /工程已变化/);
  assert.equal(h.calls.length, 1);
});

test('a changed scene invalidates the old approval, and the fresh preview waits for a new directory before Save', async () => {
  const h = await returnHarness();
  const { el, state, calls, reads } = h;
  await h.interrupt();
  assert.equal(el('worldBrowserBtn').disabled, true);
  for (const status of ['dirty', 'busy']) {
    h.refresh(status);
    assert.equal(el('projectionReturn').disabled, true);
    el('projectionReturn').dispatch('click');
    assert.equal(state.released, 0);
  }
  const next = structuredClone(h.world);
  next.revision = next.world.revision = 'sha256:' + '7'.repeat(64);
  h.setWorld(next); h.refresh('saved');
  assert.match(el('projectionReturnStatus').textContent, /场景已保存/);
  el('projectionReturn').click(); el('projectionReturn').dispatch('click');
  await flushDialogs();
  assert.equal(state.released, 1);
  assert.equal(el('projectionReturnTools').hidden, true);
  assert.equal(el('worldBrowserDialog').open, true); assert.equal(el('objectProjectionDialog').open, true);
  assert.equal(calls.length, 2); const fresh = calls[1];
  assert.equal(fresh.request.mode, 'preview'); assert.equal(fresh.request.baseRevision, next.revision);
  assert.equal(fresh.request.content, calls[0].request.content);
  fresh.resolve(updatePreview(next, fresh.request)); await flushDialogs();
  assert.equal(new URL(reads[1].url, 'https://local.test').searchParams.get('expectedRevision'), next.revision);
  el('objectProjectionForm').requestSubmit(); assert.equal(calls.length, 2);
  const updated = structuredClone(h.directory);
  updated.instances[0].keys = ['color']; updated.revision = next.revision;
  reads[1].resolve({ payload: updated }); await flushDialogs();
  assert.ok(!h.pick());
  assert.match(el('objectProjectionImpact').textContent, /实例：0 · 保持原值的实例：3/);
  assert.equal(el('objectProjectionSave').disabled, false);
  assert.equal(calls.length, 2);
  el('objectProjectionForm').requestSubmit();
  assert.equal(calls[2].request.mode, 'apply'); assert.equal(calls[2].request.baseRevision, next.revision);
  calls[2].resolve({ status: 'applied', object: { id: ids[1] } }); await flushDialogs();
});

test('another author changing the same field stops resume at a choice and keeps independent changes', async () => {
  const h = await returnHarness(), { el, calls } = h;
  await h.interrupt();
  const previous = calls[0].request;
  const external = JSON.parse(previous.content);
  external.configuration.speed = 270;
  external.configuration.health = 120;
  const next = editedWorld(h.world, { ...previous, content: JSON.stringify(external) });
  next.revision = next.world.revision;
  h.setWorld(next); h.refresh('ready'); el('worldBrowserBtn').click();
  await flushDialogs(); await flushDialogs();
  assert.equal(calls.length, 1);
  assert.equal(el('objectProjectionField-speed').value, '320');
  assert.equal(el('objectProjectionField-health').value, '120');
  assert.equal(el('objectProjectionSave').disabled, true);
  assert.equal(el('objectProjectionCheck').disabled, true);
  const choice = el('objectProjectionChoices').querySelector('[data-choice="draft"]');
  assert.ok(choice && choice === h.document.activeElement);
  choice.click(); await h.preview();
  assert.equal(calls[1].request.mode, 'preview');
  assert.equal(calls[1].request.baseRevision, next.revision);
  const { speed, health } = JSON.parse(calls[1].request.content).configuration;
  assert.deepEqual([speed, health], [320, 120]);
});

test('losing scene access while typing retains the local input and retires even a late preview', async () => {
  const read = deferred();
  let signal;
  const h = await returnHarness({ fieldPreview: (value, options) => {
    signal = options.signal; return read.promise;
  } });
  const { el, controller } = h;
  h.pick().click(); await flushDialogs();
  h.set('sceneFieldValue', '85');
  el('sceneFieldCheck').click();
  controller.setAvailable(true, ['projection.update']);
  assert.equal(el('sceneFieldDialog').open, true);
  assert.equal(el('sceneFieldValue').value, '85');
  assert.equal(el('sceneFieldValue').readOnly, true);
  assert.equal(signal.aborted, true);
  controller.setAvailable(true, visitCommands);
  read.resolve({ changed: true, after: { value: 85, origin: 'override' } }); await flushDialogs();
  assert.equal(el('sceneFieldCheck').disabled, true);
  assert.equal(el('sceneFieldApply').disabled, true);
  el('sceneFieldApply').dispatch('click');
  assert.equal(h.state.applied, 0);
  el('sceneFieldCancel').click(); await flushDialogs();
  assert.equal(el('objectProjectionField-speed').value, '320');
  assert.equal(el('objectProjectionSave').disabled, true);
  assert.equal(el('objectProjectionRefresh').disabled, false);
});

test('a recovery shortcut cannot take the return ticket of a clean scene', async () => {
  const h = await returnHarness({ commands: [...visitCommands, 'world.recover'] });
  await h.interrupt();
  h.refresh('ready');
  const { recoveryReview } = h.controller;
  assert.equal(recoveryReview.available(), false);
  assert.equal(recoveryReview.open(), false);
  assert.equal(h.state.released, 0);
  assert.equal(h.el('projectionReturn').disabled, false);
  assert.equal(h.el('worldBrowserDialog').open, false);
  h.runtime.window.confirm = () => true;
  h.el('projectionDiscard').click();
  assert.equal(recoveryReview.available(), true);
});

test('an access change keeps the draft available for copying without reviving its controls', async () => {
  const h = await returnHarness(), { el, calls, controller } = h;
  await h.interrupt();
  h.refresh('ready');
  controller.setAvailable(true, ['scene.update']);
  controller.setAvailable(true, visitCommands);
  assert.equal(el('projectionReturn').textContent, '查看投影草稿');
  el('projectionReturn').click(); await flushDialogs();
  assert.equal(el('worldBrowserDialog').open, false);
  assert.equal(el('objectProjectionDialog').open, true);
  assert.equal(el('objectProjectionField-speed').readOnly, true);
  assert.equal(el('objectProjectionField-controls').disabled, true);
  assert.equal(el('objectProjectionCopy').hidden, false);
  assert.equal(JSON.parse(el('objectProjectionCopy').value).configuration.speed, '320');
  assert.equal(el('objectProjectionRefresh').disabled, true);
  h.set('objectProjectionField-speed', '250');
  h.setLanguage('en');
  assert.equal(el('objectProjectionField-speed').value, '320');
  assert.equal(el('objectProjectionDialog').dataset.dirty, 'true');
  el('objectProjectionForm').requestSubmit(); el('objectProjectionRefresh').dispatch('click');
  assert.equal(calls.length, 1);
  h.runtime.window.confirm = () => false;
  el('objectProjectionClose').click(); assert.equal(el('objectProjectionDialog').open, true);
});

test('a missing projection or unavailable project never replaces the suspended form or auto-applies it', async () => {
  for (const missing of [false, true]) {
    const h = await returnHarness(), { el, calls } = h;
    await h.interrupt();
    if (missing) {
      const next = structuredClone(h.world);
      next.objects = next.objects.filter(row => row.id !== ids[1]);
      next.relations = next.relations.filter(row => row.sourceObjectId !== ids[1] && row.targetObjectId !== ids[1]);
      h.setWorld(next);
    } else h.failRead(new Error('offline'));
    h.refresh('ready'); el('projectionReturn').click(); await flushDialogs();
    assert.equal(h.current.busy, false);
    assert.equal(el('objectProjectionField-speed').value, '320');
    assert.equal(el('objectProjectionSave').disabled, true);
    assert.equal(el('objectProjectionPreview').hidden, true);
    assert.match(el('objectProjectionMessage').textContent, missing ? /已不存在/ : /无法读取工程/);
    assert.equal(calls.length, 1);
    el('objectProjectionClose').click(); await flushDialogs();
    assert.equal(el('objectProjectionDialog').open, false);
    assert.equal(el('worldBrowserDialog').open, true);
    assert.equal(el('worldRefresh').disabled, false);
    assert.ok(!el('worldProjectionEdit'));
  }
});

test('explicitly discarding the suspended form leaves the active scene draft alone', async () => {
  const h = await returnHarness(), { el, state } = h;
  await h.interrupt();
  h.runtime.window.confirm = () => false;
  el('projectionDiscard').click(); assert.equal(el('projectionReturnTools').hidden, false);
  assert.equal(state.released, 0);
  h.runtime.window.confirm = () => true;
  el('projectionDiscard').click(); el('projectionDiscard').dispatch('click');
  assert.equal(state.released, 1);
  assert.equal(el('projectionReturnTools').hidden, true); assert.equal(h.current.dirty, true);
  assert.equal(el('objectProjectionDialog').dataset.dirty, 'false');
  assert.equal(el('worldBrowserBtn').disabled, false);
  assert.ok(!el('objectProjectionField-speed'));
  assert.equal(h.calls.length, 1);
});

test('a rejected field read never hands off, and only a stale preview requires reloading', async () => {
  for (const reason of ['not-inherited', 'unavailable']) {
    const h = await returnHarness({ lookup() { throw Object.assign(new Error('refused'), { reason }); } });
    h.pick().click(); await flushDialogs();
    const { el } = h;
    assert.ok(!el('sceneFieldDialog'));
    assert.equal(el('objectProjectionField-speed').value, '320');
    assert.equal(el('objectProjectionSave').disabled, reason !== 'not-inherited');
    assert.match(el('objectProjectionMessage').textContent, reason === 'not-inherited' ? /未继承/ : /重新读取/);
    assert.equal(h.calls.length, 1);
  }
});

test('World edit entry requires projection.update and selects the same identity after saving', async () => {
  const h = await harness({ worldBrowser: true }); h.element('worldProjectionList').querySelectorAll('button')[0].click();
  assert.ok(h.element('worldProjectionEdit')); h.element('worldProjectionEdit').click(); await flushDialogs();
  assert.equal(h.element('objectProjectionIdentity').value, ids[1]); h.set('objectProjectionName', 'World updated title'); await h.preview();
  const next = editedWorld(h.world, h.calls.at(-1).request); h.setWorld(next); h.element('objectProjectionForm').requestSubmit();
  h.calls.at(-1).resolve({ status: 'applied', object: next.objects.find(object => object.id === ids[1]), changes: [{ kind: 'projection.update', sourcePath: 'documents/projections/0.json' }] }); await flushDialogs();
  h.element('objectProjectionClose').click(); await flushDialogs(); assert.equal(h.element('worldObjectName').textContent, 'World updated title'); assert.equal(h.element('worldProjectionEdit').disabled, false);
  assert.equal(h.document.activeElement, h.element('worldProjectionEdit')); assert.equal(h.current.busy, false);
  h.controller.setAvailable(true, ['property.set', 'projection.create']); h.element('worldRefresh').click(); await flushDialogs(); assert.equal(h.element('worldProjectionEdit'), null);
  const without = await harness({ edit: true, commands: ['projection.create'] }); assert.equal(without.element('objectProjectionDialog').open, false);
});
