// Run in a fresh Node process. Count actual calls inside the assembled
// document service without a production counter or replacing any service.
// Inspector call counts are observations. The unit test owns the budget.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { Session } from 'node:inspector';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const snapshot = new URL('../adapters/node-world-snapshot.mjs', import.meta.url);
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

async function observe(root, host, behavior) {
  const { fingerprint } = await import('./helpers/world-behavior-create-fixture.mjs');
  const { requests, outcome } = await import('./helpers/inspection-fixture.mjs');
  const { readWorldSnapshot } = await import('../adapters/node-world-snapshot.mjs');
  const before = await fingerprint(root);
  const inputs = requests(behavior);
  const ports = [...Object.keys(inputs), 'world'];
  const run = name => outcome(name === 'world'
    ? host.queryWorld({ command: 'world.inspect' })
    : host[name].inspect(...inputs[name]));
  const describe = values => Object.fromEntries(ports.map((key, index) => {
    const value = values[index];
    return [key, { sha256: hash(value), status: value.statusCode || 200, code: value.errorCode }];
  }));

  const profiler = new Session();
  profiler.connect();
  const post = promisify(profiler.post.bind(profiler));
  async function calls() {
    const { result } = await post('Profiler.takePreciseCoverage');
    const script = result.find(item => item.url === snapshot.href);
    return script?.functions.find(item => item.functionName === 'readWorldSnapshot')?.ranges[0]?.count ?? 0;
  }
  try {
    await post('Profiler.enable');
    await post('Profiler.startPreciseCoverage', { callCount: true, detailed: false });
    await calls();
    // Normalize V8 counts with two independent reads on this Node version.
    await readWorldSnapshot(root);
    const unit = await calls();
    assert.ok(unit > 0, 'Cannot locate the World reader in the inspector result.');
    await readWorldSnapshot(root);
    assert.equal(await calls(), unit);
    const serial = [];
    for (const name of ports) serial.push(await run(name));
    const serialCaptures = await calls() / unit;
    assert.equal(serialCaptures, ports.length);

    const overlapped = [];
    for (let round = 0; round < 3; round++) {
      const observed = await Promise.all(ports.map(run));
      overlapped.push(await calls() / unit);
      assert.deepEqual(describe(observed), describe(serial));
    }
    assert.deepEqual(await fingerprint(root), before);
    const previous = serial.at(-1).value.revision;
    const target = 'documents/scenes/demo.json';
    await fs.appendFile(path.join(root, target), '\n');
    const edited = await fingerprint(root);
    assert.notEqual(edited[target], before[target]);
    const changed = await Promise.all(ports.map(run));
    const revisionChangeCaptures = await calls() / unit;
    assert.ok([...overlapped, revisionChangeCaptures].every(n => Number.isInteger(n) && n > 0 && n <= ports.length));
    const next = changed.at(-1).value.revision;
    assert.ok(previous && next && previous !== next);
    const capabilities = await host.getCapabilities();
    assert.deepEqual(await fingerprint(root), edited);
    return {
      node: process.version, ports: ports.length, rawCounterPerRead: unit, serialCaptures,
      overlapped, revisionChangeCaptures, initial: describe(serial), changed: describe(changed),
      capabilitiesSha256: hash(capabilities), authorSha256: hash(before), previous, next,
    };
  } finally {
    profiler.disconnect();
  }
}

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-read-profile-'));
try {
  // Establish the disposable workspace before the first host import.
  process.env.VIENTO_APP_ROOT = fileURLToPath(new URL('../../', import.meta.url));
  process.env.VIENTO_WORKSPACE_ROOT = root;
  const { copyInspectionExample } = await import('./helpers/inspection-fixture.mjs');
  const { behavior } = await copyInspectionExample(root);
  const { createDocumentService } = await import('../lib/doc-api-service.mjs');
  const host = createDocumentService({ projectBuildEnabled: false });
  try {
    console.log(JSON.stringify(await observe(root, host, behavior), null, 2));
  } finally {
    host.leselangControl.dispose();
    await Promise.all([host.projectBuild, host.sceneAuthorDocuments, host.scenePreview,
      host.filmRender, host.filmDelivery].map(service => service?.close?.()));
  }
} finally {
  await fs.rm(root, { recursive: true, force: true });
}
