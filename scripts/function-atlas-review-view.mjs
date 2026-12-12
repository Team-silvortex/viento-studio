/** Offline contextual review. Deliberately separate from legacy score observations. */
export function renderReviewHtml(review, atlas) {
  const encoded = JSON.stringify({ review, features: atlas.axes.function.map(({ id, label }) => ({ id, label })), workflows: atlas.workflows.map(({ id, label }) => ({ id, label })), counts: {
    architectures: atlas.axes.architecture.length, functions: atlas.axes.function.length, implementations: atlas.axes.implementation.length,
    bindings: atlas.bindings.length, cells: atlas.cells.length, dependencies: atlas.dependencies.length,
    workflows: atlas.workflows.length, evidence: atlas.evidence.length, evidenceFiles: new Set(atlas.evidence.map(item => item.path)).size,
    gapsUnreviewed: atlas.workflows.filter(item => !Object.hasOwn(item, 'gaps')).length,
    gapsEmpty: atlas.workflows.filter(item => Array.isArray(item.gaps) && !item.gaps.length).length,
  } }).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
  return String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">
<title>Viento · Contextual function network review</title>
<style>
:root{color-scheme:light dark;--bg:#f3f5f8;--surface:#fff;--text:#182b3d;--muted:#52667a;--line:#ccd7df;--accent:#156556;--soft:#edf5f3;--warn:#855618}
@media(prefers-color-scheme:dark){:root{--bg:#0c1520;--surface:#142331;--text:#e2edf6;--muted:#abc0d1;--line:#345066;--accent:#89ddbf;--soft:#1c3537;--warn:#f2c47c}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 system-ui,sans-serif}main{max-width:1380px;margin:auto;padding:28px}a{color:var(--accent);overflow-wrap:anywhere}h1{font-size:clamp(24px,4vw,36px);line-height:1.2}h2{font-size:22px}h3{font-size:18px;margin:0 0 10px}p{margin:8px 0 16px}.muted,small{color:var(--muted)}.notice{padding:16px 20px;border-left:4px solid var(--accent);background:var(--surface)}.counts{display:flex;gap:12px;flex-wrap:wrap;margin:20px 0}.count{background:var(--surface);border:1px solid var(--line);padding:9px 15px;border-radius:8px}strong{font-weight:650}.filters{display:grid;grid-template-columns:2fr 1fr 1fr;gap:16px;align-items:end}.field{display:flex;flex-direction:column;gap:5px}input,select,button{font:inherit;color:inherit;background:var(--surface);border:1px solid var(--line);border-radius:7px;min-height:42px;padding:7px 10px;min-width:0}button,summary{cursor:pointer}a:focus-visible,input:focus-visible,select:focus-visible,button:focus-visible,summary:focus-visible{outline:3px solid var(--accent);outline-offset:3px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.card{padding:20px;background:var(--surface);border:1px solid var(--line);border-radius:10px;min-width:0;overflow-wrap:anywhere}.card:target{outline:3px solid var(--accent);scroll-margin-top:20px}.tag{display:inline-block;border:1px solid var(--line);border-radius:5px;padding:1px 8px;font-size:13px;margin:0 6px 6px 0}.ready{background:var(--soft)}.pending{color:var(--warn)}.card dl{display:grid;grid-template-columns:100px minmax(0,1fr);gap:4px 12px;font-size:14px}.card dt{color:var(--muted)}.card dd{margin:0}.card ul{padding-left:20px}.links{display:flex;gap:8px 14px;flex-wrap:wrap}.context{margin-top:12px}.section{margin:24px 0}summary{min-height:32px;font-weight:600}.observation{margin:12px 0;padding:12px;border:1px solid var(--line);border-radius:6px}.hash{font:12px/1.5 ui-monospace,monospace;overflow-wrap:anywhere}.skip{position:absolute;left:20px;top:-100px}.skip:focus{top:8px;background:var(--surface);padding:12px}[hidden]{display:none!important}footer{margin-top:36px;font-size:13px;color:var(--muted)}
@media(max-width:760px){main{padding:18px 14px}.filters,.grid{grid-template-columns:minmax(0,1fr)}.card{padding:14px}.card dl{grid-template-columns:82px minmax(0,1fr)}}
</style></head><body>
<a class="skip" href="#gates">Skip to acceptance gates</a><main>
<header><h1>Viento function network · contextual review</h1><p id="baseline" class="muted"></p><nav class="links"><a href="FEATURE_ATLAS.md">Reading guide</a><a href="FUNCTION_ATLAS_REVIEW.md">Review Markdown</a><a href="function-atlas-review.json">Review JSON</a><a href="function-atlas.html">Historical relationship scores</a><a href="MILESTONE_0.5.0.md">0.5.0 exit gates</a></nav></header>
<div class="notice"><p id="scope"></p><p>Relationships, observations and acceptance gates are separate records. Source membership does not promote a historical delivery score. D / I / R / A / X / F are evidence classes, with no ordering or overall completion percentage. Missing review means unknown. Pinned source-inspection hashes may refer to local Git blobs at the full revision; links open working-tree paths. Reported and executed proofs remain byte-checked against current files.</p></div>
<div id="counts" class="counts" aria-label="Network inventory"></div><p id="inventory-note" class="muted"></p>
<section class="section" aria-label="Review filters"><div class="filters"><label class="field">Search gates<input id="search" type="search" autocomplete="off" placeholder="For example: blank, Lese, installed"></label><label class="field">Acceptance context<select id="context"><option value="">All contexts</option></select></label><label class="field">Recorded gate state<select id="state"><option value="">All states</option></select></label></div><button id="reset" type="button">Clear filters</button><p id="results" role="status" aria-live="polite"></p><div id="context-detail" class="context"></div></section>
<section class="section" aria-labelledby="gates-heading"><h2 id="gates-heading">Acceptance gates</h2><p class="muted">A next task is eligible only when its recorded permission is settled, its prerequisites passed and its state is open or failed. This is a planning filter, never an execution grant. Gate order is authored; it is not a maturity ranking.</p><div id="gates" class="grid"></div><p id="empty" hidden>No gates match. A context without a gate is unreviewed, not accepted.</p></section>
<section class="section" aria-labelledby="membership-heading"><h2 id="membership-heading">Source release membership</h2><p class="muted">Explicit membership covers only the listed features. Unlisted features are not classified by this review. Historical scores and their original contexts remain unchanged.</p><div id="membership" class="grid"></div></section>
<section class="section" aria-labelledby="edges-heading"><h2 id="edges-heading">Cross-project contract edges</h2><p class="muted">Local references to collaboration or research. This review does not approve a team-wide API, share a runtime or transfer authority.</p><div id="edges" class="grid"></div></section>
<noscript><p>Filters require JavaScript. The full equivalent review is available in the Markdown link above. This file embeds its data and does not fetch any resources.</p></noscript>
<footer>Offline, read-only review · Evidence is reported at its original scope; rendering this view does not rerun it · Repository file links require the original docs layout.</footer>
</main><script id="review-data" type="application/json">${encoded}</script><script>
'use strict';
(() => {
  const { review, features, workflows, counts } = JSON.parse(document.getElementById('review-data').textContent);
  const $ = id => document.getElementById(id), byId = values => new Map(values.map(value => [value.id, value]));
  const contexts = byId(review.contexts), observations = byId(review.observations), gates = byId(review.gates), names = byId(features), flows = byId(workflows);
  function node(tag, text, className) { const result = document.createElement(tag); if (text !== undefined) result.textContent = text; if (className) result.className = className; return result; }
  function link(href, label) { const result = node('a', label); result.href = href; return result; }
  function gateLink(id, label) { const result = link('#gate-' + id, label); result.addEventListener('click', event => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && !(event.button > 0) && !event.defaultPrevented) showGate(id); }); return result; }
  function fileLink(path) { const value = String(path || ''), parts = value.split('/'); const result = node('a', value); if (parts.length && parts.every(part => part && part !== '.' && part !== '..' && !/[:\\\u0000-\u001f]/.test(part))) result.href = '../' + parts.map(encodeURIComponent).join('/'); return result; }
  function definitions(items) { const result = node('dl'); for (const [key, value] of items) result.append(node('dt', key), node('dd', value === null ? 'Unknown / not assigned' : String(value))); return result; }
  function featureLinks(ids) { const result = node('div', undefined, 'links'); ids.forEach(id => result.append(link('function-atlas.html#feature=' + encodeURIComponent(id), names.get(id)?.label || id))); return result; }
  function option(select, id, label) { const result = node('option', label); result.value = id; select.append(result); }
  function ready(gate) { return ['open', 'failed'].includes(gate.state) && gate.permission === 'settled' && gate.dependsOn.every(id => gates.get(id)?.state === 'passed'); }
  function observationView(id) {
    const item = observations.get(id), result = node('article', undefined, 'observation');
    result.append(node('h3', item.id), definitions([['Context', contexts.get(item.context).label], ['Evidence', item.evidenceTypes.join(' / ')], ['Outcome', item.outcome], ['Provenance', item.provenance], ['Observed', item.observedAt], ['Version', item.sourceVersion], ['Revision', item.sourceRevision]]), node('p', item.scope));
    if (item.command !== null) result.append(node('p', item.command, 'hash'));
    const files = node('ul'); item.refs.forEach(ref => { const row = node('li'); row.append(fileLink(ref.path), node('p', ref.sha256, 'hash')); files.append(row); }); result.append(files);
    const limits = node('ul'); item.limitations.forEach(text => limits.append(node('li', text))); result.append(limits); return result;
  }
  function evidenceDetails(ids) { const result = node('details'); result.append(node('summary', ids.length + ' scoped observations')); ids.forEach(id => result.append(observationView(id))); return result; }
  function gateView(gate) {
    const result = node('article', undefined, 'card'); result.id = 'gate-' + gate.id; result.dataset.gate = gate.id;
    result.append(node('h3', gate.label), node('span', gate.state, 'tag'), node('span', contexts.get(gate.context).label, 'tag'));
    result.append(node('p', gate.reason), node('p', 'Acceptance: ' + gate.acceptance));
    const next = node('p', (ready(gate) ? 'Eligible next task: ' : 'Next gate / pending: ') + gate.next, ready(gate) ? 'ready' : 'pending'); result.append(next);
    result.append(definitions([['Evidence needed', gate.requiredEvidence.join(' / ')], ['Permission', gate.permission], ['Owner', gate.owner], ['Reviewer', gate.reviewer]]));
    if (gate.dependsOn.length) { const list = node('div', undefined, 'links'); gate.dependsOn.forEach(id => list.append(gateLink(id, gates.get(id).label + ' · ' + gates.get(id).state))); result.append(node('p', 'Prerequisites:'), list); }
    result.append(featureLinks(gate.functions)); const routes = node('div', undefined, 'links'); gate.workflows.forEach(id => routes.append(link('function-atlas.html#workflow=' + encodeURIComponent(id), flows.get(id)?.label || id))); result.append(routes, evidenceDetails(gate.observations)); return result;
  }
  function render() {
    const context = $('context').value, state = $('state').value, query = $('search').value.toLowerCase().trim();
    const visible = review.gates.filter(gate => (!context || gate.context === context) && (!state || gate.state === state) && (!query || [gate.id, gate.label, gate.reason, gate.acceptance, gate.next, ...gate.functions].join(' ').toLowerCase().includes(query)));
    $('gates').replaceChildren(...visible.map(gateView)); $('results').textContent = visible.length + ' of ' + review.gates.length + ' recorded gates; ' + visible.filter(ready).length + ' eligible next tasks in this view.'; $('empty').hidden = visible.length !== 0;
    $('context-detail').replaceChildren(); const item = contexts.get(context); if (item) $('context-detail').append(definitions(Object.entries(item).filter(([key]) => key !== 'id')));
  }
  function showGate(id) { const gate = gates.get(id); if (!gate) return; $('context').value = gate.context; $('state').value = ''; $('search').value = ''; render(); const target = $('gate-' + id); target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); if (typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'nearest' }); }
  function readRoute() { const match = /^#gate-([a-zA-Z0-9_.-]+)$/.exec(window.location?.hash || ''); if (match) showGate(match[1]); }
  $('baseline').textContent = review.baseline.date + ' · Source ' + review.baseline.sourceVersion + ' · ' + review.baseline.sourceCommit;
  $('scope').textContent = review.baseline.scope;
  for (const key of ['architectures', 'functions', 'implementations', 'bindings', 'cells', 'dependencies', 'workflows']) $('counts').append(node('span', counts[key] + ' ' + key, 'count'));
  $('inventory-note').textContent = counts.evidence + ' evidence entries refer to ' + counts.evidenceFiles + ' distinct files; neither counts independent executions. ' + counts.gapsUnreviewed + ' workflows have no recorded gap review, ' + counts.gapsEmpty + ' explicitly list no additional gaps; neither means complete.';
  review.contexts.forEach(item => option($('context'), item.id, item.label)); [...new Set(review.gates.map(item => item.state))].forEach(state => option($('state'), state, state));
  for (const item of review.sourceMembership) { const card = node('article', undefined, 'card'); card.append(node('h3', item.version + ' · ' + item.id), node('p', item.revision, 'hash'), node('p', item.scope), featureLinks(item.functions), evidenceDetails(item.observations)); $('membership').append(card); }
  for (const item of review.crossProjectEdges) { const card = node('article', undefined, 'card'); card.append(node('h3', item.id + ' · ' + item.label), definitions([['Relation', item.relationship], ['Producer', item.producer], ['Consumer', item.consumer], ['Producer rev', item.producerRevision], ['Consumer rev', item.consumerRevision], ['Contract', item.contract]]), node('p', item.scope), gateLink(item.gate, gates.get(item.gate).label)); $('edges').append(card); }
  $('search').addEventListener('input', render); $('context').addEventListener('change', render); $('state').addEventListener('change', render);
  $('reset').addEventListener('click', () => { $('search').value = ''; $('context').value = ''; $('state').value = ''; render(); }); render(); window.addEventListener('hashchange', readRoute); readRoute();
})();
</script></body></html>`;
}
