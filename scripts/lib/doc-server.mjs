import { normalizeNumericConfigValue } from './http-json.mjs';
import { normalizeSourcePath as safePathFromQuery } from '../../engine/source-path.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { collectHeroImages } from './image-index.mjs';
import { collectFilesRecursive } from './scan-files.mjs';
import { inferCategory } from './category.mjs';
import { APPLICATION_ROOT, PROJECT_ROOT, DOCUMENTS_PATH, WORKSPACE_MANIFEST, DOC_ROOT, WEB_ROOT, SCRIPT_ROOT, STANDARD_ROOT, INDEX_OUTPUT, CACHE_ROOT, IS_MANAGED_WORKSPACE, trimName, toPosix } from './paths.mjs';
import { projectDefinition } from './project-layout.mjs';
import { resolveContainedPath } from './contained-path.mjs';
import { resolveAssetRoot, resolveAssetRequest, registeredAssetCatalog } from './workspace.mjs';
import { normalizeDocumentVersion } from './doc-api-contract.mjs';

const EDIT_ROOT_PREFIXES = [`${DOCUMENTS_PATH}/`, `docs-standard/${DOCUMENTS_PATH}/`];
const PROJECT_ROOT_REAL = path.resolve(PROJECT_ROOT);
const README_PATHS = ['README.md', `${DOCUMENTS_PATH}/README.md`];
const INDEX_BUILD_CONCURRENCY = normalizeNumericConfigValue('DOC_API_INDEX_BUILD_CONCURRENCY', 16, 1);

function resolvePort(argv = process.argv.slice(2)) {
  const envPort = process.env.PORT;
  if (envPort && Number.isInteger(Number(envPort))) {
    return Number(envPort);
  }

  const cliIndex = argv.indexOf('--port');
  if (cliIndex !== -1 && argv[cliIndex + 1]) {
    const candidate = Number(argv[cliIndex + 1]);
    if (Number.isInteger(candidate)) {
      return candidate;
    }
  }

  return 4173;
}

function normalizeLockVersion(rawVersion) {
  return normalizeDocumentVersion(rawVersion);
}

function normalizeStandardizeSourceFilter(rawPath = '') {
  if (typeof rawPath !== 'string') return null;
  if (!rawPath.trim()) return '';
  const safePath = safePathFromQuery(rawPath);
  if (!safePath) return null;
  const canonical = safePath.replace(/^docs-standard\//, '');
  if (safePath === 'docs-standard' || canonical === DOCUMENTS_PATH) return '';
  return canonical.startsWith(`${DOCUMENTS_PATH}/`) ? canonical : null;
}

function isAllowedEditPath(relativePath) {
  return EDIT_ROOT_PREFIXES.some((prefix) => relativePath.startsWith(prefix));
}

async function resolveEditableFilePath(relativePath, options = {}) {
  const { allowCreate = false } = options;
  const canonicalPath = relativePath.replace(/^docs-standard\//, '');
  const candidates = [canonicalPath];

  if (relativePath !== canonicalPath && !IS_MANAGED_WORKSPACE) {
    candidates.push(relativePath);
  }

  let fallbackCandidate = null;
  for (const candidate of candidates) {
    if (!candidate || !isAllowedEditPath(candidate)) {
      continue;
    }
    try {
      const absolutePath = await resolveContainedPath(PROJECT_ROOT, path.join(PROJECT_ROOT, candidate), { allowMissing: allowCreate });
      if (!fallbackCandidate) fallbackCandidate = { relativePath: candidate, absolutePath };
      const stat = await fs.stat(absolutePath);
      if (stat.isFile()) {
        return { relativePath: candidate, absolutePath, exists: true };
      }
    } catch (error) {
      if (!['ENOENT', 'ENOTDIR'].includes(error.code)) throw error;
    }
  }

  if (allowCreate && fallbackCandidate) {
    return { ...fallbackCandidate, exists: false };
  }
  return null;
}

async function readTextFile(filePath) {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

function classifyEntry(relativePath) {
  const inferred = inferCategory(relativePath);
  return {
    ...inferred,
    name: trimName(path.basename(relativePath)),
  };
}

async function mapWithConcurrency(items = [], mapper, limit = 8) {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }

  const result = new Array(items.length);
  let cursor = 0;

  const worker = async () => {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= items.length) {
        return;
      }
      result[index] = await mapper(items[index], index, items.length);
    }
  };

  const workers = Array.from({ length: Math.min(limit, items.length) }, worker);
  await Promise.all(workers);
  return result;
}

