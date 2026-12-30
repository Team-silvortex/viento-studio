import { LESELANG_VERSION } from '../lib/leselang-tool.mjs';
import { consoleScopes, consoleHint, createConsoleDrafts } from '../../web/modules/leselang-console.js';
import { describeLeseProposal } from '../../web/modules/leselang-proposal-review.js';
import { createReadSlot } from '../../engine/editor-reads.mjs';
import { createLeselangControlSession } from '../../engine/leselang-control-session.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { LESELANG_PROFILE_DRAFT_OPERATIONS, isLeselangProposalScope, LESELANG_INPUT_BINDING_SCOPE, LESELANG_INPUT_ACTION_SCOPE, LESELANG_ASSEMBLY_INPUT_SCOPE, LESELANG_PROFILE_DRAFT_SCOPE, LESELANG_INPUT_CREATE_SCOPE, LESELANG_INPUT_SCOPE, LESELANG_ANIMATION_SCOPE, LESELANG_ANIMATION_OPERATIONS, LESELANG_STATE_SCOPE, LESELANG_STATE_OPERATIONS, LESELANG_MENU_SCOPE, LESELANG_MENU_OPERATIONS, LESELANG_FILM_SCOPE, LESELANG_FILM_OPERATIONS,
  LESELANG_FILM_MOTION_SCOPE, LESELANG_FILM_MOTION_OPERATIONS, isLeselangFilmScope } from '../../engine/leselang-control.mjs';
import { dialogHarness, flushDialogs } from './dialog-harness.mjs';
import { deferred } from './editor-harness.mjs';
import en from '../../web/i18n/en.js';
import ja from '../../web/i18n/ja.js';

const copy = value => JSON.parse(JSON.stringify(value));
const world = () => ({ id: 'world:project-one', revision: 'sha256:world-one' });
const catalog = () => ({ supported: true, available: true, profile: 'lese.operations', protocolVersion: 4,
  world: world(), operations: [{ name: 'studio.world.summary', effect: 'read', parameters: [] }, { name: 'studio.property.propose_set', effect: 'propose', parameters: ['object_id', 'property_path', 'value'] }], limits: { proposals: 1, arguments: 8 } });
const proposal = () => ({ id: 'proposal-one', expiresAt: '2030-01-01T00:00:00Z', command: 'property.set', objectId: 'object-one', propertyPath: 'title', sourcePath: 'documents/hero.md', label: '<img src=x onerror=alert(1)>', beforeValue: 'Before <script>', afterValue: 'After', baseRevision: world().revision, objectRevision: 'sha256:object-one', sourceRevision: 'sha256:text-one' });
const runResult = (proposals = []) => ({ status: 'verified', world: world(), report: { result: { type: 'String', value: 'typed output' }, effects: ['read'], fuel_remaining: 995 }, proposals });
const appliedResult = () => ({ status: 'applied', proposalId: 'proposal-one', result: { status: 'applied', revision: 'sha256:world-two' } });
const settle = async () => { for (let n = 0; n < 3; n++) await flushDialogs(); };
async function harness(t, options = {}) {
  let language = 'zh-CN'; const listeners = [], calls = [], busy = [], notifications = [];
  const h = await dialogHarness('app-leselang-control', { createReadSlot, createLeselangControlSession, describeLeseProposal,
    isLeselangProposalScope, consoleScopes, consoleHint, createConsoleDrafts,
    t: (key, ...args) => (language === 'en' ? en[key] || key : language === 'ja' ? ja[key] || key : key).replace(/\{(\d+)\}/g, (_, n) => String(args[n] ?? '')),
    onLanguageChange: listener => { listeners.push(listener); return () => listeners.splice(listeners.indexOf(listener), 1); } });
  const state = { available: true, editable: true, dirty: false, creating: false, busy: false, sourceToken: 'one', ...options.context };
  const controller = h.runtime.setupLeselangControl({ getContext: () => state, setBusy: value => { busy.push(value); },
    request: async (payload, requestOptions) => {
      calls.push({ payload: copy(payload), signal: requestOptions?.signal });
      if (options.request) return options.request(payload, requestOptions);
      if (payload.action === 'catalog') return copy(options.catalog || catalog());
      if (payload.action === 'run') return copy(options.result || runResult());
      return copy(options.receipt || appliedResult());
    }, applied: async (receipt, handoff) => { notifications.push(copy(receipt)); await options.applied?.(receipt, handoff); } });
  t.after(() => controller.dispose());
  const el = suffix => h.element('leselangControl' + suffix), click = suffix => el(suffix).click();
  const input = (suffix, value) => { el(suffix).value = value; el(suffix).dispatch('input'); };
  return { ...h, state, controller, calls, busy, notifications, el, click, input,
    async open() { assert.equal(controller.open(), true); await settle(); },
    async run() { click('Run'); await settle(); }, async apply() { click('Apply'); await settle(); },
    language(value) { language = value; listeners.forEach(listener => listener(value)); } };
}

test('mount is capability gated and performs no read, run or write', async t => {
  for (const available of [undefined, false, 1]) {
    const h = await harness(t, { context: { available } }); assert.equal(h.calls.length, 0); assert.equal(h.el('Btn').hidden, true); assert.equal(h.controller.open(), false);
  }
  const h = await harness(t); assert.equal(h.el('Btn').hidden, false); assert.equal(h.calls.length, 0); assert.equal(h.el('Dialog').open, false);
});

test('explicit opening reads only the saved World catalog and focuses source', async t => {
  const h = await harness(t); h.el('Btn').focus(); await h.open(); assert.deepEqual(h.calls.map(call => call.payload), [{ action: 'catalog' }]);
  assert.equal(h.document.activeElement, h.el('Source')); assert.match(h.el('World').textContent, /world:project-one/); assert.match(h.el('World').textContent, /sha256:world-one/);
  assert.match(h.el('Operations').textContent, /studio.property.propose_set/); assert.match(h.el('Operations').textContent, /parameters/); assert.equal(h.el('Apply').disabled, true);
  assert.equal(h.el('Source').value, 'fn main() = studio.world.summary()'); assert.deepEqual(h.busy, [true, false]);
});

test('unconfigured native runtime explains setup without pretending to execute or compiling at mount', async t => {
  const h = await harness(t, { catalog: { ...catalog(), available: false } }); await h.open(); h.el('Run').dispatch('click'); await settle();
  assert.equal(h.calls.length, 1); assert.equal(h.el('Run').disabled, true); assert.match(h.el('Availability').textContent, /设置指南/); assert.equal(h.el('Report').hidden, true);
});

test('dirty, creating or externally busy state can explain the block but cannot read, run or apply', async t => {
  for (const key of ['dirty', 'creating', 'busy']) {
    const h = await harness(t, { context: { [key]: true } }); await h.open(); h.el('Run').dispatch('click'); h.el('Apply').dispatch('click'); await settle();
    assert.equal(h.calls.length, 0); assert.match(h.el('Availability').textContent, /保存或取消/); assert.equal(h.el('Run').disabled, true);
  }
});

test('native run forwards named text arguments and exact saved World identity without saving', async t => {
  const h = await harness(t); await h.open(); h.input('Arguments', '{"name":"英雄😀","empty":""}'); await h.run();
  assert.deepEqual(h.calls[1].payload, { action: 'run', source: 'fn main() = studio.world.summary()', arguments: { name: '英雄😀', empty: '' }, expectedWorldId: world().id, expectedRevision: world().revision, allowProposals: true });
  assert.equal(h.el('Report').hidden, false); assert.match(h.el('Result').textContent, /fuel_remaining/); assert.equal(h.el('Review').hidden, true); assert.equal(h.notifications.length, 0); assert.equal(h.calls.some(call => call.payload.action === 'apply'), false);
});

test('invalid source or nontext, oversized or unfinished argument objects preserve inputs and cannot dispatch run', async t => {
  for (const args of ['{', '[]', 'null', '{"x":3}', '{"x":{}}', JSON.stringify(Object.fromEntries(Array.from({ length: 9 }, (_, n) => [`x${n}`, 'a'])))]) {
    const h = await harness(t); await h.open(); h.input('Arguments', args); await h.run(); assert.equal(h.calls.length, 1); assert.equal(h.el('Arguments').value, args); assert.equal(h.el('Review').hidden, true); assert.match(h.el('Status').textContent, /检查源码/);
  }
  const h = await harness(t); await h.open(); h.input('Source', '   '); await h.run(); assert.equal(h.calls.length, 1); assert.equal(h.el('Source').value, '   ');
});

test('a single proposal renders object, before and after, source revisions as literal text; only explicit apply writes', async t => {
  const h = await harness(t, { result: runResult([proposal()]) }); await h.open(); await h.run();
  assert.equal(h.el('Review').hidden, false); assert.equal(h.el('Apply').disabled, false); assert.match(h.el('Proposal').textContent, /<img src=x onerror=alert\(1\)>/); assert.match(h.el('Proposal').textContent, /Before <script>/);
  for (const value of ['object-one', 'title', 'documents/hero.md', 'After', 'sha256:world-one', 'sha256:object-one', 'sha256:text-one']) assert.ok(h.el('Proposal').textContent.includes(value), value);
  assert.equal(h.el('Proposal').querySelector('img'), null); assert.equal(h.calls.length, 2); await h.apply();
  assert.deepEqual(h.calls[2].payload, { action: 'apply', proposalId: 'proposal-one' }); assert.equal(h.calls[2].signal, undefined); assert.equal(h.notifications.length, 1); assert.deepEqual(h.notifications[0], appliedResult().result); assert.match(h.el('Status').textContent, /提案已保存/); assert.equal(h.el('Apply').disabled, true);
  h.el('Apply').dispatch('click'); await settle(); assert.equal(h.calls.length, 3);
});

test('readonly queries never request or apply proposals', async t => {
  const h = await harness(t, { context: { editable: false } }); await h.open(); await h.run(); assert.equal(h.calls[1].payload.allowProposals, false); assert.match(h.el('Availability').textContent, /只读/); assert.equal(h.el('Apply').disabled, true);
  const forged = await harness(t, { context: { editable: false }, result: runResult([proposal()]) }); await forged.open(); await forged.run(); assert.equal(forged.el('Review').hidden, true); forged.el('Apply').dispatch('click'); await settle(); assert.equal(forged.calls.length, 2);
});

