import { createReadSlot } from '../../engine/editor-reads.mjs';
import { createLeselangControlSession } from '../../engine/leselang-control-session.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { LESELANG_MENU_SCOPE, LESELANG_MENU_OPERATIONS, LESELANG_FILM_SCOPE, LESELANG_FILM_OPERATIONS,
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
  const h = await dialogHarness('app-leselang-control', { createReadSlot, createLeselangControlSession, LESELANG_MENU_SCOPE, LESELANG_FILM_SCOPE, LESELANG_FILM_MOTION_SCOPE,
    isLeselangFilmScope, t: (key, ...args) => (language === 'en' ? en[key] || key : language === 'ja' ? ja[key] || key : key).replace(/\{(\d+)\}/g, (_, n) => String(args[n] ?? '')),
    onLanguageChange: listener => { listeners.push(listener); return () => listeners.splice(listeners.indexOf(listener), 1); } });
  const state = { available: true, editable: true, dirty: false, creating: false, busy: false, sourceToken: 'one', ...options.context };
  const controller = h.runtime.setupLeselangControl({ getContext: () => state, setBusy: value => { busy.push(value); },
    request: async (payload, requestOptions) => {
      calls.push({ payload: copy(payload), signal: requestOptions?.signal });
      if (options.request) return options.request(payload, requestOptions);
      if (payload.action === 'catalog') return copy(options.catalog || catalog());
      if (payload.action === 'run') return copy(options.result || runResult());
      return copy(options.receipt || appliedResult());
    }, applied: async receipt => { notifications.push(copy(receipt)); await options.applied?.(receipt); } });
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
  current.runtime = { id: 'native-worker', profile: 'lese.operations', available: true, protocolVersion: 4 };
  current.control = { coverage: 'incremental', operations: [{ name: 'studio.behavior.propose_create', effect: 'propose',
    available: false, unavailableReasons: ['behavior_creation_unavailable'] }],
    apply: { singleDispatch: true, unknownOutcome: 'refresh-before-next-action' } };
  const h = await harness(t, { catalog: current }); await h.open();
  const displayed = JSON.parse(h.el('Operations').textContent);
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
  await checkFilmExamples(h, 'film', LESELANG_FILM_OPERATIONS, ['episodes', 'episode', 'issues', 'shots', 'shot', 'shotMove',
    'cuts', 'cut', 'cutIssues', 'clips', 'clip', 'cutCreate', 'clipTrim', 'clipMove', 'clipReplace', 'clipSplit', 'cutFrame', 'cutAudio', 'cueSummary', 'cueMix',
    'audioPage', 'audioPut', 'audioMix', 'audioRemove', 'audioMute',
    'layersPage', 'layerText', 'layerMedia', 'layerPlace', 'layerStyle', 'layerMove', 'layerRemove']);
  h.el('Example').value = 'shotMove'; h.click('LoadExample');
  h.input('Arguments', '{"shot_id":"S21"}'); h.language('en'); h.language('ja');
  await selectScope(h, 'film-motion');
  assert.deepEqual(h.calls.at(-1).payload, { action: 'catalog', scope: 'film-motion' });
  assert.equal(h.el('Apply').hidden, true); assert.equal(h.el('Apply').disabled, true);
  assert.equal(h.el('Report').hidden, true); assert.equal(h.el('Example').value, 'episodes');
  await checkFilmExamples(h, 'film-motion', LESELANG_FILM_MOTION_OPERATIONS, ['episodes', 'cuts', 'cut', 'cutIssues', 'clips',
    'clip', 'cutFrame', 'layersPage', 'keyframesPage', 'transitionsPage', 'posesPage', 'keyframeLinear', 'keyframeSmooth',
    'keyframeHold', 'keyframeRemove', 'transitionPut', 'transitionRemove', 'renderPlan', 'renderStatus', 'reviewsPage', 'reviewCompare', 'deliveryPlan']);
  await selectScope(h, 'menu-edit');
  assert.match(h.el('Source').value, /menu\.recovery\.page/); assert.equal(h.el('Report').hidden, true);
  await selectScope(h, 'film'); assert.equal(h.el('Arguments').value, '{"shot_id":"S21"}');
  assert.equal(h.el('Example').value, 'shotMove'); assert.equal(h.el('Report').hidden, true);
  await selectScope(h, 'film-motion');
  assert.equal(h.el('Example').value, 'deliveryPlan'); assert.equal(h.el('Report').hidden, true);
});

async function checkFilmExamples(h, scope, operations, examples) {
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
  for (const [example, suffix] of [['recovery', 'recovery.page'], ['character', 'recovery.summary'], ['move', 'move'], ['recover', 'recover']]) {
    h.el('Example').value = example; h.click('LoadExample');
    assert.ok(h.el('Source').value.includes('studio.behavior.creation.menu.' + suffix + '('));
    const schema = LESELANG_MENU_OPERATIONS.find(row => row.name.endsWith('.' + suffix));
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
