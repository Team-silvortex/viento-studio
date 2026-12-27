// Pure bookkeeping for Node's test events. Only a complete, successful run
// can supply evidence. Never infer a case's identity from a TAP title alone.
const format = 'viento-app-test-cases';
const suite = /^scripts\/tests\/[a-zA-Z0-9_.-]+\.test\.mjs$/;
const validPath = value => typeof value === 'string' && !/[:\\\0]/.test(value)
  && value.split('/').every(part => part && part !== '..' && part !== '.');
const natural = n => Number.isSafeInteger(n) && n >= 0;
const identity = row => JSON.stringify([row.entry, row.file, row.line, row.column, row.nesting, row.parent, row.name]);
const requireValid = (condition, message = 'Invalid test report.') => { if (!condition) throw Error(message); };

export function collectCases(relative) {
  const cases = [], files = new Set();
  let summary;
  function accept({ type, data }) {
    if (type === 'test:summary') {
      if (data.file) files.add(relative(data.entryFile || data.file));
      else summary = data;
    }
    if (!['test:pass', 'test:fail'].includes(type) || data.details?.type === 'suite') return;
    const { line, column, nesting, name } = data;
    cases.push({
      entry: relative(data.entryFile), file: relative(data.file), line, column, nesting,
      parent: data.classname || '', name,
      status: data.todo ? 'todo' : type === 'test:fail' ? 'failed' : data.skip ? 'skipped' : 'passed',
      ...(data.skip ? { reason: typeof data.skip === 'string' ? data.skip : '' } : {}),
    });
  }
  function finish(source) {
    requireValid(summary?.success, 'Incomplete or failed run. See the TAP output.');
    const { tests, passed, skipped } = summary.counts;
    const result = { format, schemaVersion: 1, source, tests, passed, skipped, files: [...files].sort(), cases };
    index(result);
    return result;
  }
  return { accept, finish };
}

function index(report) {
  requireValid(report?.format === format && report.schemaVersion === 1 && typeof report.source === 'string'
    && /^[0-9a-f]{64}$/.test(report.source) && Array.isArray(report.cases) && Array.isArray(report.files));
  const files = new Set(report.files), results = new Map();
  requireValid(files.size > 0 && files.size === report.files.length && report.files.every(file => validPath(file) && suite.test(file)),
    'Expected per-file Node summaries for scripts/tests/*.test.mjs.');
  let passed = 0;
  for (const row of report.cases) {
    requireValid(files.has(row?.entry) && validPath(row.file) && natural(row.line) && row.line && natural(row.column) && row.column
      && natural(row.nesting) && typeof row.parent === 'string' && typeof row.name === 'string'
      && (row.status === 'passed' || (row.status === 'skipped' && typeof row.reason === 'string')),
    'Expected complete per-case results without failures or TODOs.');
    const key = identity(row);
    if (!results.has(key)) results.set(key, { passed: 0, skipped: [] });
    if (row.status === 'passed') { passed++; results.get(key).passed++; }
    else results.get(key).skipped.push(row);
  }
  requireValid(report.tests === report.cases.length && report.tests > 0 && report.passed === passed
    && report.skipped === report.tests - passed, 'Test counts do not match the recorded cases.');
  return results;
}

// Multiple supplements may cover different cases. For indistinguishable
// repeats use the best single pass count, including passes in the base run.
// Replaying the same partial result cannot discharge a second occurrence.
export function remainingCases(base, supplements = []) {
  const groups = index(base);
  const best = new Map();
  for (const report of supplements) {
    requireValid(report?.source === base.source, 'Different source revisions. Repeat the baseline and checks on the same code.');
    for (const [key, { passed }] of index(report)) {
      if (groups.has(key)) best.set(key, Math.max(best.get(key) || 0, passed));
    }
  }
  const pending = [];
  for (const [key, { passed, skipped }] of groups) {
    const extra = Math.max(0, (best.get(key) || 0) - passed);
    pending.push(...skipped.slice(extra));
  }
  const files = [...new Set(pending.map(row => row.entry))].sort();
  return { tests: base.tests, skipped: base.skipped, covered: base.skipped - pending.length,
    remaining: pending.length, files, pending };
}
