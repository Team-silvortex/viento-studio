import test from 'node:test';
import assert from 'node:assert/strict';
import { createObjectActions } from '../../engine/object-actions.mjs';
import { createBuildRepairSession } from '../../engine/build-repair-session.mjs';
import { resolveBuildRepairTarget } from '../../engine/build-repair.mjs';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { deferred } from './editor-harness.mjs';
import { formatMessage } from '../../web/i18n/messages.js';

const rev = c => 'sha256:' + c.repeat(64);
const targetPath = 'documents/projects/game.json', memberPath = 'documents/scenes/first.json';
const selection = { worldId: 'world-a', revision: rev('a'), objectId: 'assembly', sourceRevision: rev('b') };
const diagnostic = { jobId: 'job-1', kind: 'plan', targetId: 'assembly', targetKind: 'project', backendId: 'org.viento.godot4', selection,
  sourcePath: memberPath, sourceRevision: rev('c') };
const ref = (id, sourcePath, sourceRevision) => ({ id, documentRefs: [{ sourcePath, sourceRevision }] });
const directory = () => ({ worldId: 'world-a', revision: rev('d'),
  objects: [ref('member', memberPath, rev('e')), ref('assembly', targetPath, rev('b'))] });
const actions = (fields = {}, build = 'missing') => createObjectActions({ ...selection, revision: rev('d'), targetKind: 'project', ...fields },
  { share: true, archive: true, build });

test('a repaired target can change its own source, while a different member never becomes the target', () => {
  const item = { diagnostic, targetPath, savedRevision: rev('e') };
  const fresh = { ...selection, revision: rev('d') };
  assert.deepEqual(resolveBuildRepairTarget(item, directory()), fresh);
  const invalid = directory(); invalid.objects[0] = ref('member', memberPath, 'invalid');
  assert.throws(() => resolveBuildRepairTarget({ ...item, savedRevision: 'invalid' }, invalid), { errorCode: 'build_repair_conflict' });
  const same = { ...item, diagnostic: { ...diagnostic, sourcePath: targetPath } };
  const changed = directory(); changed.objects[1] = ref('assembly', targetPath, rev('e'));
  assert.deepEqual(resolveBuildRepairTarget(same, changed), { ...fresh, sourceRevision: rev('e') });
  const scene = { ...diagnostic, targetId: 'member', targetKind: 'scene2d',
    selection: { ...selection, objectId: 'member', sourceRevision: rev('c') } };
  assert.deepEqual(resolveBuildRepairTarget({ ...item, diagnostic: scene, targetPath: memberPath }, directory()),
    { ...fresh, objectId: 'member', sourceRevision: rev('e') });
  for (const change of [
    d => { d.worldId = 'other'; }, d => { d.objects.pop(); }, d => { d.objects.shift(); },
    d => { d.objects.push(ref('duplicate', memberPath, rev('e'))); },
    d => { d.objects[0] = ref('member', memberPath, rev('f')); },
    d => { d.objects[1] = ref('assembly', 'documents/moved.json', rev('b')); },
    d => { d.objects[1] = ref('assembly', targetPath, rev('f')); },
    d => { d.objects[1].id = 'replacement'; },
  ]) {
    const input = directory(); change(input);
    assert.throws(() => resolveBuildRepairTarget(item, input), { errorCode: 'build_repair_conflict' });
  }
});

async function fixture(acceptReview = () => true) {
  const ctx = { workspaceId: 'project-a', path: memberPath, session: 1, epoch: 0, version: rev('c'),
    editing: true, sourceMode: true, dirty: false, saving: false, busy: false };
  const calls = [], reviews = [];
  let language = 'zh-CN', repaint, clears = 0;
  const h = await dialogHarness('app-build-repair', {
    t: (...args) => formatMessage(language, ...args),
    onLanguageChange(callback) { repaint = callback; },
    fetchJsonApiRequest(url, options) { const waiting = deferred(); calls.push({ url, options, ...waiting }); return waiting.promise; },
  });
  const host = h.runtime.setupBuildRepair({ container: h.element('docEditorWrap'), textarea: h.element('docSourceEditor'),
    getContext: () => ctx, openReview(value) { reviews.push(value); return acceptReview(value); }, clearDiagnostic() { clears++; } });
  host.setAvailable(true);
  const begin = () => host.begin({ diagnostic, targetPath, title: 'Two rooms' });
  begin();
  const update = values => { Object.assign(ctx, values); host.refresh(); };
  const save = () => {
    update({ saving: true, busy: true });
    const ticket = host.captureSave();
    host.saved(ticket, ctx.path, rev('e'));
    update({ dirty: false, version: rev('e'), epoch: ctx.epoch + 1 });
    update({ saving: false, busy: false });
  };
  return { ...h, ctx, calls, reviews, host, begin, update, save, clears: () => clears,
    panel: h.element('sourceReviewPanel'), launch: h.element('sourceReviewReturn'),
    translate(locale) { language = locale; repaint(); },
    async answer(payload) { calls.at(-1).resolve({ payload }); await flushDialogs(); } };
}

