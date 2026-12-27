// Optional Node reporter. Keep normal TAP on stdout and write one new file
// only after the test runner has supplied its final totals.
import { tap } from 'node:test/reporters';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { appTestSource } from './app-test-source.mjs';
import { collectCases } from './case-report.mjs';

export default async function* report(events) {
  const output = process.env.VIENTO_TEST_REPORT_FILE;
  if (!output) throw Error('Choose a new VIENTO_TEST_REPORT_FILE for the case report.');
  const root = process.cwd();
  const before = appTestSource(root);
  const cases = collectCases(file => file && path.relative(root, file).split(path.sep).join('/'));
  let failed = false;
  async function* observe() {
    for await (const event of events) {
      if (event.type === 'test:summary' && !event.data.file && event.data.success === false) failed = true;
      cases.accept(event);
      yield event;
    }
  }
  yield* tap(observe());
  // Node already reports a failed test run and its exit code. A second stream
  // error would obscure the original failure.
  if (failed) return;
  try {
    const result = cases.finish(before);
    if (appTestSource(root) !== before) throw Error('Source changed during the run. Repeat checks on a stable revision.');
    await writeFile(output, JSON.stringify(result) + '\n', { flag: 'wx', mode: 0o600 });
  } catch (error) {
    process.stderr.write('Could not record test cases. ' + error.message + '\n');
    process.exitCode = 1;
  }
}
