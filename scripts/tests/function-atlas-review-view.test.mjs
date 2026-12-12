import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { renderReviewHtml } from '../function-atlas-review-view.mjs';
import { dialogHarness } from './dialog-harness.mjs';

function input() {
  const context = (id, backend) => ({ id, label: id + ' context', workload: '2D', backend, host: 'development browser', platform: 'Linux', control: 'GUI', artifact: 'author project', versionScope: 'original report only' });
  const observation = { id: 'historical', context: 'godot', evidenceTypes: ['R'], outcome: 'passed', provenance: 'reported', sourceRevision: null, sourceVersion: '0.3.3', observedAt: '2026-12-01', refs: [{ path: 'docs/proof [a].json', sha256: 'a'.repeat(64) }], scope: 'Small pilot only', limitations: ['No installed acceptance'], command: null };
  const gate = (id, state = 'open', changes = {}) => ({ id, label: id + ' task', context: 'godot', functions: ['scene'], workflows: ['author'], dependsOn: [], permission: 'settled', state, requiredEvidence: ['R'], observations: [], acceptance: 'A real author flow', next: 'Create and reopen', reason: 'Not yet run', owner: null, reviewer: null, ...changes });
  const review = { schemaVersion: 1, baseline: { date: '2026-12-07', sourceVersion: '0.3.5', sourceCommit: 'b'.repeat(40), atlasSha256: 'c'.repeat(64), scope: 'Contextual review only' }, contexts: [context('godot', 'Godot'), context('bevy', 'Bevy'), context('empty', 'native candidate')], observations: [observation],
    gates: [gate('pilot', 'passed', { observations: ['historical'] }), gate('complete', 'open', { dependsOn: ['pilot'] }), gate('delivery', 'open', { dependsOn: ['complete'] }), gate('no-grant', 'open', { permission: 'unresolved' }), gate('future', 'unreviewed', { context: 'bevy' }), gate('excluded', 'not-applicable'), gate('retry', 'failed'), gate('blocked', 'blocked')],
    sourceMembership: [{ id: 'release', version: '0.3.5', revision: 'b'.repeat(40), functions: ['scene'], observations: ['historical'], scope: 'Explicit source membership does not rescore delivery' }],
    crossProjectEdges: [{ id: 'E09', label: 'Native research', relationship: 'research', producer: 'Nuis', consumer: 'Viento', producerRevision: null, consumerRevision: null, contract: 'Candidate, not frozen', gate: 'future', scope: 'No native host accepted' }] };
  const atlas = { axes: { architecture: [{ id: 'a' }], function: [{ id: 'scene', label: 'Scene creation' }], implementation: [{ id: 'i' }] }, bindings: [{ id: 'b' }], cells: [{ value: 2 }], dependencies: [], workflows: [{ id: 'author', label: 'Author workflow' }, { id: 'explicit-empty', gaps: [] }], evidence: [{ path: 'one' }, { path: 'one' }] };
  return { review, atlas };
}
async function fixture(values = input()) {
  const html = renderReviewHtml(values.review, values.atlas), h = await dialogHarness('app-source-search');
  h.document.body.innerHTML = html.match(/<body>([\s\S]*?)<script id="review-data"/)[1];
  const embedded = h.document.createElement('script'); embedded.id = 'review-data'; embedded.textContent = html.match(/<script id="review-data" type="application\/json">([\s\S]*?)<\/script>/)[1]; h.document.body.append(embedded);
  vm.runInContext(html.match(/<script>\n([\s\S]*?)<\/script>/)[1], h.runtime);
  const el = id => h.document.getElementById(id);
  return { ...h, ...values, html, el, choose(id, value) { el(id).value = value; el(id).dispatch(id === 'search' ? 'input' : 'change'); }, cards() { return el('gates').children; } };
}

test('context filters isolate backend gates without transferring scores or acceptance', async () => {
  const h = await fixture(); assert.equal(h.cards().length, 8); h.choose('context', 'bevy');
  assert.deepEqual(h.cards().map(item => item.dataset.gate), ['future']); assert.match(h.el('context-detail').textContent, /Bevy/); assert.doesNotMatch(h.el('gates').textContent, /Small pilot only/);
  assert.match(h.el('results').textContent, /0 eligible next tasks/); assert.match(h.el('gates').textContent, /unreviewed/);
  h.choose('context', 'empty'); assert.equal(h.cards().length, 0); assert.equal(h.el('empty').hidden, false); assert.match(h.el('empty').textContent, /unreviewed, not accepted/);
});

