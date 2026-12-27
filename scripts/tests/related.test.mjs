import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestImpact } from './helpers/test-impact.mjs';
import { sourceReferences } from './helpers/source-references.mjs';

const app = name => 'scripts/tests/' + name + '.test.mjs';
const manual = 'scripts/tests/play-smoke.mjs', shared = 'scripts/tests/dialog-harness.mjs';
const target = 'engine/query.mjs', view = 'web/modules/app-document.js';
const fixture = (file, matched) => ({
  axes: { implementation: [{ id: 'view', paths: [file] }] },
  bindings: [{ id: 'edit', implementation: 'view', function: 'editor.document', evidence: ['test', 'manual', 'report', 'absent'] }],
  evidence: [{ id: 'test', kind: 'test', path: matched }, { id: 'manual', kind: 'test', path: manual },
    { id: 'report', kind: 'report', path: app('unrelated') }, { id: 'absent', kind: 'test', path: app('removed') }],
});

test('strict module checks and test suggestions distinguish import forms, fixtures, comments and dynamic text', () => {
  const source = [
    "import './side.mjs';", "export * from './forward.mjs';", "export { item } from './shared.mjs';",
    "const a = import('./literal.mjs');", "const b = import(`./template.mjs`);", "const c = import(name);",
    "// import './comment.mjs'", "const text = \"import './string.mjs'\";",
    "new URL('./fixture.json', import.meta.url);", "new URL('./ignored.json', site.url);",
    "dialogHarness('app-document');", "dialogHarness(name);",
  ].join('\n');
  const edges = sourceReferences(source);
  assert.deepEqual(sourceReferences(source, { staticOnly: true }),
    ['side', 'forward', 'shared'].map(name => ({ kind: 'import', value: './' + name + '.mjs' })));
  assert.deepEqual(edges, ['side', 'forward', 'shared', 'literal', 'template'].map(name => ({ kind: 'import', value: './' + name + '.mjs' })));
  assert.deepEqual(sourceReferences(source, { tests: true }).slice(edges.length),
    [{ kind: 'fixture', value: './fixture.json' }, { kind: 'dialog', value: view }]);
});

test('focus prefers explicit tests and atlas links to shared harness edges without discarding the complete plan', () => {
  const indexed = [view, shared, app('unrelated'), app('registered'), app('direct'), manual];
  const graph = createTestImpact(indexed, fixture(view, app('registered')));
  graph.index(shared, "new URL('../../web/modules/app-document.js', import.meta.url)");
  graph.index(app('unrelated'), "import './dialog-harness.mjs'");
  graph.index(app('direct'), "dialogHarness('app-document')");
  const full = graph.plan([view, view]);
  assert.deepEqual(full.tests, ['direct', 'registered', 'unrelated'].map(app));
  const focused = graph.plan([view], { focus: true });
  assert.deepEqual(focused.tests, ['direct', 'registered'].map(app));
  assert.deepEqual(focused.changes, full.changes);
  assert.deepEqual(focused.manual, [manual]);
  assert.deepEqual(focused.changes[0].features, ['editor.document']);
  assert.deepEqual(focused.changes[0].stale, [app('removed')]);
  assert.deepEqual(focused.changes[0].related[2].steps.map(step => step.file), [shared, app('unrelated')]);
});

test('a removed source still finds importers, cycles terminate, and an isolated input remains explicit', () => {
  const middle = 'engine/alias.mjs', other = 'engine/other.mjs';
  const graph = createTestImpact([middle, other, app('nearest'), app('far')], fixture(view, app('far')));
  graph.index(middle, "export * from './query.mjs'; export * from './other.mjs'");
  graph.index(other, "import './alias.mjs'");
  graph.index(app('nearest'), "await import('../../engine/alias.mjs')");
  graph.index(app('far'), "import '../../engine/other.mjs'");
  const result = graph.plan(['unmapped.cpp', target], { focus: true });
  assert.deepEqual(result.tests, [app('nearest')]);
  assert.deepEqual(result.unmatched, ['unmapped.cpp']);
  assert.deepEqual(graph.plan([target]).tests, [app('far'), app('nearest')]);
  assert.deepEqual(graph.plan([app('far')]).tests, [app('far')]);
  assert.deepEqual(graph.plan([]).tests, []);
});

test('an atlas cannot turn a missing file, helper, report, nested suite or a path outside app tests into a runnable test', () => {
  for (const path of ['scripts/other.test.mjs', 'scripts/tests/helpers/x.test.mjs', 'scripts/tests/../../external.test.mjs',
    app('removed'), 'scripts/tests/setup.mjs', manual]) {
    const graph = createTestImpact([view, app('unrelated'), ...(path === app('removed') ? [] : [path])], fixture(view, path));
    const result = graph.plan([view]);
    assert.deepEqual(result.tests, []);
    assert.deepEqual(result.unmatched, [view]);
  }
});


const smoke = name => 'scripts/tests/' + name + '-smoke.mjs';

test('smoke priority combines direct references with the atlas while retaining transitive checks', () => {
  const graph = createTestImpact([view, shared, manual, smoke('direct'), smoke('extra'), app('integrated')], fixture(view, manual));
  graph.index(shared, "new URL('../../web/modules/app-document.js', import.meta.url)");
  graph.index(smoke('direct'), "dialogHarness('app-document')");
  for (const consumer of [app('integrated'), manual, smoke('extra')]) graph.index(consumer, "import './dialog-harness.mjs'");
  const focused = graph.plan([view, view], { focus: true });
  assert.deepEqual(focused.tests, [app('integrated')]);
  assert.deepEqual(focused.manual, ['direct', 'extra', 'play'].map(smoke));
  assert.deepEqual(focused.manualFocus, [smoke('direct'), manual]);
  assert.deepEqual(focused.changes[0].manualFocus.map(row => row.test), focused.manualFocus);
  const [direct, linked] = focused.changes[0].manualFocus;
  assert.equal(direct.steps[0].kind, 'dialog');
  assert.equal(linked.steps.length, 2);
  assert.deepEqual(linked.bindings, ['edit']);
  assert.deepEqual(graph.plan([view]).changes, focused.changes);
  assert.deepEqual(graph.plan([view]).manual, focused.manual);
});

test('smoke fallback retains nearest ties per input independently from app tests and never authorizes execution', () => {
  const graph = createTestImpact([target, shared, view, manual, ...['a', 'b', 'far'].map(smoke)], fixture(view, manual));
  graph.index(shared, "import '../../engine/query.mjs'; import './a-smoke.mjs'");
  for (const name of ['a', 'b']) graph.index(smoke(name), "import './dialog-harness.mjs'");
  graph.index(smoke('far'), "import './b-smoke.mjs'");
  const plan = graph.plan([view, target], { focus: true });
  assert.deepEqual(plan.unmatched, [target, view]);
  assert.deepEqual(plan.tests, []);
  assert.deepEqual(plan.manualFocus, [smoke('a'), smoke('b'), manual]);
  assert.deepEqual(plan.manual, [...['a', 'b', 'far'].map(smoke), manual]);
  assert.deepEqual(plan.changes[0].manualFocus.map(row => row.steps.length), [2, 2]);
  assert.deepEqual(graph.plan([smoke('b')], { focus: true }).manualFocus, [smoke('b'), smoke('far')]);
  assert.deepEqual(graph.plan([]).manualFocus, []);
});
