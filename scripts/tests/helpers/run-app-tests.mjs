import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCommand } from '../../lib/process.mjs';

// The full gate and the related-test CLI share a runner, never discovery.
export async function runAppTests(tests, { concurrency, cwd = process.cwd(), report } = {}) {
  if (!tests.length) throw Error('No app tests selected. Run the appropriate full or manual checks.');
  let reporter = 'tap', env = process.env;
  if (report !== undefined) {
    if (!report.trim()) throw Error('Choose a new output file for --case-report.');
    const output = path.resolve(report);
    await fs.access(path.dirname(output));
    const existing = await fs.lstat(output).catch(error => { if (error.code !== 'ENOENT') throw error; });
    if (existing) throw Error('Case report already exists. Choose a new file.');
    reporter = fileURLToPath(new URL('./case-reporter.mjs', import.meta.url));
    env = { ...process.env, VIENTO_TEST_REPORT_FILE: output };
  }
  await runCommand(process.execPath, ['--test', '--test-reporter=' + reporter, '--test-concurrency=' + concurrency,
    ...tests], { cwd, env, stdio: 'inherit' });
}