test('the return waits for a clean source, keeps the original target and makes one fresh request after Save', async () => {
  const h = await fixture();
  assert.equal(h.panel.hidden, false);
  h.update({ dirty: true }); h.launch.click();
  assert.equal(h.launch.disabled, true); assert.equal(h.calls.length, 0);
  h.save();
  assert.equal(h.calls.length, 0); assert.equal(h.launch.disabled, false);
  const labels = new Set();
  for (const locale of ['zh-CN', 'en', 'ja']) { h.translate(locale); labels.add(h.launch.textContent); }
  assert.equal(labels.size, 3);
  h.launch.click(); h.launch.click(); assert.equal(h.calls.length, 1);
  assert.match(h.calls[0].url, /command=object.list/);
  await h.answer(directory());
  assert.equal(h.calls.length, 2);
  const query = new URL(h.calls[1].url, 'http://local/').searchParams;
  assert.equal(query.get('command'), 'object.actions'); assert.equal(query.get('objectId'), 'assembly');
  assert.equal(query.get('expectedRevision'), rev('d'));
  await h.answer(actions());
  assert.equal(h.reviews.length, 1);
  const [review] = h.reviews;
  assert.equal(review.path, targetPath); assert.equal(review.receipt.revision, rev('d'));
  assert.equal(review.fromSource, true); assert.equal(review.isCurrent(), true);
  assert.equal(h.clears(), 0); review.onReviewed('job-2', 0); assert.equal(h.clears(), 1);
  assert.equal(review.leave(), true); assert.equal(review.isCurrent(), false); assert.equal(h.panel.hidden, true);
});

test('a comparison member rechecks its own assembly but has no problem cursor or repair hint', async () => {
  const h = await fixture();
  const member = { ...diagnostic, memberId: 'member' };
  h.host.begin({ member, title: 'Two rooms', targetPath, navigation: { indices: [0, 1] }, back: assert.fail });
  assert.equal(h.panel.hidden, false); assert.equal(h.element('sourceReviewSteps').hidden, true);
  h.save();
  h.launch.click(); await h.answer(directory()); await h.answer(actions());
  assert.equal(h.reviews.length, 1);
  assert.equal(h.reviews[0].receipt.objectId, 'assembly');
  assert.equal(h.reviews[0].repaired, undefined);
  h.host.begin({ member, title: 'Old receipt', targetPath });
  assert.equal(h.panel.hidden, true);
});

test('an object replacing the member at the same path cannot inherit its review', async () => {
  const h = await fixture(), changed = directory();
  h.host.begin({ member: { ...diagnostic, memberId: 'member' }, title: 'Two rooms', targetPath });
  h.save();
  changed.objects[0].id = 'different';
  h.launch.click(); await h.answer(changed);
  assert.equal(h.calls.length, 1); assert.equal(h.reviews.length, 0);
  assert.match(h.panel.textContent, /组装或场景已变化/);
  h.launch.click(); await h.answer(changed);
  assert.equal(h.calls.length, 2); assert.equal(h.reviews.length, 0);
});

test('a failed save or replayed save receipt cannot replace the version of the current source', async () => {
  const h = await fixture();
  h.update({ dirty: true, saving: true, busy: true });
  const lost = h.host.captureSave(); h.host.captureSave();
  h.host.saved(lost, memberPath, rev('e'));
  h.update({ saving: false, busy: false });
  assert.equal(h.launch.disabled, true);
  h.update({ dirty: false }); h.launch.click();
  await h.answer(directory());
  assert.equal(h.calls.length, 1); assert.equal(h.reviews.length, 0);
  assert.match(h.panel.textContent, /修复文件已变化/);
  h.update({ version: rev('e') }); assert.equal(h.panel.hidden, true);
});

