import test from 'node:test';
import assert from 'node:assert/strict';
import { createObjectActions } from '../../engine/object-actions.mjs';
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

async function fixture() {
  const ctx = { workspaceId: 'project-a', path: memberPath, session: 1, epoch: 0, version: rev('c'),
    editing: true, sourceMode: true, dirty: false, saving: false, busy: false };
  const calls = [], reviews = [];
  let language = 'zh-CN', repaint, clears = 0;
  const h = await dialogHarness('app-build-repair', {
    resolveBuildRepairTarget, t: (...args) => formatMessage(language, ...args),
    onLanguageChange(callback) { repaint = callback; },
    fetchJsonApiRequest(url, options) { const waiting = deferred(); calls.push({ url, options, ...waiting }); return waiting.promise; },
  });
  const host = h.runtime.setupBuildRepair({ container: h.element('docEditorWrap'), textarea: h.element('docSourceEditor'),
    getContext: () => ctx, openReview(value) { reviews.push(value); return true; }, clearDiagnostic() { clears++; } });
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
