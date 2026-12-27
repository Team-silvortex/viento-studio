import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildHash } from './node-build-files.mjs';
import { inspectBackendProject } from './node-backend-project.mjs';
import { planBackendProjectDelivery } from './node-backend-project-delivery.mjs';
import { readDeliveryArchive } from './node-delivery-archive.mjs';
import { inspectPlayerFile, playerError, playerStorageFailure, playerKitPaths, stagePlayerKit } from './node-player-kit.mjs';
import { exportGodotPlayer } from '../backends/godot4-player.mjs';
import { writeExportZip } from '../lib/export-package.mjs';
import { canonicalJson } from '../../engine/canonical-json.mjs';
import { PLAYER_FORMAT, PLAYER_KIT, PLAYER_MAX_PACK, PLAYER_MAX_ZIP, PLAYER_PROFILE, playerFileName,
  playerSource, validatePlayerManifest, validatePlayerReceipt } from '../../engine/standalone-player.mjs';

// Delivery backends are distinct from execution backends. Adding a local
// exporter does not invalidate previously frozen execution fingerprints.
const providers = new Map([['org.viento.godot4', exportGodotPlayer]]);
export const supportsPlayer = id => process.platform === 'linux' && process.arch === 'x64' && providers.has(id);
const unsupported = () => playerError('player_unsupported', 'Select a recorded Godot project assembly on Linux x86_64.');
const fail = () => { throw playerError('player_archive_invalid', 'The player archive is incomplete, inconsistent or damaged.', 409); };
const json = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');
const readme = source => Buffer.from([
  'Linux x86_64  |  Godot 4.7.2  |  OpenGL 3.3', '',
  'Extract the whole ZIP to an empty folder. Keep game.pck, fonts and licenses beside game.x86_64.',
  'Run ./game.x86_64 from that folder. If the extractor dropped the execute bit, use chmod +x game.x86_64 first.',
  'Only run games from trusted authors. No Studio, editor or Cargo installation is required.',
  'This player uses session state only. Hosted profiles and persistent progress are disabled.',
  'Use ./game.x86_64 --language ja -- --viento-player-info to display the bundled Japanese typeface.',
  'Use zh_CN for Simplified Chinese. Noto Sans CJK is distributed under the SIL Open Font License 1.1.',
  'Noto Sans CJK 2.004. © 2014-2021 Adobe (http://www.adobe.com/).',
  'Godot copyright, contributors and third-party notices and the font license are in licenses/.',
  'Game content remains subject to its own terms.', '',
  '请完整解压到空目录，保留所有文件。确认来源可信后运行 ./game.x86_64。无需安装编辑器。',
  '仅保留本次运行的进度。使用 --language zh_CN -- --viento-player-info 可检查随包字体。', '',
  '空のフォルダーにすべて展開します。配布元を確認してから ./game.x86_64 を実行してください。',
  'エディターは不要です。進行状況は終了時に破棄されます。フォントとライセンスを同梱しています。', '',
  'Build  ' + source.buildId, 'Snapshot  ' + source.snapshotId, '',
].join('\n'));

// The external digest identifies the whole ZIP. The manifest inventories all
// other entries and can never be its own digest or a publisher signature.
export async function verifyPlayerDelivery(file, { signal, source, inventory, expectedSha256 } = {}) {
  const limits = new Map(PLAYER_KIT.map(row => [row.path, row.size]));
  limits.set(PLAYER_PROFILE.pack, PLAYER_MAX_PACK); limits.set('README.txt', 16384); limits.set('manifest.json', 16384);
  return readDeliveryArchive(file, { signal, fail, maxEntries: limits.size, maxBytes: PLAYER_MAX_ZIP,
    entryLimit: name => limits.get(name) ?? -1,
  }, async ({ manifest: raw, bytes, entries, consume, before }) => {
    const manifest = validatePlayerManifest(raw, source);
    if (!bytes.equals(json(manifest)) || entries.size !== limits.size || before.size > PLAYER_MAX_ZIP
      || inventory && canonicalJson(manifest.files) !== canonicalJson(inventory)) fail();
    const expectedReadme = readme(manifest.source);
    if (manifest.files.at(-1).sha256 !== buildHash(expectedReadme)) fail();
    for (const [name, item] of entries) {
      const mode = name === PLAYER_PROFILE.executable ? 0o100755 : 0o100644;
      if (item.externalFileAttributes >>> 16 !== mode) fail();
    }
    for (const row of manifest.files) await consume(entries.get(row.path), row);
    const archive = await inspectPlayerFile(file, { signal, limit: PLAYER_MAX_ZIP });
    if (archive.stat.dev !== before.dev || archive.stat.ino !== before.ino || archive.stat.ctimeMs !== before.ctimeMs
      || expectedSha256 !== undefined && archive.sha256 !== expectedSha256) fail();
    return validatePlayerReceipt({ manifest, manifestSha256: buildHash(bytes), archiveSha256: archive.sha256, bytes: archive.size }, source);
  });
}