test('source edits, changed session, replacement, dismissal and disabling Build retire pending reads', async () => {
  for (const change of [
    h => h.update({ epoch: 5 }), h => h.update({ dirty: true }), h => h.update({ workspaceId: 'new' }),
    h => h.update({ session: 2 }), h => h.update({ path: targetPath }), h => h.update({ editing: false }),
    h => h.update({ sourceMode: false }), h => h.element('sourceReviewDismiss').click(),
    h => h.host.setAvailable(false), h => h.begin(),
  ]) {
    const h = await fixture(); h.save(); h.launch.click(); await h.answer(directory());
    const call = h.calls.at(-1); change(h);
    assert.equal(call.options.signal.aborted, true);
    await h.answer(actions());
    assert.equal(h.reviews.length, 0);
  }
});

test('a changed World, unavailable target, malformed receipt or replaced host never opens a build review', async () => {
  for (const payload of [actions({}, 'disabled'), actions({ revision: rev('a') }), actions({ targetKind: 'scene2d' }),
    { ...actions(), extra: true }, null]) {
    const h = await fixture(); h.save(); h.launch.click(); await h.answer(directory());
    if (payload) await h.answer(payload);
    else { h.calls.at(-1).reject({ status: 409 }); await flushDialogs(); }
    assert.equal(h.reviews.length, 0); assert.equal(h.launch.disabled, false);
    assert.match(h.panel.textContent, /重新选择/);
  }
});

test('returning to source shows the last result and advances only the live return session', async () => {
  const h = await fixture();
  h.save();
  const check = async () => {
    h.launch.click(); await h.answer(directory()); await h.answer(actions());
    return h.reviews.at(-1);
  };
  const first = await check();
  assert.equal(first.previousJobId, 'job-1');
  first.onReviewed('job-2', 2);
  assert.match(h.panel.textContent, /报告了 2 个问题/);
  h.translate('en'); assert.match(h.panel.textContent, /Problems.*2/);
  h.translate('ja'); assert.match(h.panel.textContent, /2 件/);
  h.translate('zh-CN');
  const second = await check();
  assert.equal(second.previousJobId, 'job-2');
  second.onReviewed('job-3', undefined);
  assert.match(h.panel.textContent, /未完整结束/);
  assert.equal(h.clears(), 1);
  h.begin();
  second.onReviewed('stale', 0);
  assert.equal(h.clears(), 1);
  assert.doesNotMatch(h.panel.textContent, /已重新审查/);
});

test('filtered source stepping protects a pending read against edits, saves, dismissal and newer interactions', async () => {
  for (const mode of ['dirty', 'save', 'dismiss', 'session', 'interaction', 'changed']) {
    const h = await fixture(), moves = [], wait = deferred();
    const navigation = { indices: [2, 6, 8], move(index, context) {
      moves.push({ index, ...context }); return wait.promise;
    } };
    h.host.begin({ diagnostic: { ...diagnostic, index: 6 }, title: 'demo', targetPath, navigation });
    assert.equal(h.element('sourceProblemSteps').hidden, false);
    assert.match(h.element('sourceProblemPosition').textContent, /2 \/ 3/);
    const prev = h.element('sourceProblemPrevious'), next = h.element('sourceProblemNext');
    prev.click(); next.click(); h.launch.click();
    assert.equal(moves.length, 1); assert.equal(h.calls.length, 0);
    assert.equal(moves[0].index, 2); assert.equal(moves[0].isCurrent(), true);
    if (mode === 'dirty') h.update({ dirty: true });
    if (mode === 'save') h.save();
    if (mode === 'dismiss') h.element('sourceReviewDismiss').click();
    if (mode === 'session') h.update({ session: 5 });
    if (mode === 'interaction') h.update({ interaction: 1 });
    assert.equal(moves[0].isCurrent(), mode === 'changed', mode);
    wait.resolve(false); await flushDialogs();
    if (mode === 'dirty') { assert.equal(prev.disabled, true); assert.equal(next.disabled, true); }
    if (mode === 'changed') assert.match(h.panel.textContent, /问题列表已变化/);
    if (['changed', 'save'].includes(mode)) {
      assert.equal(h.element('sourceProblemSteps').hidden, true); assert.equal(h.launch.disabled, false);
    }
    if (mode === 'dismiss' || mode === 'session') assert.equal(h.panel.hidden, true);
  }
});

function reportLink(h, back, navigation, sourceRevision = rev('c')) {
  h.host.begin({ title: 'Two rooms', targetPath, diagnostic: { ...diagnostic, sourceRevision, index: 1 }, back, navigation });
  return h.element('sourceReviewBack');
}

const fileOrder = { position: 2, total: 3, previous: { index: 0, sourcePath: 'documents/archive/first.json' },
  next: { index: 5, sourcePath: 'documents/maps/first.json' } };

async function requestReview(h) {
  const current = directory(), before = h.reviews.length;
  current.objects[0] = ref('member', h.ctx.path, h.ctx.version);
  h.launch.click(); await h.answer(current); await h.answer(actions());
  assert.equal(h.reviews.length, before + 1);
  return h.reviews.at(-1);
}

