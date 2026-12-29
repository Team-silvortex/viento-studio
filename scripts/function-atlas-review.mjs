#!/usr/bin/env node
// Contextual review of the original atlas. Keep historical scores intact.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { renderReviewHtml } from './function-atlas-review-view.mjs';
import { gapGroups, reviewInventory, verificationRows } from './function-atlas-scopes.mjs';

const EVIDENCE = ['D', 'I', 'R', 'A', 'X', 'F']; // Categories, not an ordered maturity scale.
const STATES = ['open', 'passed', 'failed', 'blocked', 'unreviewed', 'not-applicable'];
const execFileAsync = promisify(execFile);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim().length > 0;
const hex = (value, size) => typeof value === 'string' && new RegExp(`^[0-9a-f]{${size}}$`).test(value);
function fields(item, names, label) {
  assert(record(item), `${label}: expected record`);
  assert(Object.keys(item).length === names.length && names.every(name => Object.hasOwn(item, name)), `${label}: unexpected or missing fields`);
}
function texts(item, names, label) { for (const name of names) assert(text(item[name]), `${label}: ${name} must be nonempty text`); }
function nullableText(value, label) { assert(value === null || text(value), `${label}: expected nonempty text or null`); }
function date(value, label, nullable = false) {
  if (nullable && value === null) return;
  assert(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), `${label}: expected YYYY-MM-DD`);
  const parsed = new Date(`${value}T00:00:00Z`);
  assert(Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value, `${label}: invalid date`);
}
function collection(items, label) {
  assert(Array.isArray(items), `${label}: expected array`);
  const map = new Map();
  for (const item of items) {
    assert(record(item) && typeof item.id === 'string' && /^[a-zA-Z0-9_.-]+$/.test(item.id), `${label}: invalid id`);
    assert(!map.has(item.id), `${label}: duplicate id ${item.id}`); map.set(item.id, item);
  }
  return map;
}
function members(items, allowed, label, minimum = 0) {
  assert(Array.isArray(items) && items.length >= minimum, `${label}: expected array of at least ${minimum} entries`);
  const seen = new Set();
  for (const id of items) {
    assert(typeof id === 'string' && allowed.has(id), `${label}: unknown reference ${String(id)}`);
    assert(!seen.has(id), `${label}: duplicate reference ${id}`); seen.add(id);
  }
  return seen;
}
function relative(file, label) {
  assert(typeof file === 'string' && file && !path.isAbsolute(file) && !/[\\\u0000-\u001f\u007f]/.test(file)
    && !file.split('/').some(part => !part || part === '.' || part === '..'), `${label}: unsafe repository path`);
}

