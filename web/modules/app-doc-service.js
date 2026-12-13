import { SCENE_PHYSICS2D_SPACE_API_PATH } from '../../engine/scene-physics2d-space.mjs';
import { SCENE_PHYSICS2D_CREATION_API_PATH } from '../../engine/scene-physics2d-creation-contract.mjs';
import { SCENE_PHYSICS2D_TARGETS_API_PATH } from '../../engine/scene-physics2d-targets.mjs';
import { SCRIPT_USAGE_API_PATH } from '../../engine/script-usage.mjs';
import { SCENE_ANIMATION_USAGE_API_PATH } from '../../engine/scene-animation-usage.mjs';
import { SCENE_ANIMATION_DIRECTORY_API_PATH } from '../../engine/scene-animation-directory.mjs';
import { SCENE_ANIMATION_CREATION_API_PATH } from '../../engine/scene-animation-creation-contract.mjs';
import { SCENE_ANIMATION_TARGETS_API_PATH } from '../../engine/scene-animation-targets.mjs';
import { SCENE_AUDIO_USAGE_API_PATH } from '../../engine/scene-audio-usage.mjs';
import { SCENE_AUDIO_DIRECTORY_API_PATH } from '../../engine/scene-audio-directory.mjs';
import { SCENE_AUDIO_CREATION_API_PATH } from '../../engine/scene-audio-creation-contract.mjs';
import { FILM_EPISODE_PATH } from '../../engine/film-episode.mjs';
import { SCENE_BEHAVIOR_REFERENCE_DIRECTORY_API_PATH } from '../../engine/scene-behavior-reference-directory.mjs';
import { SCENE_BEHAVIOR_DIRECTORY_API_PATH } from '../../engine/scene-behavior-directory.mjs';
import { SCENE_BEHAVIOR_CREATION_API_PATH } from '../../engine/scene-behavior-creation-contract.mjs';
import { SCENE_BEHAVIOR_AUTHORING_API_PATH } from '../../engine/scene-behavior-authoring-contract.mjs';
import { t } from '../i18n/index.js';
import { translateDiagnostic } from '../i18n/diagnostics.js';
import { API_PATHS, API_REQUEST_KEYS, DOC_CAPABILITIES_FIELDS } from '../../scripts/lib/doc-api-contract.mjs';
import { fetchJsonApiRequest, fetchTextApiRequest, fetchWithTimeout, makeRequestError, safeParseJsonResponse, withCacheBust } from './app-services.js';
import { RESOURCE_PACKAGE_API } from '../../engine/resource-package.mjs';
import { APP_ERROR_MESSAGES, APP_REQUEST_LABELS } from './app-state.js';
import { LESELANG_API_PATHS, LESELANG_MENU_SCOPE, LESELANG_FILM_SCOPE } from '../../engine/leselang-control.mjs';
import { WORLD_COMMAND_API_PATH } from '../../engine/world-command-contract.mjs';
import { SCENE_AUTHOR_DOCUMENT_API_PATH } from '../../engine/scene-author-document-contract.mjs';
import { PROJECT_BUILD_API_PATH } from '../../engine/project-build-contract.mjs';

export async function inspectScenePhysics2DSpace(payload) {
  return (await fetchJsonApiRequest(SCENE_PHYSICS2D_SPACE_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('读取场景空间'))).payload;
}

export async function inspectScenePhysics2DTargets(payload) {
  return (await fetchJsonApiRequest(SCENE_PHYSICS2D_TARGETS_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('读取物理目标'))).payload;
}

export async function inspectSceneAnimationTargets(payload) {
  return (await fetchJsonApiRequest(SCENE_ANIMATION_TARGETS_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('读取动画目标'))).payload;
}

export async function inspectSceneAudioUsage(payload) {
  return (await fetchJsonApiRequest(SCENE_AUDIO_USAGE_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('读取音轨使用位置'))).payload;
}

export async function inspectSceneAnimationUsage(payload) {
  return (await fetchJsonApiRequest(SCENE_ANIMATION_USAGE_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('读取动画片段使用位置'))).payload;
}

export async function inspectSceneAnimationDirectory(payload) {
  return (await fetchJsonApiRequest(SCENE_ANIMATION_DIRECTORY_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('读取场景动画片段'))).payload;
}

