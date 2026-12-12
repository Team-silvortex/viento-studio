// A dormant, authenticated outer port. Session runtimes and wire protocols are
// retained; only an explicitly granted interactive host can provide storage.
import fs from 'node:fs/promises';
import path from 'node:path';
import { buildError, buildHash, readBuildFile } from '../adapters/node-build-snapshot.mjs';
import { resolveContainedPath } from '../lib/contained-path.mjs';
import { GAME_PROGRESS_RUNTIME_CAPABILITY } from '../../engine/game-progress-runtime.mjs';

export { GAME_PROGRESS_RUNTIME_CAPABILITY };
const inventoryName = 'progress-runtime.json';
const originalName = 'progress-original.godot', originalClockName = 'progress-original-clock.godot';
const scriptName = 'progress-runtime.gd', transportName = 'progress-transport.gd', mainName = 'progress-project.tscn';
const invalid = () => { throw buildError('build_game_progress_inventory_invalid', 'Invalid generated game progress inventory.'); };
const json = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const sourceURL = name => new URL(`./godot4/${name}`, import.meta.url);
const main = () => Buffer.from(`[gd_scene load_steps=2 format=3]\n\n[ext_resource type="Script" path="res://${scriptName}" id="1"]\n\n[node name="VientoProject" type="Node2D"]\nscript = ExtResource("1")\n`);
const entry = bytes => {
  if (!Buffer.isBuffer(bytes)) invalid();
  const matches = [...bytes.toString().matchAll(/^run\/main_scene="res:\/\/([a-z0-9-]+\.tscn)"$/gm)];
  if (matches.length !== 1 || matches[0][1] === mainName) invalid();
  return matches[0][1];
};
const settings = original => Buffer.from(original.toString().replace(`run/main_scene="res://${entry(original)}"`, `run/main_scene="res://${mainName}"`));
const host = bytes => {
  const matches = [...bytes.toString().matchAll(/\[ext_resource type="Script" path="res:\/\/([a-z0-9-]+\.gd)" id="1"\]/g)];
  if (matches.length !== 1 || matches[0][1] === scriptName) invalid();
  return matches[0][1];
};
const script = (template, inner) => {
  if (template.toString().split('__INNER_HOST__').length !== 2) invalid();
  return Buffer.from(template.toString().replace('__INNER_HOST__', inner));
};
const inventory = (gameId, assemblyId, original, clock, inner) => json({ format: 'viento-godot-game-progress', schemaVersion: 1,
  portProtocol: 1, gameId, assemblyId, inner: { entry: entry(original), host: inner,
    settingsSha256: buildHash(original), clockSettingsSha256: clock === null ? null : buildHash(clock) } });

export async function applyGodotGameProgress(generated, plan) {
  const original = generated.files.get('project.godot'), clock = generated.files.get('execution-clock-original.godot') || null;
  const inner = host(generated.files.get(entry(original)));
  const [template, transport] = await Promise.all([fs.readFile(sourceURL(scriptName)), fs.readFile(sourceURL(transportName))]);
  const files = [[inventoryName, inventory(plan.projectId, plan.assembly.objectId, original, clock, inner)],
    [originalName, original], ...(clock === null ? [] : [[originalClockName, clock]]),
    [scriptName, script(template, inner)], [transportName, transport], [mainName, main()]];
  for (const [name] of files) if (generated.files.has(name)) invalid();
  for (const [name, bytes] of files) generated.files.set(name, bytes);
  generated.files.set('project.godot', settings(original));
  if (clock !== null) generated.files.set('execution-clock-original.godot', settings(clock));
  generated.backend = { ...generated.backend, version: '0.50.0', capabilities: [...new Set([...generated.backend.capabilities, GAME_PROGRESS_RUNTIME_CAPABILITY])],
    sha256: buildHash(Buffer.concat([Buffer.from(generated.backend.sha256), await fs.readFile(new URL('./godot4-game-progress.mjs', import.meta.url)),
      ...files.map(([, bytes]) => bytes), generated.files.get('project.godot')])) };
  return generated;
}

export async function validateGodotGameProgressInventory(directory, signal) {
  const read = async (name, limit = 65536) => readBuildFile(await resolveContainedPath(directory, path.join(directory, name)), limit, signal);
  const optional = async name => { try { return await read(name); } catch (error) { if (error.code === 'ENOENT') return null; throw error; } };
  try {
    signal?.throwIfAborted();
    const bytes = await optional(inventoryName), owned = [];
    for (const row of await fs.readdir(directory, { withFileTypes: true })) if (row.name.startsWith('progress-')) {
      if (!row.isFile()) invalid(); owned.push(row.name);
    }
    if (bytes === null) {
      if (owned.length || (await optional('project.godot'))?.includes(`res://${mainName}`)) invalid();
      return null;
    }
    const value = JSON.parse(bytes), assembly = JSON.parse(await read('assembly.json', 4 * 1024 * 1024));
    if (typeof value.gameId !== 'string' || value.gameId.length < 1 || value.gameId.length > 4096 || value.assemblyId !== assembly.assembly?.objectId) invalid();
    const [original, clock, actual, actualClock, actualScript, transport, actualMain, template, transportTemplate] = await Promise.all([
      read(originalName), optional(originalClockName), read('project.godot'), optional('execution-clock-original.godot'),
      read(scriptName), read(transportName), read(mainName), fs.readFile(sourceURL(scriptName)), fs.readFile(sourceURL(transportName)),
    ]);
    const inner = host(await read(entry(original))); await read(inner);
    if (!bytes.equals(inventory(value.gameId, value.assemblyId, original, clock, inner)) || !actual.equals(settings(original))
      || !actualScript.equals(script(template, inner)) || !transport.equals(transportTemplate) || !actualMain.equals(main())
      || (clock === null) !== (actualClock === null) || clock !== null && !actualClock.equals(settings(clock))) invalid();
    const expected = [inventoryName, originalName, scriptName, transportName, mainName, ...(clock === null ? [] : [originalClockName])];
    const retained = [];
    for (const name of owned) {
      if ([`${scriptName}.uid`, `${transportName}.uid`].includes(name)) { if (!/^uid:\/\/[a-z0-9]+\r?\n?$/.test((await read(name, 128)).toString())) invalid(); }
      else retained.push(name);
    }
    if (JSON.stringify(retained.sort()) !== JSON.stringify(expected.sort())) invalid();
    return { scripts: [scriptName, transportName], gameId: value.gameId, assemblyId: value.assemblyId, innerSettings: original, innerClockSettings: clock };
  } catch (error) { if (error?.name === 'AbortError' || signal?.aborted) throw error; invalid(); }
}

export function validateGodotProgressEnvironment(input) {
  const descriptors = input && typeof input === 'object' ? Object.getOwnPropertyDescriptors(input) : {};
  const keys = ['VIENTO_GAME_PROGRESS_ENDPOINT', 'VIENTO_GAME_PROGRESS_TOKEN'];
  if (Reflect.ownKeys(descriptors).length !== 2 || keys.some(key => !Object.hasOwn(descriptors[key] || {}, 'value'))) invalid();
  const endpoint = descriptors[keys[0]].value, token = descriptors[keys[1]].value;
  if (typeof endpoint !== 'string' || !/^http:\/\/127\.0\.0\.1:[0-9]{1,5}\/progress$/.test(endpoint)
    || Number(endpoint.split(':')[2].split('/')[0]) < 1 || Number(endpoint.split(':')[2].split('/')[0]) > 65535 || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) invalid();
  return Object.freeze({ [keys[0]]: endpoint, [keys[1]]: token });
}