/** Validate current proofs or exact pinned source blobs without rewriting observations. */
export async function validateReview(data, atlas, { root, atlasBytes } = {}) {
  const version = data?.schemaVersion;
  assert(version === 1 || version === 2, 'Unsupported review schema');
  fields(data, ['schemaVersion', 'baseline', 'contexts', 'observations', 'gates', 'sourceMembership', 'crossProjectEdges',
    ...(version === 2 ? ['verifications'] : [])], 'review');
  assert(record(atlas) && atlas.schemaVersion === 1, 'Expected schema1 baseline atlas');
  assert(typeof root === 'string' && root && (typeof atlasBytes === 'string' || Buffer.isBuffer(atlasBytes) || atlasBytes instanceof Uint8Array), 'Exact atlasBytes and repository root required');
  const realRoot = await fs.realpath(root);
  const baseline = data.baseline;
  fields(baseline, ['date', 'sourceVersion', 'sourceCommit', 'atlasSha256', 'scope'], 'baseline');
  date(baseline.date, 'baseline.date'); texts(baseline, ['sourceVersion', 'scope'], 'baseline');
  assert(hex(baseline.sourceCommit, 40), 'baseline.sourceCommit: expected full40hex');
  assert(hex(baseline.atlasSha256, 64) && sha(atlasBytes) === baseline.atlasSha256, 'Baseline atlas bytes/hash mismatch');
  const contexts = collection(data.contexts, 'context'), observations = collection(data.observations, 'observation');
  const gates = collection(data.gates, 'gate'), memberships = collection(data.sourceMembership, 'sourceMembership');
  const cross = collection(data.crossProjectEdges, 'crossProjectEdge');
  const features = collection(atlas.axes?.function, 'atlas function'), workflows = collection(atlas.workflows, 'atlas workflow');
  assert(contexts.size > 0, 'At least one explicit context required');
  const files = new Map(), sourceBlobs = new Map();
  // A full source revision is a historical identity, not a demand that the
  // working tree remain at that revision. Only source inspections may resolve
  // a changed path against local Git objects; reports/runs never use this cache.
  async function pinnedSourceHash(revision, file, label) {
    const key = `${revision}:${file}`;
    if (!sourceBlobs.has(key)) {
      const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
      Object.assign(env, { GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1', GIT_OPTIONAL_LOCKS: '0' });
      let stdout;
      try {
        ({ stdout } = await execFileAsync('git', ['--no-pager', '--no-replace-objects', 'show', `${revision}:${file}`],
          { cwd: realRoot, env, encoding: 'buffer', maxBuffer: 32 * 1024 * 1024, timeout: 10000 }));
      } catch {
        throw new Error(`${label}: evidence hash mismatch ${file}; pinned Git blob unavailable at ${revision}`);
      }
      sourceBlobs.set(key, sha(stdout));
    }
    return sourceBlobs.get(key);
  }
  for (const item of contexts.values()) {
    fields(item, ['id', 'label', 'workload', 'backend', 'host', 'platform', 'control', 'artifact', 'versionScope'], `context ${item.id}`);
    texts(item, ['label', 'workload', 'backend', 'host', 'platform', 'control', 'artifact', 'versionScope'], `context ${item.id}`);
  }
  for (const item of observations.values()) {
    const label = `observation ${item.id}`;
    fields(item, ['id', 'context', 'evidenceTypes', 'outcome', 'provenance', 'sourceRevision', 'sourceVersion', 'observedAt', 'refs', 'scope', 'limitations', 'command'], label);
    assert(contexts.has(item.context), `${label}: unknown context`);
    members(item.evidenceTypes, new Set(EVIDENCE), `${label}.evidenceTypes`, 1);
    assert(['recorded', 'passed', 'failed', 'unknown'].includes(item.outcome), `${label}: invalid outcome`);
    assert(['source-inspection', 'reported', 'executed'].includes(item.provenance), `${label}: invalid provenance`);
    if (item.provenance === 'source-inspection') assert(item.evidenceTypes.every(type => ['D', 'I'].includes(type)), `${label}: source inspection cannot supply runtime/acceptance evidence`);
    assert(item.sourceRevision === null || hex(item.sourceRevision, 40), `${label}: sourceRevision requires full40hex or null`);
    nullableText(item.sourceVersion, `${label}.sourceVersion`); date(item.observedAt, `${label}.observedAt`, true);
    if (version === 2 && item.observedAt) assert(item.observedAt <= baseline.date, `${label}: observed after review date`);
    texts(item, ['scope'], label); nullableText(item.command, `${label}.command`);
    assert(Array.isArray(item.limitations) && item.limitations.every(text), `${label}: limitations must be text array`);
    assert(Array.isArray(item.refs) && item.refs.length > 0, `${label}: at least one pinned evidence ref required`);
    const paths = new Set();
    for (const ref of item.refs) {
      fields(ref, ['path', 'sha256'], `${label} ref`); relative(ref.path, `${label} ref`);
      assert(!paths.has(ref.path), `${label}: duplicate evidence path ${ref.path}`); paths.add(ref.path);
      assert(hex(ref.sha256, 64), `${label}: evidence sha256 must be full64hex`);
      if (!files.has(ref.path)) {
        const actual = await fs.realpath(path.join(realRoot, ref.path));
        assert(actual.startsWith(realRoot + path.sep) && (await fs.stat(actual)).isFile(), `${label}: evidence escapes repository or is not a file`);
        files.set(ref.path, sha(await fs.readFile(actual)));
      }
      const currentHash = files.get(ref.path);
      const actualHash = currentHash !== ref.sha256 && item.provenance === 'source-inspection' && hex(item.sourceRevision, 40)
        ? await pinnedSourceHash(item.sourceRevision, ref.path, label) : currentHash;
      assert(actualHash === ref.sha256, `${label}: evidence hash mismatch ${ref.path}`);
    }
  }
  for (const item of gates.values()) {
    const label = `gate ${item.id}`;
    fields(item, ['id', 'label', 'context', 'functions', 'workflows', 'dependsOn', 'permission', 'state', 'requiredEvidence', 'observations', 'acceptance', 'next', 'reason', 'owner', 'reviewer'], label);
    texts(item, ['label', 'acceptance', 'next', 'reason'], label); nullableText(item.owner, `${label}.owner`); nullableText(item.reviewer, `${label}.reviewer`);
    assert(contexts.has(item.context), `${label}: unknown context`);
    members(item.functions, features, `${label}.functions`); members(item.workflows, workflows, `${label}.workflows`);
    members(item.dependsOn, gates, `${label}.dependsOn`); members(item.observations, observations, `${label}.observations`);
    members(item.requiredEvidence, new Set(EVIDENCE), `${label}.requiredEvidence`, 1);
    assert(['settled', 'unresolved'].includes(item.permission), `${label}: invalid permission`);
    assert(STATES.includes(item.state), `${label}: invalid state`);
    const passedTypes = new Set();
    for (const id of item.observations) {
      const observation = observations.get(id);
      assert(observation.context === item.context, `${label}: cross-context evidence ${id}`);
      if (observation.outcome === 'passed') observation.evidenceTypes.forEach(type => passedTypes.add(type));
    }
    if (item.state === 'passed') {
      assert(item.permission === 'settled', `${label}: passed gate has unresolved permission`);
      assert(item.dependsOn.every(id => gates.get(id).state === 'passed'), `${label}: passed gate depends on an unpassed gate`);
      assert(item.requiredEvidence.every(type => passedTypes.has(type)), `${label}: passed gate lacks required passed evidence`);
    }
  }
  const visiting = new Set(), visited = new Set();
  function visit(id) {
    assert(!visiting.has(id), `Gate dependency cycle at ${id}`);
    if (visited.has(id)) return;
    visiting.add(id); gates.get(id).dependsOn.forEach(visit); visiting.delete(id); visited.add(id);
  }
  [...gates.keys()].forEach(visit);
  for (const item of memberships.values()) {
    const label = `sourceMembership ${item.id}`;
    fields(item, ['id', 'version', 'revision', 'functions', 'observations', 'scope'], label); texts(item, ['version', 'scope'], label);
    assert(hex(item.revision, 40), `${label}: revision requires full40hex`);
    members(item.functions, features, `${label}.functions`, 1); members(item.observations, observations, `${label}.observations`, 1);
    assert(item.observations.some(id => {
      const observation = observations.get(id);
      return observation.provenance === 'source-inspection' && observation.evidenceTypes.includes('I')
        && ['recorded', 'passed'].includes(observation.outcome) && observation.sourceRevision === item.revision && observation.sourceVersion === item.version;
    }), `${label}: source membership needs matching revision/version source-inspection I evidence`);
  }
  for (const item of cross.values()) {
    const label = `crossProjectEdge ${item.id}`;
    fields(item, ['id', 'label', 'relationship', 'producer', 'consumer', 'producerRevision', 'consumerRevision', 'contract', 'gate', 'scope'], label);
    texts(item, ['label', 'producer', 'consumer', 'contract', 'scope'], label);
    assert(['strong', 'soft', 'research'].includes(item.relationship), `${label}: invalid relationship`);
    for (const name of ['producerRevision', 'consumerRevision']) assert(item[name] === null || hex(item[name], 40), `${label}: ${name} requires full40hex or null`);
    assert(gates.has(item.gate), `${label}: unknown gate`);
  }
  if (version === 2) {
    assert([...memberships.values()].some(item => item.revision === baseline.sourceCommit && item.version === baseline.sourceVersion),
      'Review baseline needs a matching source membership');
    validateVerifications(data, atlas, gates, observations);
  }
  return summarizeReview(data, atlas);
}

// A level belongs to one local run and its exact binding. A release label,
// another backend or an installation gate cannot supply that evidence.
function validateVerifications(data, atlas, gates, observations) {
  assert(Array.isArray(data.verifications), 'Expected scoped verifications');
  const bindings = collection(atlas.bindings, 'atlas binding');
  const reports = new Map(atlas.evidence.filter(item => item.kind === 'report').map(item => [item.id, item.path]));
  const seen = new Set();
  for (const row of data.verifications) {
    fields(row, ['gate', 'observation', 'bindings', 'level', 'reason'], 'verification');
    texts(row, ['gate', 'observation', 'reason'], 'verification');
    const gate = gates.get(row.gate), observation = observations.get(row.observation);
    assert(gate?.state === 'passed' && gate.requiredEvidence.includes('R'), 'Verification needs a passed regression gate');
    assert(gate.observations.includes(row.observation) && observation?.outcome === 'passed'
      && observation.evidenceTypes.includes('R') && observation.observedAt, 'Verification needs a dated passed regression on this gate');
    assert([2, 3, 4].includes(row.level), 'Scoped regression verification level must be 2, 3 or 4');
    members(row.bindings, bindings, 'verification.bindings', 1);
    for (const id of row.bindings) {
      const binding = bindings.get(id);
      assert(gate.functions.includes(binding.function), `Verification binding ${id} is outside gate scope`);
      assert(binding.evidence?.some(ref => observation.refs.some(file => reports.get(ref) === file.path)),
        `Verification binding ${id} must cite a report pinned by the observation`);
      const key = gate.context + '/' + id;
      assert(!seen.has(key), `Duplicate verification for ${key}`);
      seen.add(key);
    }
  }
  for (const item of verificationRows(data, atlas)) {
    assert(item.original !== undefined, `Missing original verification coordinate for ${item.binding}`);
  }
}

/** Derive actionable local gates; neither missing rows nor N/A imply a pass. */
export function summarizeReview(data, atlas) {
  const gates = new Map(data.gates.map(item => [item.id, item]));
  const stateCounts = Object.fromEntries(STATES.map(state => [state, data.gates.filter(gate => gate.state === state).length]));
  return {
    baselineCounts: { architectures: atlas.axes.architecture?.length || 0, functions: atlas.axes.function.length,
      implementations: atlas.axes.implementation?.length || 0, bindings: atlas.bindings?.length || 0, cells: atlas.cells?.length || 0,
      evidence: atlas.evidence?.length || 0, dependencies: atlas.dependencies?.length || 0, workflows: atlas.workflows.length },
    reviewCounts: { contexts: data.contexts.length, observations: data.observations.length, gates: data.gates.length,
      sourceMembership: data.sourceMembership.length, crossProjectEdges: data.crossProjectEdges.length,
      scopedVerifications: verificationRows(data, atlas).length },
    gateStates: stateCounts,
    inventory: reviewInventory(data, atlas),
    readyGates: data.gates.filter(gate => ['open', 'failed'].includes(gate.state) && gate.permission === 'settled'
      && gate.dependsOn.every(id => gates.get(id)?.state === 'passed')).map(gate => gate.id),
    evidenceTypes: EVIDENCE.filter(type => data.observations.some(item => item.evidenceTypes.includes(type))),
  };
}
const md = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replace(/[\\`*_{}[\]()#+.!|]/g, '\\$&').replace(/\r\n?|\n/g, ' ');
const link = ref => `[${md(ref.path)}](../${ref.path.split('/').map(part => encodeURIComponent(part).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase())).join('/')})`;

function renderCalibration(data, atlas, summary) {
  const rows = verificationRows(data, atlas), inventory = summary.inventory;
  const gaps = gapGroups(atlas).map(row =>
    `| [${md(row.feature)}](function-atlas.html#feature=${encodeURIComponent(row.feature)}) | ${row.workflows.length} |`);
  const observations = new Map(data.observations.map(item => [item.id, item]));
  const details = [];
  for (const check of data.verifications || []) {
    const run = observations.get(check.observation);
    const items = rows.filter(row => row.gate === check.gate && check.bindings.includes(row.binding));
    const targets = items.map(row =>
      `[${md(row.binding)}](function-atlas.html#feature=${encodeURIComponent(row.feature)}&binding=${encodeURIComponent(row.binding)}) (${row.original ?? '—'} → ${row.level})`);
    details.push(`| [${md(check.gate)}](function-atlas-review.html#gate-${check.gate}) | ${targets.join(', ')} | [${md(run.observedAt)} · ${md(run.provenance)}](function-atlas-review.html#observation-${run.id}) | ${md(check.reason)} |`);
  }
  return `## Workflow review

Of ${summary.baselineCounts.workflows} workflow entries, ${inventory.workflowsWithNamedGaps} name gaps, ${inventory.workflowsWithEmptyGaps} record an empty gap list and ${inventory.workflowsWithoutGapReview} lack a gap assessment. An empty list leaves completeness open. ${inventory.functionsOutsideWorkflows} functions occur outside all steps and gaps. Browse these groups in the [offline review](function-atlas-review.html#survey).

${gaps.length ? [`The ${inventory.namedGapReferences} gap references point to ${gaps.length} functions. Each path needs its own evidence.`, '', '| Function | Workflows naming this gap |', '| --- | ---: |', ...gaps].join('\n') : 'No named gap references recorded.'}

The [evidence index](function-atlas-review.html#evidence-panel) includes all ${data.observations.length} observations. ${inventory.observationsOutsideGatesAndReleases} have no gate or source membership link. They remain available at their original scope.

## Verification by workflow

The ${rows.length} comparisons below use **historical level → level observed in this context**. A dash preserves an unknown value. Level 2 records an isolated test, 3 an integration check and 4 a real workflow with a defined environment. Other coordinates retain their original assessments. Only the specified paths participated in each check.

${details.length ? ['| Gate | Binding and verification | Evidence | Scope |', '| --- | --- | --- | --- |', ...details].join('\n') : 'No scoped comparisons recorded.'}`;
}

export function renderReviewMarkdown(data, atlas) {
  const summary = summarizeReview(data, atlas), context = new Map(data.contexts.map(item => [item.id, item]));
  const gate = new Map(data.gates.map(item => [item.id, item]));
  const values = value => value.length ? value.map(md).join(', ') : 'None recorded';
  const nullable = value => value === null ? 'Unknown / not recorded' : md(value);
  return `# Function atlas: scoped recalibration\n\nReviewed **${md(data.baseline.date)}**, source **${md(data.baseline.sourceVersion)}**, baseline commit \`${data.baseline.sourceCommit}\`.\n\n${md(data.baseline.scope)}\n\nThis review is a local evidence and gate overlay. The original [atlas](FUNCTION_ATLAS.md) and [COO records](function-atlas.json) retain their identities, historical scores and reasons. No observation or source-membership row promotes an old delivery score. Unregistered contexts, observations and transitions remain **unreviewed**. There is no overall completion percentage, score average or implied coverage. Cross-project edges describe bounded contracts, not copied global cells.\n\nBaseline atlas SHA-256: \`${data.baseline.atlasSha256}\`.\n\n## Current inventory\n\n| Baseline item | Count |\n| --- | ---: |\n${Object.entries(summary.baselineCounts).map(([name, count]) => `| ${md(name)} | ${count} |`).join('\n')}\n\n| Review item | Count |\n| --- | ---: |\n${Object.entries(summary.reviewCounts).map(([name, count]) => `| ${md(name)} | ${count} |`).join('\n')}\n\nEvidence categories **D / I / R / A / X / F are distinct classes, not a linear ladder**. A requested class must have its own explicitly passed observation in the exact gate context. A pinned source or a reported historical acceptance does not mean this review executed its tests; inspect provenance, tested revision, date and limitations. Reported and executed evidence hashes must match current repository file bytes. A source-inspection hash with a full source revision may instead match the exact local Git blob at that revision when the working-tree file has changed; no object is fetched. This preserves the original source observation and does not assert that old source equals current source. Repository links still open working-tree paths.\n\n${renderCalibration(data, atlas, summary)}\n\n## Explicit contexts\n\n${data.contexts.map(item => `### ${md(item.label)}\n\n\`${item.id}\` · workload: ${md(item.workload)} · backend: ${md(item.backend)} · host: ${md(item.host)} · platform: ${md(item.platform)} · control: ${md(item.control)} · artifact: ${md(item.artifact)}.\n\nVersion scope: ${md(item.versionScope)}`).join('\n\n')}\n\n## Scoped observations\n\n${data.observations.map(item => `### ${md(item.id)}\n\nContext: **${md(context.get(item.context).label)}** (\`${item.context}\`). Categories: **${item.evidenceTypes.map(md).join(' / ')}**. Outcome: **${md(item.outcome)}**. Provenance: **${md(item.provenance)}**.\n\n${md(item.scope)}\n\nTested source revision: ${nullable(item.sourceRevision)}; source version: ${nullable(item.sourceVersion)}; observation date: ${nullable(item.observedAt)}. Command: ${nullable(item.command)}.\n\nEvidence: ${item.refs.map(ref => `${link(ref)} (SHA-256 \`${ref.sha256}\`)`).join('; ')}.\n\nLimitations: ${item.limitations.length ? item.limitations.map(md).join('; ') : 'No additional limitation recorded; the explicit scope still applies.'}`).join('\n\n')}\n\n## Local gates\n\n| State | Count |\n| --- | ---: |\n${Object.entries(summary.gateStates).map(([state, count]) => `| ${md(state)} | ${count} |`).join('\n')}\n\nOnly an **open or failed** gate with **settled permission** and **all dependencies passed** is actionable. Blocked, unreviewed and not-applicable gates are never recommended. Not-applicable is an explicit reasoned boundary, not a passed dependency.\n\n${data.gates.map(item => `### ${md(item.label)}\n\n\`${item.id}\` · context \`${item.context}\` · state **${md(item.state)}** · permission **${md(item.permission)}**.\n\nFunctions: ${values(item.functions)}. Workflows: ${values(item.workflows)}. Dependencies: ${values(item.dependsOn)}. Required evidence: ${values(item.requiredEvidence)}. Observations: ${values(item.observations)}.\n\nAcceptance: ${md(item.acceptance)}\n\nNext falsifiable step: ${md(item.next)}\n\nReason / boundary: ${md(item.reason)}\n\nOwner: ${nullable(item.owner)}. Reviewer: ${nullable(item.reviewer)}.`).join('\n\n')}\n\n## Actionable next gates\n\n${summary.readyGates.length ? summary.readyGates.map(id => `- **${md(gate.get(id).label)}** (\`${id}\`): ${md(gate.get(id).next)}`).join('\n') : 'None. No gate satisfies the explicit readiness conditions.'}\n\n## Source membership, separate from maturity\n\n${data.sourceMembership.length ? data.sourceMembership.map(item => `- **${md(item.version)}** at \`${item.revision}\` (\`${item.id}\`): ${md(item.scope)} Functions: ${values(item.functions)}. Observations: ${values(item.observations)}.`).join('\n') : 'No membership facts registered.'}\n\n## Cross-project contract edges\n\n${data.crossProjectEdges.length ? data.crossProjectEdges.map(item => `### ${md(item.label)}\n\n\`${item.id}\` · **${md(item.relationship)}** relationship · ${md(item.producer)} → ${md(item.consumer)}.\n\nProducer revision: ${nullable(item.producerRevision)}. Consumer revision: ${nullable(item.consumerRevision)}. Local gate: \`${item.gate}\`.\n\nContract: ${md(item.contract)}\n\nScope: ${md(item.scope)}`).join('\n\n') : 'No cross-project contract edges registered.'}\n\n## Maintain and validate\n\nThe maintained review is [function-atlas-review.json](function-atlas-review.json). Validate IDs, exact context, evidence hashes, baseline preservation and gate readiness before regenerating this view:\n\n\`\`\`sh\nnode scripts/function-atlas-review.mjs --check\nnode scripts/function-atlas-review.mjs --write\nnode --test scripts/tests/function-atlas-review.test.mjs\n\`\`\`\n\nThe validator does not execute application acceptance tests or certify claims inside a report. A new run needs a scoped observation; a source hash refresh alone cannot create one.\n`;
}

async function main() {
  const args = process.argv.slice(2), here = path.dirname(fileURLToPath(import.meta.url));
  let root = path.resolve(here, '..'), dataPath = null, mode = null;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (['--root', '--data'].includes(arg)) {
      const value = args[++i]; assert(value && !value.startsWith('--'), `Missing value for ${arg}`);
      if (arg === '--root') root = path.resolve(value); else dataPath = path.resolve(value);
    } else if (['--check', '--write'].includes(arg)) { assert(mode === null, 'Specify exactly one of --check or --write'); mode = arg; }
    else throw new Error(`Unknown option: ${arg}`);
  }
  assert(mode !== null, 'Usage: node scripts/function-atlas-review.mjs [--root path] [--data path] --check | --write');
  dataPath ||= path.join(root, 'docs/function-atlas-review.json');
  const atlasBytes = await fs.readFile(path.join(root, 'docs/function-atlas.json'));
  const atlas = JSON.parse(atlasBytes), data = JSON.parse(await fs.readFile(dataPath, 'utf8'));
  const summary = await validateReview(data, atlas, { root, atlasBytes });
  const outputs = new Map([
    ['FUNCTION_ATLAS_REVIEW.md', renderReviewMarkdown(data, atlas)],
    ['function-atlas-review.html', renderReviewHtml(data, atlas)],
  ]);
  // Preflight both outputs before writing either; never follow an output alias.
  for (const name of outputs.keys()) {
    const outputPath = path.join(path.dirname(dataPath), name);
    assert(path.resolve(outputPath) !== path.resolve(dataPath), 'Derived output must not overwrite review data');
    if (mode === '--write') {
      const existing = await fs.lstat(outputPath).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
      assert(!existing || (existing.isFile() && !existing.isSymbolicLink() && existing.nlink === 1), 'Derived output must be an independent regular file');
    }
  }
  for (const [name, output] of outputs) {
    const outputPath = path.join(path.dirname(dataPath), name);
    if (mode === '--write') await fs.writeFile(outputPath, output);
    else assert(await fs.readFile(outputPath, 'utf8') === output, `Generated review is stale: ${name}; run --write after reviewing changes`);
  }
  console.log(JSON.stringify({ ok: true, mode: mode.slice(2), ...summary }, null, 2));
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
