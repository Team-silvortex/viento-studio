// Development-only: suggest app tests without loading product modules,
// writing a cache, or starting an editor, runtime or build.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { appJavaScriptFiles } from './helpers/app-test-source.mjs';
import { runAppTests } from './helpers/run-app-tests.mjs';
import { testInputs } from './helpers/test-inputs.mjs';
import { createTestImpact } from './helpers/test-impact.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const usage = 'node scripts/tests/related.mjs [--changed [--under path]...] [--focus] [--json | --summary] [--run [--case-report FILE]] [file ...]';
const help = [
  usage,
  'Use repo-relative file paths from the repository root. Plans are read-only.',
  '--changed  Include staged, unstaged and non-ignored new files from the local checkout.',
  '--under    Limit --changed to a literal file or directory. Repeat to combine. Explicit files are always included.',
  '--summary  Print only counts, including smoke checks and paths needing manual review.',
  '--focus    Prioritize direct or atlas-linked app and smoke checks. Keep nearest ties per input.',
  '--json     Show paths and reasons, including both smoke lists. Use without --summary or --run.',
  '--run      Run selected Node app tests serially. Never runs smoke scripts or writes the atlas.',
  '--case-report FILE  With --run, record individual cases in a new file for remaining.mjs.',
  'This is a local iteration aid. Full, native and interactive gates still apply.',
].join('\n');

async function discover(inputs, focus) {
  const atlas = JSON.parse(await fs.readFile(path.join(root, 'docs/function-atlas.json'), 'utf8'));
  if (!inputs.length) return createTestImpact([], atlas).plan([], { focus });
  const files = appJavaScriptFiles(root);
  const graph = createTestImpact(files, atlas);
  for (const file of files) {
    const source = await fs.readFile(path.join(root, file), 'utf8');
    try { graph.index(file, source); }
    catch (error) { throw Error(file + ': ' + error.message); }
  }
  return graph.plan(inputs, { focus });
}

function printSummary(plan) {
  const missing = new Set(plan.changes.flatMap(change => change.stale));
  console.log('Inputs: ' + plan.changes.length + ' | App suites: ' + plan.tests.length + ' | Separate smoke checks: ' + plan.manual.length);
  if (plan.focus) console.log('Priority smoke checks: ' + plan.manualFocus.length + ' of ' + plan.manual.length + ' (separate, never run here)');
  console.log('Unmatched: ' + plan.unmatched.length + ' | Missing atlas paths: ' + missing.size);
  console.log('Omit --summary to review paths. Full gates still apply.');
}

function print(plan) {
  for (const { file, features, related, stale } of plan.changes) {
    console.log('\n' + file + (features.length ? '  [' + features.join(', ') + ']' : ''));
    for (const row of related) {
      if (plan.focus && !row.focus) continue;
      const via = row.steps?.map((edge, i) => i === row.steps.length - 1 ? edge.kind : edge.kind + ' → ' + edge.file).join(' → ');
      const reasons = [via || (row.steps ? 'changed test' : ''), row.bindings?.join(', ')].filter(Boolean);
      console.log('  ' + row.test + '  (' + reasons.join(' + ') + ')');
    }
    if (!related.length) console.log('  No app test linked. Check manually.');
    if (stale.length) console.log('  Missing atlas paths: ' + stale.join(', '));
  }
  const manual = plan.focus ? plan.manualFocus : plan.manual;
  if (manual.length) {
    const label = plan.focus ? 'Priority smoke checks' : 'Separate smoke checks';
    console.log('\n' + label + ' (not run):\n  ' + manual.join('\n  '));
  }
  const remaining = plan.manual.length - manual.length;
  if (remaining) console.log('  ' + remaining + ' further smoke checks. Omit --focus or use --json for the complete list.');
  console.log('\nSelected ' + plan.tests.length + ' app test file(s). ' + plan.unmatched.length + ' input(s) have no linked app tests.');
  console.log('Suggestions only. Dynamic paths and non-JS work need separate review. Full gates still apply.');
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true,
    options: { 'case-report': { type: 'string' }, under: { type: 'string', multiple: true },
      ...Object.fromEntries(['changed', 'focus', 'run', 'json', 'summary', 'help'].map(key => [key, { type: 'boolean' }])) } });
  if (values.help) { console.log(help); return; }
  if (values['case-report'] !== undefined && !values.run) throw Error('--case-report requires --run.');
  if (values.json && (values.run || values.summary)) throw Error(usage);
  if (!values.changed && !positionals.length && !values.under) throw Error(usage);
  const inputs = await testInputs({ root, files: positionals, includeChanges: values.changed, under: values.under });
  const plan = await discover(inputs, values.focus);
  if (values.json) console.log(JSON.stringify(plan, null, 2));
  else if (values.summary) printSummary(plan);
  else print(plan);
  if (!values.run) return;
  await runAppTests(plan.tests, { cwd: root, concurrency: 1, report: values['case-report'] });
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