test('a successful save passes the original plan row locally once, even if the next task has not reported yet', async () => {
  const h = await fixture();
  const row = Object.freeze({ ...diagnostic, index: 0, count: 2, code: 'actor_speed', propertyPath: '/actors/0/speed' });
  h.host.begin({ diagnostic: row, targetPath, title: 'Two rooms' });
  h.update({ dirty: true }); h.save();
  const first = await requestReview(h);
  assert.equal(first.repaired, row); assert.equal(first.repaired.sourceRevision, rev('c'));
  assert.equal(first.previousJobId, row.jobId);
  assert.equal(Object.hasOwn(first.receipt, 'repaired'), false);
  assert.ok(h.calls.every(call => !call.options.body && !call.url.includes('repaired')));
  const repeat = await requestReview(h);
  assert.equal(repeat.previousJobId, row.jobId); assert.equal(Object.hasOwn(repeat, 'repaired'), false);
  repeat.onReviewed('job-2', 1); h.save();
  const later = await requestReview(h);
  assert.equal(later.previousJobId, 'job-2'); assert.equal(Object.hasOwn(later, 'repaired'), false);
});

test('only a saved plan with a valid original index and a matching revision at open can identify a repair', async () => {
  for (const fields of [{ kind: 'build' }, { sourceRevision: rev('e') }, { sourceRevision: rev('f') }, { jobId: '' },
    { index: undefined }, { index: -1 }, { index: 1.5 }, { index: '1' }, { index: 2, count: 2 }, { index: 256 }]) {
    const h = await fixture();
    h.host.begin({ title: 'Two rooms', targetPath, diagnostic: { ...diagnostic, index: 1, ...fields } });
    h.save();
    const review = await requestReview(h);
    assert.equal(Object.hasOwn(review, 'repaired'), false, JSON.stringify(fields));
  }
  const h = await fixture();
  reportLink(h, null);
  const lost = h.host.captureSave(); h.host.captureSave();
  h.host.saved(lost, memberPath, h.ctx.version);
  const unsaved = await requestReview(h);
  assert.equal(Object.hasOwn(unsaved, 'repaired'), false);
  unsaved.onReviewed('job-2', 1); h.save();
  const changed = await requestReview(h);
  assert.equal(changed.previousJobId, 'job-2'); assert.equal(Object.hasOwn(changed, 'repaired'), false);
});

test('failed checks and busy panels leave the saved row available until a recheck starts', async () => {
  let available = false;
  const h = await fixture(() => available), row = { ...diagnostic, index: 1, count: 2 };
  h.host.begin({ diagnostic: row, targetPath, title: 'Two rooms' }); h.save();
  h.launch.click(); h.calls.at(-1).reject({ status: 503 }); await flushDialogs();
  assert.equal(h.reviews.length, 0); assert.equal(h.launch.disabled, false);
  const busy = await requestReview(h);
  assert.equal(busy.repaired, row); assert.match(h.panel.textContent, /构建面板正忙/);
  available = true;
  const accepted = await requestReview(h);
  assert.equal(accepted.repaired, row); assert.equal(accepted.previousJobId, row.jobId);
  accepted.onReviewed('job-2', undefined);
  assert.equal(Object.hasOwn(await requestReview(h), 'repaired'), false);
});

test('after file navigation only the newly opened diagnostic can identify a saved repair', async () => {
  const h = await fixture();
  const row = { ...diagnostic, ...fileOrder.next, count: 6, sourceRevision: rev('f'), propertyPath: '/actors/2/speed' };
  reportLink(h, null, { indices: [1], files: fileOrder, moveFile(direction, { isCurrent }) {
    if (!isCurrent() || direction !== 1) return false;
    h.update({ path: row.sourcePath, version: row.sourceRevision, session: 2 });
    h.host.begin({ diagnostic: row, title: 'Two rooms', targetPath });
    return true;
  } });
  h.element('sourceFileNext').click(); await flushDialogs(); h.save();
  const review = await requestReview(h);
  assert.equal(review.repaired, row); assert.equal(review.path, targetPath);
});

