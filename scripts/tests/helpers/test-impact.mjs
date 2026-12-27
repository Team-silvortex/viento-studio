// Local suggestions, independent of the workspace editor. Only existing
// top-level app test files can become runnable entries. A graph path or an
// atlas reference can explain a match, never provide a command to execute.
import { posix as path } from 'node:path';
import { sourceReferences } from './source-references.mjs';

const suite = /^scripts\/tests\/[^/]+\.test\.mjs$/;
const smoke = /^scripts\/tests\/[^/]+-smoke\.mjs$/;
const add = (map, key, item) => {
  if (!map.has(key)) map.set(key, []);
  map.get(key).push(item);
};

// Shared helpers bring in unrelated suites. Prefer direct imports and
// recorded evidence. Fall back to all shortest paths for this input and
// this kind of check, so an app test cannot hide a separate smoke check.
function prioritize(rows) {
  const direct = row => Boolean(row.bindings) || row.steps?.length <= 1;
  const nearest = rows.some(direct) ? 1 : rows.reduce((min, row) => Math.min(min, row.steps.length), Infinity);
  for (const row of rows) row.focus = direct(row) || row.steps?.length === nearest;
  return rows;
}

export function createTestImpact(files, atlas) {
  const present = new Set(files), incoming = new Map(), bindings = new Map();
  const evidence = new Map(atlas.evidence.map(entry => [entry.id, entry]));
  const implementations = new Map(atlas.axes.implementation.map(entry => [entry.id, entry.paths]));
  for (const binding of atlas.bindings) {
    for (const file of implementations.get(binding.implementation) || []) add(bindings, file, binding);
  }

  function index(file, source) {
    for (const { kind, value } of sourceReferences(source, { tests: file.startsWith('scripts/tests/') })) {
      if (kind !== 'dialog' && !value.startsWith('.')) continue;
      const target = kind === 'dialog' ? value : path.join(path.dirname(file), value.split(/[?#]/, 1)[0]);
      if (target.startsWith('../')) continue;
      add(incoming, target, { file, kind });
    }
  }

  function trace(file) {
    const matches = new Map(), manual = new Map(), features = new Set(), stale = new Set();
    // Traverse the reverse graph once per input. A cyclic import cannot
    // extend a path. The first path found has the fewest edges.
    const visited = new Map([[file, []]]);
    for (const [current, steps] of visited) {
      if (present.has(current) && suite.test(current)) {
        matches.set(current, { test: current, steps });
        continue;
      }
      if (present.has(current) && smoke.test(current)) manual.set(current, { test: current, steps });
      for (const edge of incoming.get(current) || []) {
        if (!visited.has(edge.file)) visited.set(edge.file, [...steps, edge]);
      }
    }
    for (const binding of bindings.get(file) || []) {
      features.add(binding.function);
      for (const id of binding.evidence) {
        const item = evidence.get(id);
        if (item?.kind !== 'test') continue;
        const test = item.path;
        if (!suite.test(test) && !smoke.test(test)) continue;
        if (!present.has(test)) { stale.add(test); continue; }
        const rows = smoke.test(test) ? manual : matches;
        if (!rows.has(test)) rows.set(test, { test });
        const ids = (rows.get(test).bindings ??= []);
        if (!ids.includes(binding.id)) ids.push(binding.id);
      }
    }
    const related = prioritize([...matches.values()]).sort((a, b) => a.test.localeCompare(b.test, 'en'));
    const paths = [...manual.keys()].sort();
    const manualFocus = prioritize(paths.map(path => manual.get(path))).filter(row => row.focus);
    return { file, features: [...features].sort(), related, manual: paths, manualFocus, stale: [...stale].sort() };
  }

  function plan(inputs, { focus = false } = {}) {
    const changes = [...new Set(inputs)].sort().map(trace);
    const tests = new Set(), manual = new Set(), manualFocus = new Set(), unmatched = [];
    for (const change of changes) {
      for (const row of change.related) if (!focus || row.focus) tests.add(row.test);
      for (const file of change.manual) manual.add(file);
      for (const row of change.manualFocus) manualFocus.add(row.test);
      if (!change.related.length) unmatched.push(change.file);
    }
    return { focus, changes, tests: [...tests].sort(), manual: [...manual].sort(), manualFocus: [...manualFocus].sort(), unmatched };
  }
  return { index, plan };
}
