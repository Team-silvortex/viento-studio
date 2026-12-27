// The library can display storage errors before loading the editor.
export function nativeFailure(value) {
  if (value instanceof Error) return value;
  let payload = value?.payload || {};
  if (Number.isFinite(payload.modifiedAt)) {
    const lastModified = new Date(payload.modifiedAt).toJSON();
    if (lastModified !== null) payload = { ...payload, lastModified };
  }
  return Object.assign(new Error(value?.message || String(value)), {
    statusCode: value?.statusCode || 500, errorCode: value?.errorCode || '', payload,
  });
}
