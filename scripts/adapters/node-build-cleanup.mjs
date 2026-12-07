import fs from 'node:fs/promises';
import path from 'node:path';
import { appStoragePaths, readWorkspaceSelector } from '../lib/app-storage.mjs';
import { selectBuildOutputs, validateBuildOutputLayout } from '../lib/build-output-policy.mjs';

const layout = validateBuildOutputLayout(JSON.parse(await fs.readFile(new URL('../lib/build-output-layout.json', import.meta.url), 'utf8')));
const missing = error => error.code === 'ENOENT';
const optionalStat = file => fs.lstat(file, { bigint: true }).catch(error => { if (missing(error)) return null; throw error; });
const contains = (parent, child) => child === parent || child.startsWith(`${parent}${path.sep}`);
const safePath = value => typeof value === 'string' && !!value && path.isAbsolute(value) && !value.includes('\0');
const plain = value => value && typeof value === 'object' && !Array.isArray(value);
async function readJson(file) {
  try { return { present: true, value: JSON.parse(await fs.readFile(file, 'utf8')) }; }
  catch (error) { if (missing(error)) return { present: false }; throw error; }
}
async function physicalPath(input) {
  const suffix = []; let current = path.resolve(input);
  for (;;) {
    try { return path.join(await fs.realpath(current), ...suffix); }
    catch (error) {
      if (!missing(error)) throw error;
      if (await optionalStat(current)) throw new Error(`本机数据路径含失效链接，未清理：${input}`);
      suffix.unshift(path.basename(current)); current = path.dirname(current);
    }
  }
}
async function protectedData(base, storage, env) {
  const selected = [readWorkspaceSelector(path.join(base, 'viento.config.json')), readWorkspaceSelector(storage.configFile)];
  if (env.VIENTO_WORKSPACE_ROOT !== undefined && env.VIENTO_WORKSPACE_ROOT !== '') {
    if (typeof env.VIENTO_WORKSPACE_ROOT !== 'string' || env.VIENTO_WORKSPACE_ROOT.includes('\0')) throw new Error('默认作品配置无效，未清理构建目录');
    selected.push(path.resolve(env.VIENTO_WORKSPACE_ROOT));
  }
  const library = await readJson(storage.libraryFile);
  if (library.present) {
    if (!plain(library.value) || !Array.isArray(library.value.recent)) throw new Error('作品库记录无效，未清理构建目录');
    for (const recent of library.value.recent) {
      if (!plain(recent) || !safePath(recent.path)) throw new Error('作品库记录无效，未清理构建目录');
      selected.push(recent.path);
    }
  }
  const protectedPaths = [path.join(base, 'workspaces'), storage.configRoot, storage.dataRoot];
  for (const workspace of new Set(selected.filter(Boolean))) {
    const absolute = path.resolve(workspace); protectedPaths.push(absolute);
    const local = await readJson(path.join(absolute, '.viento/local.json'));
    if (!local.present) continue;
    const value = local.value;
    if (!plain(value) || value.version !== 1 || value.assetStores !== undefined && (!plain(value.assetStores)
      || Object.keys(value.assetStores).some(key => key !== 'main'))) throw new Error('本机素材绑定无效，未清理构建目录');
    if (value.assetStores && Object.hasOwn(value.assetStores, 'main')) {
      if (!safePath(value.assetStores.main)) throw new Error('本机素材绑定无效，未清理构建目录');
      protectedPaths.push(value.assetStores.main);
    }
  }
  return Promise.all(protectedPaths.map(physicalPath));
}
async function validateParents(base, relative) {
  let current = base;
  for (const part of relative.split('/').slice(0, -1)) {
    current = path.join(current, part); const stat = await optionalStat(current);
    if (stat?.isSymbolicLink() || stat && !stat.isDirectory()) throw new Error(`清理目录的父路径必须是实际文件夹：${current}`);
  }
}
async function targetsFor(base, selected, protection) {
  const targets = [];
  for (const item of selected) {
    await validateParents(base, item.path);
    const absolute = path.join(base, item.path), stat = await optionalStat(absolute);
    if (stat && !stat.isSymbolicLink() && protection.some(data => contains(absolute, data) || contains(data, absolute))) {
      throw new Error(`构建目录与作品或素材位置重叠，未清理：${absolute}`);
    }
    if (stat) targets.push({ absolute, relative: item.path, scope: item.scope, stat });
  }
  return targets;
}
function count(value) {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('清理估算超过安全整数范围，未清理构建目录');
  return Number(value);
}
async function measure(target, seen) {
  let logicalBytes = 0n, allocatedBytes = 0n, files = 0, directories = 0, symlinks = 0;
  async function visit(file) {
    const stat = await fs.lstat(file, { bigint: true }), key = `${stat.dev}:${stat.ino}`;
    if (stat.isSymbolicLink()) symlinks++; else if (stat.isDirectory()) directories++; else files++;
    if (!seen.has(key)) { seen.add(key); logicalBytes += stat.size; allocatedBytes += (stat.blocks ?? 0n) * 512n; }
    if (stat.isDirectory() && !stat.isSymbolicLink()) for (const name of await fs.readdir(file)) await visit(path.join(file, name));
  }
  await visit(target.absolute);
  return { relative: target.relative, scope: target.scope, logicalBytes: count(logicalBytes), allocatedBytes: count(allocatedBytes), files, directories, symlinks };
}

// Fixed declarations select targets; filesystem state only decides whether they
// are present/protected. No report, manifest or caller-selected path grants
// deletion. Counts are estimates and never follow directory symlinks.
export async function cleanBuildOutputs(appRoot, { dryRun = false, scope = 'all', storage = appStoragePaths(), env = process.env } = {}) {
  const selected = selectBuildOutputs(layout, scope);
  if (typeof dryRun !== 'boolean') throw new TypeError('Cleanup dryRun must be boolean.');
  const base = await fs.realpath(appRoot), protection = await protectedData(base, storage, env),
    targets = await targetsFor(base, selected, protection), seen = new Set(), summaries = [];
  for (const target of targets) summaries.push(await measure(target, seen));
  const totals = summaries.reduce((result, item) => {
    for (const key of Object.keys(result)) result[key] = count(BigInt(result[key]) + BigInt(item[key]));
    return result;
  }, { logicalBytes: 0, allocatedBytes: 0, files: 0, directories: 0, symlinks: 0 });
  const removed = [];
  if (!dryRun) {
    // Measurement can be lengthy. Recheck every protection and every selected
    // parent before any mutation, then check parents/target identity per delete.
    if (await fs.realpath(appRoot) !== base) throw new Error('应用目录已经改变，未清理构建目录');
    const fresh = await targetsFor(base, selected, await protectedData(base, storage, env));
    if (fresh.length !== targets.length || fresh.some((item, index) => item.relative !== targets[index].relative
      || item.stat.dev !== targets[index].stat.dev || item.stat.ino !== targets[index].stat.ino)) throw new Error('构建目录已经改变，未清理构建目录');
    for (const target of targets) {
      await validateParents(base, target.relative); const stat = await optionalStat(target.absolute);
      if (!stat || stat.dev !== target.stat.dev || stat.ino !== target.stat.ino) throw new Error('构建目录已经改变，停止清理构建目录');
      await fs.rm(target.absolute, { recursive: true, force: true }); removed.push(target.relative);
    }
  }
  return { format: 'viento-build-cleanup-report', schemaVersion: 1, scope, dryRun, estimates: true,
    followsSymlinks: false, targets: summaries, totals, removed };
}
