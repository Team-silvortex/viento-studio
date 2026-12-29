import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { validateReview, summarizeReview, renderReviewMarkdown } from '../function-atlas-review.mjs';
import { renderReviewHtml } from '../function-atlas-review-view.mjs';
import { gapGroups, verificationRows, workflowSurvey } from '../function-atlas-scopes.mjs';

const script = fileURLToPath(new URL('../function-atlas-review.mjs', import.meta.url));
const digest = value => createHash('sha256').update(value).digest('hex');
const json = value => JSON.stringify(value, null, 2) + '\n';
async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-atlas-review-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const write = async (file, bytes) => { await fs.mkdir(path.dirname(path.join(root, file)), { recursive: true }); await fs.writeFile(path.join(root, file), bytes); };
  const atlas = { schemaVersion: 1, axes: { architecture: [{ id: 'core' }], function: [{ id: 'f.domain' }, { id: 'f.runtime' }], implementation: [{ id: 'i.core' }] },
    bindings: [{ id: 'b1' }], cells: [{ coordinates: ['core', 'f.domain', 'i.core', 'delivery'], value: 2, reason: 'Historical worktree assessment, do not promote' }],
    evidence: [{ id: 'e1' }], dependencies: [], workflows: [{ id: 'w.runtime' }] };
  const atlasBytes = Buffer.from(json(atlas)), evidenceBytes = Buffer.from('Historical reported evidence; this test does not execute a product workflow.\n');
  await write('docs/function-atlas.json', atlasBytes); await write('docs/proof.txt', evidenceBytes); await write('docs/immutable-history.md', 'Immutable old atlas view\n');
  const context = (id, backend) => ({ id, label: id, workload: '2D author task', backend, host: 'Node test fixture', platform: 'Linux fixture', control: 'CLI', artifact: 'Source fixture', versionScope: 'Fixture1 only' });
  const observation = (id, context, evidenceTypes) => ({ id, context, evidenceTypes, outcome: 'passed', provenance: id === 'obs.domain' ? 'source-inspection' : 'reported', sourceRevision: 'a'.repeat(40), sourceVersion: 'fixture1', observedAt: '2026-12-07',
    refs: [{ path: 'docs/proof.txt', sha256: digest(evidenceBytes) }], scope: 'Synthetic historical report, no production acceptance', limitations: ['Disposable fixture only'], command: null });
  const gate = (id, state, requiredEvidence, observations, dependsOn = []) => ({ id, label: id, context: 'ctx.godot', functions: ['f.domain'], workflows: ['w.runtime'], dependsOn, permission: 'settled', state,
    requiredEvidence, observations, acceptance: 'Observe one exact result in the fixture', next: 'Rerun the concrete acceptance and reject a contrary result', reason: 'A scoped fixture gate, never overall completion', owner: null, reviewer: null });
  const data = { schemaVersion: 1, baseline: { date: '2026-12-07', sourceVersion: 'fixture1', sourceCommit: 'a'.repeat(40), atlasSha256: digest(atlasBytes), scope: 'Test overlay only' },
    contexts: [context('ctx.godot', 'Godot fixture'), context('ctx.bevy', 'Bevy fixture')],
    observations: [observation('obs.domain', 'ctx.godot', ['D', 'I']), observation('obs.runtime', 'ctx.godot', ['R']), observation('obs.other', 'ctx.bevy', ['I'])],
    gates: [gate('g.domain', 'passed', ['I'], ['obs.domain']), gate('g.runtime', 'open', ['R'], ['obs.runtime'], ['g.domain'])],
    sourceMembership: [{ id: 'm.fixture', version: 'fixture1', revision: 'a'.repeat(40), functions: ['f.domain'], observations: ['obs.domain'], scope: 'Source inclusion only, not installed acceptance or a changed old score' }],
    crossProjectEdges: [{ id: 'edge.fixture', label: 'Fixture contract', relationship: 'soft', producer: 'leselang', consumer: 'viento-studio', producerRevision: null, consumerRevision: 'a'.repeat(40),
      contract: 'Typed control ABI only', gate: 'g.runtime', scope: 'No global cell or external revision invented' }] };
  const save = () => write('docs/function-atlas-review.json', json(data)); await save();
  const validate = () => validateReview(data, atlas, { root, atlasBytes });
  const run = (...args) => spawnSync(process.execPath, [script, '--root', root, ...args], { encoding: 'utf8', timeout: 10000 });
  const baselineUnchanged = async () => { assert.deepEqual(await fs.readFile(path.join(root, 'docs/function-atlas.json')), atlasBytes); assert.equal(await fs.readFile(path.join(root, 'docs/immutable-history.md'), 'utf8'), 'Immutable old atlas view\n'); };
  return { root, atlas, atlasBytes, data, write, save, validate, run, baselineUnchanged };
}
function passed(result) { assert.equal(result.error, undefined); assert.equal(result.status, 0, result.stdout + result.stderr); }
function refused(result, pattern) { assert.notEqual(result.status, 0); assert.match(result.stderr + result.stdout, pattern); }