test('a single problem keeps localized file navigation without assigning file steps to F8', async () => {
  const h = await fixture(), moves = [], problems = [];
  let files = fileOrder;
  const navigation = { indices: [1], get files() { return files; },
    moveFile(direction) { moves.push(direction); return true; }, move(index) { problems.push(index); return true; } };
  reportLink(h, null, navigation);
  const previous = h.element('sourceFilePrevious'), next = h.element('sourceFileNext');
  const textarea = h.element('docSourceEditor'), shortcut = () => textarea.dispatch('keydown', { key: 'F8' });
  assert.equal(h.element('sourceFileSteps').hidden, false); assert.equal(h.element('sourceProblemSteps').hidden, true);
  for (const locale of ['zh-CN', 'en', 'ja']) {
    h.translate(locale);
    assert.equal(h.element('sourceFilePosition').textContent, formatMessage(locale, '匹配文件 {0} / {1}', 2, 3));
    for (const [button, key, target] of [[previous, '上一个文件', files.previous], [next, '下一个文件', files.next]]) {
      assert.equal(button.textContent, formatMessage(locale, key));
      assert.equal(button.title, button.textContent + ' · ' + target.sourcePath);
      assert.equal(button.getAttribute('aria-label'), button.title);
    }
  }
  let reveals = 0;
  h.element('docEditorWrap').closest = () => ({ clientHeight: 500 });
  h.panel.offsetHeight = 100; textarea.offsetHeight = 300;
  h.panel.scrollIntoView = () => { reveals++; };
  h.host.revealSteps(); assert.equal(reveals, 1);
  assert.ok(!shortcut().defaultPrevented);
  previous.click(); await flushDialogs(); next.click(); await flushDialogs();
  assert.deepEqual(moves, [-1, 1]); assert.deepEqual(problems, []);
  navigation.indices = [0, 5]; h.host.refresh();
  assert.equal(h.element('sourceProblemSteps').hidden, true); assert.ok(!shortcut().defaultPrevented);
  navigation.indices = [1, 4]; h.host.refresh();
  assert.equal(h.element('sourceProblemSteps').hidden, false);
  assert.equal(next.dispatch('keydown', { key: 'F8', bubbles: true }).defaultPrevented, true);
  await flushDialogs(); assert.deepEqual(problems, [4]); assert.deepEqual(moves, [-1, 1]);
  files = null; h.host.refresh(); next.dispatch('click');
  assert.equal(h.element('sourceFileSteps').hidden, true); assert.equal(next.title, '');
  assert.equal(h.element('sourceFilePosition').textContent, ''); assert.deepEqual(moves, [-1, 1]);
});

test('file navigation shares the draft, modal, pending and interaction guards with problem steps', async () => {
  for (const mode of ['dirty', 'save', 'session', 'epoch', 'interaction', 'dismiss', 'replace', 'modal']) {
    const h = await fixture(), pending = deferred(), moves = [];
    const navigation = { indices: [1, 4], files: fileOrder,
      moveFile(direction, context) { moves.push({ direction, ...context }); return pending.promise; },
      move() { moves.push('problem'); return true; } };
    const back = reportLink(h, () => { moves.push('back'); return true; }, navigation);
    const next = h.element('sourceFileNext'), previous = h.element('sourceFilePrevious');
    const dialog = h.document.createElement('dialog'); h.document.body.append(dialog);
    dialog.showModal(); next.dispatch('click'); dialog.close();
    for (const field of ['dirty', 'busy', 'saving']) {
      h.update({ [field]: true }); assert.equal(next.disabled, true); previous.dispatch('click');
      h.update({ [field]: false }); assert.equal(previous.disabled, false);
    }
    assert.equal(moves.length, 0);
    next.click(); previous.dispatch('click'); back.dispatch('click'); h.launch.dispatch('click');
    h.element('sourceProblemNext').dispatch('click');
    assert.equal(h.calls.length, 0); assert.equal(moves.length, 1);
    assert.equal(moves[0].direction, 1); assert.equal(moves[0].isCurrent(), true);
    for (const button of [previous, next, back, h.launch, h.element('sourceProblemNext')]) assert.equal(button.disabled, true);
    if (mode === 'dirty') h.update({ dirty: true });
    if (mode === 'save') h.save();
    if (mode === 'session') h.update({ session: 2 });
    if (mode === 'epoch') h.update({ epoch: 1 });
    if (mode === 'interaction') h.update({ interaction: 1 });
    if (mode === 'dismiss') h.element('sourceReviewDismiss').click();
    if (mode === 'replace') h.begin();
    if (mode === 'modal') dialog.showModal();
    assert.equal(moves[0].isCurrent(), false, mode);
    if (!['modal', 'interaction'].includes(mode)) assert.equal(moves[0].signal.aborted, true, mode);
    pending.resolve(false); await flushDialogs();
    assert.doesNotMatch(h.panel.textContent, /问题列表已变化/);
    if (mode === 'save') assert.equal(h.element('sourceFileSteps').hidden, true);
  }
});

