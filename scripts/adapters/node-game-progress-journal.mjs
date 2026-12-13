// An interrupted writer can be identified only by its sealed transaction
// and a kernel lease on that same lock file. Never infer death from a PID.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { parseJsonSource } from '../../engine/json-source.mjs';
import { projectRuntimeUuid } from '../../engine/project-runtime-contracts.mjs';
import { inspectGameProgress } from '../../engine/game-progress.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const revision = bytes => 'sha256:' + sha(bytes);
const stamp = file => file && { ...file.physical, revision: revision(file.bytes) };
const equal = (a, b) => canonicalJson(a) === canonicalJson(b);
const validRevision = value => typeof value === 'string' && /^sha256:[0-9a-f]{64}$/.test(value);
const validStamp = value => value && Object.keys(value).sort().join(',') === 'birth,dev,ino,revision'
  && [value.birth, value.dev, value.ino].every(n => typeof n === 'string' && /^\d{1,24}$/.test(n))
  && validRevision(value.revision);

// Linux flock(2) stays attached to the shared open file description after
// the helper exits. The parent keeps it open until publication or release.
// Unsupported hosts can still save with the original opaque lock.
export async function leaseProgressLock(handle) {
  if (process.platform !== 'linux') return 'unsupported';
  return new Promise(resolve => {
    const child = spawn('/usr/bin/flock', ['--exclusive', '--nonblock', '--conflict-exit-code', '75', '3'],
      { stdio: ['ignore', 'ignore', 'ignore', handle.fd], timeout: 2000, killSignal: 'SIGKILL' });
    child.once('error', () => { /* The close event also follows a failed spawn. */ });
    child.once('close', code => resolve(code === 0 ? 'held' : code === 75 ? 'busy' : 'unsupported'));
  });
}

function encode(body) {
  return Buffer.from(canonicalJson({ ...body, checksum: revision(canonicalJson(body)) }) + '\n');
}

export async function sealProgressLock(owned, directory, profile, previous, next) {
  if (!owned.leased) return;
  const bytes = encode({ format: 'viento-game-progress-lock', schemaVersion: 2, owner: owned.owner,
    directory, lock: owned.identity, profile: revision(canonicalJson(profile)), previous: stamp(previous), next: stamp(next) });
  // An incomplete write cannot be mistaken for a sealed transaction.
  const { bytesWritten } = await owned.handle.write(bytes, 0, bytes.length, 0);
  if (bytesWritten !== bytes.length) throw new Error('Incomplete progress journal.');
  owned.bytes = bytes;
  await owned.handle.sync();
}

export function parseProgressLock(file, directory, profile) {
  if (!file) return null;
  const parsed = parseJsonSource(file.bytes.toString('utf8'));
  if (!parsed.ok || !parsed.value || !projectRuntimeUuid(parsed.value.owner)) return null;
  const { owner, previous, next } = parsed.value;
  if (previous !== null && !validStamp(previous) || !validStamp(next)) return null;
  const expected = encode({ format: 'viento-game-progress-lock', schemaVersion: 2, owner, directory,
    lock: file.physical, profile: revision(canonicalJson(profile)), previous, next });
  if (!file.bytes.equals(expected)) return null;
  return { owner, previous, next, evidence: revision(file.bytes) };
}

// Validate both sides of the interrupted rename. A committed candidate
// requires only acknowledgement. No recovery ever synthesizes a new save.
export async function matchProgressJournal({ journal, profile, previous, pending }) {
  const action = pending ? 'publish' : 'acknowledge';
  const candidate = pending || previous;
  if (!candidate || !equal(stamp(candidate), journal.next)) return null;
  if (pending && !equal(stamp(previous), journal.previous)) return null;
  const inspect = file => inspectGameProgress({ profile, text: file.bytes.toString('utf8') }, { digest: sha });
  const snapshot = await inspect(candidate);
  if (snapshot.status !== 'ready' || snapshot.revision !== journal.next.revision) return null;
  if (pending && previous) {
    const old = await inspect(previous);
    if (old.status !== 'ready' || old.revision !== journal.previous.revision || snapshot.generation !== old.generation + 1) return null;
  }
  if ((snapshot.generation === 1) !== (journal.previous === null)) return null;
  const { commitId } = parseJsonSource(candidate.bytes.toString('utf8')).value;
  return { action, snapshot, commitId, evidence: journal.evidence };
}