async function contextualFixture(t) {
  const f = await fixture(t);
  f.atlas.bindings[0] = { id: 'b1', architecture: 'core', function: 'f.domain', implementation: 'i.core', evidence: ['e1'] };
  f.atlas.cells.push({ coordinates: ['core', 'f.domain', 'i.core', 'verification'], value: null, reason: 'Unknown' });
  f.atlas.evidence[0] = { id: 'e1', kind: 'report', path: 'docs/proof.txt' };
  f.atlas.workflows[0].steps = ['f.domain'];
  f.data.schemaVersion = 2;
  f.data.gates[1].state = 'passed';
  f.data.verifications = [{ gate: 'g.runtime', observation: 'obs.runtime', bindings: ['b1'], level: 4, reason: 'One observed workflow' }];
  f.validate = () => {
    const atlasBytes = Buffer.from(json(f.atlas));
    f.data.baseline.atlasSha256 = digest(atlasBytes);
    return validateReview(f.data, f.atlas, { root: f.root, atlasBytes });
  };
  return f;
}

test('a verified context keeps a historical null, reports one scoped row and leaves other dimensions intact', async t => {
  const f = await contextualFixture(t), before = structuredClone(f.atlas);
  const summary = await f.validate();
  assert.equal(summary.reviewCounts.scopedVerifications, 1);
  assert.equal(summary.inventory.observationsOutsideGatesAndReleases, 1);
  assert.deepEqual(verificationRows(f.data, f.atlas), [{ binding: 'b1', feature: 'f.domain', architecture: 'core',
    implementation: 'i.core', original: null, level: 4, gate: 'g.runtime', observation: 'obs.runtime' }]);
  assert.match(renderReviewMarkdown(f.data, f.atlas), /feature=f\.domain&binding=b1\) \(— → 4\)/);
  assert.deepEqual(f.atlas, before);
});

test('unreviewed workflows stay separate from empty reviews and named gaps participate in the index', async t => {
  const { atlas } = await contextualFixture(t);
  assert.deepEqual(workflowSurvey(atlas), { named: [], empty: [], unreviewed: ['w.runtime'], outside: ['f.runtime'] });
  atlas.workflows.push({ id: 'prior', steps: ['f.domain'], gaps: [] }, { id: 'gap', steps: ['f.domain'], gaps: ['f.runtime'] });
  assert.deepEqual(workflowSurvey(atlas), { named: ['gap'], empty: ['prior'], unreviewed: ['w.runtime'], outside: [] });
  atlas.workflows.push({ id: 'shared', steps: [], gaps: ['f.domain', 'f.runtime'] });
  assert.deepEqual(gapGroups(atlas), [{ feature: 'f.runtime', workflows: ['gap', 'shared'] }, { feature: 'f.domain', workflows: ['shared'] }]);
});

test('a new baseline must include the dated evidence and have a matching inspected release', async t => {
  const f = await contextualFixture(t);
  f.data.baseline.date = '2026-12-06';
  await assert.rejects(f.validate(), /after review date/);
  f.data.baseline.date = '2026-12-08';
  f.data.baseline.sourceVersion = 'fixture2';
  await assert.rejects(f.validate(), /matching source membership/);
  f.data.baseline.sourceVersion = 'fixture1';
  f.data.baseline.sourceCommit = 'c'.repeat(40);
  await assert.rejects(f.validate(), /matching source membership/);
});

