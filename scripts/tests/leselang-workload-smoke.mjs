// Real template creation, editing and saving through a private desktop
// launch, two synthetic providers and the installed native Lese worker.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getSourcePathKey } from '../../engine/editor-workspace.mjs';
import { serve } from './helpers.mjs';
import { startAssistantBrowser } from './helpers/leselang-assistant-browser.mjs';
import { wait } from './helpers/world-build-browser.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';

const output = path.resolve(process.env.VIENTO_ASSISTANT_OUTPUT || '/tmp/viento-workload-' + Date.now());
assert.ok(output.startsWith('/tmp/') && (await fs.realpath(path.dirname(output))) === path.dirname(output));
await fs.mkdir(output, { mode: 0o700 });
const report = { status: 'running', steps: [], errors: [], posts: [] }, after = [];
const fixture = { after: fn => after.push(fn) };
const token = randomUUID(), calls = () => report.posts.filter(row => row[0] === '/__desktop/assistant/reply').length;
const dialog = '#studioAssistantDialog', picker = '#studioAssistantModelPicker', goal = '#studioAssistantGoal';
const take = '#studioAssistantTakeFields', undo = '#docFieldRevert', confirm = '#assistantFieldsConfirm';
const input = n => '#docFieldValue-' + n;
const templates = JSON.parse(await fs.readFile(new URL('../lib/project-templates.json', import.meta.url))).templates;
const sources = {};
async function prepare({ root }) {
  const file = path.join(root, 'workspace.json');
  const workspace = JSON.parse(await fs.readFile(file));
  workspace.name = 'Harbor · Template lab';
  for (const [id, type] of [['oc-game', 'character'], ['oc-film', 'shot'], ['oc-literature', 'outline']]) {
    const pkg = templates.find(p => p.packageId === 'org.viento.' + id);
    const entry = pkg.documentTypes.find(d => d.id === type);
    workspace.documentTypes = workspace.documentTypes.filter(d => d.id !== type);
    workspace.documentTypes.push(entry);
    sources[type] = pkg.templates[entry.template];
    await fs.writeFile(path.join(root, 'templates', entry.template), sources[type]);
  }
  await fs.writeFile(file, JSON.stringify(workspace));
}
let ui;
const state = property => ui.evaluate("(await import('/web/modules/app-state.js')).appState." + property);
const check = expression => ui.evaluate('Boolean(' + expression + ')');
const visible = selector => check(ui.el(selector) + '?.checkVisibility()');
const filled = () => ui.evaluate("Array.from(document.querySelectorAll('#docFieldEditor .doc-field-input'), e => e.value)");
const choose = value => ui.setField(picker, value, 'change');

async function start(type, count) {
  const { click, value, setField, ready } = ui;
  if (await state('isEditing')) await click('#docEditBtn');
  await click('#docCreateBtn');
  await wait(async () => await state('isCreating') && !await state('isLoadingTemplate'), 'new document');
  if (await value('#docCreateTypeSelect') !== type) await setField('#docCreateTypeSelect', type, 'change');
  await wait(async () => !await state('isLoadingTemplate') && await value('#docSourceEditor') === sources[type], type + ' template');
  await click('#docEditFieldModeBtn');
  await ready(input(0));
  assert.equal((await filled()).length, count);
  await ready('#docFieldFill');
}

async function ask(model, prompt) {
  const { insert, ready, value, click, text } = ui;
  await ready(picker);
  assert.equal(await value(picker), '');
  assert.equal(await visible('#studioAssistantRead'), false);
  await insert(goal, prompt);
  await click('#studioAssistantRepair');
  await choose(model);
  assert.equal(await check(ui.el('#studioAssistantRepair') + '.checked'), false);
  assert.equal(await value(goal), prompt);
  assert.match(await text('#studioAssistantModel'), model.startsWith('lamp') ? /Lamp Lab/ : /Paper Lab/);
  await click('#studioAssistantSend');
  await ready(take);
  assert.equal(await visible('[data-action="quote"]'), false);
}
async function save(type, expected) {
  const { click, navigate, base, f } = ui;
  await click('#docEditSourceModeBtn');
  assert.equal(await ui.value('#docSourceEditor'), expected);
  await click('#docSaveBtn');
  await wait(async () => !await state('isCreating') && !await state('editHasUnsavedChanges') && !await state('isSaving'), type + ' saved');
  const docs = await state('docs');
  const active = await state('activePath');
  const saved = docs.find(doc => doc.category === type && doc.path === active);
  assert.ok(saved?.id, 'published ' + type);
  const file = getSourcePathKey(saved);
  assert.equal(await fs.readFile(path.join(f.root, file), 'utf8'), expected);
  await navigate(base, true);
  await wait(async () => (await state('docs')).some(d => d.id === saved.id && getSourcePathKey(d) === file), type + ' reopened');
  if (await state('activePath') !== active) {
    if (await check("document.querySelector('#docSidebarToggleBtn').getAttribute('aria-expanded') !== 'true'")) {
      await click('#docSidebarToggleBtn');
    }
    await click('#docList button[data-path=' + JSON.stringify(active) + ']');
    await wait(async () => await state('activePath') === active && await state('editBackendAvailable'), 'selected the saved document');
  }
  if (!await state('isEditing')) await click('#docEditBtn');
  await click('#docEditSourceModeBtn');
  await ui.ready('#docSourceEditor');
  assert.equal(await ui.value('#docSourceEditor'), expected);
  assert.equal(await state('editHasUnsavedChanges'), false);
  assert.equal((await state('docs')).find(d => d.path === active).id, saved.id);
  assert.equal(await visible(dialog), false);
  report.steps.push(type + ' saved explicitly, checked on disk and reopened with the same identity and exact source.');
  return path.join(f.root, file);
}

