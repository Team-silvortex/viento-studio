// Read-only source-membership audit. Resolve the catalogue and all of its
// implementation bytes at one local commit, even with outstanding edits.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(import.meta.url);
const repository = path.resolve(path.dirname(here), '..');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function inspectRelease(revision, root = repository) {
  assert.match(revision, /^[0-9a-f]{40}$/, 'Use a full local release commit');
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  Object.assign(env, { GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1', GIT_OPTIONAL_LOCKS: '0' });
  const git = (args, input) => execFileSync('git', args, { cwd: root, env, input, maxBuffer: 32 * 1024 * 1024 });
  assert.equal(git(['cat-file', '-t', revision]).toString().trim(), 'commit');
  const bytes = git(['show', revision + ':docs/function-atlas.json']);
  const atlas = JSON.parse(bytes);
  const version = git(['show', revision + ':VERSION']).toString().trim();
  assert.equal(atlas.meta.version, version, 'Release and atlas versions differ');
  const features = atlas.axes.function.filter(item => ['source-release', 'working-tree'].includes(item.delivery));
  const implementations = new Map(atlas.axes.implementation.map(item => [item.id, item.paths]));
  const files = new Set();
  for (const feature of features) {
    const bindings = atlas.bindings.filter(row => row.function === feature.id);
    const paths = bindings.flatMap(row => {
      assert.ok(implementations.has(row.implementation), 'Unknown implementation on ' + row.id);
      return implementations.get(row.implementation);
    });
    assert.ok(paths.length, 'Missing implementation paths for ' + feature.id);
    for (const file of paths) files.add(file);
  }
  const blobs = new Map();
  for (const entry of git(['ls-tree', '-rz', revision]).toString().split('\0')) {
    const match = /^100[0-7]{3} blob ([0-9a-f]{40})\t(.+)$/.exec(entry);
    if (match) blobs.set(match[2], match[1]);
  }
  const paths = [...files].sort(), digest = createHash('sha256');
  for (const file of paths) assert.ok(blobs.has(file), 'No regular release file for ' + file);
  // Batch Git object reads and hash raw bytes, including the original EOLs.
  for (let start = 0; start < paths.length; start += 32) {
    const batch = paths.slice(start, start + 32);
    const output = git(['cat-file', '--batch'], batch.map(file => blobs.get(file)).join('\n') + '\n');
    let cursor = 0;
    for (const file of batch) {
      const end = output.indexOf(10, cursor);
      const [id, type, size] = output.toString('ascii', cursor, end).split(' ');
      assert.equal(id, blobs.get(file));
      assert.equal(type, 'blob');
      cursor = end + 1 + Number(size);
      assert.equal(output[cursor], 10);
      const hash = sha(output.subarray(end + 1, cursor));
      cursor++;
      assert.equal(hash, atlas.sourceSnapshot[file], 'Release fingerprint mismatch for ' + file);
      digest.update(hash + '  ' + file + '\n');
    }
    assert.equal(cursor, output.length);
  }
  return { version, revision, atlasSha256: sha(bytes), fileCount: paths.length, fileListSha256: digest.digest('hex'),
    functions: features.map(item => item.id), workingTreeLabels: features.filter(item => item.delivery === 'working-tree').map(item => item.id) };
}

export function checkMembership(review, receipt) {
  const { revision, version, functions, atlasSha256 } = receipt;
  const row = review.sourceMembership.find(item => item.revision === revision && item.version === version);
  assert.ok(row, 'Missing membership for ' + version);
  assert.deepEqual([...row.functions].sort(), [...functions].sort(), 'Release function set changed');
  assert.ok(review.observations.some(item => row.observations.includes(item.id)
    && item.provenance === 'source-inspection' && item.sourceRevision === revision && item.sourceVersion === version
    && item.evidenceTypes.includes('I') && ['recorded', 'passed'].includes(item.outcome)
    && item.refs.some(ref => ref.path === 'docs/function-atlas.json' && ref.sha256 === atlasSha256)), 'Missing release atlas fingerprint');
}

if (process.argv[1] && path.resolve(process.argv[1]) === here) {
  assert.ok(process.argv.length === 3, 'Use --check or a full release revision');
  const review = JSON.parse(readFileSync(path.join(repository, 'docs/function-atlas-review.json')));
  const check = process.argv[2] === '--check';
  const receipt = inspectRelease(check ? review.baseline.sourceCommit : process.argv[2]);
  if (check) checkMembership(review, receipt);
  console.log(JSON.stringify(receipt, null, 2));
}
