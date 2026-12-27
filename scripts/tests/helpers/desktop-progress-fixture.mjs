// Shared disposable input for the desktop transfer and recovery checks.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { buildHash as digest } from '../../adapters/node-build-snapshot.mjs';

const read = async file => JSON.parse(await fs.readFile(file, 'utf8'));
const hash = async file => 'sha256:' + digest(await fs.readFile(file));
const write = (file, value) => fs.writeFile(file, value, { flag: 'wx', mode: 0o600 });

export async function desktopProgressFixture({ at, name, result }) {
  assert.ok(['crossing', 'courtyard'].includes(name));
  const sky = name === 'crossing';
  let archive, profile;
  if (sky) {
    const folder = 'docs/test-results/checkpoint-progress';
    const reference = await read(path.join(folder, 'editor.json'));
    archive = await fs.readFile(path.join(folder, 'Sky-Crossing-Checkpoint.viento.zip'));
    assert.equal('sha256:' + digest(archive), reference.archive.sha256);
    const grant = path.join(folder, 'checkpoint-profile.json');
    assert.equal(await hash(grant), reference.profile.sha256);
    profile = await read(grant);
  } else {
    const importer = process.env.VIENTO_TEST_ARCHIVE_BINARY;
    assert.ok(importer && path.isAbsolute(importer));
    const copy = at('courtyard');
    await fs.cp('examples/topdown-collect', copy, { recursive: true, force: false, errorOnExist: true });
    profile = await read(path.join(copy, 'progress-profile.json'));
    result.archiver = await hash(importer);
    execFileSync(importer, ['export', copy, at('courtyard.viento.zip')], { timeout: 30000 });
    archive = await fs.readFile(at('courtyard.viento.zip'));
  }
  await write(at('profile.json'), JSON.stringify(profile, null, 2) + '\n');
  const entries = sky ? [{ key: profile.keys[0], value: true }] :
    [{ key: 'collected', value: 'c011ec70-2026-4113-8113-000000000302' }, { key: 'health', value: 2 }];
  return { archive, profile, entries };
}