test('verification requires a dated passed regression on the same gate and report for the exact binding', async t => {
  const f = await contextualFixture(t), row = f.data.verifications[0];
  for (const [delta, error] of [
    [{ gate: 'g.domain' }, /passed regression gate/], [{ observation: 'obs.other' }, /on this gate/],
    [{ level: 5 }, /level/], [{ level: '4' }, /level/], [{ bindings: ['absent'] }, /unknown reference/],
    [{ bindings: [] }, /at least/], [{ bindings: ['b1', 'b1'] }, /duplicate reference/],
  ]) {
    f.data.verifications = [{ ...row, ...delta }];
    await assert.rejects(f.validate(), error);
  }
  f.data.verifications = [row, row];
  await assert.rejects(f.validate(), /Duplicate verification/);
  f.data.verifications = [row];
  f.data.gates[1].state = 'open';
  await assert.rejects(f.validate(), /passed regression gate/);
  f.data.gates[1].state = 'passed';
  f.data.observations[1].observedAt = null;
  await assert.rejects(f.validate(), /dated passed regression/);
  f.data.observations[1].observedAt = '2026-12-07';
  f.data.gates[1].functions = ['f.runtime'];
  await assert.rejects(f.validate(), /outside gate scope/);
  f.data.gates[1].functions = ['f.domain'];
  f.atlas.evidence[0].path = 'docs/another.json';
  await assert.rejects(f.validate(), /cite a report/);
  f.atlas.evidence[0].path = 'docs/proof.txt';
  f.atlas.cells.pop();
  await assert.rejects(f.validate(), /Missing original verification/);
});

test('review validation is read-only, preserves historical scores and keeps source membership separate', async t => {
  const f = await fixture(t), before = structuredClone(f.data), atlasBefore = structuredClone(f.atlas);
  const result = await f.validate(); assert.deepEqual(result.readyGates, ['g.runtime']); assert.equal(result.baselineCounts.cells, 1);
  assert.deepEqual(f.data, before); assert.deepEqual(f.atlas, atlasBefore); assert.equal(f.atlas.cells[0].value, 2);
  await f.baselineUnchanged();
});

test('CLI write/check produce deterministic English review without changing atlas or historical bytes', async t => {
  const f = await fixture(t); passed(f.run('--write')); passed(f.run('--check'));
  const report = await fs.readFile(path.join(f.root, 'docs/FUNCTION_ATLAS_REVIEW.md'), 'utf8');
  assert.match(report, /Unregistered contexts, observations and transitions remain \*\*unreviewed\*\*/);
  assert.match(report, /no overall completion percentage/); assert.match(report, /Source membership, separate from maturity/);
  assert.match(report, /Provenance: \*\*reported\*\*/); assert.match(report, /Reported and executed evidence hashes must match current repository file bytes/);
  assert.match(report, /exact local Git blob at that revision/);
  assert.match(report, /Repository links still open working-tree paths/);
  assert.equal(report, renderReviewMarkdown(f.data, f.atlas)); await f.baselineUnchanged();
});

test('check rejects stale generated review and does not refresh data or reports', async t => {
  const f = await fixture(t); passed(f.run('--write'));
  await fs.appendFile(path.join(f.root, 'docs/FUNCTION_ATLAS_REVIEW.md'), 'Stale output\n');
  const before = await fs.readFile(path.join(f.root, 'docs/function-atlas-review.json'));
  refused(f.run('--check'), /Generated review is stale/); assert.deepEqual(await fs.readFile(path.join(f.root, 'docs/function-atlas-review.json')), before);
  passed(f.run('--write')); passed(f.run('--check')); await f.baselineUnchanged();
});

test('baseline hash pins exact atlas bytes even when parsed score content is equivalent', async t => {
  const f = await fixture(t); await f.write('docs/function-atlas.json', json(f.atlas) + '\n');
  refused(f.run('--write'), /Baseline atlas bytes\/hash mismatch/);
  assert.equal(f.atlas.cells[0].value, 2);
});

test('forged evidence hash and changed historical report fail instead of refreshing pins', async t => {
  const f = await fixture(t); f.data.observations[0].refs[0].sha256 = '0'.repeat(64);
  await assert.rejects(f.validate(), /evidence hash mismatch/);
  f.data.observations[0].refs[0].sha256 = digest('altered'); await f.write('docs/proof.txt', 'altered');
  await assert.rejects(f.validate(), /evidence hash mismatch/); // Other observations still pin the original report.
  await f.baselineUnchanged();
});