test('malformed catalogs, cross-World reports and multiple or wrong-command proposals fail closed', async t => {
  for (const mutate of [c => { c.supported = false; }, c => { c.world.revision = ''; }, c => { c.operations = null; }, c => { c.available = 1; }]) {
    const data = catalog(); mutate(data); const h = await harness(t, { catalog: data }); await h.open(); assert.equal(h.el('Run').disabled, true); assert.equal(h.calls.length, 1);
  }
  for (const mutate of [r => { r.status = 'ok'; }, r => { r.world.id = 'other'; }, r => { r.world.revision = 'other'; }, r => { r.proposals.push(proposal()); }, r => { r.proposals[0].command = 'delete'; }, r => { r.proposals[0].baseRevision = 'old'; }, r => { delete r.proposals[0].afterValue; }, r => { delete r.proposals[0].sourceRevision; }, r => { r.proposals[0].expiresAt = null; }]) {
    const result = runResult([proposal()]); mutate(result); const h = await harness(t, { result }); await h.open(); await h.run(); assert.equal(h.el('Apply').disabled, true); assert.equal(h.el('Review').hidden, true); assert.match(h.el('Status').textContent, /运行未完成/);
  }
});

test('source or argument edits revoke a reviewed proposal, including silent input changes before apply', async t => {
  for (const suffix of ['Source', 'Arguments']) {
    const h = await harness(t, { result: runResult([proposal()]) }); await h.open(); await h.run(); h.input(suffix, suffix === 'Source' ? 'fn main() = 1' : '{"x":"new"}'); h.el('Apply').dispatch('click'); await settle();
    assert.equal(h.calls.length, 2); assert.equal(h.el('Apply').disabled, true); assert.equal(h.el('Review').hidden, true);
    const silent = await harness(t, { result: runResult([proposal()]) }); await silent.open(); await silent.run(); silent.el(suffix).value += ' '; silent.el('Apply').dispatch('click'); await settle(); assert.equal(silent.calls.length, 2); assert.equal(silent.el('Review').hidden, true); assert.equal(silent.el('Apply').disabled, true);
  }
});

test('cancel aborts an in-flight native run, ignores its late proposal and never writes', async t => {
  const pending = deferred(), h = await harness(t, { request: payload => payload.action === 'catalog' ? catalog() : pending.promise }); await h.open(); h.click('Run'); await settle();
  const signal = h.calls[1].signal; assert.equal(signal.aborted, false); h.click('Cancel'); assert.equal(signal.aborted, true); pending.resolve(runResult([proposal()])); await settle();
  assert.equal(h.el('Review').hidden, true); assert.equal(h.el('Run').disabled, false); assert.match(h.el('Status').textContent, /已停止/); assert.equal(h.calls.length, 2); assert.equal(h.notifications.length, 0);
});

test('only a current, located compiler failure may select part of the Lese draft', async t => {
  const source = 'fn main() = bind(note: "雪🚉", body: studio.world.absent())';
  const start = source.indexOf('studio.world.absent'), end = start + 'studio.world.absent'.length;
  const diagnostic = { phase: 'compile', code: 'unknown_operation', operation: 'studio.world.absent', utf16: { start, end } };
  const failure = Object.assign(Error('Compile failed'), { payload: { diagnostics: [diagnostic] } });
  const pending = deferred();
  let later = false;
  const h = await harness(t, { request: payload => {
    if (payload.action === 'catalog') return catalog();
    if (later) return pending.promise;
    throw failure;
  } });
  await h.open();
  const ranges = [];
  h.el('Source').setSelectionRange = (...range) => ranges.push(range);
  h.input('Source', source);
  await h.run();
  assert.deepEqual(ranges, [[start, end]]);
  assert.equal(h.el('Source').value, source);
  assert.equal(h.el('Apply').disabled, true);
  assert.match(h.el('Diagnostic').textContent, /unknown_operation/);
  for (const [locale, clue] of [['zh-CN', /找不到/], ['en', /Check the spelling/], ['ja', /操作名/]]) {
    h.language(locale);
    assert.match(h.el('Status').textContent, clue);
    assert.match(h.el('Status').textContent, /studio\.world\.absent/);
  }
  for (const range of [undefined, { start: -1, end }, { start, end: 999 }, { start, end: start }]) {
    diagnostic.utf16 = range;
    await h.run();
  }
  later = true;
  diagnostic.utf16 = { start, end };
  h.click('Run'); await settle();
  h.input('Source', 'fn main() = studio.world.summary()');
  pending.reject(failure); await settle();
  assert.deepEqual(ranges, [[start, end]]);
  assert.equal(h.el('Source').value, 'fn main() = studio.world.summary()');
});

test('editing during a pending run aborts it and keeps the new raw draft', async t => {
  const pending = deferred(), h = await harness(t, { request: payload => payload.action === 'catalog' ? catalog() : pending.promise }); await h.open(); h.click('Run'); await settle();
  h.input('Source', 'fn unfinished('); assert.equal(h.calls[1].signal.aborted, true); pending.resolve(runResult([proposal()])); await settle(); assert.equal(h.el('Source').value, 'fn unfinished('); assert.equal(h.el('Review').hidden, true); assert.equal(h.calls.length, 2);
});

test('source switch or dirty state revokes a late result and demands a fresh catalog without discarding the draft', async t => {
  for (const mutate of [s => { s.sourceToken = 'two'; }, s => { s.dirty = true; }, s => { s.creating = true; }, s => { s.available = false; }, s => { s.busy = true; }]) {
    const pending = deferred(), h = await harness(t, { request: payload => payload.action === 'catalog' ? catalog() : pending.promise }); await h.open(); h.input('Arguments', '{"note":"keep"}'); h.click('Run'); await settle(); mutate(h.state); h.controller.refresh(); pending.resolve(runResult([proposal()])); await settle();
    assert.equal(h.calls[1].signal.aborted, true); assert.equal(h.el('Review').hidden, true); assert.equal(h.el('Run').disabled, true); assert.equal(h.el('Arguments').value, '{"note":"keep"}');
  }
});

test('close, Escape and reopen preserve source/arguments and restore keyboard focus without writes', async t => {
  const h = await harness(t); h.el('Btn').focus(); await h.open(); h.input('Source', 'fn main() = "draft"'); h.input('Arguments', '{unfinished');
  const cancel = h.el('Dialog').dispatch('cancel'); assert.equal(cancel.defaultPrevented, true); assert.equal(h.el('Dialog').open, false); assert.equal(h.document.activeElement, h.el('Btn')); await settle(); await h.open();
  assert.equal(h.el('Source').value, 'fn main() = "draft"'); assert.equal(h.el('Arguments').value, '{unfinished'); assert.equal(h.calls.filter(call => call.payload.action !== 'catalog').length, 0); assert.equal(h.el('Dialog').dispatch('keydown', { key: 's', ctrlKey: true }).defaultPrevented, true);
});

test('loading examples requires explicit replacement approval and does not execute them', async t => {
  const h = await harness(t); await h.open(); h.input('Source', 'keep me'); h.el('Example').value = 'objects'; h.runtime.window.confirm = () => false; h.click('LoadExample'); assert.equal(h.el('Source').value, 'keep me');
  h.runtime.window.confirm = () => true; h.click('LoadExample'); assert.equal(h.el('Source').value, 'fn main() = studio.objects.page(search: "", type_ref: "", offset: 0)'); assert.equal(h.calls.length, 1);
  h.el('Example').value = 'property'; h.click('LoadExample'); assert.match(h.el('Source').value, /studio.property.propose_set/); assert.deepEqual(JSON.parse(h.el('Arguments').value), { object_id: '', property_path: '', value: '' }); assert.equal(h.calls.length, 1);
});

test('apply cannot be canceled or repeated while pending, and no AbortSignal claims to undo a write', async t => {
  const pending = deferred(), h = await harness(t, { request: payload => payload.action === 'catalog' ? catalog() : payload.action === 'run' ? runResult([proposal()]) : pending.promise }); await h.open(); await h.run(); h.click('Apply'); await settle();
  h.el('Close').dispatch('click'); h.el('Cancel').dispatch('click'); h.el('Apply').dispatch('click'); h.el('Dialog').dispatch('cancel'); assert.equal(h.controller.close(), false); assert.equal(h.el('Dialog').open, true); assert.equal(h.calls.length, 3); assert.equal(h.calls[2].signal, undefined);
  pending.resolve(appliedResult()); await settle(); assert.equal(h.notifications.length, 1); assert.deepEqual(h.notifications[0], appliedResult().result); assert.match(h.el('Status').textContent, /提案已保存/); assert.equal(h.controller.close(), true);
});

test('committed success survives a failing host refresh and cannot be applied again', async t => {
  const h = await harness(t, { result: runResult([proposal()]), applied: () => { throw Error('refresh failed'); } }); await h.open(); await h.run(); await h.apply();
  assert.equal(h.notifications.length, 1); assert.match(h.el('Status').textContent, /提案已保存，但界面刷新失败/); assert.match(h.el('Result').textContent, /"status": "applied"/); assert.equal(h.el('Apply').disabled, true); assert.equal(h.el('Run').disabled, true);
  h.el('Apply').dispatch('click'); await settle(); assert.equal(h.calls.length, 3);
});

test('unknown apply failure or forged receipt consumes the review and never retries', async t => {
  for (const outcome of [() => { throw Error('connection lost'); }, () => ({ ...appliedResult(), proposalId: 'wrong' }), () => ({ status: 'success' })]) {
    const h = await harness(t, { request: payload => payload.action === 'catalog' ? catalog() : payload.action === 'run' ? runResult([proposal()]) : outcome() }); await h.open(); await h.run(); await h.apply(); h.el('Apply').dispatch('click'); await settle();
    assert.equal(h.calls.length, 3); assert.equal(h.notifications.length, 0); assert.match(h.el('Status').textContent, /结果未确认/); assert.equal(h.el('Apply').disabled, true);
  }
});

test('a confirmed write to an old source is retained without refreshing a different project', async t => {
  const pending = deferred(), h = await harness(t, { request: payload => payload.action === 'catalog' ? catalog() : payload.action === 'run' ? runResult([proposal()]) : pending.promise }); await h.open(); await h.run(); h.click('Apply'); await settle(); h.state.sourceToken = 'two'; h.controller.refresh(); pending.resolve(appliedResult()); await settle();
  assert.equal(h.notifications.length, 0); assert.match(h.el('Status').textContent, /已保存到原工程/); assert.match(h.el('Result').textContent, /applied/);
});