export async function inspectSceneAudioDirectory(payload) {
  return (await fetchJsonApiRequest(SCENE_AUDIO_DIRECTORY_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('读取场景音轨'))).payload;
}

export async function readFilmDirectory(episodeObjectId = null, { signal, verifyAssetIds = [] } = {}) {
  return (await fetchJsonApiRequest(FILM_EPISODE_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ episodeObjectId, ...(verifyAssetIds.length ? { verifyAssetIds } : {}) }), signal,
  }), 45000, t('单集制作卡'))).payload;
}

export async function inspectSceneBehaviorReferenceDirectory(payload) {
  return (await fetchJsonApiRequest(SCENE_BEHAVIOR_REFERENCE_DIRECTORY_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('读取行为参数参考'))).payload;
}

export async function inspectSceneBehaviorDirectory(payload) {
  return (await fetchJsonApiRequest(SCENE_BEHAVIOR_DIRECTORY_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('核对行为依赖'))).payload;
}

export async function inspectSceneBehaviorAuthoring(payload) {
  return (await fetchJsonApiRequest(SCENE_BEHAVIOR_AUTHORING_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('核对行为依赖'))).payload;
}

export async function requestSceneAuthorDocument(payload) {
  return (await fetchJsonApiRequest(SCENE_AUTHOR_DOCUMENT_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('编辑场景'))).payload;
}

export async function requestProjectBuildDocument(payload) {
  return (await fetchJsonApiRequest(PROJECT_BUILD_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('管理运行验收文档'))).payload;
}

export async function requestLeselangControl({ action, ...payload }, { signal } = {}) {
  if (!Object.hasOwn(LESELANG_API_PATHS, action)) throw new TypeError('Unknown Leselang action.');
  let route = LESELANG_API_PATHS[action];
  if (action === 'catalog' && Object.keys(payload).length) {
    if (![LESELANG_MENU_SCOPE, LESELANG_FILM_SCOPE].includes(payload.scope) || Object.keys(payload).length !== 1) throw new TypeError('Unknown Leselang catalog scope.');
    route += '?scope=' + payload.scope;
  }
  const options = action === 'catalog' ? { signal } : { method: 'POST', signal,
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) };
  return (await fetchJsonApiRequest(route, withAuthHeaders(options), 45000, 'Lese')).payload;
}

export async function requestWorldCommand(payload) {
  return (await fetchJsonApiRequest(WORLD_COMMAND_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('修改对象属性'))).payload;
}

const DOC_API_TOKEN_STORAGE_KEY = 'doc-api-token';
const DOC_API_TOKEN_MAX_LENGTH = 512;

function normalizeApiToken(value = '') {
  if (typeof value !== 'string') {
    return '';
  }

  const token = value
    .trim()
    .replace(/[\u0000-\u001F\u007F]/g, '');
  return token.slice(0, DOC_API_TOKEN_MAX_LENGTH);
}

function getStoredApiToken() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return '';
  }

  return normalizeApiToken(localStorage.getItem(DOC_API_TOKEN_STORAGE_KEY));
}

