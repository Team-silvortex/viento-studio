// The source index and a single UTF-8 buffer have separate budgets.
export const SOURCE_LIMITS = Object.freeze({
  files: 16384, entries: 32768, depth: 32, pathBytes: 1024,
  bytes: 512 * 1024 * 1024, fileBytes: 128 * 1024 * 1024, sourceBytes: 1024 * 1024,
});

export function sourceError(code, statusCode = 422) {
  return Object.assign(new Error(code), { errorCode: code, statusCode });
}
