// Read-only. A report never supplies executable arguments to a test runner.
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { appTestSource } from './helpers/app-test-source.mjs';
import { remainingCases } from './helpers/case-report.mjs';

const usage = 'node scripts/tests/remaining.mjs [--json | --summary] [--require-complete] BASE [SUPPLEMENT ...]';

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true,
    options: Object.fromEntries(['help', 'json', 'summary', 'require-complete'].map(key => [key, { type: 'boolean' }])) });
  if (values.help) { console.log(usage); return; }
  if (!positionals.length || (values.summary && values.json)) throw Error(usage);
  const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
  const base = await read(positionals[0]);
  const root = fileURLToPath(new URL('../../', import.meta.url));
  if (base.source !== appTestSource(root)) throw Error('Source differs from the baseline. Repeat the original checks.');
  const supplements = [];
  for (const file of positionals.slice(1)) supplements.push(await read(file));
  const plan = remainingCases(base, supplements);
  if (values.json) console.log(JSON.stringify(plan, null, 2));
  else {
    console.log('Skipped in baseline: ' + plan.skipped + ' | Covered: ' + plan.covered
      + ' | Remaining: ' + plan.remaining + ' in ' + plan.files.length + ' files');
    if (!values.summary) for (const file of plan.files) {
      const rows = plan.pending.filter(row => row.entry === file);
      const reasons = new Set(rows.map(row => row.reason || 'No skip reason recorded'));
      console.log(file + ' (' + rows.length + ')');
      for (const reason of reasons) console.log('  ' + reason);
    }
    console.log('Only skipped cases in this baseline. Browser, toolchain and release checks remain separate.');
  }
  if (values['require-complete'] && plan.remaining) process.exitCode = 1;
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