test('absolute, traversing, empty-segment, Windows and control-character evidence paths are refused', async t => {
  const f = await fixture(t);
  for (const unsafe of ['/etc/passwd', '../outside', 'docs/../proof.txt', './docs/proof.txt', 'docs//proof.txt', 'docs\\proof.txt', 'docs/evil\u0000.txt']) {
    f.data.observations[0].refs[0].path = unsafe;
    await assert.rejects(f.validate(), /unsafe repository path/, unsafe);
  }
});

test('evidence symlink escaping the repository and directory evidence are refused', async t => {
  const f = await fixture(t); const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-atlas-outside-'));
  t.after(() => fs.rm(outside, { recursive: true, force: true })); await fs.writeFile(path.join(outside, 'secret.txt'), 'outside fixture');
  await fs.symlink(path.join(outside, 'secret.txt'), path.join(f.root, 'docs/escape.txt'));
  f.data.observations[0].refs[0] = { path: 'docs/escape.txt', sha256: digest('outside fixture') };
  await assert.rejects(f.validate(), /escapes repository or is not a file/);
  f.data.observations[0].refs[0].path = 'docs'; await assert.rejects(f.validate(), /not a file/);
});

test('duplicate evidence paths inside an observation are refused, separately scoped observations may share a report', async t => {
  const f = await fixture(t); await f.validate(); f.data.observations[0].refs.push({ ...f.data.observations[0].refs[0] });
  await assert.rejects(f.validate(), /duplicate evidence path/);
});

test('a Godot gate cannot borrow passed evidence from a Bevy context', async t => {
  const f = await fixture(t); f.data.gates[0].observations = ['obs.other'];
  await assert.rejects(f.validate(), /cross-context evidence/);
});

test('unknown context labels are not wildcard applicability', async t => {
  const f = await fixture(t); f.data.gates[0].context = 'ctx.unknown'; await assert.rejects(f.validate(), /unknown context/);
  f.data.gates[0].context = null; await assert.rejects(f.validate(), /unknown context/);
});

test('D-only observations cannot promote a real-run gate and evidence classes are not sorted', async t => {
  const f = await fixture(t); f.data.gates[1].state = 'passed'; f.data.gates[1].observations = ['obs.domain'];
  f.data.observations[0].evidenceTypes = ['D']; await assert.rejects(f.validate(), /lacks required passed evidence/);
  f.data.gates[1].state = 'open'; f.data.observations[0].evidenceTypes = ['X', 'D', 'R', 'A', 'I', 'F'];
  f.data.observations[0].provenance = 'reported'; f.data.sourceMembership = [];
  const before = [...f.data.observations[0].evidenceTypes]; await f.validate(); assert.deepEqual(f.data.observations[0].evidenceTypes, before);
  assert.ok(renderReviewMarkdown(f.data, f.atlas).includes('**X / D / R / A / I / F**'));
});

test('recorded, unknown and failed observations cannot satisfy a passed gate', async t => {
  const f = await fixture(t);
  for (const outcome of ['recorded', 'unknown', 'failed']) { f.data.observations[0].outcome = outcome; await assert.rejects(f.validate(), /lacks required passed evidence/); }
});

test('each required evidence class needs an exact passed observation', async t => {
  const f = await fixture(t); f.data.gates[0].requiredEvidence = ['D', 'I', 'R'];
  await assert.rejects(f.validate(), /lacks required passed evidence/);
  f.data.gates[0].observations.push('obs.runtime'); await f.validate();
});

test('gate and evidence enums, empty categories and duplicate category references are refused', async t => {
  const f = await fixture(t);
  for (const categories of [[], ['D', 'D'], ['5'], ['R', null]]) { f.data.observations[0].evidenceTypes = categories; await assert.rejects(f.validate(), /evidenceTypes/); }
  f.data.observations[0].evidenceTypes = ['I']; f.data.gates[0].state = 'complete'; await assert.rejects(f.validate(), /invalid state/);
});

test('gate dependency cycles and self-cycles are rejected', async t => {
  const f = await fixture(t); f.data.gates[0].state = 'open'; f.data.gates[0].dependsOn = ['g.runtime'];
  await assert.rejects(f.validate(), /dependency cycle/);
  f.data.gates[0].dependsOn = ['g.domain']; await assert.rejects(f.validate(), /dependency cycle/);
});