test('only open or failed gates with settled permission and passed prerequisites are eligible', async () => {
  const h = await fixture(); assert.match(h.el('results').textContent, /2 eligible next tasks/);
  assert.match(h.el('gates').querySelector('[data-gate="complete"]').textContent, /Eligible next task:/);
  for (const id of ['pilot', 'delivery', 'no-grant', 'future', 'excluded', 'blocked']) assert.doesNotMatch(h.el('gates').querySelector('[data-gate="' + id + '"]').textContent, /Eligible next task:/, id);
  h.choose('state', 'open'); assert.equal(h.cards().length, 3); assert.match(h.el('results').textContent, /1 eligible next tasks/);
  assert.equal(h.el('gates').querySelector('[data-gate="complete"]').querySelector('a').href, '#gate-pilot');
});

test('search, state and context intersect, and reset restores the full recorded review', async () => {
  const h = await fixture(); h.choose('context', 'godot'); h.choose('state', 'open'); h.choose('search', 'delivery'); assert.deepEqual(h.cards().map(item => item.dataset.gate), ['delivery']);
  h.choose('search', 'Bevy is not accepted'); assert.equal(h.cards().length, 0); h.el('reset').click(); assert.equal(h.cards().length, 8); assert.equal(h.el('context-detail').children.length, 0);
});

test('evidence preserves original provenance, unknown revisions and source membership as independent facts', async () => {
  const values = input(), before = structuredClone(values), h = await fixture(values);
  assert.deepEqual(values, before); assert.equal(values.atlas.cells[0].value, 2);
  assert.match(h.el('gates').textContent, /reported/); assert.match(h.el('gates').textContent, /Unknown \/ not assigned/); assert.match(h.el('gates').textContent, /0\.3\.3/);
  assert.match(h.el('membership').textContent, /0\.3\.5/); assert.match(h.el('membership').textContent, /does not rescore delivery/);
  assert.match(h.el('inventory-note').textContent, /2 evidence entries refer to 1 distinct files/); assert.match(h.el('inventory-note').textContent, /neither means complete/);
  assert.match(h.el('edges').textContent, /Candidate, not frozen/); assert.equal(h.el('edges').querySelector('a').href, '#gate-future');
  assert.equal(h.el('gates').querySelectorAll('a').some(item => item.href === 'function-atlas.html#feature=scene'), true);
  assert.equal(h.el('gates').querySelectorAll('a').some(item => item.href === 'function-atlas.html#workflow=author'), true);
});

test('hostile descriptions remain text and cannot break out of embedded JSON or inject resource loads', async () => {
  const values = input(), hostile = '</script><img src=https://evil.invalid onerror=alert(1)> & \u2028'; values.review.gates[0].label = hostile; values.review.contexts[0].label = hostile;
  const h = await fixture(values); assert.ok(h.el('gates').textContent.includes(hostile)); assert.ok(h.el('context').textContent.includes(hostile));
  assert.doesNotMatch(h.html, /<img|<script[^>]+src=|<link[^>]+href=/); assert.match(h.html, /\\u003c\/script\\u003e/);
  assert.equal(h.document.querySelectorAll('img').length, 0);
});

test('repository evidence links encode names and refuse absolute, traversing and scheme paths', async () => {
  const values = input(); values.review.observations[0].refs.push(...['../outside', '/absolute', 'javascript:alert(1)', 'dir\\outside', 'a//b'].map(path => ({ path, sha256: 'd'.repeat(64) })));
  const h = await fixture(values), links = h.el('gates').querySelectorAll('a');
  assert.equal(links.some(item => item.href === '../docs/proof%20%5Ba%5D.json'), true);
  for (const path of ['../outside', '/absolute', 'javascript:alert(1)', 'dir\\outside', 'a//b']) assert.equal(links.find(item => item.textContent === path)?.getAttribute('href'), null);
});


test('gate links reveal targets outside active filters and hash navigation restores the target context', async () => {
  const h = await fixture(); h.choose('context', 'godot'); h.choose('state', 'open'); h.choose('search', 'complete');
  h.el('edges').querySelector('a').click(); assert.equal(h.el('context').value, 'bevy'); assert.deepEqual(h.cards().map(item => item.dataset.gate), ['future']); assert.equal(h.document.activeElement.id, 'gate-future');
  h.runtime.window.location = { hash: '#gate-delivery' }; h.runtime.window.dispatch('hashchange'); assert.equal(h.el('context').value, 'godot'); assert.equal(h.document.activeElement.id, 'gate-delivery');
  h.choose('search', 'delivery'); h.el('gate-delivery').querySelector('a').click(); assert.equal(h.document.activeElement.id, 'gate-complete'); assert.equal(h.el('search').value, '');
});


test('HTML hash semantics distinguish full-revision source blobs from current proof files and links', async () => {
  const { html } = await fixture();
  assert.match(html, /Pinned source-inspection hashes may refer to local Git blobs at the full revision; links open working-tree paths/);
  assert.match(html, /Reported and executed proofs remain byte-checked against current files/);
});
