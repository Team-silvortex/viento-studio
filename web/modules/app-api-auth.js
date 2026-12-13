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

export function withAuthHeaders(options = {}) {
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
