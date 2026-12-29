import { gapGroups, independentObservations, reviewInventory, verificationRows, workflowSurvey } from './function-atlas-scopes.mjs';

/** Offline contextual review. Deliberately separate from legacy score observations. */
export function renderReviewHtml(review, atlas) {
  const encoded = JSON.stringify({ review, gaps: gapGroups(atlas), independent: independentObservations(review),
    features: atlas.axes.function.map(({ id, label }) => ({ id, label })), workflows: atlas.workflows.map(({ id, label }) => ({ id, label })), counts: {
    architectures: atlas.axes.architecture.length, functions: atlas.axes.function.length, implementations: atlas.axes.implementation.length,
    bindings: atlas.bindings.length, cells: atlas.cells.length, dependencies: atlas.dependencies.length,
    workflows: atlas.workflows.length, evidence: atlas.evidence.length, evidenceFiles: new Set(atlas.evidence.map(item => item.path)).size,
    ...reviewInventory(review, atlas),
  }, survey: workflowSurvey(atlas), verifications: verificationRows(review, atlas) }).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
  return String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">
<title>Viento · Contextual function network review</title>
<style>
:root{color-scheme:light dark;--bg:#f3f5f8;--surface:#fff;--text:#182b3d;--muted:#52667a;--line:#ccd7df;--accent:#156556;--soft:#edf5f3;--warn:#855618}
@media(prefers-color-scheme:dark){:root{--bg:#0c1520;--surface:#142331;--text:#e2edf6;--muted:#abc0d1;--line:#345066;--accent:#89ddbf;--soft:#1c3537;--warn:#f2c47c}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.6 system-ui,sans-serif}main{max-width:1380px;margin:auto;padding:28px}a{color:var(--accent);overflow-wrap:anywhere}h1{font-size:clamp(24px,4vw,36px);line-height:1.2}h2{font-size:22px}h3{font-size:18px;margin:0 0 10px}p{margin:8px 0 16px}.muted,small{color:var(--muted)}.notice{padding:16px 20px;border-left:4px solid var(--accent);background:var(--surface)}.counts{display:flex;gap:12px;flex-wrap:wrap;margin:20px 0}.count{background:var(--surface);border:1px solid var(--line);padding:9px 15px;border-radius:8px}strong{font-weight:650}.filters{display:grid;grid-template-columns:2fr 1fr 1fr;gap:16px;align-items:end}.field{display:flex;flex-direction:column;gap:5px}input,select,button{font:inherit;color:inherit;background:var(--surface);border:1px solid var(--line);border-radius:7px;min-height:42px;padding:7px 10px;min-width:0}button,summary{cursor:pointer}a:focus-visible,input:focus-visible,select:focus-visible,button:focus-visible,summary:focus-visible{outline:3px solid var(--accent);outline-offset:3px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.card{padding:20px;background:var(--surface);border:1px solid var(--line);border-radius:10px;min-width:0;overflow-wrap:anywhere}.card:target{outline:3px solid var(--accent);scroll-margin-top:20px}.tag{display:inline-block;border:1px solid var(--line);border-radius:5px;padding:1px 8px;font-size:13px;margin:0 6px 6px 0}.ready{background:var(--soft)}.pending{color:var(--warn)}.card dl{display:grid;grid-template-columns:100px minmax(0,1fr);gap:4px 12px;font-size:14px}.card dt{color:var(--muted)}.card dd{margin:0}.card ul{padding-left:20px}.links{display:flex;gap:8px 14px;flex-wrap:wrap}.context{margin-top:12px}.section{margin:24px 0}summary{min-height:32px;font-weight:600}.observation{margin:12px 0;padding:12px;border:1px solid var(--line);border-radius:6px}.hash{font:12px/1.5 ui-monospace,monospace;overflow-wrap:anywhere}.skip{position:absolute;left:20px;top:-100px}.skip:focus{top:8px;background:var(--surface);padding:12px}[hidden]{display:none!important}footer{margin-top:36px;font-size:13px;color:var(--muted)}
body{overflow-wrap:anywhere}.field{min-width:0}select{width:100%}.filters{margin-bottom:12px}
.check{padding:12px 14px;background:var(--soft);border-radius:6px;margin:12px 0}.check p{margin:4px 0}
.check .links{gap:6px 16px;margin-top:8px}.check a{font-variant-numeric:tabular-nums}
#observations{display:grid;gap:8px}#observations details{padding:10px 16px}
#observations summary{line-height:1.5}#observations .observation{border:0;margin:0;padding:8px 0}
@media(max-width:760px){main{padding:18px 14px}.filters,.grid{grid-template-columns:minmax(0,1fr)}.card{padding:14px}.card dl{grid-template-columns:82px minmax(0,1fr)}}
</style></head><body>
<a class="skip" href="#gates">Skip to acceptance gates</a><main>
<header><h1>Viento function network · contextual review</h1><p id="baseline" class="muted"></p><nav class="links"><a href="FEATURE_ATLAS.md">Reading guide</a><a href="FUNCTION_ATLAS_REVIEW.md">Review Markdown</a><a href="function-atlas-review.json">Review JSON</a><a href="function-atlas.html">Historical relationship scores</a><a href="MILESTONE_0.5.0.md">0.5.0 exit gates</a></nav></header>
<div class="notice"><p id="scope"></p><p>Relationships, observations and acceptance gates are separate records. Source membership does not promote a historical delivery score. D / I / R / A / X / F are evidence classes, with no ordering or overall completion percentage. Missing review means unknown. Pinned source-inspection hashes may refer to local Git blobs at the full revision; links open working-tree paths. Reported and executed proofs remain byte-checked against current files.</p></div>
<div id="counts" class="counts" aria-label="Network inventory"></div><p id="inventory-note" class="muted"></p>
<details id="survey"><summary>Browse workflow gaps and unindexed functions</summary></details>
<nav id="eligible" class="links" aria-label="Eligible checks"></nav>
<section class="section" aria-label="Review filters"><div class="filters"><label class="field">Search gates and evidence<input id="search" type="search" autocomplete="off" placeholder="Binding, workflow, report or keyword"></label><label class="field">Acceptance context<select id="context"><option value="">All contexts</option></select></label><label class="field">Recorded gate state<select id="state"><option value="">All states</option></select></label></div><button id="reset" type="button">Clear filters</button><p id="results" role="status" aria-live="polite"></p><div id="context-detail" class="context"></div></section>
<section class="section" aria-labelledby="gates-heading"><h2 id="gates-heading">Acceptance gates</h2><p class="muted">A next task is eligible only when its recorded permission is settled, its prerequisites passed and its state is open or failed. This is a planning filter, never an execution grant. Gate order is authored; it is not a maturity ranking.</p><div id="gates" class="grid"></div><p id="empty" hidden>No gates match. A context without a gate is unreviewed, not accepted.</p></section>
<section class="section" aria-labelledby="evidence-heading"><h2 id="evidence-heading">Evidence index</h2>
<p id="evidence-count" class="muted"></p>
<button id="show-independent" type="button">Show evidence outside gates and releases</button>
<details id="evidence-panel"><summary>Browse matching observations</summary><div id="observations"></div></details></section>
<section class="section" aria-labelledby="membership-heading"><h2 id="membership-heading">Source release membership</h2><p class="muted">Explicit membership covers only the listed features. Unlisted features are not classified by this review. Historical scores and their original contexts remain unchanged.</p><div id="membership" class="grid"></div></section>
<section class="section" aria-labelledby="edges-heading"><h2 id="edges-heading">Cross-project contract edges</h2><p class="muted">Local references to collaboration or research. This review does not approve a team-wide API, share a runtime or transfer authority.</p><div id="edges" class="grid"></div></section>
<noscript><p>Filters require JavaScript. The full equivalent review is available in the Markdown link above. This file embeds its data and does not fetch any resources.</p></noscript>
<footer>Offline, read-only review · Evidence is reported at its original scope; rendering this view does not rerun it · Repository file links require the original docs layout.</footer>
</main><script id="review-data" type="application/json">${encoded}</script><script>
'use strict';
(() => {
  const { review, features, workflows, counts, survey, gaps, independent, verifications } = JSON.parse(document.getElementById('review-data').textContent);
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
  function verificationView(item) {
    const result = node('div', undefined, 'check'), links = node('div', undefined, 'links');
    result.append(node('strong', 'Verification · historical → this workflow'), node('p', item.reason));
    for (const row of verifications.filter(row => row.gate === item.gate && item.bindings.includes(row.binding))) {
      const target = 'function-atlas.html#feature=' + encodeURIComponent(row.feature) + '&binding=' + encodeURIComponent(row.binding);
      const entry = link(target, row.binding + ' · ' + (row.original ?? '—') + ' → ' + row.level);
      entry.title = row.architecture + ' · ' + row.feature + ' · ' + row.implementation;
      links.append(entry);
    }
    result.append(links, link('#observation-' + item.observation, item.observation));
    return result;
  }
  function gateView(gate) {
    const result = node('article', undefined, 'card'); result.id = 'gate-' + gate.id; result.dataset.gate = gate.id;
    result.append(node('h3', gate.label), node('span', gate.state, 'tag'), node('span', contexts.get(gate.context).label, 'tag'));
    result.append(node('p', gate.reason), node('p', 'Acceptance: ' + gate.acceptance));
    for (const item of review.verifications || []) if (item.gate === gate.id) result.append(verificationView(item));
    const next = node('p', (ready(gate) ? 'Eligible next task: ' : 'Next gate / pending: ') + gate.next, ready(gate) ? 'ready' : 'pending'); result.append(next);
    result.append(definitions([['Evidence needed', gate.requiredEvidence.join(' / ')], ['Permission', gate.permission], ['Owner', gate.owner], ['Reviewer', gate.reviewer]]));
    if (gate.dependsOn.length) { const list = node('div', undefined, 'links'); gate.dependsOn.forEach(id => list.append(gateLink(id, gates.get(id).label + ' · ' + gates.get(id).state))); result.append(node('p', 'Prerequisites:'), list); }
    result.append(featureLinks(gate.functions)); const routes = node('div', undefined, 'links'); gate.workflows.forEach(id => routes.append(link('function-atlas.html#workflow=' + encodeURIComponent(id), flows.get(id)?.label || id))); result.append(routes, evidenceDetails(gate.observations)); return result;
  }
  const evidenceText = new Map(review.observations.map(item => [item.id, [item.id, item.context, item.observedAt,
    item.sourceVersion, item.sourceRevision, item.provenance, item.outcome, item.scope, ...item.limitations, ...item.refs.map(ref => ref.path)].join(' ').toLowerCase()]));
  const gateText = new Map(review.gates.map(gate => [gate.id, [gate.id, gate.label, gate.reason, gate.acceptance, gate.next,
    ...gate.functions, ...gate.functions.map(id => names.get(id)?.label), ...gate.workflows, ...gate.workflows.map(id => flows.get(id)?.label),
    ...verifications.filter(row => row.gate === gate.id).flatMap(row => [row.binding, row.implementation])].join(' ').toLowerCase()]));
  const indexed = new Map();
  function entry(item) {
    if (indexed.has(item.id)) return indexed.get(item.id);
    const card = node('details', undefined, 'card');
    card.id = 'observation-' + item.id;
    const title = node('summary', (item.observedAt || 'Undated') + ' · ' + item.id + ' · ' + item.outcome);
    card.append(title);
    // Keep report hashes and file lists outside the initial document.
    card.addEventListener('toggle', () => {
      if (card.open && card.children.length === 1) card.append(observationView(item.id));
    });
    indexed.set(item.id, card);
    return card;
  }
  function render() {
    const context = $('context').value, state = $('state').value, query = $('search').value.toLowerCase().trim();
    const exact = names.get($('search').value.trim());
    const visible = review.gates.filter(gate => (!context || gate.context === context) && (!state || gate.state === state)
      && (exact ? gate.functions.includes(exact.id) : gateText.get(gate.id).includes(query) || gate.observations.some(id => evidenceText.get(id).includes(query))));
    const linked = new Set(visible.flatMap(gate => gate.observations));
    const byGate = new Set(visible.filter(gate => gateText.get(gate.id).includes(query)).flatMap(gate => gate.observations));
    const evidence = review.observations.filter(item => (!context || item.context === context)
      && (state === 'independent' ? independent.includes(item.id) : !state || linked.has(item.id))
      && (byGate.has(item.id) || (!exact && evidenceText.get(item.id).includes(query))));
    $('observations').replaceChildren(...evidence.map(entry));
    $('evidence-count').textContent = evidence.length + ' of ' + review.observations.length + ' observations. Clear the gate state to include evidence outside gates.';
    $('evidence-panel').open = Boolean(evidence.length && (!visible.length || query));
    $('show-independent').hidden = !independent.length || state === 'independent';
    $('evidence-panel').hidden = !evidence.length;
    $('gates').replaceChildren(...visible.map(gateView)); $('results').textContent = visible.length + ' of ' + review.gates.length + ' recorded gates; ' + visible.filter(ready).length + ' eligible next tasks in this view.'; $('empty').hidden = visible.length !== 0;
    $('context-detail').replaceChildren(); const item = contexts.get(context); if (item) $('context-detail').append(definitions(Object.entries(item).filter(([key]) => key !== 'id')));
    if (exact) {
      const versions = review.sourceMembership.filter(row => row.functions.includes(exact.id)).map(row => row.version);
      $('context-detail').append(node('p', exact.label + ' · Recorded source releases — ' + (versions.join(', ') || 'none recorded')));
    }
  }
  function showGate(id) { const gate = gates.get(id); if (!gate) return; $('context').value = gate.context; $('state').value = ''; $('search').value = ''; render(); const target = $('gate-' + id); target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); if (typeof target.scrollIntoView === 'function') target.scrollIntoView({ block: 'nearest' }); }
  function readRoute() {
    const panel = window.location?.hash;
    if (panel === '#survey' || panel === '#evidence-panel') {
      const target = $(panel.slice(1));
      target.open = true;
      target.scrollIntoView?.({ block: 'start' });
      return;
    }
    const match = /^#(gate|observation|feature)-([a-zA-Z0-9_.-]+)$/.exec(window.location?.hash || '');
    if (!match) return;
    const [, type, id] = match;
    if (type === 'gate') return showGate(id);
    if (type === 'feature' ? !names.has(id) : !observations.has(id)) return;
    $('context').value = type === 'observation' ? observations.get(id).context : '';
    $('state').value = '';
    $('search').value = id;
    render();
    const target = type === 'observation' ? $('observation-' + id) : $('search');
    if (type === 'observation') { target.open = true; target.setAttribute('tabindex', '-1'); }
    target.focus({ preventScroll: true });
    target.scrollIntoView?.({ block: 'nearest' });
  }
  $('baseline').textContent = review.baseline.date + ' · Source ' + review.baseline.sourceVersion + ' · ' + review.baseline.sourceCommit;
  $('scope').textContent = review.baseline.scope;
  for (const key of ['architectures', 'functions', 'implementations', 'bindings', 'cells', 'dependencies', 'workflows']) $('counts').append(node('span', counts[key] + ' ' + key, 'count'));
  $('inventory-note').textContent = counts.evidence + ' evidence entries refer to ' + counts.evidenceFiles + ' distinct files. '
    + counts.workflowsWithNamedGaps + ' workflows name gaps. ' + counts.workflowsWithoutGapReview + ' have no gap review and '
    + counts.workflowsWithEmptyGaps + ' list no additional gaps. Of these two labels, neither means complete. '
    + verifications.length + ' scoped verification entries leave the original cells intact. '
    + counts.observationsOutsideGatesAndReleases + ' observations sit outside gates and source membership.';
  if (gaps.length) {
    $('survey').append(node('p', counts.namedGapReferences + ' references to ' + gaps.length + ' functions. Review each workflow separately.'));
    for (const row of gaps) {
      const group = node('details'), list = node('ul');
      group.append(node('summary', row.feature + ' · ' + row.workflows.length), featureLinks([row.feature]));
      for (const id of row.workflows) {
        const item = node('li');
        item.append(link('function-atlas.html#workflow=' + encodeURIComponent(id), flows.get(id)?.label || id));
        list.append(item);
      }
      group.append(list);
      $('survey').append(group);
    }
  }
  for (const [label, ids] of [['Gap review missing', survey.unreviewed], ['Outside workflows', survey.outside]]) {
    const group = node('details'), list = node('ul');
    group.append(node('summary', label + ' · ' + ids.length));
    for (const id of ids) {
      const feature = ids === survey.outside, item = node('li'), key = feature ? 'feature' : 'workflow';
      item.append(link('function-atlas.html#' + key + '=' + encodeURIComponent(id), (feature ? names : flows).get(id)?.label || id));
      list.append(item);
    }
    group.append(list);
    $('survey').append(group);
  }
  for (const gate of review.gates.filter(ready)) $('eligible').append(gateLink(gate.id, 'Eligible check · ' + gate.label));
  review.contexts.forEach(item => option($('context'), item.id, item.label)); [...new Set(review.gates.map(item => item.state))].forEach(state => option($('state'), state, state));
  if (independent.length) option($('state'), 'independent', 'Outside gates and releases');
  $('show-independent').addEventListener('click', () => {
    $('context').value = ''; $('search').value = ''; $('state').value = 'independent';
    render();
    $('evidence-panel').querySelector('summary').focus();
  });
  for (const item of review.sourceMembership.slice().reverse()) {
    const card = node('article', undefined, 'card'), list = node('details');
    list.append(node('summary', item.functions.length + ' source features'), featureLinks(item.functions));
    card.append(node('h3', item.version + ' · ' + item.id), node('p', item.revision, 'hash'), node('p', item.scope), list, evidenceDetails(item.observations));
    $('membership').append(card);
  }
  for (const item of review.crossProjectEdges) { const card = node('article', undefined, 'card'); card.append(node('h3', item.id + ' · ' + item.label), definitions([['Relation', item.relationship], ['Producer', item.producer], ['Consumer', item.consumer], ['Producer rev', item.producerRevision], ['Consumer rev', item.consumerRevision], ['Contract', item.contract]]), node('p', item.scope), gateLink(item.gate, gates.get(item.gate).label)); $('edges').append(card); }
  $('search').addEventListener('input', render); $('context').addEventListener('change', render); $('state').addEventListener('change', render);
  $('reset').addEventListener('click', () => { $('search').value = ''; $('context').value = ''; $('state').value = ''; render(); }); render(); window.addEventListener('hashchange', readRoute); readRoute();
})();
</script></body></html>`;
}
