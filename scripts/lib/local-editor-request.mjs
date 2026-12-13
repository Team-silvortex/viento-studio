// Validate the editor socket directly for local-only operations.
export function isLocalEditorRequest(request) {
  const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
  if (!loopback.has(request.socket?.remoteAddress)) return false;
  const host = request.headers?.host, port = request.socket?.localPort;
  if (![`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`].includes(host)) return false;
  if (request.headers.origin && request.headers.origin !== `http://${host}`) return false;
  return !['cross-site'].includes(request.headers['sec-fetch-site']);
}
