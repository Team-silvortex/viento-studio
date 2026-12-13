import {
  FILM_DELIVERY_PATH, FILM_DELIVERY_MAX_BYTES, FILM_EPISODE_PATH, FILM_RENDER_PATH, FILM_RENDER_LIMITS,
} from '../../engine/film-contract.mjs';
import { t } from '../i18n/index.js';
import { withAuthHeaders } from './app-api-auth.js';
import { fetchJsonApiRequest, fetchWithTimeout, makeRequestError, safeParseJsonResponse } from './app-services.js';

export async function readFilmDirectory(episodeObjectId = null, { signal, verifyAssetIds = [] } = {}) {
  return (await fetchJsonApiRequest(FILM_EPISODE_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ episodeObjectId, ...(verifyAssetIds.length ? { verifyAssetIds } : {}) }), signal,
  }), 45000, t('单集制作卡'))).payload;
}

export async function requestFilmRender(payload) {
  return (await fetchJsonApiRequest(FILM_RENDER_PATH, withAuthHeaders({
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), redirect: 'error',
  }), 45000, t('渲染 MP4'))).payload;
}

// Use the same authenticated transport as the start command. Only a verified
// video becomes a download, never a redirect, error page or partial response.
export async function readFilmRender({ jobId, bytes, sha256 }, signal) {
  const url = FILM_RENDER_PATH + '?id=' + encodeURIComponent(jobId);
  const options = withAuthHeaders({ signal, cache: 'no-store', redirect: 'error' });
  const label = t('下载 MP4');
  return fetchWithTimeout(url, options, 120000, label, async response => {
    if (!response.ok) throw makeRequestError(response, await safeParseJsonResponse(response), label);
    if (response.status !== 200 || response.headers.get('content-type') !== 'video/mp4'
      || !Number.isSafeInteger(bytes) || bytes < 1 || bytes > FILM_RENDER_LIMITS.outputBytes
      || Number(response.headers.get('content-length')) !== bytes) throw Error('Invalid film download.');
    return verifiedFilmBlob(response, bytes, sha256, 'video/mp4');
  });
}

export async function readFilmDelivery(payload, signal) {
  const options = withAuthHeaders({
    method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(payload),
    signal, cache:'no-store', redirect:'error',
  });
  const label = t('下载交付包');
  return fetchWithTimeout(FILM_DELIVERY_PATH, options, 120000, label, async response => {
    if (!response.ok) throw makeRequestError(response, await safeParseJsonResponse(response), label);
    const bytes = Number(response.headers.get('content-length'));
    const sha256 = response.headers.get('x-viento-sha256');
    if (response.status !== 200 || response.headers.get('content-type') !== 'application/zip'
      || !Number.isSafeInteger(bytes) || bytes < 1 || bytes > FILM_DELIVERY_MAX_BYTES
      || !/^[a-f0-9]{64}$/.test(sha256)) throw Error('Invalid delivery.');
    return verifiedFilmBlob(response, bytes, sha256, 'application/zip');
  });
}

async function verifiedFilmBlob(response, bytes, sha256, type) {
  const data = await response.arrayBuffer();
  if (data.byteLength !== bytes) throw Error('Incomplete film download.');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  if (Array.from(digest, v => v.toString(16).padStart(2, '0')).join('') !== sha256) throw Error('Film checksum mismatch.');
  return new Blob([data], { type });
}