test('all three languages preserve drafts, review, selected example and focused control', async t => {
  const h = await harness(t, { result: runResult([proposal()]) }); await h.open(); h.input('Arguments', '{"note":"未翻译的内容"}'); await h.run(); h.el('Arguments').focus();
  for (const lang of ['en', 'ja', 'zh-CN']) { h.language(lang); assert.equal(h.el('Arguments').value, '{"note":"未翻译的内容"}'); assert.equal(h.el('Review').hidden, false); assert.equal(h.el('Apply').disabled, false); assert.equal(h.document.activeElement, h.el('Arguments')); assert.equal(h.el('Example').value, 'summary'); }
  assert.equal(h.calls.length, 2);
});

test('dispose aborts reads and releases busy ownership without accepting detached late responses', async t => {
  const pending = deferred(), h = await harness(t, { request: () => pending.promise }); h.controller.open(); await settle(); const signal = h.calls[0].signal; h.controller.dispose(); assert.equal(signal.aborted, true); pending.resolve(catalog()); await settle();
  assert.deepEqual(h.busy, [true, false]); assert.equal(h.element('leselangControlDialog'), null); assert.equal(h.element('leselangControlBtn'), null); assert.equal(h.notifications.length, 0);
});

test('all visible control messages have English and Japanese translations and CSS includes isolated narrow layouts', async () => {
  const source = await fs.readFile(new URL('../../web/modules/app-leselang-control.js', import.meta.url), 'utf8');
  const keys = new Set([...source.matchAll(/data-i18n="([^"]+)"/g)].map(match => match[1]).concat([...source.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)].map(match => match[1])));
  for (const key of keys) for (const [name, language] of [['en', en], ['ja', ja]]) assert.equal(typeof language[key], 'string', `${name}: ${key}`);
  assert.doesNotMatch(source, /innerHTML\s*=\s*(?:next|report|catalog|proposal|error)/); assert.doesNotMatch(source, /eval\(|new Function|import\(.+lese/);
  const css = await fs.readFile(new URL('../../web/leselang-control.css', import.meta.url), 'utf8'); assert.match(css, /@media\(max-width:700px\)/); assert.match(css, /minmax\(0,1fr\)/); assert.match(css, /overflow-wrap:anywhere/); assert.match(css, /focus-visible/); assert.doesNotMatch(css, /\.scene-|\.doc-/);
});


test('actual HTTP error payload exposes bounded compiler diagnostics as literal text', async t => {
  const payload = { errorCode: 'leselang_execution_failed', error: 'Leselang did not complete and verify; no proposal was published.', diagnostics: [{ code: 'compiler_failed', message: 'Unknown operation studio.unknown at 1:13. <img src=x onerror=alert(1)>' }] };
  const h = await harness(t, { request: source => { if (source.action === 'catalog') return catalog(); throw Object.assign(Error(payload.error), { status: 422, code: payload.errorCode, payload }); } });
  await h.open(); await h.run(); assert.match(h.el('Diagnostic').textContent, /Unknown operation studio.unknown at 1:13/); assert.match(h.el('Diagnostic').textContent, /compiler_failed/); assert.equal(h.el('Diagnostic').querySelector('img'), null); assert.equal(h.el('Review').hidden, true);
  payload.diagnostics = Array.from({ length: 100 }, () => ({ message: 'x'.repeat(10000) })); await h.run(); assert.ok(h.el('Diagnostic').textContent.length <= 16384); assert.equal(h.el('Apply').disabled, true); assert.equal(h.calls.some(call => call.payload.action === 'apply'), false);
});


const behaviorProposal = () => {
  const content = '\uFEFF{\r\n "format":"viento-scene-behaviors", "schemaVersion":1, "sceneObjectId":"scene-one",\r\n "bindings":[{"bindingId":"binding-one","instanceId":"instance-one","implementation":{"backendId":"org.viento.godot4","language":"gdscript","sourceObjectId":"script-one"},"parameters":{"clip_id":"clip-one","note":"<img src=x onerror=alert(1)>"},"events":[]}]\r\n}\r\n';
  return { id: 'behavior-proposal-one', expiresAt: '2030-01-01T00:00:00Z', command: 'behavior.create', objectId: 'behavior-one', sceneObjectId: 'scene-one', documentType: 'behavior', sourcePath: 'documents/behaviors/animation.json', content,
    baseRevision: world().revision, sceneObjectRevision: 'sha256:scene-record', sceneSourceRevision: 'sha256:scene-source', changes: [
      { kind: 'behavior.create', objectId: 'behavior-one', sourcePath: 'documents/behaviors/animation.json', beforeText: null, beforeSourceRevision: null, afterText: content, afterSourceRevision: 'sha256:new-behavior', recordPath: 'metadata/documents/behavior-one.json',
        record: { id: 'behavior-one', sourcePath: 'documents/behaviors/animation.json', documentType: 'behavior', relations: [{ kind: 'references', targetId: 'scene-one' }, { kind: 'references', targetId: 'script-one' }] } },
      { kind: 'relation.add', objectId: 'scene-one', sourcePath: 'documents/scenes/main.json', targetObjectId: 'behavior-one', targetSourcePath: 'documents/behaviors/animation.json', relation: { kind: 'behavior', targetId: 'behavior-one', slot: '' } },
    ] };
};

test('a native behavior creation proposal exposes its complete exact source and all registration changes before a separate explicit apply', async t => {
  const p = behaviorProposal(), response = { status: 'applied', proposalId: p.id, result: { status: 'applied', changes: p.changes, revision: 'sha256:created' } };
  const h = await harness(t, { result: runResult([p]), receipt: response }); await h.open(); await h.run();
  assert.equal(h.el('ReviewTitle').textContent, '新行为创建提案审阅'); assert.equal(h.el('ProposalContentSection').hidden, false); assert.equal(h.el('ProposalContent').textContent, p.content); assert.deepEqual(JSON.parse(h.el('ProposalChanges').textContent), p.changes);
  for (const value of [p.objectId, p.sceneObjectId, p.sourcePath, p.documentType, p.sceneObjectRevision, p.sceneSourceRevision, 'documents/scenes/main.json']) assert.ok(h.el('Proposal').textContent.includes(value), value);
  assert.match(h.el('ProposalContent').textContent, /binding-one/); assert.match(h.el('ProposalContent').textContent, /instance-one/); assert.match(h.el('ProposalContent').textContent, /script-one/); assert.equal(h.el('ProposalContent').querySelector('img'), null); assert.equal(h.el('ProposalChanges').querySelector('img'), null);
  assert.equal(h.calls.length, 2); assert.equal(h.notifications.length, 0); await h.apply(); assert.deepEqual(h.calls[2].payload, { action: 'apply', proposalId: p.id }); assert.deepEqual(h.notifications[0], response.result); assert.equal(h.el('Apply').disabled, true); assert.match(h.el('Status').textContent, /提案已保存/);
});

test('behavior proposal review fails closed if the full content, registration or scene relationship is missing or disagrees', async t => {
  for (const mutate of [p => { delete p.content; }, p => { p.sceneSourceRevision = ''; }, p => { p.changes = []; }, p => { p.changes.push(copy(p.changes[1])); }, p => { p.changes[0].afterText += ' '; }, p => { p.changes[0].beforeText = 'existing'; }, p => { p.changes[0].record.id = 'another'; }, p => { p.changes[0].record.documentType = 'wrong'; }, p => { p.changes[1].targetObjectId = 'another'; }, p => { p.changes[1].relation.kind = 'references'; }]) {
    const p = behaviorProposal(); mutate(p); const h = await harness(t, { result: runResult([p]) }); await h.open(); await h.run(); assert.equal(h.el('Review').hidden, true); assert.equal(h.el('ProposalContentSection').hidden, true); assert.equal(h.el('Apply').disabled, true); h.el('Apply').dispatch('click'); await settle(); assert.equal(h.calls.length, 2);
  }
});

test('three-language changes preserve the complete behavior proposal, and editing source revokes both source and changes review', async t => {
  const p = behaviorProposal(), h = await harness(t, { result: runResult([p]) }); await h.open(); await h.run(); h.el('Arguments').focus();
  for (const language of ['en', 'ja', 'zh-CN']) { h.language(language); assert.equal(h.el('ProposalContent').textContent, p.content); assert.deepEqual(JSON.parse(h.el('ProposalChanges').textContent), p.changes); assert.equal(h.el('Apply').disabled, false); assert.equal(h.document.activeElement, h.el('Arguments')); assert.equal(h.el('ReviewTitle').textContent, language === 'en' ? en['新行为创建提案审阅'] : language === 'ja' ? ja['新行为创建提案审阅'] : '新行为创建提案审阅'); }
  h.input('Arguments', '{unfinished'); assert.equal(h.el('Review').hidden, true); assert.equal(h.el('ProposalContentSection').hidden, true); assert.equal(h.el('ProposalContent').textContent, ''); assert.equal(h.el('ProposalChanges').textContent, ''); assert.equal(h.el('Apply').disabled, true); assert.equal(h.calls.length, 2);
});

test('behavior proposal examples require explicit loading and keep all binding identities as user inputs without running or applying', async t => {
  const h = await harness(t); await h.open(); h.el('Example').value = 'behavior'; h.click('LoadExample');
  assert.match(h.el('Source').value, /studio.behavior.propose_create/); const args = JSON.parse(h.el('Arguments').value); assert.deepEqual(Object.keys(args).sort(), ['content', 'document_type', 'scene_object_id', 'source_path']);
  const body = JSON.parse(args.content); assert.equal(args.scene_object_id, ''); assert.equal(body.bindings[0].bindingId, ''); assert.equal(body.bindings[0].instanceId, ''); assert.equal(body.bindings[0].implementation.sourceObjectId, ''); assert.equal(h.calls.length, 1); assert.equal(h.notifications.length, 0);
});


test('operation directory displays runtime and control readiness as inert discovery data', async t => {
  const current = catalog();
  current.runtime = { id: 'native-worker', profile: 'lese.operations', available: true, protocolVersion: 4, sdkVersion: LESELANG_VERSION };
  current.control = { coverage: 'incremental', operations: [{ name: 'studio.behavior.propose_create', effect: 'propose',
    available: false, unavailableReasons: ['behavior_creation_unavailable'] }],
    apply: { singleDispatch: true, unknownOutcome: 'refresh-before-next-action' } };
  const h = await harness(t, { catalog: current }); await h.open();
  const displayed = JSON.parse(h.el('Operations').textContent);
  assert.equal(h.el('Sdk').textContent, `LeseLang SDK ${LESELANG_VERSION} · `);
  assert.deepEqual(displayed.runtime, current.runtime); assert.deepEqual(displayed.control, current.control);
  assert.deepEqual(h.calls.map(call => call.payload), [{ action: 'catalog' }]);
  assert.equal(h.el('Apply').disabled, true);
});


const physicsProposal = () => {
  const p=behaviorProposal();p.id='physics-proposal-one';p.command='physics2d.create';p.objectId='physics-one';p.documentType='document';p.sourcePath='documents/physics/level.json';
  p.content='\ufeff{\r\n "format":"viento-scene-physics2d","schemaVersion":1,"sceneObjectId":"scene-one","bodies":[{"id":"body-one","instanceId":"player"},{"id":"body-two","instanceId":"token"}]\r\n}\r\n';
  const [creation,relation]=p.changes;Object.assign(creation,{kind:p.command,objectId:p.objectId,sourcePath:p.sourcePath,afterText:p.content,recordPath:'metadata/documents/physics-one.json'});
  Object.assign(creation.record,{id:p.objectId,sourcePath:p.sourcePath,documentType:p.documentType,relations:[{kind:'references',targetId:p.sceneObjectId,slot:''}],assetBindings:[]});
  Object.assign(relation,{targetObjectId:p.objectId,targetSourcePath:p.sourcePath,relation:{kind:'references',targetId:p.objectId,slot:'physics2d'}});return p;
};

test('physics creation exposes both bodies, complete source and two relationship changes before one explicit apply',async t=>{
 const p=physicsProposal(),response={status:'applied',proposalId:p.id,result:{status:'applied',changes:p.changes,revision:'sha256:created'}};
 const h=await harness(t,{result:runResult([p]),receipt:response});await h.open();await h.run();
 assert.equal(h.el('ReviewTitle').textContent,'新二维物理文档审阅');assert.equal(h.el('ProposalContentSection').hidden,false);
 assert.equal(h.el('ProposalContent').textContent,p.content);assert.deepEqual(JSON.parse(h.el('ProposalChanges').textContent),p.changes);
 for(const value of [p.objectId,p.sceneObjectId,p.sourcePath,p.documentType,p.sceneObjectRevision,p.sceneSourceRevision])assert.ok(h.el('Proposal').textContent.includes(value));
 assert.equal(h.calls.length,2);assert.equal(h.notifications.length,0);assert.equal(h.el('Apply').disabled,false);
 for(const language of ['en','ja','zh-CN']){h.language(language);assert.equal(h.el('ProposalContent').textContent,p.content);assert.equal(h.el('Apply').disabled,false);}
 await h.apply();assert.deepEqual(h.calls[2].payload,{action:'apply',proposalId:p.id});assert.deepEqual(h.notifications[0],response.result);
 h.click('Apply');await settle();assert.equal(h.calls.length,3);
});

test('physics proposals reject incomplete source, wrong command or missing purpose and reverse relationship',async t=>{
 for(const mutate of [p=>{p.changes[0].kind='behavior.create';},p=>{p.changes[0].afterText+=' ';},p=>{p.changes[1].relation.kind='behavior';},
   p=>{p.changes[1].relation.slot='';},p=>{p.changes[0].record.relations=[];},p=>{p.changes[0].record.relations[0].targetId='another';},
   p=>{p.changes[0].record.relations[0].slot='other';},p=>{p.changes[0].record.assetBindings=['unexpected'];},p=>{p.changes[1].targetObjectId='another';}]){
  const p=physicsProposal();mutate(p);const h=await harness(t,{result:runResult([p])});await h.open();await h.run();assert.equal(h.el('Review').hidden,true);assert.equal(h.el('Apply').disabled,true);
  h.click('Apply');await settle();assert.equal(h.calls.length,2);
 }
});

test('physics source edits revoke review and an unknown apply consumes approval instead of resending',async t=>{
 const p=physicsProposal(),h=await harness(t,{result:runResult([p])});await h.open();await h.run();h.input('Arguments','{"changed":"yes"}');h.click('Apply');await settle();assert.equal(h.calls.length,2);assert.equal(h.el('Apply').disabled,true);
 const n=await harness(t,{request:input=>{if(input.action==='catalog')return catalog();if(input.action==='run')return runResult([p]);throw Error('lost apply response');}});
 await n.open();await n.run();await n.apply();assert.equal(n.el('Apply').disabled,true);n.click('Apply');await settle();assert.equal(n.calls.length,3);assert.match(n.el('Status').textContent,/重新读取/);
});

const menuCatalog = () => ({ ...catalog(), scope: 'menu-edit', canPropose: false, operations: LESELANG_MENU_OPERATIONS });
async function selectScope(h, value) {
  h.el('Scope').value = value; h.el('Scope').dispatch('change'); await settle();
}

test('film scopes all storyboard and cut examples to saved episodes and keeps its draft independent from menu and World', async t => {
  const h = await harness(t, { request: input => {
    if (input.action === 'catalog') return isLeselangFilmScope(input.scope)
      ? { ...catalog(), scope: input.scope, canPropose: false,
        operations: input.scope === 'film' ? LESELANG_FILM_OPERATIONS : LESELANG_FILM_MOTION_OPERATIONS }
      : input.scope ? menuCatalog() : catalog();
    assert.equal(input.action, 'run');
    return { ...runResult(), scope: input.scope };
  } });
  await h.open(); await selectScope(h, 'film');
  assert.deepEqual(h.calls.at(-1).payload, { action: 'catalog', scope: 'film' });
  assert.equal(h.el('Apply').hidden, true); assert.equal(h.el('Apply').disabled, true);
  assert.match(h.el('Availability').textContent, /已保存的单集/);
  assert.match(h.el('Source').value, /film\.episodes\.page/);
  assert.equal(h.element('leselangControlDialog').dataset.dirty, 'false');
  h.runtime.window.confirm = () => true;
  await checkReadExamples(h, 'film', LESELANG_FILM_OPERATIONS, ['episodes', 'episode', 'issues', 'shots', 'shot', 'shotMove',
    'cuts', 'cut', 'cutIssues', 'clips', 'clip', 'cutCreate', 'clipTrim', 'clipMove', 'clipReplace', 'clipSplit', 'cutFrame', 'cutAudio', 'cueSummary', 'cueMix',
    'audioPage', 'audioPut', 'audioMix', 'audioRemove', 'audioMute',
    'layersPage', 'layerText', 'layerMedia', 'layerPlace', 'layerStyle', 'layerMove', 'layerRemove']);
  h.el('Example').value = 'shotMove'; h.click('LoadExample');
  h.input('Arguments', '{"shot_id":"S21"}'); h.language('en'); h.language('ja');
  await selectScope(h, 'film-motion');
  assert.deepEqual(h.calls.at(-1).payload, { action: 'catalog', scope: 'film-motion' });
  assert.equal(h.el('Apply').hidden, true); assert.equal(h.el('Apply').disabled, true);
  assert.equal(h.el('Report').hidden, true); assert.equal(h.el('Example').value, 'episodes');
  await checkReadExamples(h, 'film-motion', LESELANG_FILM_MOTION_OPERATIONS, ['episodes', 'cuts', 'cut', 'cutIssues', 'clips',
    'clip', 'cutFrame', 'layersPage', 'keyframesPage', 'transitionsPage', 'posesPage', 'keyframeLinear', 'keyframeSmooth',
    'keyframeHold', 'keyframeRemove', 'transitionPut', 'transitionRemove', 'renderPlan', 'renderStatus', 'reviewsPage', 'reviewCompare', 'deliveryPlan']);
  await selectScope(h, 'menu-edit');
  assert.match(h.el('Source').value, /menu\.recovery\.page/); assert.equal(h.el('Report').hidden, true);
  await selectScope(h, 'film'); assert.equal(h.el('Arguments').value, '{"shot_id":"S21"}');
  assert.equal(h.el('Example').value, 'shotMove'); assert.equal(h.el('Report').hidden, true);
  await selectScope(h, 'film-motion');
  assert.equal(h.el('Example').value, 'deliveryPlan'); assert.equal(h.el('Report').hidden, true);
});

async function checkReadExamples(h, scope, operations, examples) {
  assert.equal(examples.length, operations.length);
  for (const [index, key] of examples.entries()) {
    h.el('Example').value = key; h.click('LoadExample');
    const schema = operations[index];
    const source = h.el('Source').value, args = JSON.parse(h.el('Arguments').value);
    assert.ok(source.includes(schema.name + '('));
    assert.deepEqual(Object.keys(args), Object.keys(schema.parameters).filter(key => schema.parameters[key] === 'string'));
    for (const [name, type] of Object.entries(schema.parameters)) {
      if (type === 'integer') assert.match(source, new RegExp(name + ': [0-9]+[,)]'));
      if (type === 'boolean') assert.match(source, new RegExp(name + ': (true|false)[,)]'));
    }
    await h.run();
    assert.deepEqual(h.calls.at(-1).payload, { action: 'run', scope, source,
      arguments: args, expectedWorldId: world().id, expectedRevision: world().revision });
    assert.equal(h.el('Report').hidden, false);
  }
}

test('state value examples send exactly four typed operations without retaining the previous scope report or authority', async t => {
  const h = await harness(t, { request: input => {
    if (input.action === 'catalog') return input.scope === LESELANG_STATE_SCOPE
      ? { ...catalog(), scope: input.scope, canPropose: false, operations: LESELANG_STATE_OPERATIONS }
      : input.scope ? menuCatalog() : catalog();
    return input.scope ? { ...runResult(), scope: input.scope } : runResult([proposal()]);
  } });
  await h.open(); await h.run();
  assert.equal(h.el('Apply').disabled, false);
  await selectScope(h, LESELANG_STATE_SCOPE);
  assert.deepEqual(h.calls.at(-1).payload, { action: 'catalog', scope: 'behavior-state' });
  assert.equal(h.el('Apply').disabled, true); assert.equal(h.el('Apply').hidden, true);
  assert.equal(h.el('Report').hidden, true); assert.equal(h.el('Example').value, 'stateRead');
  await checkReadExamples(h, LESELANG_STATE_SCOPE, LESELANG_STATE_OPERATIONS,
    ['stateRead', 'stateSet', 'stateRemove', 'stateReplace']);
  const args = JSON.parse(h.el('Arguments').value);
  assert.deepEqual(JSON.parse(args.values_json), { score: 0, health: 3, door_open: false });
  assert.equal(JSON.parse(JSON.parse(args.parameters).state_values_json).health, 100);
  h.input('Arguments', '{"source_object_id":"keep"}'); h.language('ja'); h.language('en');
  await selectScope(h, 'menu-edit'); assert.equal(h.el('Report').hidden, true);
  assert.doesNotMatch(h.el('Source').value, /state_values/);
  await selectScope(h, LESELANG_STATE_SCOPE);
  assert.equal(h.el('Arguments').value, '{"source_object_id":"keep"}');
  assert.equal(h.el('Report').hidden, true);
  await selectScope(h, 'world'); assert.equal(h.el('Apply').disabled, true);
});

test('menu-edit reads the scoped catalog, keeps separate drafts, revokes proposals and never requests permission to write', async t => {
  const h = await harness(t, { request: input => {
    if (input.action === 'catalog') return input.scope ? menuCatalog() : catalog();
    if (input.action === 'run') return input.scope ? { ...runResult(), scope: 'menu-edit' } : runResult([proposal()]);
    assert.fail('A scoped run cannot apply.');
  } });
  await h.open(); assert.equal(h.el('Scope').value, 'world');
  h.input('Source', 'fn main() = 1'); await h.run(); assert.equal(h.el('Apply').disabled, false);
  await selectScope(h, 'menu-edit');
  assert.deepEqual(h.calls.at(-1).payload, { action: 'catalog', scope: 'menu-edit' });
  assert.equal(h.el('Review').hidden, true); assert.equal(h.el('Apply').hidden, true);
  assert.equal(h.el('Apply').disabled, true); assert.equal(h.el('Report').hidden, true);
  assert.match(h.el('Source').value, /menu\.recovery\.page/);
  assert.match(h.el('Operations').textContent, /menu\.move/);
  assert.match(h.el('Availability').textContent, /不会创建提案/);
  h.runtime.window.confirm = () => true;
  for (const [example, suffix] of [['recovery', 'recovery.page'], ['character', 'recovery.summary'], ['checkpoint', 'checkpoint.plan'], ['move', 'move'],
    ['buttonLabel', 'set_label'], ['buttonAppend', 'append_action'], ['buttonMove', 'move'], ['buttonRemove', 'remove'], ['recover', 'recover']]) {
    h.el('Example').value = example; h.click('LoadExample');
    const prefix = example === 'checkpoint' ? 'studio.behavior.' : example.startsWith('button')
      ? 'studio.behavior.menu.' : 'studio.behavior.creation.menu.';
    assert.ok(h.el('Source').value.includes(prefix + suffix + '('));
    const schema = LESELANG_MENU_OPERATIONS.find(row => row.name === prefix + suffix);
    assert.ok(schema, example);
    if (example.startsWith('button')) {
      const data = JSON.parse(JSON.parse(h.el('Arguments').value).parameters);
      assert.equal(data.display_mode, 'paused');
      assert.equal(JSON.parse(data.items_json)[0].id, 'finish');
    }
    const args = JSON.parse(h.el('Arguments').value);
    assert.deepEqual(Object.keys(args), Object.keys(schema.parameters).filter(key => key !== 'offset'));
    await h.run();
    assert.deepEqual(h.calls.at(-1).payload, { action: 'run', scope: 'menu-edit', source: h.el('Source').value,
      arguments: args, expectedWorldId: world().id, expectedRevision: world().revision });
    assert.equal(h.el('Report').hidden, false);
  }
  h.input('Arguments', '{"actor":"玩家"}'); h.language('en'); h.language('ja');
  await selectScope(h, 'world');
  assert.deepEqual(h.calls.at(-1).payload, { action: 'catalog' });
  assert.equal(h.el('Source').value, 'fn main() = 1'); assert.equal(h.el('Apply').hidden, false);
  assert.equal(h.el('Apply').disabled, true); h.el('Apply').dispatch('click');
  await selectScope(h, 'menu-edit');
  assert.equal(h.el('Arguments').value, '{"actor":"玩家"}'); assert.equal(h.el('Example').value, 'recover');
  assert.ok(!h.calls.some(call => call.payload.action === 'apply'));
});

test('switching scopes aborts pending reads and runs, ignores late responses and cannot interrupt application', async t => {
  for (const phase of ['catalog', 'run']) {
    const pending = deferred(), h = await harness(t, { request: input => input.scope ? menuCatalog()
      : input.action === phase ? pending.promise : catalog() });
    await h.open(); if (phase === 'run') h.click('Run');
    const signal = h.calls.at(-1).signal;
    await selectScope(h, 'menu-edit'); assert.equal(signal.aborted, true);
    pending.resolve(phase === 'catalog' ? catalog() : runResult([proposal()])); await settle();
    assert.equal(h.el('Apply').disabled, true); assert.equal(h.el('Report').hidden, true);
    assert.match(h.el('Operations').textContent, /menu\.recover/); assert.equal(h.busy.at(-1), false);
  }
  const pending = deferred(), h = await harness(t, { request: input => input.action === 'catalog' ? catalog()
    : input.action === 'run' ? runResult([proposal()]) : pending.promise });
  await h.open(); await h.run(); h.click('Apply'); assert.equal(h.el('Scope').disabled, true);
  await selectScope(h, 'menu-edit'); assert.equal(h.el('Scope').value, 'world'); assert.equal(h.calls.length, 3);
  pending.resolve(appliedResult()); await settle(); assert.equal(h.notifications.length, 1);
});

test('menu-edit rejects mismatched catalogs, reports and unexpected proposals even for an editable World', async t => {
  for (const response of [catalog(), { ...menuCatalog(), canPropose: true }]) {
    const h = await harness(t, { request: input => input.scope ? response : catalog() });
    await h.open(); await selectScope(h, 'menu-edit'); assert.equal(h.el('Run').disabled, true);
  }
  for (const response of [runResult(), { ...runResult([proposal()]), scope: 'menu-edit' }]) {
    const h = await harness(t, { request: input => input.action === 'run' ? response : input.scope ? menuCatalog() : catalog() });
    await h.open(); await selectScope(h, 'menu-edit'); await h.run();
    assert.equal(h.el('Review').hidden, true); assert.equal(h.el('Report').hidden, true);
    assert.equal(h.el('Apply').disabled, true); assert.equal(h.el('Diagnostic').hidden, false);
  }
});

test('a read-only catalog or a grant added during the run cannot enable a late proposal', async t => {
  for (const canPropose of [false, true]) {
    const pending = deferred(), h = await harness(t, { context: { editable: !canPropose },
      request: payload => payload.action === 'catalog' ? { ...catalog(), canPropose } : pending.promise });
    await h.open(); h.click('Run');
    assert.equal(h.calls[1].payload.allowProposals, false);
    h.state.editable = true; h.controller.refresh();
    pending.resolve(runResult([proposal()])); await settle();
    assert.equal(h.el('Review').hidden, true); h.el('Apply').dispatch('click');
    assert.equal(h.calls.length, 2);
  }
});

test('a mismatched apply status requires rereading the World without refreshing or repeating the write', async t => {
  const h = await harness(t, { result: runResult([proposal()]), receipt: { ...appliedResult(), status: 'unchanged' } });
  await h.open(); await h.run(); await h.apply();
  assert.match(h.el('Status').textContent, /结果未确认/);
  assert.equal(h.el('Run').disabled, true); assert.equal(h.el('Apply').disabled, true);
  h.el('Apply').dispatch('click'); await settle();
  assert.equal(h.calls.length, 3); assert.equal(h.notifications.length, 0);
});


const animationProposal = () => {
  const p = behaviorProposal();
  Object.assign(p, { id: 'animation-proposal', command: 'animation.create', objectId: 'animation-one',
    documentType: 'animation', sourcePath: 'documents/animations/level.json',
    content: JSON.stringify({ format: 'viento-scene-animation', schemaVersion: 1, sceneObjectId: p.sceneObjectId,
      durationSeconds: 2, loop: true, tracks: ['left', 'right'].map(id => ({ id, instanceId: id, property: 'rotation2d',
        interpolation: 'linear', keyframes: [{ atSeconds: 0, value: 0 }, { atSeconds: 2, value: 360 }] })) }) + '\n' });
  const [creation, relation] = p.changes;
  Object.assign(creation, { kind: p.command, objectId: p.objectId, sourcePath: p.sourcePath, afterText: p.content,
    recordPath: 'metadata/documents/animation-one.json' });
  Object.assign(creation.record, { id: p.objectId, sourcePath: p.sourcePath, documentType: p.documentType,
    relations: [{ kind: 'references', targetId: p.sceneObjectId, slot: '' }], assetBindings: [] });
  Object.assign(relation, { targetObjectId: p.objectId, targetSourcePath: p.sourcePath,
    relation: { kind: 'animation', targetId: p.objectId, slot: '' } });
  return p;
};

async function animationConsole(t, p, { canPropose = true, mismatch = false, editable = true } = {}) {
  const h = await harness(t, { context: { editable }, request: command => {
    if (command.action === 'catalog') return command.scope === LESELANG_ANIMATION_SCOPE
      ? { ...catalog(), scope: command.scope, operations: LESELANG_ANIMATION_OPERATIONS, canPropose } : catalog();
    if (command.action === 'run') return { ...runResult(p ? [p] : []), scope: command.scope };
    return { status: 'applied', proposalId: p.id, result: {
      status: 'applied', baseRevision: world().revision, revision: 'next', changes: mismatch ? [] : p.changes,
      proposal: { id: 'proposal:saved' }, receipt: { state: 'committed', proposalId: 'proposal:saved', revision: 'next' },
    } };
  } });
  await h.open();
  await selectScope(h, LESELANG_ANIMATION_SCOPE);
  return h;
}

test('animation control examples map to the five typed operations and only an explicit application writes', async t => {
  const p = animationProposal(), h = await animationConsole(t, p);
  h.runtime.window.confirm = () => true;
  assert.equal(h.el('Apply').hidden, false);
  const examples = ['animation', 'animationTypes', 'animationTargets', 'animationTracks', 'animationCreate'];
  for (const [index, name] of examples.entries()) {
    h.el('Example').value = name; h.click('LoadExample');
    const spec = LESELANG_ANIMATION_OPERATIONS[index];
    assert.ok(h.el('Source').value.includes(spec.name + '('));
    const fields = Object.keys(JSON.parse(h.el('Arguments').value));
    assert.deepEqual(fields, Object.keys(spec.parameters).filter(key => spec.parameters[key] === 'string'));
  }
  const args = JSON.parse(h.el('Arguments').value);
  assert.equal(JSON.parse(args.settings).tracks.length, 2);
  await h.run();
  const run = h.calls.at(-1).payload;
  assert.equal(run.allowProposals, true); assert.equal(run.scope, LESELANG_ANIMATION_SCOPE);
  assert.equal(h.el('Apply').disabled, false);
  for (const language of ['en', 'ja', 'zh-CN']) {
    h.language(language);
    assert.equal(h.el('ProposalContent').textContent, p.content);
    assert.deepEqual(JSON.parse(h.el('ProposalChanges').textContent), p.changes);
    assert.equal(h.el('Apply').disabled, false);
  }
  await h.apply();
  assert.deepEqual(h.calls.at(-1).payload, { action: 'apply', proposalId: p.id });
  assert.equal(h.notifications.length, 1);
  assert.equal(h.el('Apply').disabled, true);
});

test('animation reviews reject wrong scope, broken links, read-only sessions and conflicting receipts', async t => {
  for (const options of [{ canPropose: false }, { editable: false }]) {
    const h = await animationConsole(t, animationProposal(), options);
    await h.run(); assert.equal(h.calls.at(-1).payload.allowProposals, false);
    assert.equal(h.el('Apply').disabled, true);
  }
  const broken = animationProposal(); broken.changes[1].relation.kind = 'behavior';
  const reversed = animationProposal(); reversed.changes[0].record.relations[0].targetId = reversed.objectId;
  for (const p of [broken, reversed, physicsProposal(), proposal()]) {
    const h = await animationConsole(t, p);
    await h.run(); assert.equal(h.el('Apply').disabled, true); assert.equal(h.el('Review').hidden, true);
  }
  const h = await animationConsole(t, animationProposal(), { mismatch: true });
  await h.run(); await h.apply(); await h.apply();
  assert.equal(h.calls.filter(item => item.payload.action === 'apply').length, 1);
  assert.equal(h.notifications.length, 0); assert.match(h.el('Status').textContent, /未确认/);
  await selectScope(h, 'world'); await h.run();
  assert.equal(h.el('Apply').disabled, true);
});

test('switching World and animation keeps separate programs but never carries over application authority', async t => {
  const h = await animationConsole(t, animationProposal());
  h.input('Source', 'fn main() = 1'); await h.run(); assert.equal(h.el('Apply').disabled, false);
  await selectScope(h, 'world'); assert.match(h.el('Source').value, /studio\.world\.summary/);
  assert.equal(h.el('Apply').disabled, true);
  await selectScope(h, LESELANG_ANIMATION_SCOPE);
  assert.equal(h.el('Source').value, 'fn main() = 1'); assert.equal(h.el('Apply').disabled, true);
  await h.run();
  h.input('Arguments', '{"scene_object_id":"edited"}'); await h.apply();
  assert.equal(h.calls.filter(item => item.payload.action === 'apply').length, 0);
});

test('a known refusal before dispatch has its own translated message, but an unknown receipt stays unknown', async t => {
  for (const [code, status, message, outcome] of [
    ['leselang_world_changed', 409, /已变化，本次提案未写入/],
    ['leselang_proposal_expired', 409, /过期，本次未写入/],
    ['leselang_proposal_forbidden', 403, /不允许应用提案，本次未写入/],
    ['leselang_apply_unknown', 409, /结果未确认/, 'unknown'],
    ['leselang_world_changed', 409, /结果未确认/, 'unknown'],
    ['leselang_world_changed', 500, /结果未确认/],
    ['leselang_proposal_missing', 404, /结果未确认/],
  ]) {
    const h = await harness(t, { request(command) {
      if (command.action === 'catalog') return catalog();
      if (command.action === 'run') return runResult([proposal()]);
      throw Object.assign(Error('declined'), { code, status, payload:{errorCode:code,...(outcome ? {outcome} : {})} });
    } });
    await h.open();await h.run();await h.apply();await h.apply();
    assert.match(h.el('Status').textContent,message);
    assert.equal(h.el('Apply').disabled,true);assert.equal(h.el('Review').hidden,true);
    assert.equal(h.calls.length,3);assert.equal(h.notifications.length,0);
  }
});

test('input map console keeps its own draft, displays key sharing and refuses an unrelated property approval', async t => {
  const rev = char => 'sha256:' + char.repeat(64);
  const currentWorld = { id:'test-world', revision:rev('a') };
  const p = { ...proposal(), baseRevision:currentWorld.revision, sourcePath:'documents/inputs/keyboard.json', label:'[1] / keys / [1]',
    sourceRevision:rev('b'),objectRevision:rev('c'),propertyPath:'/properties/field-3',beforeValue:'KeyR',afterValue:'KeyP',
    inputBinding:{worldId:currentWorld.id,actionName:'restart_game',beforeText:'"KeyR"',afterSourceRevision:rev('d'),revision:rev('e'),
      proposalId:'proposal:'+'f'.repeat(64),sharedWith:['pause'],sourceRange:{start:100,end:106,encoding:'utf-16',exact:true,propertyPath:'/actions/0/keys/0'}} };
  const h = await harness(t, { request(command) {
    if (command.action==='catalog') return { ...catalog(),scope:command.scope,world:currentWorld,canPropose:true };
    return { ...runResult([copy(p)]),scope:command.scope,world:currentWorld };
  } });
  await h.open(); await selectScope(h,LESELANG_INPUT_SCOPE);
  assert.match(h.el('Source').value,/studio\.input_map\.actions\.page/);
  h.input('Arguments','{"object_id":"mine"}'); await h.run();
  assert.equal(h.calls.at(-1).payload.allowProposals,true);
  assert.equal(h.el('Apply').disabled,false);
  for(const lang of ['ja','en','zh-CN']) {
    h.language(lang);
    const fields=h.el('Proposal').children.map(n=>n.textContent);
    assert.deepEqual([fields[1],fields[3],fields[5],fields[7]],['restart_game','KeyR','KeyP','pause']);
    assert.equal(h.el('Apply').disabled,false);
  }
  await selectScope(h,'world'); assert.equal(h.el('Apply').disabled,true);await h.run();
  assert.equal(h.el('Review').hidden,true);
  await selectScope(h,LESELANG_INPUT_SCOPE);assert.equal(h.el('Arguments').value,'{"object_id":"mine"}');
  delete p.inputBinding;await h.run();assert.equal(h.el('Review').hidden,true);assert.equal(h.el('Apply').disabled,true);
  assert.ok(!h.calls.some(row=>row.payload.action==='apply'));
});


test('map creation displays the exact new file, registration and shared keys with no scene relation or rebind authority', async t => {
  const rev = c => 'sha256:' + c.repeat(64);
  const savedWorld = { id: 'world:example', revision: rev('a') };
  const sourcePath = 'documents/inputs/keyboard.json', objectId = '21bba443-2724-4a31-91bb-4a804f8a9b36';
  const actions = [{ name: 'pause', keys: ['KeyP'] }, { name: 'restart_game', keys: ['KeyT', 'KeyP'] }];
  const content = JSON.stringify({ format: 'viento-input-map', schemaVersion: 1, actions }, null, 2) + '\n';
  const record = { format: 'viento-document', version: 1, id: objectId, sourcePath, documentType: 'document',
    parserProfile: 'structured', relations: [], assetBindings: [] };
  const recordPath = 'metadata/documents/' + objectId + '.json';
  const p = { id: 'create-one', command: 'object.create', baseRevision: savedWorld.revision,
    objectId, sourcePath, documentType: 'document', content, expiresAt: proposal().expiresAt,
    changes: [{ kind: 'object.create', objectId, sourcePath, beforeText: null, beforeSourceRevision: null,
      afterText: content, afterSourceRevision:rev('c'), recordPath, record }],
    inputCreation: { worldId: savedWorld.id, documentRoot: 'documents', parserProfile: 'structured',
      proposalId: 'proposal:'+'d'.repeat(64), revision: rev('b'), sourceRevision: rev('c') } };
  const h = await harness(t, { request(command) {
    if (command.action === 'catalog') return { ...catalog(), scope: command.scope, world: savedWorld, canPropose: true };
    return { ...runResult([copy(p)]), scope: command.scope, world: savedWorld };
  } });
  await h.open(); await selectScope(h, LESELANG_INPUT_CREATE_SCOPE);
  assert.match(h.el('Source').value, /studio\.input_map\.creation\.summary/);
  h.input('Arguments', '{"local":"copy"}'); await h.run();
  assert.equal(h.calls.at(-1).payload.allowProposals,true);
  assert.equal(h.el('Apply').disabled,false);
  for (const lang of ['ja','en','zh-CN']) {
    h.language(lang);
    const fields = h.el('Proposal').children.map(n => n.textContent);
    assert.deepEqual([fields[1],fields[3],fields[5],fields[7],fields[9]], [objectId,'document',sourcePath,recordPath,'KeyP']);
    assert.equal(h.el('ProposalContentSection').hidden,false);
    assert.equal(h.el('ProposalContent').textContent,content);
    assert.deepEqual(JSON.parse(h.el('ProposalChanges').textContent),p.changes);
    assert.equal(h.el('Apply').disabled,false);
  }
  await selectScope(h, LESELANG_INPUT_SCOPE); await h.run();
  assert.equal(h.el('Review').hidden,true); assert.equal(h.el('Apply').disabled,true);
  await selectScope(h, 'world'); await h.run(); assert.equal(h.el('Apply').disabled,true);
  await selectScope(h, LESELANG_INPUT_CREATE_SCOPE);
  assert.equal(h.el('Arguments').value,'{"local":"copy"}');
  p.changes[0].record.relations.push({ kind:'references' });
  await h.run();
  assert.equal(h.el('Review').hidden,true); assert.equal(h.el('Apply').disabled,true);
  assert.equal(h.el('ProposalContent').textContent,'');
  assert.ok(!h.calls.some(row => row.payload.action === 'apply'));
});


function assemblyApproval(clear = false) {
  const rev = c => 'sha256:' + c.repeat(64);
  const world = { id: 'world:' + 'b'.repeat(64), revision: rev('a') };
  const id = n => 'c011ec70-2026-4113-8113-00000000000' + n;
  const previous = { id: id(3), path: 'documents/inputs/original.json', version: rev('3') };
  const next = clear ? null : { id: id(4), path: 'documents/inputs/alt.json', version: rev('4') };
  const p = { id: 'assembly-one', expiresAt: proposal().expiresAt, command: 'assembly.input_map',
    objectId: id(1), sourcePath: 'documents/projects/game.json', documentType: 'assembly',
    sourceRevision: rev('1'), baseRevision: world.revision,
    inputSelection: { worldId: world.id, previous, next, afterSourceRevision: rev('2') } };
  p.inputSelection.impact = {
    request: { action: 'assembly-input-inspect', worldId: world.id, baseRevision: world.revision, documentId: p.objectId,
      expectedVersion: p.sourceRevision, inputMapId: next?.id ?? null },
    previous: { ...previous, actions: [{ name: 'restart_game', keys: ['KeyR'] }] },
    next: next && { ...next, actions: [{ name: 'restart_game', keys: ['KeyT'] }] },
    usage: { unexaminedBindings: 0, checkpointBindings: 0, references: [['restart_game', 1]] },
  };
  const value = { format: 'viento-project-assembly', schemaVersion: 2, title: '<game>', entrySceneId: id(2), sceneIds: [id(2)] };
  p.beforeText = JSON.stringify({ ...value, inputMapId: previous.id });
  p.content = JSON.stringify(next ? { ...value, inputMapId: next.id } : { ...value, schemaVersion: 1 });
  const receipt = { status: 'applied', proposalId: p.id, result: { status: 'applied', worldId: world.id,
    baseRevision: world.revision, revision: rev('e'), changes: [{ kind: p.command, objectId: p.objectId, sourcePath: p.sourcePath,
      beforeText: p.beforeText, afterText: p.content, beforeSourceRevision: rev('1'), afterSourceRevision: rev('2') }] } };
  return { world, p, receipt, request(command) {
    if (command.action === 'catalog') return { ...catalog(), scope: command.scope, world, canPropose: true };
    if (command.action === 'apply') return copy(receipt);
    return { ...runResult([copy(p)]), scope: command.scope, world };
  } };
}

test('assembly review separates current and proposed map, shows both sources in three languages and applies just its token', async t => {
  for (const clear of [false, true]) {
    const data = assemblyApproval(clear), { p } = data;
    let handoff, current;
    const h = await harness(t, { ...data, applied: (_, item) => { handoff = item; current = item?.current(); } });
    await h.open(); await selectScope(h, LESELANG_ASSEMBLY_INPUT_SCOPE);
    assert.match(h.el('Source').value, /studio\.assembly\.input\.assemblies\.page/);
    assert.equal(h.el('Example').children.length, 9);
    await h.run();
    assert.equal(h.calls.at(-1).payload.allowProposals, true);
    assert.equal(h.el('Apply').disabled, false);
    for (const lang of ['en', 'ja', 'zh-CN']) {
      h.language(lang);
      const fields = h.el('Proposal').children.map(n => n.textContent);
      assert.equal(fields[1], p.sourcePath); assert.equal(fields[3], p.inputSelection.previous.path);
      if (!clear) assert.equal(fields[5], p.inputSelection.next.path);
      else assert.ok(!fields.includes('documents/inputs/alt.json'));
      assert.equal(h.el('ProposalContentSection').hidden, false);
      assert.equal(h.el('ProposalContent').textContent, p.beforeText);
      assert.equal(h.el('InputImpact').hidden, false);
      assert.equal(h.el('ProposalChanges').textContent, p.content);
      assert.equal(h.el('Apply').disabled, false);
      if (lang === 'en') assert.match(h.el('ReviewTitle').textContent, clear ? /unlinking/ : /selection/);
    }
    await h.apply();
    assert.deepEqual(h.calls.at(-1).payload, { action: 'apply', proposalId: p.id });
    assert.equal(h.notifications.length, 1); assert.equal(h.el('Apply').disabled, true);
    assert.equal(current, true);
    assert.deepEqual(handoff.change, data.receipt.result.changes[0]);
    assert.ok(Object.isFrozen(handoff.change));
    assert.equal(handoff.current(), false);
  }
});

test('assembly review refuses changed scenes, swapped maps, cross-scope responses and mismatched committed bytes', async t => {
  const data = assemblyApproval(), h = await harness(t, data);
  const { p, receipt } = data;
  await h.open(); await selectScope(h, LESELANG_ASSEMBLY_INPUT_SCOPE);
  h.input('Arguments', '{"custom":"draft"}');
  const clean = copy(p);
  for (const bad of [() => { p.content = p.content.replace('<game>', 'other'); },
    () => { p.inputSelection.next.id = p.objectId; },
    () => { p.inputSelection.previous.version = ''; },
    () => { p.inputSelection.previous = null; },
    () => { p.inputSelection.impact.previous.id = p.objectId; },
    () => { p.inputSelection.impact.next.actions[0].keys = ['BadKey']; },
    () => { p.inputSelection.impact.usage.references[0][1] = -1; },
    () => { p.inputSelection.worldId = 'world:another'; }]) {
    bad(); await h.run();
    assert.equal(h.el('Review').hidden, true); assert.equal(h.el('Apply').disabled, true);
    Object.assign(p, copy(clean));
  }
  for (const scope of ['world', LESELANG_INPUT_CREATE_SCOPE, LESELANG_INPUT_SCOPE]) {
    await selectScope(h, scope); await h.run();
    assert.equal(h.el('Review').hidden, true); assert.equal(h.el('Apply').disabled, true);
  }
  await selectScope(h, LESELANG_ASSEMBLY_INPUT_SCOPE);
  assert.equal(h.el('Arguments').value, '{"custom":"draft"}');
  await h.run(); assert.equal(h.el('Apply').disabled, false);
  receipt.result.changes[0].afterText += ' ';
  await h.apply(); await h.apply();
  assert.equal(h.el('Apply').disabled, true); assert.equal(h.notifications.length, 0);
  assert.equal(h.el('Arguments').value, '{"custom":"draft"}');
  assert.equal(h.calls.filter(v => v.payload.action === 'apply').length, 1);
});


async function inputActionApproval() {
  const { planInputAction } = await import('../../engine/input-map-action.mjs');
  const { prepareInputActionReview, inputActionResult } = await import('../../engine/input-action-review.mjs');
  const rev = c => 'sha256:' + c.repeat(64);
  const world = { id:'world:'+'b'.repeat(64),revision:rev('a') };
  const source = { worldId:world.id,baseRevision:world.revision,objectId:'c011ec70-2026-4113-8113-000000000001',
    sourcePath:'documents/inputs/layout.json',sourceRevision:rev('1'),content:JSON.stringify({
      format:'viento-input-map',schemaVersion:1,actions:[{name:'pause',keys:['KeyP','KeyS']}] }) };
  const plan = planInputAction(source.content,'save_checkpoint','KeyS');
  const { review } = prepareInputActionReview(source,plan,rev('2'));
  const p = { id:'add-one',expiresAt:proposal().expiresAt,...review };
  const receipt = { status:'applied',proposalId:p.id,result:inputActionResult(p,{ ...source,
    revision:rev('3'),content:plan.after,sourceRevision:rev('2') }) };
  return { world,p,receipt,request(command) {
    if (command.action==='catalog') return { ...catalog(),scope:command.scope,world,canPropose:true };
    if (command.action==='apply') return copy(receipt);
    return { ...runResult([copy(p)]),scope:command.scope,world };
  } };
}

test('adding a key shows the whole source, checkpoint risk and the other action, then hands back only the verified change', async t => {
  const data = await inputActionApproval();
  let applied;
  const h = await harness(t,{...data,applied:(_,handoff)=>{ applied=handoff; }});
  await h.open();await selectScope(h,LESELANG_INPUT_ACTION_SCOPE);
  assert.match(h.el('Source').value,/studio\.input_map\.action\.suggest/);
  assert.equal(h.el('Example').children.length,3);
  await h.run();
  assert.equal(h.calls.at(-1).payload.allowProposals,true);
  for(const lang of ['en','ja','zh-CN']) {
    h.language(lang);
    const fields=h.el('Proposal').children.map(n=>n.textContent);
    assert.deepEqual([fields[1],fields[3],fields[5]],['save_checkpoint','KeyS','pause']);
    assert.match(h.el('ReviewHint').textContent,lang==='en'?/checkpoint/i:lang==='ja'?/チェックポイント/:/检查点/);
    assert.equal(h.el('ProposalContent').textContent,data.p.beforeText);
    assert.equal(h.el('ProposalChanges').textContent,data.p.content);
    assert.equal(h.el('Apply').disabled,false);
  }
  await h.apply();await h.apply();
  assert.deepEqual(h.calls.at(-1).payload,{action:'apply',proposalId:data.p.id});
  assert.deepEqual(applied.change,data.receipt.result.changes[0]);
  assert.equal(h.calls.filter(row=>row.payload.action==='apply').length,1);
  assert.equal(h.notifications.length,1);
});

test('an addition cannot use another scope or changed layout, and an unverified receipt never refreshes or replays', async t => {
  const data=await inputActionApproval(),h=await harness(t,data),{ p,receipt }=data;
  await h.open();await selectScope(h,LESELANG_INPUT_ACTION_SCOPE);
  h.input('Arguments','{"object_id":"author draft"}');
  const clean=copy(p);
  for (const bad of [()=>{p.content=p.content.replace('pause','dash');},()=>{p.beforeText+=' ';},
    ()=>{p.inputAction.sharedWith=[];},()=>{p.inputAction.checkpointOverlap=false;},()=>{p.inputAction.index=0;},
    ()=>{p.inputAction.worldId='world:other';},()=>{p.command='property.set';}]) {
    bad();await h.run();
    assert.equal(h.el('Review').hidden,true);assert.equal(h.el('Apply').disabled,true);
    Object.assign(p,copy(clean));
  }
  for (const scope of ['world',LESELANG_INPUT_CREATE_SCOPE,LESELANG_INPUT_SCOPE,LESELANG_ASSEMBLY_INPUT_SCOPE]) {
    await selectScope(h,scope);await h.run();
    assert.equal(h.el('Review').hidden,true);assert.equal(h.el('Apply').disabled,true);
  }
  await selectScope(h,LESELANG_INPUT_ACTION_SCOPE);await h.run();
  assert.equal(h.el('Apply').disabled,false);
  receipt.result.changes[0].afterText+=' ';
  await h.apply();await h.apply();
  assert.equal(h.el('Apply').disabled,true);assert.equal(h.notifications.length,0);
  assert.equal(h.el('Arguments').value,'{"object_id":"author draft"}');
  assert.equal(h.calls.filter(row=>row.payload.action==='apply').length,1);
});


async function bindingApproval(operation) {
  const {planBindingChange}=await import('../../engine/input-map-bindings.mjs');
  const {prepareInputBindingReview,inputBindingResult}=await import('../../engine/input-action-review.mjs');
  const rev=c=>'sha256:'+c.repeat(64),world={id:'world:'+'b'.repeat(64),revision:rev('a')};
  const adding=operation==='add';
  const source={worldId:world.id,baseRevision:world.revision,objectId:'c011ec70-2026-4113-8113-000000000001',
    sourcePath:'documents/inputs/layout.json',sourceRevision:rev('1'),content:JSON.stringify({
      format:'viento-input-map',schemaVersion:1,actions:[{name:'pause',keys:adding?['KeyP']:['KeyP','KeyS']},
        {name:'save_checkpoint',keys:['KeyS']}]})};
  const plan=planBindingChange(source.content,operation,'pause','KeyS');
  const {review}=prepareInputBindingReview(source,plan,rev('2'));
  const p={id:'key-one',expiresAt:proposal().expiresAt,...review};
  const receipt={status:'applied',proposalId:p.id,result:inputBindingResult(p,{...source,revision:rev('3'),content:plan.after,sourceRevision:rev('2')})};
  return {world,p,receipt,request(command) {
    if(command.action==='catalog')return {...catalog(),scope:command.scope,world,canPropose:true};
    if(command.action==='apply')return copy(receipt);
    return {...runResult([copy(p)]),scope:command.scope,world};
  }};
}

test('a binding review shows ordered key lists, ownership and the checkpoint warning for a new collision in all languages',async t=>{
  for(const operation of ['add','remove']) {
    const data=await bindingApproval(operation),adding=operation==='add';
    let applied;
    const h=await harness(t,{...data,applied:(_,handoff)=>{applied=handoff;}});
    await h.open();await selectScope(h,LESELANG_INPUT_BINDING_SCOPE);
    assert.match(h.el('Source').value,/studio\.input_map\.binding\.inspect/);
    assert.equal(h.el('Example').children.length,5);
    await h.run();assert.equal(h.calls.at(-1).payload.allowProposals,true);
    for(const lang of ['zh-CN','ja','en']) {
      h.language(lang);
      const fields=h.el('Proposal').children.map(n=>n.textContent);
      assert.deepEqual([fields[1],fields[3],fields[5],fields[7],fields[9]],
        ['pause','KeyS',adding?'KeyP':'KeyP, KeyS',adding?'KeyP, KeyS':'KeyP','save_checkpoint']);
      assert.equal(/检查点|チェックポイント|checkpoint/i.test(h.el('ReviewHint').textContent),adding);
      assert.equal(h.el('ProposalContent').textContent,data.p.beforeText);
      assert.equal(h.el('ProposalChanges').textContent,data.p.content);
      assert.equal(h.el('Apply').disabled,false);
    }
    await h.apply();await h.apply();
    assert.deepEqual(h.calls.at(-1).payload,{action:'apply',proposalId:data.p.id});
    assert.deepEqual(applied.change,data.receipt.result.changes[0]);
    assert.equal(h.calls.filter(row=>row.payload.action==='apply').length,1);
    assert.equal(h.notifications.length,1);
  }
});

test('binding reviews reject wrong scopes, changed operations, another action or a different committed result',async t=>{
  const data=await bindingApproval('remove'),h=await harness(t,data),{p,receipt}=data;
  await h.open();await selectScope(h,LESELANG_INPUT_BINDING_SCOPE);
  h.input('Arguments','{"action_name":"author draft"}');
  const clean=copy(p);
  for(const change of [()=>{p.content=p.content.replace('pause','menu');},()=>{p.inputKeyChange.key='KeyT';},
    ()=>{p.inputKeyChange.keys=[];},()=>{p.inputKeyChange.beforeKeys=['KeyP'];},()=>{p.inputKeyChange.operation='add';},
    ()=>{p.inputKeyChange.sharedWith=[];},()=>{p.command='input.key_add';}]) {
    change();await h.run();
    assert.equal(h.el('Review').hidden,true);assert.equal(h.el('Apply').disabled,true);
    Object.assign(p,copy(clean));
  }
  for(const scope of ['world',LESELANG_INPUT_ACTION_SCOPE,LESELANG_INPUT_SCOPE,LESELANG_INPUT_CREATE_SCOPE]) {
    await selectScope(h,scope);await h.run();
    assert.equal(h.el('Review').hidden,true);assert.equal(h.el('Apply').disabled,true);
  }
  await selectScope(h,LESELANG_INPUT_BINDING_SCOPE);await h.run();assert.equal(h.el('Apply').disabled,false);
  receipt.result.changes[0].kind='input.action_add';
  await h.apply();await h.apply();
  assert.equal(h.el('Apply').disabled,true);assert.equal(h.notifications.length,0);
  assert.equal(h.el('Arguments').value,'{"action_name":"author draft"}');
  assert.equal(h.calls.filter(row=>row.payload.action==='apply').length,1);
});


test('a rejected binding change keeps the source and arguments and localizes the recovery advice',async t=>{
  const h=await harness(t,{ request(command) {
    if(command.action==='catalog')return {...catalog(),scope:command.scope,canPropose:true};
    throw Object.assign(Error('Rejected'),{payload:{diagnostics:[{code:'leselang_input_binding_invalid'}]}});
  }});
  await h.open();await selectScope(h,LESELANG_INPUT_BINDING_SCOPE);
  const program=h.el('Source').value;
  h.input('Arguments','{"action_name":"pause"}');await h.run();
  for(const lang of ['ja','en','zh-CN']) {
    h.language(lang);
    assert.match(h.el('Status').textContent,/16/);
    assert.equal(h.el('Arguments').value,'{"action_name":"pause"}');
    assert.equal(h.el('Source').value,program);
    assert.equal(h.el('Apply').disabled,true);
  }
});

test('the profile scope exposes only typed read examples and no proposal or slot operations', async t => {
  const scope = LESELANG_PROFILE_DRAFT_SCOPE;
  const h = await harness(t, { request: input => {
    if (input.action === 'catalog') return input.scope
      ? { ...catalog(), scope, canPropose: false, operations: LESELANG_PROFILE_DRAFT_OPERATIONS } : catalog();
    assert.equal(input.action, 'run');
    return { ...runResult(), scope };
  } });
  await h.open(); await selectScope(h, scope);
  assert.equal(h.el('Apply').hidden, true);
  assert.match(h.el('Source').value, /studio\.assembly\.progress\.assemblies\.page/);
  assert.match(h.el('Availability').textContent, /不读取存档/);
  h.runtime.window.confirm = () => true;
  await checkReadExamples(h, scope, LESELANG_PROFILE_DRAFT_OPERATIONS, ['profileList', 'profilePlan']);
  for (const language of ['en', 'ja', 'zh-CN']) {
    h.language(language);
    assert.equal(h.el('Apply').hidden, true);
    assert.equal(h.el('Example').children.length, 2);
    assert.equal(h.el('Example').value, 'profilePlan');
  }
});

test('a missing project service retains its draft and does not suggest reinstalling an available runtime', async t => {
  const h = await harness(t, { request: input => {
    assert.equal(input.action, 'catalog');
    return input.scope ? { ...catalog(), scope: LESELANG_PROFILE_DRAFT_SCOPE, canPropose: false, available: false,
      runtime: { available: true }, operations: LESELANG_PROFILE_DRAFT_OPERATIONS } : catalog();
  } });
  await h.open(); await selectScope(h, LESELANG_PROFILE_DRAFT_SCOPE);
  h.input('Arguments', '{"name":"draft"}');
  assert.match(h.el('Availability').textContent, /缺少.*服务/);
  h.language('en');
  assert.match(h.el('Availability').textContent, /lacks a service/);
  h.language('ja');
  assert.match(h.el('Availability').textContent, /サービス/);
  h.el('Run').dispatch('click'); await settle();
  assert.equal(h.el('Run').disabled, true);
  assert.equal(h.el('Arguments').value, '{"name":"draft"}');
  assert.equal(h.calls.length, 2);
});

test('compiler selection follows textarea line endings and expires after editing or closing', async () => {
  const { compileSelection } = await import('../../web/modules/leselang-compile-feedback.js');
  const source = 'fn main() =\r\n  bind(note: "雪🚉",\r\n  body: studio.workload.absent())';
  const start = source.indexOf('studio'), end = source.indexOf('(', start);
  const detail = { phase: 'compile', utf16: { start, end } };
  const ranges = [];
  const field = { value: source.replaceAll('\r\n', '\n'), focus() {}, setSelectionRange(a, b) { ranges.push(this.value.slice(a, b)); } };
  const select = compileSelection(field, source, detail);
  select();
  assert.deepEqual(ranges, ['studio.workload.absent']);
  const split = source.indexOf('🚉') + 1;
  for (const utf16 of [{ start: split, end }, { start: 0, end: split }, { start: source.indexOf('\n'), end },
    { start: -1, end }, { start: 0, end: source.length + 1 }]) {
    assert.equal(compileSelection(field, source, { ...detail, utf16 }), undefined);
  }
  field.value += ' ';
  select();
  field.value = field.value.trimEnd();
  field.isConnected = false;
  select();
  assert.equal(ranges.length, 1);
});