test('failed file navigation retires both orders and returning from the report installs only the new order', async () => {
  for (const fail of [() => false, () => { throw new Error('stale destination'); }]) {
    const h = await fixture(), calls = [];
    let report;
    const back = reportLink(h, (_, options) => { report = options; return true; },
      { indices: [1, 4], files: fileOrder, moveFile: fail });
    const next = h.element('sourceFileNext');
    next.click(); await flushDialogs();
    assert.equal(h.element('sourceFileSteps').hidden, true); assert.equal(h.element('sourceProblemSteps').hidden, true);
    assert.match(h.panel.textContent, /请重新审查/); assert.equal(back.disabled, false);
    back.click(); await flushDialogs();
    report.focus({ indices: [1], files: fileOrder, moveFile(direction) { calls.push(direction); return true; } });
    assert.equal(h.document.activeElement, back);
    assert.equal(h.element('sourceFileSteps').hidden, false); assert.equal(h.element('sourceProblemSteps').hidden, true);
    next.click(); await flushDialogs(); assert.deepEqual(calls, [1]); assert.equal(h.calls.length, 0);
  }
});

test('back to problems returns the exact row without a new plan and keeps the dialog current until source replacement', async () => {
  const h = await fixture(), calls = [], pending = deferred();
  assert.equal(h.element('sourceReviewBack').hidden, true);
  const back = reportLink(h, (index, options) => { calls.push({ index, ...options }); return pending.promise; });
  assert.equal(back.hidden, false);
  for (const [locale, label] of [['zh-CN', '返回问题列表'], ['en', 'Back to problems'], ['ja', '問題一覧に戻る']]) {
    h.translate(locale); assert.equal(back.textContent, label);
  }
  for (const field of ['dirty', 'busy', 'saving']) {
    h.update({ [field]: true }); back.dispatch('click');
    assert.equal(back.disabled, true); assert.equal(calls.length, 0);
    h.update({ [field]: false }); assert.equal(back.disabled, false);
  }
  back.click(); back.dispatch('click'); h.launch.dispatch('click');
  assert.equal(calls.length, 1); assert.equal(h.calls.length, 0);
  const [request] = calls;
  assert.equal(request.index, 1); assert.equal(request.isCurrent(), true);
  assert.equal(back.disabled, true); assert.equal(h.launch.disabled, true);
  const dialog = h.document.createElement('dialog'); h.document.body.append(dialog);
  dialog.setAttribute('open', ''); pending.resolve(true); await flushDialogs();
  h.update({ interaction: 4 }); assert.equal(request.isCurrent(), true);
  dialog.removeAttribute('open'); request.focus(); assert.equal(h.document.activeElement, back);
  assert.equal(back.disabled, false); assert.equal(h.clears(), 0); assert.equal(h.reviews.length, 0);
  assert.equal(request.leave(), true);
  assert.equal(request.isCurrent(), false); assert.equal(h.panel.hidden, true);
});

test('cancelling a location lookup in the open report keeps its return and filter handoff', async () => {
  const h = await fixture();
  let report;
  const back = reportLink(h, (_, options) => { report = options; return true; });
  back.click();
  await flushDialogs();
  h.update({ busy: true, locating: true, interaction: 2 });
  assert.equal(back.disabled, true);
  assert.equal(report.isCurrent(), true);
  assert.equal(report.leave(), false);
  report.focus(null);
  h.update({ busy: false, locating: false });
  report.focus({ indices: [1], files: fileOrder, moveFile: assert.fail });
  assert.equal(h.document.activeElement, back);
  assert.equal(h.element('sourceFileSteps').hidden, false);
  h.update({ busy: true, locating: true, session: 2 });
  assert.equal(report.isCurrent(), false);
  assert.equal(h.panel.hidden, true);
});

test('saved, stale or rechecked sources cannot reopen the original report', async () => {
  const h = await fixture(), navigation = { indices: [1, 4], files: fileOrder, moveFile: assert.fail };
  const back = reportLink(h, assert.fail, navigation, rev('f')), files = h.element('sourceFileSteps');
  assert.equal(back.hidden, true); assert.equal(files.hidden, true); back.dispatch('click');
  reportLink(h, assert.fail, navigation); h.save();
  assert.equal(back.hidden, true); assert.equal(files.hidden, true); back.dispatch('click'); assert.equal(h.launch.disabled, false);
  reportLink(h, assert.fail, navigation, rev('e'));
  assert.equal(back.hidden, false); assert.equal(files.hidden, false);
  h.launch.click(); assert.equal(back.disabled, true); assert.equal(h.element('sourceFileNext').disabled, true);
  await h.answer(directory()); await h.answer(actions());
  assert.equal(h.reviews.length, 1); assert.equal(back.hidden, true);
  assert.equal(files.hidden, true); assert.equal(h.element('sourceProblemSteps').hidden, true);
  h.reviews[0].onReviewed('job-2', 2); assert.equal(back.hidden, true);
});

