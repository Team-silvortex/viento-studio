// Explicit preparation for shallow CI checkouts. The review validator itself
// stays offline and checks each pinned blob against its recorded SHA-256.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const { observations } = JSON.parse(await readFile('docs/function-atlas-review.json', 'utf8'));
const pins = new Set();
for (const { provenance, sourceRevision } of observations) {
  if (provenance !== 'source-inspection' || sourceRevision === null) continue;
  if (typeof sourceRevision !== 'string' || !/^[0-9a-f]{40}$/.test(sourceRevision)) {
    throw new Error('Expected a full source-inspection commit ID');
  }
  pins.add(sourceRevision);
}

const env = { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_NO_REPLACE_OBJECTS: '1' };
const missing = [...pins].filter(revision => spawnSync('git', ['cat-file', '-e', revision + '^{commit}'],
  { env, stdio: 'ignore' }).status !== 0);
if (missing.length) {
  console.log('Fetching pinned source revisions:', missing.join(', '));
  execFileSync('git', ['fetch', '--no-tags', '--no-recurse-submodules', '--depth=1', '--no-write-fetch-head',
    'origin', ...missing], { env, stdio: 'inherit' });
}
