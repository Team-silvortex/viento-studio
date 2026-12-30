// Ordinary author workflow with a throwaway project and the local Rust VM.
// No model adapter is attached. The second program is entered by hand.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getSourcePathKey } from '../../engine/editor-workspace.mjs';
import { PROJECT_TEMPLATE_CATALOG } from '../lib/project-layout.mjs';
import { startAssistantBrowser } from './helpers/leselang-assistant-browser.mjs';
import { preparedBrowserHost } from './helpers/prepared-editor-runtime.mjs';
import { wait } from './helpers/world-build-browser.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';

const output = path.resolve(process.env.VIENTO_ASSISTANT_OUTPUT || '/tmp/viento-template-rules-' + Date.now());
assert.ok(output.startsWith('/tmp/') && await fs.realpath(path.dirname(output)) === path.dirname(output));
await fs.mkdir(output, { mode: 0o700 });
const after = [], fixture = { after: fn => after.push(fn) };
const report = { status: 'running', steps: [], errors: [], posts: [], apiResponses: {} };
const injectReadLimit = process.env.VIENTO_TEST_TEMPLATE_LIMIT === '1';
const pkg = PROJECT_TEMPLATE_CATALOG.templates.find(pkg => pkg.packageId === 'org.viento.software-design');
const type = pkg.documentTypes.find(row => row.id === 'verification');
const seed = pkg.templates[type.template], [first] = type.fieldRules;
const program = 'fn main(f1: string, f2: string) =\n  studio.workload.fill(f1: concat(left: "Review · ", right: f2), f2: f2)';
const handmade = 'fn main(f1: string) = studio.workload.keep(note: "Checked here")';
const posts = name => report.posts.filter(([url]) => url === name).length;
const checks = () => report.posts.filter(([, scope, step]) => scope === 'workload-draft' && step === 'check').length;
const field = i => '#docFieldValue-' + i;
const rules = '#docFieldRules', panel = '#docFieldRule', title = '#docFieldRuleTitle', take = '#docFieldRuleTake';
const picker = '#templateRulePicker', choice = '#templateRuleChoice', grant = '#templateRuleGrant', launch = '#templateRuleStart';
const stop = '#docFieldRuleStop', settings = '#projectSettingsDialog';
let ui, manifestPath;
async function prepare({ root }) {
  manifestPath = path.join(root, 'workspace.json');
  const workspace = JSON.parse(await fs.readFile(manifestPath));
  workspace.name = 'Harbor · Rule lab';
  workspace.documentTypes.push(type);
  await fs.writeFile(path.join(root, 'templates', type.template), seed);
  await fs.writeFile(manifestPath, JSON.stringify(workspace));
}
const readManifest = async () => JSON.parse(await fs.readFile(manifestPath));
const readRules = async () => (await readManifest()).documentTypes.find(t => t.id === type.id).fieldRules;
try {
  const host = await preparedBrowserHost(report);
  ui = await startAssistantBrowser(fixture, report, output, host?.start, prepare, { deferPinnedWorker: true });
  const { f, base, click, key, el, text, value, insert, ready, focused, evaluate, locale, resize, shot, setField, navigate } = ui;
  const state = prop => evaluate("(await import('/web/modules/app-state.js')).appState." + prop);
  const visible = selector => evaluate('!!' + el(selector) + '?.checkVisibility()');
  const disabled = selector => evaluate(el(selector) + '.disabled');
  const phase = name => wait(() => evaluate(el(panel) + '?.dataset.phase === ' + JSON.stringify(name)), name);
  async function typeIntoView(index, value, result) {
    const input = field(index);
    const settled = () => evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))');
    await settled();
    await evaluate(el(input) + '.scrollIntoView({block:"center"})');
    await settled();
    await click(input);
    const sample = `((e) => {
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2;
      const hit = y => document.elementFromPoint(x, y) === e;
      const panel = e.closest('.doc-edit-panel');
      const moving = panel.getAnimations({ subtree: true }).map(a => a.transitionProperty)
        .filter(p => p && /^(padding-|min-height|font-size|line-height)/.test(p));
      return { moving: [...new Set(moving)].sort(), toolbar: panel.querySelector('.doc-edit-toolbar').getBoundingClientRect().height,
        top: r.top, bottom: r.bottom, visible: hit(r.top + 4) && hit(r.bottom - 4),
        scroll: [e.closest('.doc-field-editor').scrollTop, e.closest('.content-frame').scrollTop],
        focused: document.activeElement === e, caret: [e.selectionStart, e.selectionEnd] };
    })(${el(input)})`;
    const before = await evaluate(sample);
    assert.ok(before.visible && before.focused, JSON.stringify(before));
    await evaluate(`(() => {
      const panel = ${el(panel)}, steps = [];
      const observer = new MutationObserver(() => steps.push({ phase: panel.dataset.phase, ...${sample} }));
      observer.observe(panel, { attributes: true, attributeFilter: ['data-phase'] });
      window.finishTypingTrace = () => { observer.disconnect(); delete window.finishTypingTrace; return steps; };
    })()`);
    await insert(input, value);
    await phase(result);
    await settled();
    const after = await evaluate(sample);
    const receipt = { width: await evaluate('innerWidth'), result, before, steps: await evaluate('finishTypingTrace()'), after };
    (report.typing ??= []).push(receipt);
    assert.deepEqual(before.moving, [], JSON.stringify(receipt));
    assert.deepEqual(receipt.steps.map(step => step.phase), ['pending', 'checking', result]);
    for (const step of [...receipt.steps, after]) {
      assert.deepEqual(step.moving, [], JSON.stringify(receipt));
      assert.ok(step.visible && step.focused && Math.abs(step.top - before.top) <= 1, JSON.stringify(receipt));
      assert.deepEqual(step.caret, [value.length, value.length]);
    }
  }
  async function fits(selector, name) {
    await shot(name);
    const overflow = await evaluate("Array.from(document.querySelectorAll(" + JSON.stringify(selector + ', ' + selector + ' *') + ")," +
      "e => e.checkVisibility() && e.clientWidth && !['TEXTAREA','INPUT','SELECT'].includes(e.tagName) && e.scrollWidth > e.clientWidth + 1" +
      " ? [e.id || e.className, e.clientWidth, e.scrollWidth] : null).filter(Boolean)");
    assert.deepEqual(overflow, [], name);
  }
  async function openFields() {
    await click('#docEditFieldModeBtn');
    await ready(rules);
    assert.equal(await visible(panel), false);
  }
  async function create(content, category = type.id, template = seed) {
    if (await state('isEditing')) await click('#docEditBtn');
    await click('#docCreateBtn');
    await wait(async () => await state('isCreating') && !await state('isLoadingTemplate'), 'creation form');
    if (await value('#docCreateTypeSelect') !== category) await setField('#docCreateTypeSelect', category, 'change');
    await wait(async () => !await state('isLoadingTemplate') && await value('#docSourceEditor') === template, 'template loaded');
    if (content) await insert('#docSourceEditor', content);
    await openFields();
  }
  async function start(id = first.id) {
    await click(rules);
    assert.equal(await disabled(launch), true);
    assert.equal(await evaluate(el(grant) + '.checked'), false);
    if (await value(choice) !== id) await setField(choice, id, 'change');
    await click(grant);
    await click(launch);
    await ready(panel);
    assert.equal(await visible(rules), false);
    assert.equal(await visible('#docFieldFill'), false);
  }
  async function save(expected, category = type.id) {
    await click('#docEditSourceModeBtn');
    await ready('#docSourceEditor');
    assert.equal(await value('#docSourceEditor'), expected);
    await click('#docSaveBtn');
    await wait(async () => !await state('isCreating') && !await state('editHasUnsavedChanges') && !await state('isSaving'), 'save');
    const active = await state('activePath');
    const doc = (await state('docs')).find(item => item.path === active && item.category === category);
    assert.ok(doc?.id);
    const file = path.join(f.root, getSourcePathKey(doc));
    assert.equal(await fs.readFile(file, 'utf8'), expected);
    return { file, active, id: doc.id };
  }
  async function reopen(saved) {
    await navigate(base, true);
    await wait(async () => (await state('docs')).some(doc => doc.id === saved.id), 'saved document appeared');
    if (await state('activePath') !== saved.active) {
      if (await evaluate(el('#docSidebarToggleBtn') + ".getAttribute('aria-expanded') !== 'true'")) await click('#docSidebarToggleBtn');
      await click('#docList button[data-path=' + JSON.stringify(saved.active) + ']');
      await wait(async () => await state('activePath') === saved.active && await state('editBackendAvailable'), 'saved document selected');
    }
    if (!await state('isEditing')) await click('#docEditBtn');
    await openFields();
  }
  async function projectTypes() {
    await click('#projectSettingsBtn');
    await ready('#projectTypeList');
    await setField('#projectTypeList', type.id, 'change');
    if (!await evaluate(el('#projectTemplateRules') + '.open')) await click('#projectTemplateRules summary');
    await ready('#projectRuleAdd');
  }
  if (host) await host.open(ui);
  else await navigate(base);
  await wait(async () => await state('editBackendAvailable') && await state('activePath'), 'editable project ready');
  await resize(1280, 920);
  await locale('en');
  const original = await fingerprint(f.root);
  if (ui.stageWorker) {
    await projectTypes();
    await click('.project-rule-test');
    const result = '.project-rule-result';
    await wait(async () => await visible(result) && /local Lese runtime/i.test(await text(result)), 'missing runtime in settings');
    assert.equal(await value('#projectTemplateContent'), seed);
    await click('#projectSettingsClose');
    await wait(async () => !await visible(settings), 'unchanged settings closed');
  }
  await create();
  assert.equal(checks(), 0);
  assert.equal(await visible('#docFieldFill'), true);
  await click(rules);
  assert.equal(await focused(), choice.slice(1));
  for (const selector of [choice, grant]) {
    assert.equal(await evaluate('getComputedStyle(' + el(selector) + ').colorScheme'), 'dark');
  }
  assert.equal(await text(picker + ' pre'), first.source);
  assert.match(await text('.template-rule-slots'), /f1 · 对象.*f2 · 名称/);
  await fits(picker, 'picker');
  await key('Escape', 'Escape', 27);
  await wait(async () => !await visible(picker), 'cancel');
  assert.equal(await focused(), rules.slice(1));
  assert.equal(checks(), 0);
  await start();
  if (ui.stageWorker) {
    await phase('failed');
    assert.match(await text('#docFieldRuleStatus'), /local Lese runtime/i);
    assert.equal(checks(), 0);
    const visits = posts('/api/leselang/run');
    await insert(field(2), '手写保留');
    await wait(async () => await value(field(2)) === '手写保留', 'manual draft while offline');
    assert.equal(await evaluate(el(panel) + '.dataset.phase'), 'failed');
    assert.deepEqual(await fingerprint(f.root), original);
    await fits('#docFieldEditor', 'unavailable');
    await ui.stageWorker();
    assert.equal(posts('/api/leselang/run'), visits);
    await click('#docFieldRuleCheck');
    report.steps.push('With an empty cache both settings and Fields explained the missing runtime. Typing preserved a handwritten value without another request. Retried explicitly after staging the pinned worker in the disposable cache.');
  }
  await phase('keep');
  assert.match(await text(title), /按对象命名验证/);
  await resize(1100, 825);
  await typeIntoView(1, '晨雾', 'review');
  await resize(1280, 920);
  await click('#docFieldRuleJump');
  await fits('#docFieldEditor', 'preview');
  await click(take);
  await phase('applied');
  assert.equal(await value(field(0)), '验证 · 晨雾');
  await click('#docFieldRevert');
  await phase('review');
  assert.equal(await value(field(0)), '新建验证');
  await resize(390, 736);
  await typeIntoView(0, '手写', 'keep');
  assert.match(await text('#docFieldRuleStatus'), /保留已有/);
  assert.equal(await visible(take), false);
  await typeIntoView(0, '新建验证', 'review');
  await resize(1280, 920);
  await click(take);
  await phase('applied');
  await click(stop);
  assert.equal(await focused(), rules.slice(1));
  assert.deepEqual(await fingerprint(f.root), original);
  const expected = seed.replace('新建验证', '"验证 · 晨雾"').replace('对象: ""', '对象: "晨雾"')
    .replace('预期结果: ""', ui.stageWorker ? '预期结果: "手写保留"' : '预期结果: ""');
  const saved = await save(expected);
  const prior = checks();
  await reopen(saved);
  assert.equal(await value(field(0)), '验证 · 晨雾');
  assert.equal(checks(), prior);
  report.steps.push('Created a verification from the starter, inspected its code and ordered slots, cancelled by keyboard, opted in locally, previewed, took, undid and preserved a handwritten name. Only Save wrote bytes. Reopening left the rule off.');

  await click('#docFieldFill');
  for (const i of [0, 1]) await click('#assistantFieldsDialog input[value="' + i + '"]');
  await click('#assistantFieldsConfirm');
  await click('#studioAssistantLocalInputs');
  await insert('#studioAssistantGoal', 'Use a review label');
  await click('#studioAssistantSend');
  await insert('#studioAssistantReply', program);
  await click('#studioAssistantCheck');
  await click('#studioAssistantFollowFields');
  await phase('review');
  await click('.field-rule-source summary');
  await click('#docFieldRuleStage');
  assert.equal(await disabled('#docFieldRuleStage'), true);
  await click(stop);
  assert.deepEqual(await readRules(), [first]);
  assert.equal(await fs.readFile(saved.file, 'utf8'), expected);
  await projectTypes();
  const builtin = '.project-rule:first-child ';
  const trial = async (row, expected) => {
    await click(row + '.project-rule-test');
    await wait(async () => await visible(row + '.project-rule-result') && expected.test(await text(row + '.project-rule-result')), 'local test ' + expected);
  };
  const sample = seed.replace('对象: ""', '对象: "沙洲"');
  await insert('#projectTemplateContent', sample);
  // Hold a real response after the worker finishes. Stopping must invalidate
  // the view even if the host has already sealed a successful receipt.
  ui.paused.length = 0;
  await ui.call('Fetch.enable', { patterns: [{ urlPattern: base + '/api/leselang/run', requestStage: 'Response' }] });
  const beforeStop = checks();
  try {
    await click(builtin + '.project-rule-test');
    await wait(() => ui.paused.length === 1, 'trial inspection');
    await ui.call('Fetch.continueRequest', { requestId: ui.paused[0].requestId });
    await wait(() => ui.paused.length === 2, 'trial receipt');
    assert.equal(ui.paused[1].responseStatusCode, 200);
    assert.equal(checks(), beforeStop + 1);
    await click(builtin + '.project-rule-test');
  } finally { await ui.call('Fetch.disable'); }
  assert.equal(await visible(builtin + '.project-rule-result'), false);
  assert.equal(await value('#projectTemplateContent'), sample);
  assert.deepEqual(await readRules(), [first]);
  report.steps.push('Stopped a sample with a successful worker response still in transit. It left no result, changed value or saved declaration.');
  await trial(builtin, /验证 · 沙洲/);
  assert.equal(checks(), beforeStop + 2);
  assert.equal(await value('#projectTemplateContent'), sample);
  await fits(settings, 'sample');
  await insert('#projectTemplateContent', seed);
  assert.equal(await visible(builtin + '.project-rule-result'), false);
  await click('#projectRuleUse');
  const staged = '.project-rule:nth-child(2) ';
  await ready(staged + '.project-rule-program');
  assert.equal(await value(staged + '.project-rule-program'), program);
  assert.doesNotMatch(await text(staged + '.project-rule-params'), /晨雾/);
  await insert(staged + '.project-rule-label', 'Review title');
  await insert(staged + '.project-rule-id', 'review-title');
  await click('#projectRuleAdd');
  const third = '.project-rule:nth-child(3) ';
  await ready(third + '.project-rule-label');
  await insert(third + '.project-rule-label', 'Manual check');
  await insert(third + '.project-rule-id', 'manual-check');
  await setField(third + '.project-rule-fields', JSON.stringify(['对象']), 'change');
  await click(third + '.project-rule-bind');
  const invalid = 'fn main(f1: string) =\n  bind(note: "雪🚉", body: studio.workload.absent())';
  await insert(third + '.project-rule-program', invalid);
  await click(third + '.project-rule-test');
  await wait(async () => await visible(third + '.project-rule-result') && !/正在|Testing|ローカルでテスト中/.test(await text(third + '.project-rule-result')), 'compiler diagnostic');
  report.compilerDiagnostic = await text(third + '.project-rule-result');
  assert.match(report.compilerDiagnostic, /studio\.workload\.absent/);
  await click(third + '.project-rule-locate');
  assert.equal(await evaluate('document.activeElement === ' + el(third + '.project-rule-program')), true);
  report.errorSelection = await evaluate('document.activeElement.value.slice(document.activeElement.selectionStart, document.activeElement.selectionEnd)');
  assert.match(report.errorSelection, /^studio\.workload\.absent(?:\(\))?$/);
  assert.equal(await value(third + '.project-rule-program'), invalid);
  assert.deepEqual(await readRules(), [first]);
  await insert(third + '.project-rule-program', handmade);
  assert.equal(await visible(third + '.project-rule-result'), false);
  await trial(third, /Checked here/);
  await fits(settings, 'author');
  const trials = checks();
  await click('#projectTemplatePreview');
  await wait(async () => await visible('#projectTemplatePreviewPanel') && !await disabled('#projectTemplateSave'), 'checked paths');
  assert.deepEqual(await readRules(), [first]);
  await click('#projectTemplateSave');
  await wait(async () => (await readRules()).length === 3 && !await disabled('#projectSettingsClose'), 'saved rules');
  const persisted = await readRules();
  assert.equal(checks(), trials);
  assert.equal(persisted[1].source, program);
  assert.deepEqual(persisted[1].slots.map(slot => slot.path), [['名称'], ['对象']]);
  assert.deepEqual(persisted[2].slots, [{ path: ['对象'], kind: 'string' }]);
  assert.doesNotMatch(JSON.stringify(persisted), /晨雾|allowDraft|localInputs|session|arguments/);
  // Different format, different names, reversed input order. Copying only
  // becomes possible after the author resolves both distinct arguments.
  await setField('#projectTypeList', 'story', 'change');
  const storySeed = '# 故事模板\n\n## 场景\n夜航\n\n## 送审标题\n暂定\n';
  await insert('#projectTemplateContent', storySeed);
  await click('#projectTemplateRules > summary');
  await click('#projectRuleReuse > summary');
  await setField('#projectRuleFrom', 'verification/review-title', 'change');
  await click('#projectRuleMatch');
  const target = n => '.project-rule-targets label:nth-child(' + n + ') select';
  await ready(target(1));
  assert.equal(await value(target(1)), '');
  assert.equal(await disabled('#projectRuleCopy'), true);
  await setField(target(1), JSON.stringify(['场景']), 'change');
  await setField(target(2), JSON.stringify(['场景']), 'change');
  assert.equal(await disabled('#projectRuleCopy'), true);
  await insert('#projectTemplateContent', storySeed + '\n');
  assert.equal(await visible('#projectRuleCopy'), false);
  await insert('#projectTemplateContent', storySeed);
  await click('#projectRuleMatch');
  await ready(target(1));
  await setField(target(1), JSON.stringify(['送审标题']), 'change');
  await setField(target(2), JSON.stringify(['场景']), 'change');
  await ready('#projectRuleCopy');
  await resize(390, 736);
  await evaluate(el('#projectRuleCopy') + '.scrollIntoView({block:"nearest"})');
  await fits(settings, 'remap');
  await click('#projectRuleCopy');
  assert.equal(await value(builtin + '.project-rule-program'), program);
  assert.equal(checks(), trials);
  await insert(builtin + '.project-rule-label', '故事送审名');
  await trial(builtin, /Review · 夜航/);
  assert.equal(await value('#projectTemplateContent'), storySeed);
  await fits(settings, 'remapped');
  await resize(320, 640);
  await evaluate(el(builtin + '.project-rule-result') + '.scrollIntoView({block:"center"})');
  await fits(settings, 'compact');
  await resize(1280, 920);
  const storyType = async () => (await readManifest()).documentTypes.find(row => row.id === 'story');
  assert.equal((await storyType()).fieldRules, undefined);
  await click('#projectTemplateSave');
  await wait(async () => (await storyType()).fieldRules?.length === 1 && !await disabled('#projectSettingsClose'), 'copied rule');
  assert.deepEqual((await storyType()).fieldRules[0], { id: 'review-title', label: '故事送审名', source: program,
    format: 'sections', slots: [{ path: ['送审标题'], kind: 'string' }, { path: ['场景'], kind: 'string' }] });
  assert.deepEqual(await readRules(), persisted);
  assert.equal(await fs.readFile(saved.file, 'utf8'), expected);
  await click('#projectSettingsClose');
  await wait(async () => !await visible(settings) && !await state('isConfiguringProject'), 'closed settings');
  report.steps.push('Tested unsaved defaults, a compiler failure and a corrected program locally. Editing retired the trial. Staged a manually verified program and saved three declarations without values or grants. Parse preview and save never ran Lese.');
  report.steps.push('Copied a YAML rule to Markdown sections on another type. Duplicate targets were blocked and changing the template retired the mapping. Tested the new name and mapping on a narrow screen. The original rule stayed intact.');

  const beforeStory = checks();
  await create(undefined, 'story', storySeed);
  assert.equal(checks(), beforeStory);
  await start('review-title');
  await phase('review');
  assert.match(await text(title), /故事送审名/);
  const pause = '#docFieldRulePause', heldTitle = '#docFieldRulePreserve input[value="f1"]';
  await click(pause);
  await phase('paused');
  await click(heldTitle);
  await insert(field(0), '初雪');
  assert.equal(await visible(take), false);
  await click(pause);
  await phase('unchanged');
  assert.equal(await value(field(1)), '暂定');
  assert.match(await text('.field-rule-held'), /f1 · 送审标题/);
  await click(pause);
  assert.ok(await evaluate(el(heldTitle) + '.checked'));
  await click(heldTitle);
  await click('#docFieldRulePreserve input[value="f2"]');
  await click(pause);
  await wait(async () => await visible(take) && /Review · 初雪/.test(await text('.field-rule-diff')), 'rebound story fields');
  assert.match(await text('.field-rule-held'), /f2 · 场景/);
  report.steps.push('The named rule used its mapped slot order. Protecting the title suppressed the offer. Returning the title while retaining the new scene produced a fresh review without remapping.');
  await fits('#docFieldEditor', 'story');
  await click(take);
  await phase('applied');
  await click(stop);
  const story = storySeed.replace('夜航', '初雪').replace('暂定', 'Review · 初雪');
  const savedStory = await save(story, 'story');
  const afterStory = checks();
  await reopen(savedStory);
  assert.equal(checks(), afterStory);
  assert.equal(await value(field(1)), 'Review · 初雪');
  report.steps.push('Created a story from the second type, opted in separately and edited the scene. The copied program suggested a new review heading, which was accepted, saved and reopened with no active grant.');

  const before = checks();
  const other = '# Another layout\n对象: "旅程"\n备注: "保留"  # exact\n名称: "自定"\n';
  await create(other);
  const sidebarExpanded = () => evaluate(el('#docSidebarToggleBtn') + ".getAttribute('aria-expanded')");
  const wideSidebar = await sidebarExpanded();
  await locale('ja');
  await resize(390, 736);
  await fits('#docFieldEditor', 'toolbar');
  await click(rules);
  await click(grant);
  await setField(choice, 'review-title', 'change');
  assert.equal(await evaluate(el(grant) + '.checked'), false);
  assert.equal(await disabled(launch), true);
  await fits(picker, 'narrow');
  assert.equal(checks(), before);
  await click(grant);
  await click(launch);
  await phase('review');
  assert.match(await text('.field-rule-diff'), /Review · 旅程/);
  await click(take);
  await phase('applied');
  assert.equal(await value(field(2)), 'Review · 旅程');
  assert.equal(await value(field(1)), '保留');
  assert.equal(await value(field(0)), '旅程');
  await click(stop);
  await start('manual-check');
  await phase('keep');
  assert.match(await text('#docFieldRuleStatus'), /Checked here/);
  await click(stop);
  await resize(1280, 920);
  assert.equal(await sidebarExpanded(), wideSidebar);
  const final = other.replace('自定', 'Review · 旅程');
  const saved2 = await save(final);
  assert.notEqual(saved2.id, saved.id);
  assert.equal(await fs.readFile(saved.file, 'utf8'), expected);
  const count = checks();
  await reopen(saved2);
  assert.equal(checks(), count);
  assert.equal(await value(field(2)), 'Review · 旅程');
  report.steps.push('Changing the rule cleared the grant. The staged rule ran on another file with reversed slots and an extra field. The new rule kept the draft. Both exact files reopened independently.');

  await locale('zh-CN');
  await insert(field(0), '手动草稿');
  await start('review-title');
  await phase('review');
  // A separate fault run exercises a transient read failure at the final
  // handoff. Ordinary source and desktop walkthroughs use the real server.
  if (injectReadLimit) {
    const beforeLimit = checks();
    ui.paused.length = 0;
    await ui.call('Fetch.enable', { patterns: [{ urlPattern: base + '/api/doc?path=*', requestStage: 'Request' }] });
    try {
      await click(take);
      await wait(() => ui.paused.length === 1, 'final baseline read');
      const { requestId, request } = ui.paused[0];
      assert.equal(request.method, 'GET');
      assert.equal(new URL(request.url).pathname, '/api/doc');
      await ui.call('Fetch.fulfillRequest', { requestId, responseCode: 429,
        responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Retry-After', value: '1' }],
        body: Buffer.from(JSON.stringify({ ok: false, error: 'too many requests', errorCode: 'rate_limited', retryAfterSeconds: 1 })).toString('base64') });
      await phase('failed');
    } finally { await ui.call('Fetch.disable'); }
    assert.match(await text('#docFieldRuleStatus'), /稍后手动重试/);
    assert.equal(await value(field(2)), 'Review · 旅程');
    await insert(field(0), '手动草稿更新');
    assert.equal(await evaluate(el(panel) + '.dataset.phase'), 'failed');
    assert.equal(checks(), beforeLimit);
    assert.equal(await fs.readFile(saved2.file, 'utf8'), final);
    await fits('#docFieldEditor', 'limited');
    await click('#docFieldRuleCheck');
    await phase('review');
    assert.equal(checks(), beforeLimit + 1);
    assert.match(await text('.field-rule-diff'), /Review · 手动草稿更新/);
    report.steps.push('Injected one HTTP 429 on the final baseline read. No adoption or automatic retry occurred. A manual retry checked the newest draft once.');
  }
  const external = await readManifest();
  external.documentTypes.find(t => t.id === type.id).fieldRules[1].source = handmade;
  await fs.writeFile(manifestPath, JSON.stringify(external));
  const calls = checks();
  await click(take);
  await phase('failed');
  assert.match(await text('#docFieldRuleStatus'), /模板规则或文档归属/);
  assert.equal(await visible('#docFieldRuleCheck'), false);
  assert.equal(await value(field(0)), injectReadLimit ? '手动草稿更新' : '手动草稿');
  assert.equal(await value(field(2)), 'Review · 旅程');
  assert.equal(await fs.readFile(saved2.file, 'utf8'), final);
  assert.equal(checks(), calls);
  await fits('#docFieldEditor', 'conflict');
  await click(stop);
  await click('#docEditSourceModeBtn');
  await insert('#docSourceEditor', '对象: 9\n名称: "保留"\n');
  await openFields();
  await click(rules);
  assert.equal(await disabled(grant), true);
  assert.match(await text(picker + ' [role=status]'), /f1.*类型/);
  await click('#templateRuleCancel');
  assert.equal(checks(), calls);
  report.steps.push('An external program change between preview and adoption blocked the old result without retry. A number in place of a text slot disabled activation before dispatch.');
  report.totals = { modelRequests: posts('/__desktop/assistant/reply'), localChecks: checks(),
    documentSaves: posts('/api/doc'), templateSaves: posts('/api/project') };
  assert.equal(report.totals.modelRequests, 0);
  assert.equal(report.totals.documentSaves, 3);
  assert.equal(await fs.readFile(savedStory.file, 'utf8'), story);
  assert.equal(report.totals.templateSaves, 2);
  assert.deepEqual(Object.fromEntries(Object.entries(report.apiResponses).filter(([key]) => key.startsWith('429 '))),
    injectReadLimit ? { '429 /api/doc': 1 } : {}, 'Unexpected request limit');
  assert.deepEqual(report.errors, []);
  ui.verifySource();
  await host?.verify();
  report.status = 'passed';
  console.log('Template field rules verified', output, report.totals);
} catch (error) {
  report.status = 'failed';
  report.failure = error.message;
  report.focus = await ui?.focused().catch(() => '');
  report.problem = await ui?.evaluate("document.querySelector('#docFieldRuleStatus')?.textContent").catch(() => '');
  report.trialMessage = await ui?.evaluate("document.querySelector('.project-rule-result:not([hidden])')?.textContent").catch(() => '');
  await ui?.shot('failure').catch(() => {});
  throw error;
} finally {
  await fs.writeFile(path.join(output, 'template-rules.json'), JSON.stringify(report, null, 2) + '\n');
  for (const cleanup of after.reverse()) await cleanup();
}