test('unknown dependency IDs and duplicated dependency refs fail before readiness checks', async t => {
  const f = await fixture(t); f.data.gates[1].dependsOn = ['g.missing']; await assert.rejects(f.validate(), /unknown reference g.missing/);
  f.data.gates[1].dependsOn = ['g.domain', 'g.domain']; await assert.rejects(f.validate(), /duplicate reference g.domain/);
});

test('passed gates cannot have unresolved permission or depend on not-passed gates', async t => {
  const f = await fixture(t); f.data.gates[0].permission = 'unresolved'; await assert.rejects(f.validate(), /passed gate has unresolved permission/);
  f.data.gates[0].permission = 'settled'; f.data.gates[0].state = 'open'; f.data.gates[1].state = 'passed';
  await assert.rejects(f.validate(), /depends on an unpassed gate/);
});

test('only settled open or failed gates with every dependency passed are actionable', async t => {
  const f = await fixture(t);
  for (const state of ['open', 'failed']) { f.data.gates[1].state = state; assert.deepEqual((await f.validate()).readyGates, ['g.runtime']); }
  for (const state of ['blocked', 'unreviewed', 'not-applicable', 'passed']) {
    f.data.gates[1].state = state; assert.deepEqual((await f.validate()).readyGates, []);
  }
  f.data.gates[1].state = 'open'; f.data.gates[1].permission = 'unresolved'; assert.deepEqual((await f.validate()).readyGates, []);
  f.data.gates[1].permission = 'settled'; f.data.gates[0].state = 'not-applicable'; assert.deepEqual((await f.validate()).readyGates, []);
});

test('not-applicable needs a reason and never supplies a passed dependency', async t => {
  const f = await fixture(t); f.data.gates[0].state = 'not-applicable'; f.data.gates[0].reason = ' ';
  await assert.rejects(f.validate(), /reason must be nonempty/); f.data.gates[0].reason = 'Explicitly outside this fixture target';
  const result = await f.validate(); assert.equal(result.gateStates['not-applicable'], 1); assert.deepEqual(result.readyGates, []);
});

test('source membership references existing features and observations, never rewrites delivery2', async t => {
  const f = await fixture(t); await f.validate(); assert.equal(f.atlas.cells[0].value, 2);
  f.data.sourceMembership[0].functions = ['f.missing']; await assert.rejects(f.validate(), /unknown reference f.missing/);
  f.data.sourceMembership[0].functions = ['f.domain']; f.data.sourceMembership[0].observations = ['obs.missing'];
  await assert.rejects(f.validate(), /unknown reference obs.missing/); await f.baselineUnchanged();
});

test('feature and workflow gate references cannot silently name unregistered functionality', async t => {
  const f = await fixture(t); f.data.gates[0].functions = ['f.missing']; await assert.rejects(f.validate(), /unknown reference f.missing/);
  f.data.gates[0].functions = ['f.domain']; f.data.gates[0].workflows = ['w.missing']; await assert.rejects(f.validate(), /unknown reference w.missing/);
});

test('cross-project revisions are full hashes or explicit unknown and every edge names a local gate', async t => {
  const f = await fixture(t); await f.validate(); f.data.crossProjectEdges[0].producerRevision = 'latest';
  await assert.rejects(f.validate(), /producerRevision requires full40hex/); f.data.crossProjectEdges[0].producerRevision = null;
  f.data.crossProjectEdges[0].gate = 'global-cell'; await assert.rejects(f.validate(), /unknown gate/);
});

test('record arrays, IDs and unknown fields are validated rather than accepted as hidden score upgrades', async t => {
  const f = await fixture(t); f.data.observations.push(structuredClone(f.data.observations[0])); await assert.rejects(f.validate(), /duplicate id/);
  f.data.observations.pop(); f.data.gates[0].score = 5; await assert.rejects(f.validate(), /unexpected or missing fields/);
  delete f.data.gates[0].score; f.data.contexts[0].id = 'ctx&unsafe'; await assert.rejects(f.validate(), /invalid id/);
});

