// From the ordinary Fields toolbar to an offline answer, local preview,
// handoff, undo, explicit Save and a fresh read of a throwaway workspace.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { getSourcePathKey } from '../../engine/editor-workspace.mjs';
import { serve } from './helpers.mjs';
import { startAssistantBrowser } from './helpers/leselang-assistant-browser.mjs';
import { wait } from './helpers/world-build-browser.mjs';
import { fingerprint } from './helpers/world-behavior-create-fixture.mjs';

const output = path.resolve(process.env.VIENTO_ASSISTANT_OUTPUT || '/tmp/viento-live-rule-' + Date.now());
assert.ok(output.startsWith('/tmp/') && await fs.realpath(path.dirname(output)) === path.dirname(output));
await fs.mkdir(output, { mode: 0o700 });
const token = randomUUID(), after = [];
const fixture = { after: fn => after.push(fn) };
const original = '\uFEFF# Harbor exhibition\r\n\r\nCode: \r\nTitle: 晨雾\r\nLabel: \r\nCopies: 2\r\nNotes: Reserved\r\n\r\n'
  + 'Display: Guide #1\r\nVisible: true\r\nLevel: 1\r\n\r\nKeep this.  \r\n';
const program = await fs.readFile(new URL('./fixtures/leselang-field-label.lese', import.meta.url), 'utf8');
const guide = await fs.readFile(new URL('./fixtures/leselang-visible-guide.lese', import.meta.url), 'utf8');
const digest = text => createHash('sha256').update(text).digest('hex');
const report = { status: 'running', ruleSha256: digest(program), guideSha256: digest(guide), steps: [], errors: [], posts: [] };
const posts = url => report.posts.filter(([key]) => key === url).length;
const models = () => posts('/__desktop/assistant/reply');
const checks = () => report.posts.filter(([, scope, step]) => scope === 'workload-draft' && step === 'check').length;
const field = i => '#docFieldValue-' + i;
const panel = '#docFieldRule', status = '#docFieldRuleStatus', follow = '#studioAssistantFollowFields';
const take = '#docFieldRuleTake', undo = '#docFieldRevert', fill = '#docFieldFill';
let ui;
try {
  ui = await startAssistantBrowser(fixture, report, output, (t, root, env) =>
    serve(t, root, { ...env, VIENTO_SESSION_TOKEN: token }, 'tests/fixtures/leselang-workload-host.mjs'),
  f => fs.writeFile(f.file, original));
  const { f, call, click, key, el, text, value, insert, ready, focused, evaluate, locale, resize, shot } = ui;
  const state = property => evaluate("(await import('/web/modules/app-state.js')).appState." + property);
  const visible = selector => evaluate('!!' + el(selector) + '?.checkVisibility()');
  const reachable = selector => evaluate('((e) => { const r=e.getBoundingClientRect(); return e.contains(document.elementFromPoint(' +
    'r.left + r.width / 2, r.top + r.height / 2)); })(' + el(selector) + ')');
  const phase = name => wait(() => evaluate(el(panel) + '?.dataset.phase === ' + JSON.stringify(name)), name);
  const fits = async name => {
    await shot(name);
    const overflow = await evaluate("Array.from(document.querySelectorAll('.content-frame, .doc-meta, .doc-edit-panel, .doc-edit-toolbar, .doc-edit-mode-bar, #docFieldEditor, #docFieldEditor *'), " +
      "e => e.checkVisibility() && e.clientWidth && !['TEXTAREA','INPUT'].includes(e.tagName) && e.scrollWidth > e.clientWidth+1" +
      " ? [e.id || e.className, e.clientWidth, e.scrollWidth] : null).filter(Boolean)");
    assert.deepEqual(overflow, [], name);
  };
  const open = async () => {
    await ready('#studioAssistantBtn');
    await wait(() => state('editBackendAvailable'), 'editor');
    const saved = (await state('docs')).find(d => getSourcePathKey(d) === path.relative(f.root, f.file));
    assert.ok(saved?.id);
    if (await state('activePath') !== saved.path) {
      if (await evaluate(el('#docSidebarToggleBtn') + ".getAttribute('aria-expanded') !== 'true'")) await click('#docSidebarToggleBtn');
      await click('#docList button[data-path=' + JSON.stringify(saved.path) + ']');
      await wait(async () => await state('activePath') === saved.path && await state('editBackendAvailable'), 'selected document');
    }
    if (!await state('isEditing')) await click('#docEditBtn');
    await click('#docEditFieldModeBtn');
    await ready(fill);
    return saved.id;
  };
  const link = async (model, source = program) => {
    await click(fill);
    const selection = source === guide ? [7, 6, 5] : [2, 1, 0];
    for (const i of selection) await click('#assistantFieldsDialog input[value="' + i + '"]');
    await click('#assistantFieldsConfirm');
    await ready('#studioAssistantLocalInputs');
    if (model) await ui.setField('#studioAssistantModelPicker', 'paper/label', 'change');
    await click('#studioAssistantLocalInputs');
    await insert('#studioAssistantGoal', source === guide ? 'Label a visible guide with its level' : 'Create the label only if empty');
    await click('#studioAssistantSend');
    if (!model) {
      await ready('#studioAssistantReply');
      assert.doesNotMatch(await value('#studioAssistantCard'), /晨雾|夕照|H-0|Reserved|作者手写|Guide #|Only here/);
      await insert('#studioAssistantReply', source);
      await click('#studioAssistantCheck');
    }
    await ready(follow);
    if (source === guide) {
      assert.equal(await visible('#studioAssistantTakeFields'), false);
      assert.doesNotMatch(await text('.assistant-batch-review'), /以前の提案/);
      await ui.fits('unchanged');
    }
    if (model) {
      assert.match(await text('.assistant-keep'), /Waiting for the code/);
      assert.ok(await evaluate("document.activeElement.matches('.assistant-keep')"));
      assert.equal(await visible('#studioAssistantTakeFields'), false);
      await key('Enter', 'Enter', 13);
      assert.equal(await visible(panel), false);
      await ui.fits('offer');
    }
    await click(follow);
    await ready(panel);
    assert.equal(await visible(fill), false);
    assert.equal(await evaluate("document.querySelectorAll('.field-rule-slot').length"), 3);
    assert.equal(await focused(), status.slice(1));
  };

  await call('Page.navigate', { url: ui.base + '/__desktop/session/' + token });
  const id = await open();
  const unchanged = await fingerprint(f.root);
  assert.equal(await value(field(1)), '晨雾');
  await locale('en');
  await resize(1280, 940);
  await insert(field(4), 'Only here');
  await link(true);
  await phase('keep');
  assert.equal(models(), 1);
  assert.equal(checks(), 2);
  assert.equal(await visible(take), false);
  assert.match(await text(status), /Waiting for the code/);
  await click('.field-rule-source summary');
  assert.equal((await text('.field-rule-source pre')).trim(), program.trim());
  await fits('rule');
  await click('.field-rule-source summary');
  report.steps.push('The synthetic adapter received only the goal and selected descriptors. One keep reply, no adoption, then explicit activation on the open Fields draft.');

  await insert(field(0), 'H-01');
  await insert(field(0), 'H-02');
  await insert(field(0), 'H-03');
  await phase('review');
  assert.equal(checks(), 3);
  assert.equal(await focused(), field(0).slice(1));
  assert.equal(await evaluate(el(field(0)) + '.selectionStart'), 4);
  assert.equal(await evaluate("document.querySelectorAll('.field-rule-diff tbody tr').length"), 1);
  assert.match(await text('.field-rule-diff'), /H-03 · 晨雾/);
  assert.equal(await value(field(2)), '');
  await click('#docFieldRuleJump');
  await fits('preview');
  await insert(field(2), '作者手写');
  assert.equal(await visible(take), false);
  await phase('keep');
  assert.match(await text(status), /handwritten/);
  await insert(field(2), '');
  await phase('review');
  const prior = checks();
  await evaluate(el(field(1)) + '.select()');
  await call('Input.imeSetComposition', { text: 'xi', selectionStart: 2, selectionEnd: 2 });
  await phase('composing');
  await delay(550);
  assert.equal(checks(), prior);
  assert.equal(await visible(take), false);
  await call('Input.insertText', { text: '夕照' });
  await phase('review');
  assert.equal(checks(), prior + 1);
  assert.match(await text('.field-rule-diff'), /H-03 · 夕照/);
  report.steps.push('Three edits produced one check. Handwriting removed the action immediately. Composing text produced zero checks until the committed value generated a fresh diff.');

  await locale('zh-CN');
  await resize(390, 844);
  await insert(field(3), 'oops');
  await phase('failed');
  assert.equal(await focused(), field(3).slice(1));
  assert.equal(await evaluate(el(field(3)) + ".getAttribute('aria-invalid')"), 'true');
  assert.equal(await visible(take), false);
  assert.equal(checks(), prior + 1);
  await insert(field(3), '3');
  await phase('review');
  assert.ok(await reachable(field(3)), 'The new difference must not displace the active input');
  await click('#docFieldRuleJump');
  await fits('narrow');
  await click(take);
  await phase('applied');
  assert.equal(await value(field(2)), 'H-03 · 夕照');
  assert.equal(await focused(), field(2).slice(1));
  const taken = checks();
  await delay(550);
  assert.equal(checks(), taken);
  assert.ok(await state('editHasUnsavedChanges'));
  assert.equal(await value(field(4)), 'Only here');
  await click(undo);
  assert.equal(await value(field(2)), '');
  await phase('review');
  assert.equal(await value(field(3)), '3');
  await click('#docFieldRuleStop');
  await ready(fill);
  assert.equal(await focused(), fill.slice(1));
  assert.equal(await visible(panel), false);
  assert.equal(await evaluate("document.querySelectorAll('.field-rule-slot').length"), 0);
  assert.deepEqual(await fingerprint(f.root), unchanged);
  assert.equal(models(), 1);
  report.steps.push('An invalid number kept its focus and blocked checking. At 390 px the author adopted a single changed row and undid it without touching separate edits. No self-trigger or disk writes.');

  await resize(320, 568);
  await locale('ja');
  await fits('japanese-toolbar');
  await link(false, guide);
  await phase('unchanged');
  assert.equal(await visible(take), false);
  await ui.setField(field(6), 'false', 'change');
  await phase('keep');
  assert.match(await text(status), /hidden/);
  await insert(field(7), '0');
  await phase('keep');
  await ui.setField(field(6), 'true', 'change');
  await phase('keep');
  assert.match(await text(status), /level/);
  await insert(field(7), '8');
  await phase('review');
  assert.equal(await value(field(5)), 'Guide #1');
  assert.match(await text('.field-rule-diff'), /Guide #8/);
  await click('#docFieldRuleJump');
  await fits('guide');
  assert.ok(await evaluate(el(take) + ".getBoundingClientRect().bottom <= document.querySelector('.doc-edit-footer').getBoundingClientRect().top"));
  await click(take);
  await phase('applied');
  assert.equal(await value(field(5)), 'Guide #8');
  await ui.setField(field(6), 'false', 'change');
  await phase('keep');
  await click(undo);
  await phase('keep');
  assert.equal(await value(field(5)), 'Guide #1');
  assert.equal(await value(field(6)), 'false');
  assert.equal(await value(field(7)), '8');
  await click('#docFieldRuleStop');
  await ui.setField(field(6), 'true', 'change');
  await insert(field(7), '1');
  report.steps.push('At 320 × 568 a rule with initially identical output stayed available. Visibility and level selected two keep reasons and one text change. Undo preserved the later switch and level.');

  await resize(320, 640);
  await link(false);
  await phase('review');
  await click('#docFieldRuleJump');
  await fits('japanese');
  const long = '朝の展示'.repeat(270);
  await insert(field(1), long);
  await phase('review');
  assert.ok(await reachable(field(1)), 'The active input stays visible under a long preview');
  assert.equal(await focused(), field(1).slice(1));
  assert.equal(await evaluate(el(field(1)) + '.selectionStart'), long.length);
  await click('#docFieldRuleJump');
  await fits('long');
  await insert(field(1), '夕照');
  await phase('review');
  assert.ok(await reachable(field(1)), 'The input remains reachable after shrinking the preview');
  await click('#docEditSourceModeBtn');
  assert.equal(await visible(panel), false);
  await click('#docEditFieldModeBtn');
  await ready(fill);
  assert.equal(await visible(panel), false);
  await resize(1280, 940);
  await locale('en');
  await link(false);
  await phase('review');
  await click(take);
  await phase('applied');
  assert.equal(await f.read(), original);
  assert.equal(posts('/api/doc'), 0);
  await click('#docSaveBtn');
  await wait(async () => !await state('editHasUnsavedChanges') && !await state('isSaving'), 'explicit save');
  const expected = original.replace('Code: ', 'Code: H-03').replace('晨雾', '夕照').replace('Label: ', 'Label: H-03 · 夕照')
    .replace('Copies: 2', 'Copies: 3').replace('Reserved', 'Only here');
  assert.equal(await f.read(), expected);
  assert.equal(await visible(panel), false);
  await ui.navigate(ui.base, true);
  assert.equal(await open(), id);
  assert.equal(await value(field(2)), 'H-03 · 夕照');
  assert.equal(await value(field(4)), 'Only here');
  assert.equal(await visible(panel), false);
  assert.equal(posts('/api/doc'), 1);
  assert.equal(models(), 1);
  report.steps.push('Manual replay worked at 320 px. Switching to Source retired the binding. Explicit Save and reload kept the same document ID, BOM, CRLF, trailing spaces and unrelated edits. No rule restarted.');

  await link(false);
  await phase('keep');
  assert.match(await text(status), /up to date/);
  await insert(field(2), '');
  await phase('review');
  const external = expected + '\r\nExternal correction.\r\n';
  await fs.writeFile(f.file, external);
  await click(take);
  await phase('failed');
  assert.equal(await visible(take), false);
  assert.equal(await visible('#docFieldRuleCheck'), false);
  assert.equal(await value(field(2)), '');
  assert.ok(await state('editHasUnsavedChanges'));
  assert.equal(await f.read(), external);
  await fits('conflict');
  const final = checks();
  await insert(field(0), 'H-11');
  await delay(550);
  assert.equal(checks(), final);
  assert.equal(models(), 1);
  assert.equal(posts('/api/doc'), 1);
  assert.equal(posts('/api/world/commands') + posts('/api/leselang/apply'), 0);
  assert.equal(await f.read(), external);
  report.steps.push('The same rule recognized an existing label after reopening. An external edit between preview and adoption blocked the stale action and further replay. Both the external file and local draft survived.');
  assert.deepEqual(report.errors, []);
  ui.verifySource();
  report.totals = { syntheticRequests: models(), checks: final, explicitSaves: posts('/api/doc') };
  report.status = 'passed';
  console.log('Live field rule verified', output, report.totals);
} catch (error) {
  report.status = 'failed';
  report.failure = error.message;
  await ui?.shot('failure').catch(() => {});
  throw error;
} finally {
  await fs.writeFile(path.join(output, 'field-rule.json'), JSON.stringify(report, null, 2) + '\n');
  for (const cleanup of after.reverse()) await cleanup();
}
