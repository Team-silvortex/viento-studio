#!/usr/bin/env node
import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { runBuildProcess } from './lib/build-process.mjs';
import { LESELANG_VERSION, LESELANG_SOURCE_REVISION, LESELANG_PROTOCOL_VERSION, LESELANG_WORKER_NAME, leselangInstallRoot } from './lib/leselang-tool.mjs';

const HELP = `Usage: node scripts/prepare-leselang.mjs --source CHECKOUT [--output ABSOLUTE_DIRECTORY]

Build the fixed LeseLang ${LESELANG_VERSION} revision ${LESELANG_SOURCE_REVISION} from a clean local
checkout using cargo +stable, locked dependencies and offline mode. No source,
dependency or Rust toolchain is downloaded. Run dependency fetching separately.

--output is the final installation directory containing the worker and receipt.
It defaults to the application's cache/toolchains/leselang/<revision> directory.
It is not the cacheRoot option accepted by getLeselangTool, which is the parent
application cache directory. No workspace, preferences or environment is changed.
`;

export function parsePrepareArguments(args) {
  const result = {};
  for (let index = 0; index < args.length; index += 1) {
    const key = args[index];
    if (key === '--help' || key === '-h') {
      if (args.length !== 1) throw new Error('Help cannot be combined with preparation options');
      return { help: true };
    }
    if (key !== '--source' && key !== '--output') throw new Error(`Unknown option: ${key}`);
    const name = key.slice(2), value = args[++index];
    if (result[name] !== undefined || !value || value.startsWith('--')) throw new Error(`Supply ${key} exactly once with a value`);
    result[name] = value;
  }
  if (!result.source) throw new Error('Supply --source with a clean upstream checkout');
  if (result.output !== undefined && !path.isAbsolute(result.output)) throw new Error('--output must be an absolute installation directory');
  return result;
}

async function command(executable, args, cwd, options = {}) {
  const result = await runBuildProcess(executable, args, { cwd, timeoutMs: 120000, maxOutputBytes: 4 * 1024 * 1024, ...options });
  if (result.status !== 'succeeded') throw new Error(`${executable} failed (${result.status}): ${result.stderr.trim().slice(-2048) || result.stdout.trim().slice(-2048)}`);
  return result.stdout;
}
const sha256 = value => createHash('sha256').update(value).digest('hex');

export async function verifyLeselangSource(source) {
  const directory = await fs.realpath(path.resolve(source));
  const top = await command('git', ['rev-parse', '--show-toplevel'], directory);
  if (await fs.realpath(top.trim()) !== directory) throw new Error('--source must be the upstream checkout root');
  const revision = (await command('git', ['rev-parse', 'HEAD'], directory)).trim();
  if (revision !== LESELANG_SOURCE_REVISION) throw new Error(`Expected LeseLang revision ${LESELANG_SOURCE_REVISION}`);
  if ((await command('git', ['status', '--porcelain=v1', '--untracked-files=all'], directory)).trim()) throw new Error('LeseLang checkout contains modified or untracked source files');
  const sourceTree = (await command('git', ['rev-parse', 'HEAD^{tree}'], directory)).trim();
  const files = (await command('git', ['ls-files', '-z'], directory)).split('\0').filter(Boolean).sort();
  const hash = createHash('sha256');
  for (const file of files) {
    const location = path.join(directory, file), stat = await fs.lstat(location);
    const content = stat.isSymbolicLink() ? Buffer.from(await fs.readlink(location)) : await fs.readFile(location);
    hash.update(file).update('\0').update(stat.isSymbolicLink() ? 'symlink' : 'file').update('\0').update(String(content.length)).update('\0').update(content);
  }
  return { directory, sourceRevision: revision, sourceTree, sourceTrackedSha256: hash.digest('hex') };
}

function overlaps(left, right) {
  const inside = (base, target) => { const relative = path.relative(base, target); return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative)); };
  return inside(left, right) || inside(right, left);
}