function withAuthHeaders(options = {}) {
  const token = getStoredApiToken();
  if (!token) {
    return options;
  }

  const headers = options.headers && typeof options.headers === 'object'
    ? { ...options.headers }
    : {};
  if (!headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  return {
    ...options,
    headers,
  };
}

const DETECT_SOURCE_CAPABILITIES = 'capabilities';
const DETECT_SOURCE_HEALTH = 'health';
const DETECT_SOURCE_UNAVAILABLE = 'unavailable';

function toNormalizedString(value = '') {
  return (value || '').toString().trim();
}

function normalizeStatusCode(status = null) {
  if (typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 999) {
    return status;
  }

  const normalizedStatus = toNormalizedString(status);
  if (!normalizedStatus) {
    return 0;
  }

  if (/^\d{3}$/.test(normalizedStatus)) {
    const numericStatus = Number(normalizedStatus);
    return numericStatus >= 100 && numericStatus <= 999 ? numericStatus : 0;
  }

  const matched = normalizedStatus.match(/\b(\d{3})\b/);
  const matchedStatus = matched?.[1] ? Number(matched[1]) : 0;
  return matchedStatus >= 100 && matchedStatus <= 999 ? matchedStatus : 0;
}

function createEditBackendDetectionResult({
  available = false,
  source = DETECT_SOURCE_UNAVAILABLE,
  reason = '',
  reasonText = '',
  status = 0,
  payload = null,
  attempts = [],
}) {
  return {
    available: Boolean(available),
    source,
    reason,
    reasonText,
    status,
    payload,
    attempts,
  };
}

function isUrlUsable(value = '') {
  return typeof value === 'string' && value.trim().length > 0;
}

function toAttemptRecord(url, errorOrResponse, succeeded = false) {
  if (succeeded) {
    return {
      url,
      ok: true,
      status: errorOrResponse?.status || 200,
      statusText: errorOrResponse?.statusText || '',
      timestamp: new Date().toISOString(),
    };
  }

  const status = normalizeStatusCode(errorOrResponse?.status);
  return {
    url,
    ok: false,
    status,
    statusText: errorOrResponse?.statusText || '',
    message: errorOrResponse?.message ? String(errorOrResponse.message) : '',
    name: errorOrResponse?.name || '',
    timestamp: new Date().toISOString(),
  };
}

function normalizeEditBackendResultFromCapabilities(payload) {
  if (!payload || typeof payload !== 'object') {
    return createEditBackendDetectionResult({
      reason: 'capabilities_invalid',
      reasonText: t('编辑能力接口返回结构异常'),
      source: DETECT_SOURCE_CAPABILITIES,
      payload,
    });
  }

  const capabilities = payload?.[DOC_CAPABILITIES_FIELDS.capabilities];
  if (capabilities && typeof capabilities === 'object' && Object.prototype.hasOwnProperty.call(capabilities, DOC_CAPABILITIES_FIELDS.edit)) {
    const editEnabled = capabilities?.[DOC_CAPABILITIES_FIELDS.edit];
    if (editEnabled === true) {
      return createEditBackendDetectionResult({
        available: true,
        reason: 'available',
        source: DETECT_SOURCE_CAPABILITIES,
        payload,
      });
    }
    return createEditBackendDetectionResult({
      reason: 'capabilities_disabled',
      reasonText: t('服务已关闭编辑能力'),
      source: DETECT_SOURCE_CAPABILITIES,
      payload,
    });
  }

  const editMode = toNormalizedString(payload?.[DOC_CAPABILITIES_FIELDS.mode]);
  const legacyEditMode = toNormalizedString(payload?.editMode || payload?.EditMode || payload?.MODE);
  const endpoints = Array.isArray(payload?.[DOC_CAPABILITIES_FIELDS.endpoints]) ? payload[DOC_CAPABILITIES_FIELDS.endpoints] : [];
  const hasDocEndpoint = endpoints.includes(API_PATHS.DOC);
  const isOk = payload?.[DOC_CAPABILITIES_FIELDS.ok] === true;
  const resolvedMode = editMode || legacyEditMode;

  if ((resolvedMode === DOC_CAPABILITIES_FIELDS.modeValue && (isOk || hasDocEndpoint)) || (hasDocEndpoint && isOk)) {
    return createEditBackendDetectionResult({
      available: true,
      reason: 'available',
      source: DETECT_SOURCE_CAPABILITIES,
      payload,
    });
  }

  return createEditBackendDetectionResult({
    reason: 'capabilities_missing_edit_flag',
    reasonText: t('能力字段缺失，无法确认是否支持编辑'),
    source: DETECT_SOURCE_CAPABILITIES,
    payload,
  });
}

function normalizeEditBackendResultFromHealth(payload) {
  if (!payload || typeof payload !== 'object') {
    return createEditBackendDetectionResult({
      reason: 'health_invalid',
      reasonText: t('健康检查返回格式异常'),
      source: DETECT_SOURCE_HEALTH,
      payload,
    });
  }

  const isHealthy = payload?.ok === true;
  if (!isHealthy) {
    return createEditBackendDetectionResult({
      reason: 'health_unavailable',
      reasonText: t('后端健康检查不可用'),
      source: DETECT_SOURCE_HEALTH,
      payload,
      status: 200,
    });
  }

  return createEditBackendDetectionResult({
    reason: 'health_no_edit_info',
    reasonText: t('检测到健康服务，但未检测到编辑能力字段'),
    source: DETECT_SOURCE_HEALTH,
    payload,
    status: 200,
  });
}

export async function detectEditBackendAvailability({
  capabilitiesUrl = '',
  healthUrl = '',
  requestTimeoutMs = 5000,
  requestLabel = APP_REQUEST_LABELS.detectEditCapability,
}) {
  let firstError = null;
  const attempts = [];

  const checkApi = async (url) => {
    const { response, payload } = await fetchJsonApiRequest(
      url,
      { cache: 'no-store' },
      requestTimeoutMs,
      requestLabel,
    );
    attempts.push(toAttemptRecord(url, response, true));
    return payload;
  };

  try {
    const payload = await checkApi(capabilitiesUrl);
    return {
      ...normalizeEditBackendResultFromCapabilities(payload),
      attempts,
    };
  } catch (error) {
    firstError = error || null;
    attempts.push(toAttemptRecord(capabilitiesUrl, firstError, false));
    // fall back to health
  }

  try {
    const payload = await checkApi(healthUrl);
    return {
      ...normalizeEditBackendResultFromHealth(payload),
      attempts,
    };
  } catch (error) {
    attempts.push(toAttemptRecord(healthUrl, error, false));
    const firstErrorStatus = normalizeStatusCode(firstError?.status);
    const currentStatus = normalizeStatusCode(error?.status);

    if (firstErrorStatus === 404 && currentStatus !== 404) {
      return createEditBackendDetectionResult({
        reason: 'capabilities_http_404',
        reasonText: t('编辑能力接口不可达，可能未启动可写服务'),
        source: DETECT_SOURCE_UNAVAILABLE,
        status: firstErrorStatus || 404,
        attempts,
      });
    }
    const status = normalizeStatusCode(error?.status);
    if (status === 404) {
      return createEditBackendDetectionResult({
        reason: 'capabilities_http_404',
        reasonText: t('编辑能力接口不可达，可能未启动可写服务'),
        source: DETECT_SOURCE_UNAVAILABLE,
        status,
        attempts,
      });
    }
    return createEditBackendDetectionResult({
      reason: 'service_unreachable',
      reasonText: t('文档服务不可达'),
      source: DETECT_SOURCE_UNAVAILABLE,
      status,
      attempts,
    });
  }
}

export async function loadDocIndexPayload({
  indexUrlCandidates = [],
  forceCacheBust = false,
  requestTimeoutMs = 10000,
  requestLabel = APP_REQUEST_LABELS.loadDocIndex,
}) {
  let payload = null;
  let lastError = null;
  const attempts = [];

  const validCandidates = indexUrlCandidates.filter(isUrlUsable);
  for (const candidateUrl of validCandidates) {
    const requestUrl = withCacheBust(candidateUrl, forceCacheBust);
    try {
      const response = await fetchJsonApiRequest(
        requestUrl,
        { cache: 'no-store' },
        requestTimeoutMs,
        requestLabel,
      );
      payload = response.payload;
      attempts.push(toAttemptRecord(requestUrl, response, true));
      return {
        payload,
        lastError,
        attempts,
      };
    } catch (error) {
      lastError = error;
      attempts.push(toAttemptRecord(requestUrl, error, false));
    }
  }

  return {
    payload,
    lastError,
    attempts,
  };
}

export async function readDocSource({
  docApiUrl = '',
  pathValue = '',
  requestTimeoutMs = 10000,
  requestLabel = APP_REQUEST_LABELS.readSource,
}) {
  if (!docApiUrl || !pathValue) {
    throw new Error(APP_ERROR_MESSAGES.readDocSourceParamsInvalid);
  }
  const { payload } = await fetchJsonApiRequest(
    `${docApiUrl}?path=${encodeURIComponent(pathValue)}`,
    withAuthHeaders({
      method: 'GET',
    }),
    requestTimeoutMs,
    requestLabel,
  );
  return payload;
}

export async function loadTemplateContent({
  templatePath = '',
  requestTimeoutMs = 10000,
  requestLabel = APP_REQUEST_LABELS.loadTemplate,
}) {
  if (!templatePath) {
    throw new Error(APP_ERROR_MESSAGES.templatePathRequired);
  }

  const normalizedTemplatePath = templatePath.startsWith('/') ? templatePath : `/${templatePath}`;
  const { response, text } = await fetchTextApiRequest(
    normalizedTemplatePath.split('/').map(encodeURIComponent).join('/'),
    { cache: 'no-store' },
    requestTimeoutMs,
    requestLabel,
  );
  const contentType = response.headers.get('content-type') || '';
  if (/text\/html/i.test(contentType)) {
    throw new Error(APP_ERROR_MESSAGES.templateInvalidContentType);
  }
  return text;
}

export async function writeDoc({
  docApiUrl = '',
  pathValue = '',
  content = '',
  isCreate = false,
  documentType,
  expectedVersion = '',
  force = false,
  requestTimeoutMs = 10000,
  requestLabel = APP_REQUEST_LABELS.saveDoc,
}) {
  if (!docApiUrl || !pathValue) {
    throw new Error(APP_ERROR_MESSAGES.saveDocParamsInvalid);
  }

  const body = {
    [API_REQUEST_KEYS.path]: pathValue,
    [API_REQUEST_KEYS.content]: content,
  };
  if (isCreate) {
    body[API_REQUEST_KEYS.create] = true;
    if (documentType !== undefined) body[API_REQUEST_KEYS.documentType] = documentType;
  }
  if (!isCreate && expectedVersion) {
    body[API_REQUEST_KEYS.expectedVersion] = expectedVersion;
  }
  if (force) {
    body[API_REQUEST_KEYS.force] = true;
  }

  const { payload } = await fetchJsonApiRequest(
    docApiUrl,
    withAuthHeaders({
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }),
    requestTimeoutMs,
    requestLabel,
  );
  return payload;
}

export async function rebuildDocIndex({
  rebuildUrl = '',
  sourceFilter = '',
  requestTimeoutMs = 10000,
  requestLabel = APP_REQUEST_LABELS.rebuildIndex,
}) {
  if (!rebuildUrl) {
    throw new Error(APP_ERROR_MESSAGES.rebuildIndexParamsInvalid);
  }

  const body = {
    [API_REQUEST_KEYS.source]: sourceFilter,
  };

  await fetchJsonApiRequest(
    rebuildUrl,
    withAuthHeaders({
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }),
    requestTimeoutMs,
    requestLabel,
  );
}

export async function loadMediaAssets() {
  return (await fetchJsonApiRequest(API_PATHS.ASSETS, {}, 15000, t('读取作品素材'))).payload;
}

export async function requestExport(payload, signal) {
  return (await fetchJsonApiRequest(API_PATHS.EXPORT, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal,
  }), 60 * 60 * 1000, t('准备导出'))).payload;
}