test('return checks retire on input or session changes and never accept late success', async () => {
  for (const mode of ['dirty', 'save', 'dismiss', 'workspace', 'path', 'session', 'epoch', 'disable', 'replace', 'interaction']) {
    const h = await fixture(), pending = deferred();
    let request;
    const back = reportLink(h, (_, options) => { request = options; return pending.promise; });
    back.click(); assert.equal(request.isCurrent(), true);
    if (mode === 'dirty') h.update({ dirty: true });
    if (mode === 'save') h.save();
    if (mode === 'dismiss') h.element('sourceReviewDismiss').click();
    if (mode === 'workspace') h.update({ workspaceId: 'other' });
    if (mode === 'path') h.update({ path: targetPath });
    if (mode === 'session') h.update({ session: 3 });
    if (mode === 'epoch') h.update({ epoch: 1 });
    if (mode === 'disable') h.host.setAvailable(false);
    if (mode === 'replace') h.begin();
    if (mode === 'interaction') h.update({ interaction: 1 });
    assert.equal(request.isCurrent(), false, mode);
    if (mode !== 'interaction') assert.equal(request.signal.aborted, true, mode);
    pending.resolve(true); await flushDialogs();
    assert.equal(request.isCurrent(), false, mode);
    assert.equal(h.calls.length, 0); assert.equal(h.reviews.length, 0);
    assert.doesNotMatch(h.panel.textContent, /原文或问题列表已变化/);
  }
});

test('a failed step allows an independent return, while a stale report retires both routes without redispatch', async () => {
  for (const status of [0, 404, 409, 503]) {
    const h = await fixture(), pending = deferred();
    let reads = 0, moves = 0;
    const back = reportLink(h, () => { reads++; return pending.promise; },
      { indices: [0, 1], move() { moves++; return false; } });
    const prev = h.element('sourceProblemPrevious');
    if (!status) {
      prev.click(); await flushDialogs(); assert.equal(moves, 1);
      assert.equal(back.hidden, false); assert.equal(back.disabled, false);
    }
    back.click(); prev.dispatch('click');
    assert.equal(moves, status ? 0 : 1); assert.equal(reads, 1);
    if (status) pending.reject({ status }); else pending.resolve(false);
    await flushDialogs();
    const retry = status === 503;
    assert.equal(back.hidden, !retry); assert.equal(back.disabled, !retry);
    assert.equal(h.element('sourceProblemSteps').hidden, !retry);
    assert.match(h.panel.textContent, retry ? /稍后重试/ : /原文或问题列表已变化/);
    assert.equal(h.launch.disabled, false); assert.equal(h.calls.length, 0);
    assert.equal(h.reviews.length, 0); assert.equal(reads, 1);
  }
});

test('editing gestures supersede either read of a recheck without consuming the saved row', async () => {
  for (const duringActions of [false, true]) {
    const h = await fixture();
    const row = { ...diagnostic, index: 1, count: 2 };
    h.host.begin({ diagnostic: row, targetPath, title: 'Two rooms' }); h.save();
    h.launch.click();
    if (duringActions) await h.answer(directory());
    const pending = h.calls.at(-1);
    h.update({ interaction: 1 });
    assert.equal(pending.options.signal.aborted, true);
    assert.equal(h.launch.disabled, false);
    h.launch.click();
    pending.resolve({ payload: duringActions ? actions() : directory() });
    await flushDialogs();
    assert.equal(h.calls.length, duringActions ? 3 : 2);
    assert.equal(h.reviews.length, 0); assert.equal(h.launch.disabled, true);
    await h.answer(directory()); await h.answer(actions());
    assert.equal(h.reviews.length, 1); assert.equal(h.reviews[0].repaired, row);
  }
});

test('a recheck guards both reads even without a repaint and keeps interactions after opening', async () => {
  for (const duringActions of [false, true]) {
    const h = await fixture(); h.save(); h.launch.click();
    if (duringActions) await h.answer(directory());
    h.ctx.interaction = 1;
    await h.answer(duringActions ? actions() : directory());
    assert.equal(h.calls.length, duringActions ? 2 : 1);
    assert.equal(h.reviews.length, 0); assert.equal(h.launch.disabled, false);
    const review = await requestReview(h);
    h.update({ interaction: 2 });
    assert.equal(review.isCurrent(), true);
    review.onReviewed('fresh', 2);
    assert.match(h.panel.textContent, /报告了 2 个问题/);
  }
});

