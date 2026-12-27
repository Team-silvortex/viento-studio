// The first player is one explicitly pinned delivery profile. These are
// distribution files, not the author archive or a selectable execution tool.
import { canonicalJson } from './canonical-json.mjs';
import { captureSavedQueryData } from './saved-query-data.mjs';

const pin = (path, size, sha256) => Object.freeze({ path, size, sha256 });
export const PLAYER_TARGET = 'linux-x86_64';
export const PLAYER_KIND = 'standalone-player';
export const PLAYER_FORMAT = 'viento-standalone-player';
export const PLAYER_MAX_PACK = 256 * 1024 * 1024;
export const PLAYER_MAX_ZIP = 360 * 1024 * 1024;
export const PLAYER_EXPORTER = pin('Godot_v4.7.2-stable_linux.x86_64', 146414384, '8d106cbe6144c2dc7e881d61d2429c1a8a76e6b22ef48bd5e48dcf934953f71e');
export const PLAYER_KIT = Object.freeze([
  pin('game.x86_64', 73519416, 'd9f79ab89b5ae369aeed11c6052d402e8218cd503bf85b4a235f9c30c46a7c63'),
  pin('fonts/NotoSansCJK-Regular.ttc', 19484784, 'b76b0433203017ca80401b2ee0dd69350349871c4b19d504c34dbdd80541690a'),
  pin('licenses/Noto-CJK.txt', 14712, '849f4ea9c214fa4ac3593b770c699f387534b11ce671264c1b10d85bdcb5997b'),
  pin('licenses/godot/LICENSE.txt', 1149, 'b0435e3b3e4e55238f05f4b306f30524a1b2e20147810d436eaa554fa6855c80'),
  pin('licenses/godot/COPYRIGHT.txt', 100108, 'cb1980c88089573bcacd7221d777c689bb8bbd778799f24c27fca0fe5f774d6d'),
  pin('licenses/godot/AUTHORS.md', 10948, '6ca51d335b9de108ea53c5621e820c187d98c6faf92e14c8413ddb946b5e56cf'),
]);
export const PLAYER_PROFILE = Object.freeze({
  target: PLAYER_TARGET, version: '4.7.2.stable.official.ed1daf0bf', exporterSha256: PLAYER_EXPORTER.sha256,
  templateSha256: PLAYER_KIT[0].sha256, executable: PLAYER_KIT[0].path, pack: 'game.pck',
  font: Object.freeze({ path: PLAYER_KIT[1].path, sha256: PLAYER_KIT[1].sha256, license: 'OFL-1.1',
    notice: PLAYER_KIT[2].path, japaneseFace: 0, defaultFace: 2, systemFallback: false }),
  scheduling: 'sustained-v1', progress: 'disabled',
});
export const playerFileName = id => 'viento-' + id + '-' + PLAYER_TARGET + '.zip';
const invalid = () => Object.assign(new TypeError('Invalid standalone player receipt.'), { errorCode: 'player_receipt_invalid' });
const exact = (value, names) => value && typeof value === 'object' && !Array.isArray(value)
  && Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name));
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const revision = value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const size = (value, limit) => Number.isSafeInteger(value) && value > 0 && value <= limit;
const equal = (a, b) => canonicalJson(a) === canonicalJson(b);

export function playerSource(project, manifestSha256) {
  if (project?.schemaVersion !== 2 || project.backend?.id !== 'org.viento.godot4'
    || project.project?.kind !== 'godot-project' || project.source?.planKind !== 'project') throw invalid();
  return { buildId: project.buildId, snapshotId: project.snapshotId, manifestSha256, backendId: project.backend.id,
    assemblyId: project.source.assemblyId, sourceRevision: project.source.sourceRevision,
    entrySceneId: project.source.entrySceneId, generatorSha256: project.backend.sha256, buildToolSha256: project.tool.sha256 };
}

function checkSource(value) {
  if (!exact(value, ['buildId','snapshotId','manifestSha256','backendId','assemblyId','sourceRevision','entrySceneId','generatorSha256','buildToolSha256'])
    || !uuid(value.buildId) || !revision(value.snapshotId) || !hash(value.manifestSha256) || value.backendId !== 'org.viento.godot4'
    || !uuid(value.assemblyId) || !revision(value.sourceRevision) || !uuid(value.entrySceneId)
    || !hash(value.generatorSha256) || !hash(value.buildToolSha256)) throw invalid();
}

export function validatePlayerManifest(input, source) {
  const value = captureSavedQueryData(input, invalid);
  if (!exact(value, ['format','schemaVersion','source','profile','files']) || value.format !== PLAYER_FORMAT
    || value.schemaVersion !== 1 || !equal(value.profile, PLAYER_PROFILE) || source && !equal(source, value.source)) throw invalid();
  checkSource(value.source);
  if (!Array.isArray(value.files) || value.files.length !== PLAYER_KIT.length + 2
    || PLAYER_KIT.some((entry, i) => !equal(value.files[i], entry))) throw invalid();
  for (const [file, path, limit] of [[value.files.at(-2), PLAYER_PROFILE.pack, PLAYER_MAX_PACK], [value.files.at(-1), 'README.txt', 16384]]) {
    if (!exact(file, ['path','size','sha256']) || file.path !== path || !size(file.size, limit) || !hash(file.sha256)) throw invalid();
  }
  return value;
}

export function validatePlayerReceipt(input, source) {
  const receipt = captureSavedQueryData(input, invalid);
  if (!exact(receipt, ['manifest','manifestSha256','archiveSha256','bytes']) || !hash(receipt.manifestSha256)
    || !hash(receipt.archiveSha256) || !size(receipt.bytes, PLAYER_MAX_ZIP)) throw invalid();
  receipt.manifest = validatePlayerManifest(receipt.manifest, source);
  return receipt;
}

export function validatePlayerTask(input) {
  const value = captureSavedQueryData(input, invalid);
  if (!exact(value, ['jobId','kind','backendId','buildId','snapshotId','status','phase','source','target','result','errorCode'])
    || !uuid(value.jobId) || value.kind !== 'standalone' || value.target !== PLAYER_TARGET) throw invalid();
  checkSource(value.source);
  if (['backendId','buildId','snapshotId'].some(key => value[key] !== value.source[key])) throw invalid();
  if (value.status === 'running') {
    if (!['verify','export','package','check','cancelling'].includes(value.phase) || value.result !== null || value.errorCode !== null) throw invalid();
  } else if (value.status === 'succeeded') {
    if (value.phase !== 'ready' || value.errorCode !== null) throw invalid();
    value.result = validatePlayerReceipt(value.result, value.source);
  } else if (!['failed','cancelled','timeout'].includes(value.status) || value.status !== value.phase
    || value.result !== null || typeof value.errorCode !== 'string' || !/^[a-z][a-z0-9_]{1,79}$/.test(value.errorCode)) throw invalid();
  return value;
}

export function capturePlayerTask(job) {
  if (job?.kind !== 'standalone') return null;
  const { id: jobId, kind, backendId, buildId, snapshotId, status, phase, player } = job;
  return validatePlayerTask({ jobId, kind, backendId, buildId, snapshotId, status, phase, ...player });
}