export async function loadResourcePackageCatalog(signal) {
  return (await fetchJsonApiRequest(RESOURCE_PACKAGE_API, { signal, cache: 'no-store' }, 120000, t('读取资源清单'))).payload;
}

export async function inspectResourcePackage(file, signal) {
  return (await fetchJsonApiRequest(RESOURCE_PACKAGE_API, withAuthHeaders({ method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' }, body: file, signal,
  }), 60 * 60 * 1000, t('预览资源包导入'))).payload;
}

export async function resourcePackageCommand(payload, signal) {
  return (await fetchJsonApiRequest(RESOURCE_PACKAGE_API, withAuthHeaders({ method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal,
  }), payload.action === 'release' ? 10000 : 60 * 60 * 1000, t('处理资源包'))).payload;
}

export async function checkExport(id, signal) {
  // Probe one byte through the download route, renewing its idle lifetime
  // without buffering the file or claiming that it was fully downloaded.
  const label = t('检查导出文件');
  return fetchWithTimeout(`${API_PATHS.EXPORT}?id=${encodeURIComponent(id)}`, {
    headers: { Range: 'bytes=0-0' }, cache: 'no-store', signal,
  }, 10000, label, async response => {
    // Registered raw resources may be empty. Their range probe is necessarily
    // unsatisfiable, while an ordinary GET still downloads a valid empty file.
    if (response.status === 416 && response.headers.get('content-range') === 'bytes */0'
      && response.headers.get('content-length') === '0') {
      if ((await response.arrayBuffer()).byteLength !== 0) throw new Error(t('后端返回了非预期响应格式'));
      return;
    }
    if (!response.ok) throw makeRequestError(response, await safeParseJsonResponse(response), label);
    if (response.status !== 206 || !/^bytes 0-0\/[1-9]\d*$/.test(response.headers.get('content-range') || '')
      || Number(response.headers.get('content-length')) !== 1) {
      await response.body?.cancel();
      throw new Error(t('后端返回了非预期响应格式'));
    }
    if ((await response.arrayBuffer()).byteLength !== 1) throw new Error(t('后端返回了非预期响应格式'));
  });
}