export async function planPlayerDelivery({ inspection, assertCurrent, signal, paths = playerKitPaths(), scratchRoot = os.tmpdir(), onPhase = () => {} }) {
  const project = inspection?.project;
  if (!supportsPlayer(project?.backend.id) || project.schemaVersion !== 2 || !inspection.inspection?.recorded) throw unsupported();
  const source = playerSource(project, inspection.inspection.manifestSha256);
  const plan = await planBackendProjectDelivery({ inspection, assertCurrent, signal });
  // The editor supplies its private build cache, already admitted for the
  // selected project. Only the CLI uses the caller's temporary directory.
  let root;
  try { root = await fs.mkdtemp(path.join(scratchRoot, 'viento-player-')); }
  catch (error) { throw playerStorageFailure(error); }
  let removed = false;
  const dispose = async () => {
    if (removed) return;
    await fs.rm(root, { recursive: true, force: true, maxRetries: 2 });
    removed = true;
  };
  try {
    const destination = path.join(root, 'payload'), editor = path.join(root, 'godot');
    const release = path.join(root, 'linux_release.x86_64');
    await fs.mkdir(destination, { mode: 0o700 });
    await stagePlayerKit({ paths, destination, editorCopy: editor, signal });
    await fs.rename(path.join(destination, PLAYER_PROFILE.executable), release);
    await providers.get(source.backendId)({ plan, source, root, editor, release, destination, signal, onPhase });
    await fs.writeFile(path.join(destination, 'README.txt'), readme(source), { flag: 'wx', mode: 0o600, signal });
    const inventory = [], entries = [];
    for (const pin of [...PLAYER_KIT, { path: PLAYER_PROFILE.pack }, { path: 'README.txt' }]) {
      const name = pin.path;
      const { stat, size, sha256 } = await inspectPlayerFile(path.join(destination, name),
        { signal, limit: pin.size || (name === 'README.txt' ? 16384 : PLAYER_MAX_PACK), expected: pin.sha256 ? pin : undefined });
      entries.push({ path: name, relative: name, base: destination, stat, expected: { size, sha256 } });
      inventory.push({ path: name, size, sha256 });
    }
    const archiveManifest = { format: PLAYER_FORMAT, schemaVersion: 1, source, profile: PLAYER_PROFILE };
    validatePlayerManifest({ ...archiveManifest, files: inventory }, source);
    const verifyOutput = async file => {
      onPhase('check');
      const receipt = await verifyPlayerDelivery(file, { signal, source, inventory });
      // Retire the tool and private project before announcing success. The
      // outer owner still holds its exclusive task slot until publication.
      await dispose();
      // Re-inspect the complete frozen evidence after compression, including
      // build metadata and the regenerated source map. No draft is reopened.
      await inspectBackendProject({ buildDirectory: inspection.buildDirectory, expectedBuildId: source.buildId,
        expectedSnapshotId: source.snapshotId, expectedManifestSha256: source.manifestSha256, signal });
      await plan.validateSnapshot(signal);
      signal?.throwIfAborted();
      return receipt;
    };
    return { fileName: playerFileName(source.buildId), documentCount: 0, assetCount: plan.assetCount, entries, archiveManifest,
      validateSnapshot: plan.validateSnapshot, verifyOutput, dispose };
  } catch (error) {
    await dispose();
    signal?.throwIfAborted();
    const failure = playerStorageFailure(error);
    if (failure.errorCode) throw failure;
    throw playerError('player_export_failed', 'Could not prepare the Linux player.');
  }
}

// CLI uses the same inspected plan and writer as the editor. The only public
// write is a no-replace hard link after verification on the same filesystem.
export async function exportPlayerDelivery(input) {
  try { return await writePlayerDelivery(input); }
  catch (error) { throw playerStorageFailure(error); }
}

async function writePlayerDelivery({ buildDirectory, output, signal, onPhase }) {
  signal?.throwIfAborted();
  const inspection = await inspectBackendProject({ buildDirectory: path.resolve(buildDirectory), signal });
  const parent = await fs.realpath(path.dirname(path.resolve(output)));
  const file = path.join(parent, path.basename(output));
  if (parent === inspection.buildDirectory || parent.startsWith(inspection.buildDirectory + path.sep)) {
    throw playerError('player_output_invalid', 'Choose a ZIP outside the frozen build.');
  }
  const exists = () => playerError('player_output_exists', 'Choose a new ZIP name. Existing files are preserved.', 409);
  try { await fs.lstat(file); throw exists(); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const directory = await fs.mkdtemp(path.join(parent, '.viento-player-'));
  let plan;
  try {
    const staged = path.join(directory, 'player.zip');
    plan = await planPlayerDelivery({ inspection, assertCurrent: async () => {}, signal, onPhase });
    await writeExportZip(plan, staged, signal);
    const delivery = await plan.verifyOutput(staged);
    await plan.dispose(); plan = null;
    signal?.throwIfAborted();
    try { await fs.link(staged, file); }
    catch (error) { if (error.code === 'EEXIST') throw exists(); throw error; }
    return { ok: true, fileName: path.basename(file), delivery };
  } finally {
    try { await plan?.dispose(); } finally { await fs.rm(directory, { recursive: true, force: true, maxRetries: 2 }); }
  }
}
