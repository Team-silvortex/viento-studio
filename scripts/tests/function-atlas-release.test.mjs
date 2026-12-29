import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkMembership, inspectRelease } from '../function-atlas-release.mjs';

const sha = data => createHash('sha256').update(data).digest('hex');

test('the maintained release inventory matches the original commit, including every implementation fingerprint', () => {
  const load = file => JSON.parse(readFileSync(new URL('../../' + file, import.meta.url)));
  const review = load('docs/function-atlas-review.json');
  const pin = review.observations.find(item => item.provenance === 'source-inspection'
    && item.sourceRevision === review.baseline.sourceCommit && item.sourceVersion === review.baseline.sourceVersion
    && item.refs.some(ref => ref.path === 'docs/function-atlas.json'));
  const source = pin?.refs.find(ref => ref.path.startsWith('docs/test-results/function-atlas-recalibration-') && ref.path.endsWith('/release.json'));
  assert.ok(source, 'The baseline needs a reproducible release inventory');
  const receipt = inspectRelease(review.baseline.sourceCommit);
  checkMembership(review, receipt);
  assert.deepEqual(load(source.path), receipt);
});

function fixture(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'viento-atlas-release-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  git('init', '--quiet');
  mkdirSync(path.join(root, 'docs'));
  const write = (file, bytes) => writeFileSync(path.join(root, file), bytes);
  write('VERSION', '0.4.5\n');
  const files = Array.from({ length: 35 }, (_, index) => 'asset ' + index + '.bin');
  const bytes = Buffer.from([0, 10, 13, 10, 255]);
  for (const file of files) write(file, bytes);
  const atlas = {
    meta: { version: '0.4.5' },
    axes: {
      function: [{ id: 'a', delivery: 'working-tree' }, { id: 'b', delivery: 'source-release' }, { id: 'c', delivery: 'planned' }],
      implementation: [{ id: 'shared', paths: files }, { id: 'future', paths: ['absent.js'] }],
    },
    bindings: [{ id: 'one', function: 'a', implementation: 'shared' }, { id: 'two', function: 'b', implementation: 'shared' },
      { id: 'three', function: 'c', implementation: 'future' }],
    sourceSnapshot: Object.fromEntries(files.map(name => [name, sha(bytes)])),
  };
  const commit = () => {
    write('docs/function-atlas.json', JSON.stringify(atlas));
    git('add', '--all');
    git('-c', 'user.name=Atlas fixture', '-c', 'user.email=atlas@example.invalid', '-c', 'commit.gpgsign=false',
      'commit', '--quiet', '--no-verify', '-m', 'Record fixture');
    return git('rev-parse', 'HEAD');
  };
  return { root, git, write, commit, atlas, revision: commit() };
}

test('a release uses raw committed bytes across batches and counts shared files once', t => {
  const f = fixture(t);
  f.write('asset 9.bin', 'edited');
  f.write('docs/function-atlas.json', 'uncommitted');
  const status = f.git('status', '--porcelain');
  const result = inspectRelease(f.revision, f.root);
  assert.equal(result.fileCount, 35);
  assert.equal(result.fileListSha256, sha(Object.keys(f.atlas.sourceSnapshot).sort().map(file => f.atlas.sourceSnapshot[file] + '  ' + file + '\n').join('')));
  assert.deepEqual(result.functions, ['a', 'b']);
  assert.deepEqual(result.workingTreeLabels, ['a']);
  assert.equal(f.git('status', '--porcelain'), status);
  assert.throws(() => inspectRelease('HEAD', f.root), /full local release commit/);
});

test('a stale fingerprint, missing source or version skew blocks a release inventory', t => {
  const f = fixture(t);
  f.write('asset 7.bin', 'edited');
  assert.throws(() => inspectRelease(f.commit(), f.root), /fingerprint mismatch/);
  f.atlas.axes.implementation[0].paths.push('missing.js');
  assert.throws(() => inspectRelease(f.commit(), f.root), /No regular release file/);
  f.write('VERSION', '0.4.6\n');
  assert.throws(() => inspectRelease(f.commit(), f.root), /versions differ/);
});

test('membership checks require the exact release set and its pinned source observation', t => {
  const f = fixture(t), receipt = inspectRelease(f.revision, f.root);
  const row = { revision: receipt.revision, version: receipt.version, functions: ['b', 'a'], observations: ['pin'] };
  const pin = { id: 'pin', sourceRevision: row.revision, sourceVersion: row.version, provenance: 'source-inspection',
    evidenceTypes: ['I'], outcome: 'recorded', refs: [{ path: 'docs/function-atlas.json', sha256: receipt.atlasSha256 }] };
  const review = { sourceMembership: [row], observations: [pin] };
  checkMembership(review, receipt);
  row.functions.pop();
  assert.throws(() => checkMembership(review, receipt), /function set/);
  row.functions.push('a');
  pin.refs[0].sha256 = sha('other source');
  assert.throws(() => checkMembership(review, receipt), /atlas fingerprint/);
});