export async function releaseExport(id) {
  if (id) await fetchJsonApiRequest(API_PATHS.EXPORT, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'release', id }), keepalive: true,
  }), 10000, t('清理导出临时文件'));
}

export async function requestProject(action = 'read', payload) {
  const url = action === 'preview' ? API_PATHS.PROJECT_PREVIEW : API_PATHS.PROJECT;
  const options = action === 'read' ? { cache: 'no-store' } : withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  const label = t(action === 'read' ? '读取项目配置' : action === 'preview' ? '预览模板' : '保存项目配置');
  return (await fetchJsonApiRequest(url, options, 120000, label)).payload;
}

export async function prepareDraftMedia(content, sourcePath, assetIds = [], documentType, signal) {
  return (await fetchJsonApiRequest(API_PATHS.MEDIA_INSERT, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content, sourcePath, assetIds, documentType }), signal,
  }), 15000, t('更新素材预览'))).payload;
}

export async function loadDocumentFields(content, sourcePath, documentType, signal) {
  return (await fetchJsonApiRequest(API_PATHS.FIELDS, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content, sourcePath, documentType }), signal,
  }), 15000, t('读取字段'))).payload;
}

export function uploadMediaFile(file, { signal, onProgress = () => {} } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    if (signal?.aborted) { reject(new DOMException(t('已取消导入'), 'AbortError')); return; }
    xhr.open('POST', `${API_PATHS.ASSETS}?name=${encodeURIComponent(file.name)}`);
    xhr.timeout = 300000;
    for (const [key, value] of Object.entries(withAuthHeaders({ headers: { 'Content-Type': 'application/octet-stream' } }).headers)) xhr.setRequestHeader(key, value);
    xhr.upload.onprogress = (event) => onProgress(event.loaded, event.lengthComputable ? event.total : file.size);
    xhr.onload = () => {
      let payload;
      try { payload = JSON.parse(xhr.responseText); } catch { reject(new Error(t('素材服务返回了无效响应。'))); return; }
      if (xhr.status >= 200 && xhr.status < 300 && payload.ok === true) resolve(payload.data);
      else reject(new Error(translateDiagnostic(payload.userMessage, payload.error || '素材导入失败。')));
    };
    xhr.onerror = () => reject(new Error(t('素材连接中断，请重试。')));
    xhr.ontimeout = () => reject(new Error(t('素材导入超时，请重试。')));
    xhr.onabort = () => reject(new DOMException(t('已取消导入'), 'AbortError'));
    xhr.onloadend = () => signal?.removeEventListener('abort', abort);
    signal?.addEventListener('abort', abort, { once: true });
    xhr.send(file);
  });
}

export async function inspectSceneBehaviorCreation(payload) {
  return (await fetchJsonApiRequest(SCENE_BEHAVIOR_CREATION_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('核对行为依赖'))).payload;
}

export async function inspectSceneAudioCreation(payload) {
  return (await fetchJsonApiRequest(SCENE_AUDIO_CREATION_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('核对场景声音'))).payload;
}

export async function inspectSceneAnimationCreation(payload) {
  return (await fetchJsonApiRequest(SCENE_ANIMATION_CREATION_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('核对场景动画'))).payload;
}

export async function inspectScenePhysics2DCreation(payload) {
  return (await fetchJsonApiRequest(SCENE_PHYSICS2D_CREATION_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('核对场景物理'))).payload;
}

export async function inspectScriptUsage(payload) {
  return (await fetchJsonApiRequest(SCRIPT_USAGE_API_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }), 45000, t('读取脚本使用位置'))).payload;
}