async function buildEditableDocIndex() {
  const fileList = await collectFilesRecursive(DOC_ROOT, { relativeBase: '' });
  const registry = await registeredAssetCatalog(PROJECT_ROOT);
  const result = await mapWithConcurrency(fileList, async (filePath) => {
    const rel = toPosix(path.join(DOCUMENTS_PATH, filePath));
    const absolutePath = path.join(PROJECT_ROOT, rel);
    const classification = classifyEntry(rel);
    const baseName = path.basename(absolutePath);
    const registration = registry?.bySource.get(rel);
    const registeredType = projectDefinition(WORKSPACE_MANIFEST).documentTypes.find((type) => type.id === registration?.documentType);
    const registeredImages = (registration?.assetBindings || []).map((link) => registry.byId.get(link.assetId)).filter((asset) => asset?.kind === 'image').map((asset) => `assets/${asset.location.path}`);
    const entry = {
      ...(registration ? { id: registration.id, assetRefs: registration.assetBindings.map((link) => link.assetId) } : {}),
      path: rel,
      title: trimName(baseName),
      category: registration?.documentType || classification.category,
      group: registeredType?.label || classification.group,
      name: trimName(baseName),
      fullPath: rel,
      lastModified: '',
      heroImages: [],
    };

    try {
      const [heroImages, stats] = await Promise.all([
        registry ? Promise.resolve(registeredImages) : classification.category === 'hero'
          ? collectHeroImages(classification.meta.attribute, classification.meta.hero)
          : Promise.resolve([]),
        fs.stat(absolutePath),
      ]);
      if (Array.isArray(heroImages) && heroImages.length > 0) {
        entry.heroImages = heroImages;
      }
      entry.lastModified = stats.mtime.toISOString();
    } catch {
      // keep defaults
    }

    return entry;
  }, INDEX_BUILD_CONCURRENCY);

  const readmeMeta = (await Promise.all(README_PATHS.map(async (readme) => {
    const abs = path.join(PROJECT_ROOT, readme);
    const rel = toPosix(readme);
    try {
      const stats = await fs.stat(abs);
      return {
        path: rel,
        lastModified: stats.mtime.toISOString(),
      };
    } catch {
      return null;
    }
  }))).filter(Boolean);

  const readmeSet = new Set(readmeMeta.map((item) => item.path));
  const existingPaths = new Set(result.map((item) => item.path));
  for (const readme of readmeMeta) {
    if (!existingPaths.has(readme.path)) {
      result.unshift({
        path: readme.path,
        title: '项目说明文档',
        category: 'root',
        group: '根目录',
        name: '项目说明文档',
        lastModified: readme.lastModified,
        heroImages: [],
      });
    }
  }

  if (readmeSet.size) {
    const readmeLatestByPath = new Map(readmeMeta.map((item) => [item.path, item.lastModified]));
    for (const item of result) {
      if (readmeSet.has(item.path)) {
        item.lastModified = readmeLatestByPath.get(item.path) || '';
      }
    }
  }

  result.sort((a, b) => {
    if (a.group !== b.group) {
      return a.group.localeCompare(b.group, 'zh-CN');
    }
    return a.name.localeCompare(b.name, 'zh-CN');
  });

  return {
    generatedAt: new Date().toISOString(),
    workspace: projectDefinition(WORKSPACE_MANIFEST),
    count: result.length,
    docs: result,
    entries: result,
  };
}

function getWebRootIndexPath() {
  return path.join(WEB_ROOT, 'index.html');
}

function getProjectFilePath(relativePath) {
  const sanitizedPath = typeof relativePath === 'string'
    ? relativePath.replace(/^\/+/, '')
    : '';
  if (sanitizedPath === 'web/data/index.json' || sanitizedPath === 'data/index.json') return INDEX_OUTPUT;
  if (sanitizedPath === 'data/assets.json') return path.join(CACHE_ROOT, 'indexes/assets.json');
  if (sanitizedPath === 'data/references.json') return path.join(CACHE_ROOT, 'indexes/references.json');
  if (sanitizedPath.startsWith('assets/') || sanitizedPath.startsWith('asset-files/')) return resolveAssetRequest(PROJECT_ROOT, sanitizedPath);
  if (sanitizedPath.startsWith('web/')) return path.resolve(WEB_ROOT, sanitizedPath.slice(4));
  if (sanitizedPath.startsWith('engine/')) return path.resolve(APPLICATION_ROOT, 'engine', sanitizedPath.slice(7));
  if (sanitizedPath.startsWith('scripts/')) return path.resolve(SCRIPT_ROOT, sanitizedPath.slice(8));
  if (sanitizedPath.startsWith('docs-standard/')) return path.resolve(STANDARD_ROOT, sanitizedPath.slice(14));
  return path.resolve(PROJECT_ROOT_REAL, sanitizedPath);
}

async function resolveProjectFilePath(requestPath) {
  const applicationResource = /^\/(?:web|scripts|engine)\//.test(requestPath)
    && requestPath !== '/web/data/index.json';
  let root = applicationResource ? APPLICATION_ROOT : PROJECT_ROOT;
  if (/^\/(?:assets|asset-files)\//.test(requestPath)) {
    const assets = resolveAssetRoot(PROJECT_ROOT);
    // Only an explicit external asset binding selects a separate trust root.
    if (assets !== path.join(PROJECT_ROOT, 'assets')) root = assets;
  }
  return resolveContainedPath(root, getProjectFilePath(requestPath));
}

// Compatibility exports for the existing site and CLI callers. HTTP
// adapters import these helpers directly without opening a workspace.
export { readRequestJsonBody } from './http-json.mjs';
export { sendApiResponse, sendApiError } from './http-response.mjs';
export { getMime, sendFile } from './http-files.mjs';

export {
  EDIT_ROOT_PREFIXES,
  resolvePort,
  safePathFromQuery,
  normalizeLockVersion,
  normalizeStandardizeSourceFilter,
  isAllowedEditPath,
  resolveEditableFilePath,
  readTextFile,
  classifyEntry,
  buildEditableDocIndex,
  getWebRootIndexPath,
  getProjectFilePath,
  resolveProjectFilePath,
};