test('invalid calendar dates, malformed revision hashes and empty context dimensions are refused', async t => {
  const f = await fixture(t); f.data.baseline.date = '2026-02-30'; await assert.rejects(f.validate(), /invalid date/);
  f.data.baseline.date = '2026-12-07'; f.data.observations[0].sourceRevision = 'a'.repeat(39); await assert.rejects(f.validate(), /full40hex/);
  f.data.observations[0].sourceRevision = null; f.data.contexts[0].backend = ''; await assert.rejects(f.validate(), /backend must be nonempty/);
});

test('Markdown treats hostile labels as text and safely encodes evidence links with spaces and punctuation', async t => {
  const f = await fixture(t), hostile = '<script>alert(1)</script> [click](javascript:alert(1)) | row\n# heading';
  const file = 'docs/evidence [x](report).txt'; await f.write(file, 'safe'); f.data.observations[0].refs = [{ path: file, sha256: digest('safe') }];
  f.data.gates[1].label = hostile; f.data.observations[0].scope = hostile; await f.validate(); const report = renderReviewMarkdown(f.data, f.atlas);
  assert.doesNotMatch(report, /<script>|\]\(javascript:|\n# heading/); assert.match(report, /&lt;script&gt;/); assert.match(report, /evidence%20%5Bx%5D%28report%29\.txt/);
});

test('all local gates passing still produces no overall product completion or numerical percentage', async t => {
  const f = await fixture(t); f.data.gates[1].state = 'passed'; const result = await f.validate(); assert.equal(result.gateStates.passed, 2);
  assert.deepEqual(result.readyGates, []); assert.doesNotMatch(JSON.stringify(result), /overall|percent|completion/);
  assert.match(renderReviewMarkdown(f.data, f.atlas), /Unregistered contexts, observations and transitions remain/);
});

test('CLI refuses contradictory modes and never writes when baseline or evidence validation fails', async t => {
  const f = await fixture(t); refused(f.run('--write', '--check'), /exactly one/); refused(f.run('--refresh-sources'), /Unknown option/);
  f.data.observations[0].refs[0].sha256 = 'f'.repeat(64); await f.save(); refused(f.run('--write'), /evidence hash mismatch/);
  await assert.rejects(fs.stat(path.join(f.root, 'docs/FUNCTION_ATLAS_REVIEW.md')), { code: 'ENOENT' }); await f.baselineUnchanged();
});

test('derived-output symlink and hardlink traps cannot overwrite the old atlas', async t => {
  const f = await fixture(t), output = path.join(f.root, 'docs/FUNCTION_ATLAS_REVIEW.md'), atlas = path.join(f.root, 'docs/function-atlas.json');
  await fs.symlink(atlas, output); refused(f.run('--write'), /independent regular file/); await f.baselineUnchanged();
  await fs.unlink(output); await fs.link(atlas, output); refused(f.run('--write'), /independent regular file/); await f.baselineUnchanged();
});

test('import guard has no CLI output or file writes', async t => {
  const f = await fixture(t); const before = await fs.readdir(path.join(f.root, 'docs'));
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(new URL('../function-atlas-review.mjs', import.meta.url).href)}); process.stdout.write('imported');`], { cwd: f.root, encoding: 'utf8' });
  passed(result); assert.equal(result.stdout, 'imported'); assert.deepEqual(await fs.readdir(path.join(f.root, 'docs')), before);
  assert.equal(summarizeReview(f.data, f.atlas).readyGates.length, 1);
});


test('source-inspection cannot supply runtime, installed or cross-project acceptance categories', async t => {
  const f = await fixture(t);
  for (const type of ['R', 'A', 'X', 'F']) {
    f.data.observations[0].evidenceTypes = ['I', type];
    await assert.rejects(f.validate(), /source inspection cannot supply runtime\/acceptance evidence/);
  }
});

test('source membership rejects older, failed or unrelated reported observations', async t => {
  const f = await fixture(t); const member = f.data.sourceMembership[0]; f.data.gates[0].state = 'open';
  for (const id of ['obs.runtime', 'obs.other']) { member.observations = [id]; await assert.rejects(f.validate(), /matching revision\/version source-inspection I evidence/); }
  member.observations = ['obs.domain'];
  for (const change of [{ sourceRevision: 'b'.repeat(40) }, { sourceVersion: 'older' }, { outcome: 'failed' }, { outcome: 'unknown' }, { evidenceTypes: ['D'] }, { provenance: 'reported' }]) {
    const original = structuredClone(f.data.observations[0]); Object.assign(f.data.observations[0], change);
    await assert.rejects(f.validate(), /matching revision\/version source-inspection I evidence/); f.data.observations[0] = original;
  }
  f.data.observations[0].outcome = 'recorded'; f.data.gates[0].state = 'open'; await f.validate();
});

test('HTML output is checked independently and a second-output alias is rejected before Markdown writes', async t => {
  const f = await fixture(t); passed(f.run('--write'));
  const markdown = await fs.readFile(path.join(f.root, 'docs/FUNCTION_ATLAS_REVIEW.md'));
  await fs.appendFile(path.join(f.root, 'docs/function-atlas-review.html'), 'Stale HTML');
  refused(f.run('--check'), /Generated review is stale: function-atlas-review.html/);
  await fs.unlink(path.join(f.root, 'docs/function-atlas-review.html'));
  await fs.symlink(path.join(f.root, 'docs/function-atlas.json'), path.join(f.root, 'docs/function-atlas-review.html'));
  refused(f.run('--write'), /independent regular file/);
  assert.deepEqual(await fs.readFile(path.join(f.root, 'docs/FUNCTION_ATLAS_REVIEW.md')), markdown); await f.baselineUnchanged();
});


test('the maintained repository review validates against exact baseline bytes and both generated views', async () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const atlasBytes = await fs.readFile(path.join(root, 'docs/function-atlas.json'));
  const atlas = JSON.parse(atlasBytes), data = JSON.parse(await fs.readFile(path.join(root, 'docs/function-atlas-review.json'), 'utf8'));
  await validateReview(data, atlas, { root, atlasBytes });
  assert.equal(await fs.readFile(path.join(root, 'docs/FUNCTION_ATLAS_REVIEW.md'), 'utf8'), renderReviewMarkdown(data, atlas));
  assert.equal(await fs.readFile(path.join(root, 'docs/function-atlas-review.html'), 'utf8'), renderReviewHtml(data, atlas));
  assert.equal(digest(await fs.readFile(path.join(root, 'docs/function-atlas.json'))), data.baseline.atlasSha256);
});


async function sourceGitFixture(t) {
  const f = await fixture(t), file = 'engine/pinned source.mjs', original = 'export const original = "日本語";\n';
  await f.write(file, original);
  const git = (...args) => { const result = spawnSync('git', args, { cwd: f.root, encoding: 'utf8', timeout: 10000 }); passed(result); return result.stdout.trim(); };
  git('init', '--quiet'); git('add', '--', file);
  const commit = () => { git('-c', 'user.name=Atlas fixture', '-c', 'user.email=atlas@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '--quiet', '--no-verify', '-m', 'Pin exact fixture source'); return git('rev-parse', 'HEAD'); };
  const revision = commit();
  f.data.observations[0].sourceRevision = revision; f.data.observations[0].refs = [{ path: file, sha256: digest(original) }];
  f.data.sourceMembership[0].revision = revision;
  return { ...f, file, original, revision, git, commit };
}

const prepare = root => spawnSync(process.execPath, [fileURLToPath(new URL('../prepare-atlas-review.mjs', import.meta.url))],
  { cwd: root, encoding: 'utf8', timeout: 15000 });

test('a shallow CI checkout can verify pinned sources without fetching unrelated history or moving HEAD', async t => {
  const f = await sourceGitFixture(t);
  await f.write(f.file, 'Intermediate revision\n');
  f.git('add', '--', f.file); const middle = f.commit();
  await f.write(f.file, 'Current source\n'); await f.save();
  f.git('add', '--', f.file, 'docs'); const head = f.commit();
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-atlas-shallow-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  f.git('clone', '--quiet', '--no-local', '--config', 'core.autocrlf=false', '--depth=1', '--no-tags', f.root, root);
  const git = (...args) => f.git('-C', root, ...args);
  const verify = () => validateReview(f.data, f.atlas, { root, atlasBytes: f.atlasBytes });
  await assert.rejects(verify(), /pinned Git blob unavailable/);
  passed(prepare(root));
  await verify();
  assert.equal(git('rev-parse', 'HEAD'), head);
  assert.equal(git('rev-list', '--count', 'HEAD'), '1');
  assert.equal(git('status', '--porcelain'), '');
  assert.notEqual(spawnSync('git', ['cat-file', '-e', middle], { cwd: root }).status, 0);
  git('remote', 'remove', 'origin');
  passed(prepare(root)); // Already available. No remote or further fetch required.
  await verify();
});

test('atlas preparation accepts only full source revision IDs before contacting Git', async t => {
  const f = await fixture(t);
  f.data.observations[0].sourceRevision = 'main';
  await f.save();
  refused(prepare(f.root), /full source-inspection commit ID/);
});

test('a full-revision source inspection retains its original pin after the working-tree source changes', async t => {
  const f = await sourceGitFixture(t), before = structuredClone(f.data);
  await f.write(f.file, 'export const current = "changed";\n');
  await f.validate(); assert.deepEqual(f.data, before); await f.baselineUnchanged();
  const output = renderReviewMarkdown(f.data, f.atlas);
  assert.match(output, /does not assert that old source equals current source/);
  assert.match(output, /source-inspection/); assert.ok(output.includes(f.revision));
});

test('pinned source fallback rejects wrong blob bytes, unknown revisions and non-Git hosts explicitly', async t => {
  const f = await sourceGitFixture(t); await f.write(f.file, 'Different current bytes\n');
  f.data.observations[0].refs[0].sha256 = digest('Wrong old blob\n');
  await assert.rejects(f.validate(), /evidence hash mismatch/);
  f.data.observations[0].refs[0].sha256 = digest(f.original); f.data.observations[0].sourceRevision = 'f'.repeat(40);
  await assert.rejects(f.validate(), /pinned Git blob unavailable at f{40}/);
  f.data.observations[0].sourceRevision = f.revision; await fs.rm(path.join(f.root, '.git'), { recursive: true });
  await assert.rejects(f.validate(), /pinned Git blob unavailable/);
});

test('reported and executed observations cannot borrow an old source blob even with a matching revision', async t => {
  const f = await sourceGitFixture(t); await f.write(f.file, 'Changed current source\n'); f.data.sourceMembership = [];
  for (const provenance of ['reported', 'executed']) {
    f.data.observations[0].provenance = provenance;
    await assert.rejects(f.validate(), /evidence hash mismatch/, provenance);
  }
  f.data.observations[0].provenance = 'source-inspection'; f.data.observations[0].sourceRevision = null;
  await assert.rejects(f.validate(), /evidence hash mismatch/);
});

test('current proof and pinned source hashes for the same path have isolated caches in either order', async t => {
  const f = await sourceGitFixture(t), changed = 'New current source\n'; await f.write(f.file, changed);
  const reported = f.data.observations[1]; reported.refs = [{ path: f.file, sha256: digest(changed) }]; reported.sourceRevision = f.revision;
  await f.validate(); f.data.observations.reverse(); await f.validate();
  reported.refs[0].sha256 = digest(f.original);
  await assert.rejects(f.validate(), /observation obs.runtime: evidence hash mismatch/);
});

test('two pinned revisions of the same source path do not share blob cache entries', async t => {
  const f = await sourceGitFixture(t), second = 'Second committed source\n'; await f.write(f.file, second);
  f.git('add', '--', f.file); const nextRevision = f.commit();
  f.data.observations.push({ ...structuredClone(f.data.observations[0]), id: 'obs.second-source', sourceRevision: nextRevision, refs: [{ path: f.file, sha256: digest(second) }] });
  await f.write(f.file, 'Third working-tree source\n'); await f.validate();
  f.data.observations.at(-1).refs[0].sha256 = digest(f.original);
  await assert.rejects(f.validate(), /observation obs.second-source: evidence hash mismatch/);
});

test('Git source fallback cannot bypass current path containment and symlink escape checks', async t => {
  const f = await sourceGitFixture(t), outside = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-source-pin-outside-'));
  t.after(() => fs.rm(outside, { recursive: true, force: true })); await fs.writeFile(path.join(outside, 'source'), 'Changed outside bytes');
  await fs.unlink(path.join(f.root, f.file)); await fs.symlink(path.join(outside, 'source'), path.join(f.root, f.file));
  await assert.rejects(f.validate(), /evidence escapes repository or is not a file/);
});
