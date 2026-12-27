// Stream one host-selected file. File discovery, workspace paths and
// package lifecycle are owned by the caller.
import fs from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { setSecurityHeaders } from './http-response.mjs';

const STATIC_CACHE_CONTROL_HTML_EXTENSIONS = new Set([
  '.html',
]);

const MIME_TYPES = new Map([
  ['.wasm', 'application/wasm'],
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'application/javascript; charset=utf-8'],
  ['.mjs', 'application/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.md', 'text/plain; charset=utf-8'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.gif', 'image/gif'],
  ['.svg', 'image/svg+xml'],
  ['.ico', 'image/vnd.microsoft.icon'],
  ['.mp4', 'video/mp4'],
  ['.webm', 'video/webm'],
  ['.mov', 'video/quicktime'],
  ['.mp3', 'audio/mpeg'],
  ['.m4a', 'audio/mp4'],
  ['.aac', 'audio/aac'],
  ['.wav', 'audio/wav'],
  ['.ogg', 'audio/ogg'],
  ['.oga', 'audio/ogg'],
  ['.opus', 'audio/ogg'],
  ['.flac', 'audio/flac'],
  ['.ttf', 'font/ttf'],
  ['.otf', 'font/otf'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
]);

export function getMime(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES.get(ext) || 'application/octet-stream';
}

function generateEtag(stats) {
  return `W/"${stats.size}-${Math.floor(stats.mtimeMs)}"`;
}

function resolveStaticCacheControl(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (STATIC_CACHE_CONTROL_HTML_EXTENSIONS.has(ext)) {
    return 'no-cache, no-store, must-revalidate, max-age=0';
  }
  // Source, indexes, assets and stable asset IDs can all change in place.
  return 'no-cache, must-revalidate';
}

function normalizeWeakEtag(rawEtag = '') {
  return rawEtag.toString().trim().replace(/^W\//, '').replace(/^"(.+)"$/, '$1');
}

function isNotModifiedByCacheHeaders(request, stats, etag) {
  const headers = request?.headers || {};
  if (!headers || typeof headers !== 'object') {
    return false;
  }

  const ifNoneMatch = headers['if-none-match'];
  if (typeof ifNoneMatch === 'string' && ifNoneMatch.trim()) {
    const candidates = ifNoneMatch.split(',').map((value) => normalizeWeakEtag(value));
    const normalizedEtag = normalizeWeakEtag(etag);
    // RFC 9110 §13.1.3: this validator takes precedence over the date, even
    // when it does not match. Otherwise a changed file can receive a stale 304.
    return candidates.includes('*') || candidates.includes(normalizedEtag);
  }

  const ifModifiedSince = headers['if-modified-since'];
  if (typeof ifModifiedSince === 'string' && ifModifiedSince.trim()) {
    const parsed = Date.parse(ifModifiedSince.trim());
    if (Number.isFinite(parsed) && parsed >= Math.floor(stats.mtimeMs / 1000) * 1000) {
      return true;
    }
  }

  return false;
}

function requestedByteRange(request, stats) {
  if (request?.method?.toUpperCase() !== 'GET') return null;
  const range = request.headers?.range;
  if (typeof range !== 'string') return null;
  const ifRange = request.headers?.['if-range'];
  if (ifRange) {
    // Our ETags are weak and cannot satisfy If-Range's strong comparison.
    // A sufficiently old Last-Modified value can serve as a date validator.
    const date = Date.parse(ifRange);
    const modified = Math.floor(stats.mtimeMs / 1000) * 1000;
    if (!Number.isFinite(date) || date !== modified || Date.now() - modified < 60000) return null;
  }
  // Ignore unsupported units, malformed syntax and multipart ranges. Supporting
  // one range is sufficient for media seeking and keeps memory usage bounded.
  const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!match || (!match[1] && !match[2])) return null;
  const size = BigInt(stats.size);
  let start, end;
  if (!match[1]) {
    const length = BigInt(match[2]);
    if (length === 0n || size === 0n) return false;
    start = size > length ? size - length : 0n;
    end = size - 1n;
  } else {
    start = BigInt(match[1]);
    end = match[2] ? BigInt(match[2]) : size - 1n;
    if (match[2] && end < start) return null;
    if (start >= size) return false;
    if (end >= size) end = size - 1n;
  }
  return { start: Number(start), end: Number(end) };
}

export async function sendFile(filePath, response, request = null, { beforeSend = async () => {}, contentType = getMime(filePath) } = {}) {
  // Open before sending headers, so missing/unreadable files follow the normal
  // request error path. An unhandled stream error used to kill the whole editor.
  const handle = await fs.open(filePath, 'r');
  try {
    const stats = await handle.stat();
    if (!stats.isFile()) throw new Error('not a regular file');
    await beforeSend();
    setSecurityHeaders(response);
    if (contentType === 'image/svg+xml') {
      response.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
    }
    const etag = generateEtag(stats);
    const isHead = request?.method?.toUpperCase() === 'HEAD';
    response.setHeader('Content-Type', contentType);
    response.setHeader('Content-Length', String(stats.size));
    response.setHeader('ETag', etag);
    response.setHeader('Last-Modified', stats.mtime.toUTCString());
    if (!response.getHeader('Cache-Control')) response.setHeader('Cache-Control', resolveStaticCacheControl(filePath));
    response.setHeader('Accept-Ranges', 'bytes');
    if (isNotModifiedByCacheHeaders(request, stats, etag)) {
      response.statusCode = 304;
      response.end();
      return;
    }
    const range = requestedByteRange(request, stats);
    if (range === false) {
      response.statusCode = 416;
      response.setHeader('Content-Range', `bytes */${stats.size}`);
      response.setHeader('Content-Length', '0');
      response.end();
      return;
    }
    response.statusCode = range ? 206 : 200;
    if (range) {
      response.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${stats.size}`);
      response.setHeader('Content-Length', String(range.end - range.start + 1));
    }
    if (isHead || stats.size === 0) { response.end(); return; }
    try {
      // The client can finish after Content-Length bytes without waiting for
      // another disk read to discover EOF. Bound full responses as well as
      // ranges so that close cannot leave a complete export marked unfinished.
      await pipeline(handle.createReadStream({ autoClose: false, start: range?.start ?? 0,
        end: range?.end ?? stats.size - 1 }), response);
    } catch (error) {
      // A disconnect or a read failure after streaming began cannot be replaced
      // with a JSON body. End this response while keeping the service alive.
      response.destroy(error);
    }
  } finally { await handle.close(); }
}
