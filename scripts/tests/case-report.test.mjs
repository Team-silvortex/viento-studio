import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { appJavaScriptFiles, appTestSource } from './helpers/app-test-source.mjs';
import { collectCases, remainingCases } from './helpers/case-report.mjs';
import { runAppTests } from './helpers/run-app-tests.mjs';

const source = '4'.repeat(64);
const first = 'scripts/tests/first.test.mjs';
const second = 'scripts/tests/second.test.mjs';
const row = { file: 'scripts/tests/helpers/shared.mjs', entryFile: first, line: 19, column: 7,
  name: 'same name', classname: 'suite', nesting: 1, details: { type: 'test' } };
function receipt(items, override = {}) {
  const cases = collectCases(value => value);
  const files = new Set();
  for (const item of items) {
    const data = { ...row, ...item };
    cases.accept({ type: item.failure ? 'test:fail' : 'test:pass', data });
    files.add(data.entryFile);
  }
  for (const file of files) cases.accept({ type: 'test:summary', data: { file, success: true } });
  const skipped = items.filter(item => item.skip).length;
  const counts = { tests: items.length, passed: items.length - skipped, skipped };
  cases.accept({ type: 'test:summary', data: { success: true, counts, ...override } });
  return cases.finish(source);
}

test('same title from a shared helper retains the entry, declaration and nesting', () => {
  const different = [{ line: 24 }, { column: 48 }, { file: first }, { entryFile: second },
    { classname: 'another' }, { nesting: 2 }, { name: 'changed' }];
  const base = receipt([{}, ...different].map(item => ({ ...item, skip: 'Set native runner' })));
  const plan = remainingCases(base, [receipt(different)]);
  assert.deepEqual(plan.files, [first]);
  assert.equal(plan.covered, different.length);
  assert.deepEqual(plan.pending, [base.cases[0]]);
  assert.equal(plan.pending[0].reason, 'Set native runner');
  assert.equal(remainingCases(base, [receipt([{}]), receipt(different)]).remaining, 0);
});

test('repeat occurrences use the best single pass count without counting base passes again', () => {
  const skip = { skip: true };
  const base = receipt([{}, skip, skip]);
  const partial = receipt([{}, {}, skip]);
  assert.equal(remainingCases(base, [base, receipt([{}])]).remaining, 2);
  assert.equal(remainingCases(base, [partial, partial]).remaining, 1);
  assert.equal(remainingCases(base, [partial, receipt([{}, {}, {}])]).remaining, 0);
  assert.equal(remainingCases(base).remaining, 2);
});

test('incomplete, failed, TODO or malformed results cannot satisfy pending cases', () => {
  assert.throws(() => collectCases(x => x).finish(source), /Incomplete/);
  assert.throws(() => receipt([{}], { success: false }), /failed/);
  for (const item of [{ todo: true }, { failure: true }, { entryFile: 'other.test.mjs' },
    { file: '../shared.mjs' }, { line: 0 }, { column: null }]) assert.throws(() => receipt([item]));
  const base = receipt([{ skip: true }]);
  const pass = receipt([{}]);
  for (const extra of [{ files: [] }, { files: [first, first] }, { tests: 0 }, { passed: 0 },
    { skipped: 1 }, { cases: [] }, { schemaVersion: 2 }, { format: '' }]) {
    assert.throws(() => remainingCases(base, [{ ...pass, ...extra }]));
  }
  assert.throws(() => remainingCases(base, [{ ...pass, source: '5'.repeat(64) }]), /Different source/);
});

test('a reporter without per-file summaries cannot turn a file wrapper into a passing case', () => {
  const cases = collectCases(x => x);
  cases.accept({ type: 'test:pass', data: row });
  cases.accept({ type: 'test:summary', data: { success: true, counts: { tests: 1, passed: 1, skipped: 0 } } });
  assert.throws(() => cases.finish(source), /per-file/);
});

async function temporary(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-test-report-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  return root;
}

test('source identity includes local code, new files and locks while ignoring generated output', async t => {
  const root = await temporary(t);
  await fs.mkdir(path.join(root, 'scripts/tests'), { recursive: true });
  const initial = appTestSource(root);
  for (const name of ['mobile/dist/editor.js', 'web/data/example.js', 'desktop/resources/scripts/repeated.mjs',
    'desktop/ui/i18n/ja.js', 'desktop/.resources-temp/copy.mjs', 'scripts/backends/bevy-rust/target/build.rs']) {
    const output = path.join(root, name);
    await fs.mkdir(path.dirname(output), { recursive: true });
    await fs.writeFile(output, 'ignored');
  }
  assert.deepEqual(appJavaScriptFiles(root), []);
  assert.equal(appTestSource(root), initial);
  const file = path.join(root, first);
  await fs.writeFile(file, 'one');
  const added = appTestSource(root);
  assert.deepEqual(appJavaScriptFiles(root), [first]);
  await fs.writeFile(file, 'two');
  const edited = appTestSource(root);
  await fs.rename(file, path.join(root, second));
  const renamed = appTestSource(root);
  await fs.writeFile(path.join(root, 'package-lock.json'), '{}');
  assert.equal(new Set([initial, added, edited, renamed, appTestSource(root)]).size, 5);
});

test('no empty test discovery and no reuse of an existing report destination', async t => {
  const root = await temporary(t);
  const report = path.join(root, 'preserved.json');
  await fs.writeFile(report, 'original');
  await assert.rejects(runAppTests([], { cwd: root }), /No app tests/);
  await assert.rejects(runAppTests([first], { cwd: root, report }), /already exists/);
  await assert.rejects(runAppTests([first], { cwd: root, report: ' ' }), /new output/);
  assert.equal(await fs.readFile(report, 'utf8'), 'original');
});