async function existingInstallation(output, source) {
  try { const stat = await fs.lstat(output); if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Installation directory must be a real directory'); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  try {
    const receipt = JSON.parse(await fs.readFile(path.join(output, 'receipt.json'), 'utf8'));
    const executable = path.join(output, LESELANG_WORKER_NAME), stat = await fs.lstat(executable);
    if (!stat.isFile() || receipt.schemaVersion !== 1 || receipt.sourceRevision !== source.sourceRevision
      || receipt.sourceTrackedSha256 !== source.sourceTrackedSha256 || receipt.protocolVersion !== LESELANG_PROTOCOL_VERSION
      || receipt.platform !== process.platform || receipt.arch !== process.arch
      || receipt.binarySha256 !== sha256(await fs.readFile(executable))) throw new Error('mismatch');
    await fs.access(executable, constants.X_OK);
    return { executable, receipt, reused: true };
  } catch { throw new Error('Installation directory already exists without a matching verified worker receipt; choose another --output'); }
}

async function canonicalDestination(output) {
  let existing = path.resolve(output);
  const tail = [];
  while (true) {
    try { return path.join(await fs.realpath(existing), ...tail.reverse()); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      const parent = path.dirname(existing);
      if (parent === existing) throw error;
      tail.push(path.basename(existing)); existing = parent;
    }
  }
}

export async function prepareLeselang({ source, output = leselangInstallRoot() }) {
  if (typeof output !== 'string' || !path.isAbsolute(output)) throw new Error('--output must be an absolute installation directory');
  const before = await verifyLeselangSource(source);
  const destination = await canonicalDestination(output);
  if (overlaps(before.directory, destination)) throw new Error('Installation directory must be outside the source checkout');
  const installed = await existingInstallation(destination, before);
  if (installed) return installed;
  const build = await fs.mkdtemp(path.join(os.tmpdir(), 'viento-leselang-build-'));
  let staged;
  try {
    const rustcVersion = (await command('rustc', ['+stable', '--version', '--verbose'], before.directory)).trim();
    const cargoVersion = (await command('cargo', ['+stable', '--version'], before.directory)).trim();
    const buildArguments = ['+stable', 'build', '--manifest-path', 'hosts/registered/Cargo.toml', '--locked', '--offline', '--profile', 'lean', '--bin', 'leselang-agent-worker'];
    await command('cargo', [...buildArguments, '--target-dir', build], before.directory);
    const after = await verifyLeselangSource(before.directory);
    if (after.sourceTrackedSha256 !== before.sourceTrackedSha256 || after.sourceTree !== before.sourceTree) throw new Error('Source checkout changed while compiling');
    const binary = await fs.readFile(path.join(build, 'lean', LESELANG_WORKER_NAME));
    const receipt = { schemaVersion: 1, sourceRepository: 'https://github.com/Team-silvortex/leselang',
      projectVersion: LESELANG_VERSION, sourceRevision: before.sourceRevision, sourceTree: before.sourceTree, sourceTrackedSha256: before.sourceTrackedSha256,
      protocolVersion: LESELANG_PROTOCOL_VERSION, binaryName: LESELANG_WORKER_NAME, binarySha256: sha256(binary),
      rustcVersion, rustcVersionSha256: sha256(rustcVersion), cargoVersion, buildArguments,
      platform: process.platform, arch: process.arch, preparedAt: new Date().toISOString() };
    await fs.mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
    staged = await fs.mkdtemp(path.join(path.dirname(destination), '.leselang-install-'));
    await fs.writeFile(path.join(staged, LESELANG_WORKER_NAME), binary, { mode: 0o755, flag: 'wx' });
    await fs.writeFile(path.join(staged, 'receipt.json'), JSON.stringify(receipt, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
    await fs.rename(staged, destination);
    staged = undefined;
    return { executable: path.join(destination, LESELANG_WORKER_NAME), receipt, reused: false };
  } finally {
    await fs.rm(build, { recursive: true, force: true });
    if (staged) await fs.rm(staged, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = parsePrepareArguments(process.argv.slice(2));
    if (options.help) process.stdout.write(HELP);
    else {
      const result = await prepareLeselang(options);
      process.stdout.write(JSON.stringify({ available: true, executable: result.executable, projectVersion: LESELANG_VERSION, sourceRevision: result.receipt.sourceRevision, protocolVersion: result.receipt.protocolVersion, reused: result.reused }) + '\n');
    }
  } catch (error) {
    process.stderr.write(`LeseLang preparation failed: ${error.message}\n`);
    process.exitCode = 1;
  }
}