test('a repeated review of the same source accepts one result and only its own callbacks', async () => {
  const h = await fixture();
  const first = await requestReview(h), second = await requestReview(h);
  assert.equal(first.isCurrent(), false);
  h.element('docSourceEditor').focus();
  first.onReviewed('late', 0); first.focus(); first.leave();
  assert.equal(h.document.activeElement, h.element('docSourceEditor'));
  assert.equal(h.panel.hidden, false); assert.equal(h.clears(), 0);
  assert.equal(second.isCurrent(), true);
  second.onReviewed('live', 1); second.onReviewed('duplicate', 0);
  assert.equal(h.clears(), 1); assert.match(h.panel.textContent, /报告了 1 个问题/);
  second.focus(); assert.equal(h.document.activeElement, h.launch);
  h.element('docSourceEditor').focus(); second.focus();
  assert.equal(h.document.activeElement, h.element('docSourceEditor'));
  assert.equal((await requestReview(h)).previousJobId, 'live');
});

test('a rejected review or replaced report cannot refocus or dismiss a newer return', async () => {
  const h = await fixture(() => false), reports = [];
  const back = reportLink(h, (_, context) => { reports.push(context); return true; });
  const busy = await requestReview(h);
  assert.equal(busy.isCurrent(), false);
  back.click(); await flushDialogs(); back.click(); await flushDialogs();
  assert.equal(reports.length, 2);
  h.element('docSourceEditor').focus();
  busy.onReviewed('late', 0); busy.focus(); busy.leave();
  reports[0].focus({ indices: [1, 2] }); reports[0].leave();
  assert.equal(reports[0].isCurrent(), false); assert.equal(reports[1].isCurrent(), true);
  assert.equal(h.document.activeElement, h.element('docSourceEditor'));
  assert.equal(h.element('sourceProblemSteps').hidden, true);
  assert.equal(h.clears(), 0); assert.equal(h.panel.hidden, false);
  reports[1].focus({ indices: [1, 4] });
  assert.equal(h.document.activeElement, back);
  assert.equal(h.element('sourceProblemSteps').hidden, false);
});

test('the repair session keeps an observed invalidation revoked without a view or a changed source revision', async () => {
  const ctx = { workspaceId: 'project-a', path: memberPath, session: 1, epoch: 0, version: rev('c'),
    editing: true, sourceMode: true, interaction: 0 };
  const reads = [], reviews = [];
  const session = createBuildRepairSession({
    getContext: () => ctx, modal: () => false, present() {}, focus: assert.fail, clearDiagnostic: assert.fail,
    async read(query) { reads.push(query); return query.command === 'object.list' ? directory() : actions(); },
    openReview(review) { reviews.push(review); return true; },
  });
  session.setAvailable(true);
  session.begin({ diagnostic, targetPath, title: 'Two rooms' });
  const ticket = session.captureSave();
  session.saved(ticket, ctx.path, rev('e')); ctx.version = rev('e');
  await session.recheck();
  const [review] = reviews;
  assert.equal(review.isCurrent(), true);
  ctx.busy = true; assert.equal(review.isCurrent(), false);
  ctx.busy = false; assert.equal(review.isCurrent(), false);
  review.focus(); review.onReviewed('late', 0); review.leave();
  await session.recheck();
  assert.equal(reviews[1].previousJobId, diagnostic.jobId);
  assert.equal(reviews[1].isCurrent(), true);
  assert.deepEqual(reads.map(query => query.command), ['object.list', 'object.actions', 'object.list', 'object.actions']);
});


test('a failed refresh only retires its own save ticket and cannot clear a later return', async () => {
  const h = await fixture();
  const old = h.host.captureSave();
  h.begin();
  const current = h.host.captureSave();
  h.host.abandonSave(old);
  assert.equal(h.panel.hidden, false);
  assert.ok(!h.host.saved(old, memberPath, rev('c')));
  assert.equal(h.host.saved(current, memberPath, rev('c')), true);
  h.update({ version: rev('c') });
  h.host.abandonSave(current);
  assert.equal(h.panel.hidden, false);
  assert.equal(h.launch.disabled, false);
  const failed = h.host.captureSave();
  h.host.abandonSave(failed);
  assert.equal(h.panel.hidden, true);
  assert.ok(!h.host.saved(failed, memberPath, rev('d')));
  assert.deepEqual(h.calls, []);
});