try {
  ui = await startAssistantBrowser(fixture, report, output, (t, root, env) =>
    serve(t, root, { ...env, VIENTO_SESSION_TOKEN: token }, 'tests/fixtures/leselang-workload-host.mjs'), prepare);
  const { call, f, click, ready, insert, base, key, value, evaluate, text, fits, focused, resize, locale } = ui;
  await call('Page.navigate', { url: base + '/__desktop/session/' + token });
  await ready('#studioAssistantBtn');
  // A prose document has no metadata fields. Its headings come from the
  // same parser as the editor, with no template-specific assistant code.
  const empty = await fingerprint(f.root);
  await start('outline', 5);
  assert.match(await text('#docFieldEditor .doc-field-hint'), /空章节/);
  await insert(input(0), '候潮');
  await insert(input(2), '两张船票，只能用一张。');
  await click('#docFieldFill');
  await ready('#assistantFieldsAll');
  await click('#assistantFieldsDialog input[value="1"]');
  await click('#assistantFieldsDialog input[value="0"]');
  await click(confirm);
  await ready(goal);
  await insert(goal, '扩写主题，选择叙事视角');
  await click('#studioAssistantLocalInputs');
  await click('#studioAssistantSend');
  await ready('#studioAssistantReply');
  const outlineCard = await value('#studioAssistantCard');
  assert.match(outlineCard, /叙事视角/);
  assert.doesNotMatch(outlineCard, /新建大纲|候潮|两张船票|主要冲突/);
  await insert('#studioAssistantReply', 'fn main(f1: string, f2: string) = studio.workload.fill(f1: concat(left: f1, right: "的人"), f2: "渡口守夜人的第一人称")');
  await click('#studioAssistantCheck');
  await ready(take);
  await fits('outline-review');
  await click(take);
  await ready(undo);
  assert.deepEqual(await filled(), ['候潮的人', '渡口守夜人的第一人称', '两张船票，只能用一张。', '', '']);
  assert.deepEqual(await fingerprint(f.root), empty);
  assert.equal(calls(), 0);
  await ui.shot('outline-fields');
  await save('outline', sources.outline.replace('## 主题', '## 主题\n\n候潮的人')
    .replace('## 叙事视角', '## 叙事视角\n\n渡口守夜人的第一人称').replace('## 主要冲突', '## 主要冲突\n\n两张船票，只能用一张。'));
  await click('#docEditFieldModeBtn');
  await ready(input(0));
  assert.deepEqual(await filled(), ['候潮的人', '渡口守夜人的第一人称', '两张船票，只能用一张。', '', '']);
  report.steps.push('Five literature sections used the same local slots. Two were accepted, a third retained manual text, and five reopened beneath the unchanged headings.');

  const before = await fingerprint(f.root);
  await start('character', 3);
  await insert(input(0), '原稿');
  await insert(input(2), '手写阵营');
  await click('#docFieldFill');
  await ready('#assistantFieldsAll');
  assert.equal(await check(ui.el(confirm) + '.disabled'), true);
  await key('Escape', 'Escape', 27);
  assert.equal(await focused(), 'docFieldFill');
  await click('#studioAssistantBtn');
  await insert(goal, '只留在这里的想法');
  await click('#studioAssistantFill');
  await ready('#assistantFieldsAll');
  await key('Escape', 'Escape', 27);
  await ready(goal);
  assert.equal(await focused(), 'studioAssistantFill');
  assert.equal(await value(goal), '只留在这里的想法');
  await click('#studioAssistantFill');
  const field = i => '#assistantFieldsDialog input[value="' + i + '"]';
  await click(field(1));
  await click(field(0));
  await fits('character-select');
  assert.equal(calls(), 0);
  await click(confirm);
  await ready(goal);
  assert.equal(await value(goal), '');
  await ask('paper/compact', '港口的引航员');
  assert.deepEqual(await filled(), ['原稿', '', '手写阵营']);
  assert.equal(calls(), 1);
  await fits('character-review');
  await choose('paper/writer');
  assert.equal(await visible(take), false);
  assert.match(await text('#studioAssistantLog'), /Paper Lab · Compact/);
  await insert(goal, '另一位引航员');
  await click('#studioAssistantSend');
  await ready(take);
  assert.match(await text('#studioAssistantLog'), /Paper Lab · Writer/);
  await click(take);
  await ready(undo);
  assert.deepEqual(await filled(), ['白川', '见习引航员', '手写阵营']);
  assert.equal(await focused(), 'docFieldValue-0');
  await insert(input(2), '北岸');
  await click(undo);
  assert.deepEqual(await filled(), ['原稿', '', '北岸']);
  await click('#docFieldFill');
  await click(field(0));
  await click(field(1));
  await click(confirm);
  await ask('paper/compact', '港口的引航员');
  await click(take);
  await ready(undo);
  assert.deepEqual(await filled(), ['星野澪', '引航员', '北岸']);
  await insert(input(1), '夜班引航员');
  assert.equal(await visible(undo), false);
  assert.ok(await state('editHasUnsavedChanges'));
  assert.deepEqual(await fingerprint(f.root), before);
  report.steps.push('Character fields selected in reverse order, legacy review withdrawn on model switch, whole batch undone without losing local edits, and author revised the next draft.');
  await save('character', sources.character.replace('名称：', '名称：星野澪').replace('定位：', '定位：夜班引航员').replace('所属阵营：', '所属阵营：北岸'));

  const afterCharacter = await fingerprint(f.root);
  await start('shot', 6);
  await locale('en');
  await click('#docFieldFill');
  await click('#assistantFieldsAll');
  await resize(390, 844);
  await fits('shot-select');
  await click(confirm);
  await fits('shot-intro');
  await ask('lamp/compact', '暮色中的码头');
  const firstVisible = () => check("document.querySelector('.assistant-batch-review tbody tr').getBoundingClientRect().top >= "
    + "document.querySelector('#studioAssistantBody').getBoundingClientRect().top - 1");
  await wait(firstVisible, 'review starts at first slot');
  assert.equal(await check("document.activeElement.matches('.assistant-batch-review')"), true);
  await key('Enter', 'Enter', 13);
  assert.ok(await visible(dialog));
  await fits('shot-narrow');
  await resize(1280, 990);
  await fits('shot-review');
  await click(take);
  await ready(undo);
  const values = ['S-07', '渡口', '中景', '平视', '缓慢推近', '6 秒'];
  assert.deepEqual(await filled(), values);
  await ui.shot('shot-fields');
  assert.deepEqual(await fingerprint(f.root), afterCharacter);
  assert.equal(calls(), 4);
  report.steps.push('A second provider with the same model id filled six storyboard slots at 390px without a document write.');
  let i = 0;
  const shotFile = await save('shot', sources.shot.replace(/：\n/g, () => '：' + values[i++] + '\n'));
  assert.equal(i, 6);

  // The same program must work with new local arguments and no new model.
  await locale('zh-CN');
  await click('#docEditFieldModeBtn');
  await ready(input(0));
  const afterShot = await fingerprint(f.root);
  const openPair = async () => {
    await click('#docFieldFill');
    await click(field(0));
    await click(field(1));
    await click(confirm);
    await ready('#studioAssistantLocalInputs');
    assert.ok(!await check(ui.el('#studioAssistantLocalInputs') + '.checked'));
  };
  await openPair();
  await click('#studioAssistantLocalInputs');
  await choose('paper/rules');
  assert.ok(!await check(ui.el('#studioAssistantLocalInputs') + '.checked'));
  await click('#studioAssistantLocalInputs');
  await insert(goal, '把镜头号加到场次开头，用间隔号隔开');
  await click('#studioAssistantSend');
  await ready(take);
  assert.match(await text('.assistant-batch-review'), /S-07 · 渡口/);
  await click('.assistant-trace summary');
  const rule = await text('.assistant-trace pre');
  assert.match(rule, /concat/);
  assert.doesNotMatch(rule, /渡口|S-07/);
  await ready('[data-action="copy-program"]');
  await fits('rule');
  await click(take);
  await ready(undo);
  assert.equal(await value(input(1)), 'S-07 · 渡口');
  await click(undo);
  await insert(input(0), 'S-08');
  await insert(input(1), '堤防');
  await openPair();
  await click('#studioAssistantLocalInputs');
  await insert(goal, '复用先前的规则');
  await click('#studioAssistantSend');
  await ready('#studioAssistantReply');
  assert.doesNotMatch(await value('#studioAssistantCard'), /堤防|S-08/);
  await insert('#studioAssistantReply', rule);
  await click('#studioAssistantCheck');
  await ready(take);
  assert.match(await text('.assistant-batch-review'), /S-08 · 堤防/);
  await fits('rule-replay');
  await click(take);
  await ready(undo);
  assert.equal(await value(input(1)), 'S-08 · 堤防');
  await click(undo);
  assert.equal(await value(input(1)), '堤防');
  assert.deepEqual(await fingerprint(f.root), afterShot);
  assert.equal(calls(), 5);
  report.steps.push('A program returned without seeing any values composed two local fields. Manual replay combined different unsaved values with the identical Lese source and no additional request.');

  // An external save cannot be silently adopted over a local draft.
  await locale('ja');
  await insert(input(1), '未保存の港');
  await click('#docFieldFill');
  await insert('#assistantFieldsDialog input[type="search"]', '运镜');
  await click('#assistantFieldsAll');
  await resize(320, 568);
  await fits('manual-select');
  await click(confirm);
  await insert(goal, '静かな動きに');
  await key('Enter', 'Enter', 13, 2);
  await ready('#studioAssistantReply');
  assert.doesNotMatch(await value('#studioAssistantCard'), /未保存の港|S-07|缓慢推近|documents\/|sha256/);
  assert.match(await value('#studioAssistantCard'), /运镜/);
  await click('#studioAssistantStop');
  assert.equal(await value(goal), '静かな動きに');
  await click('#studioAssistantSend');
  await ready('#studioAssistantReply');
  await insert('#studioAssistantReply', 'fn main() = studio.workload.fill(f1: "ゆっくり引く")');
  await click('#studioAssistantCheck');
  await ready(take);
  await fits('manual-review');
  assert.equal(await check(ui.el(take) + '.getBoundingClientRect().bottom <= innerHeight'), true);
  await click('#studioAssistantRevise');
  assert.equal(await value(goal), '静かな動きに');
  assert.equal(await visible(take), false);
  await click('#studioAssistantSend');
  await ready('#studioAssistantReply');
  await insert('#studioAssistantReply', 'fn main() = studio.workload.fill(f1: "定点撮影")');
  await click('#studioAssistantCheck');
  await ready(take);
  const external = (await fs.readFile(shotFile, 'utf8')) + '\n外部の追記。\n';
  await fs.writeFile(shotFile, external);
  await click(take);
  await ready('#studioAssistantLog article:last-child[data-phase="failed"]');
  assert.match(await text('#studioAssistantLog'), /元ファイルのバージョン/);
  assert.equal(await visible(take), false);
  await fits('manual-conflict');
  await key('Escape', 'Escape', 27);
  assert.ok(await state('editHasUnsavedChanges'));
  assert.equal(await value(input(1)), '未保存の港');
  assert.equal(await value(input(4)), '缓慢推近');
  assert.equal(await fs.readFile(shotFile, 'utf8'), external);
  assert.equal(calls(), 5);
  report.steps.push('A Japanese manual visit at 320px stopped and resumed without sending anything. A later on-disk edit prevented adoption, preserving both the external version and unsaved local draft.');
  assert.deepEqual(report.errors, []);
  assert.equal(report.posts.filter(([url]) => ['/api/world/commands', '/api/leselang/apply'].includes(url)).length, 0);
  assert.equal(report.posts.filter(([,scope,step]) => scope === 'workload-draft' && step === 'check').length, 9);
  assert.equal(report.posts.filter(([url]) => url === '/api/doc').length, 3);
  ui.verifySource();
  report.status = 'passed';
  console.log('Template workflow verified', output);
} catch (error) {
  report.status = 'failed';
  report.failure = error.message;
  await ui?.shot('failure').catch(() => {});
  throw error;
} finally {
  await fs.writeFile(path.join(output, 'workload.json'), JSON.stringify(report, null, 2) + '\n');
  for (const cleanup of after.reverse()) await cleanup();
}
