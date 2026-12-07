const TOKEN_STORAGE_KEY = 'meatflow_auth_tokens_v1';
const DEFAULT_PROD_API =
  typeof window !== 'undefined' && window.location.hostname.endsWith('.pages.dev')
    ? 'https://meatflow-api.narayaaana11.workers.dev'
    : '';
export const API_BASE = (import.meta.env.VITE_API_BASE_URL || DEFAULT_PROD_API).replace(/\/$/, '');

let refreshPromise = null;
let onAuthFailureCallback = null;

export function setAuthFailureHandler(fn) {
  onAuthFailureCallback = fn;
}

export function getStoredTokens() {
  try {
    const raw = window.localStorage.getItem(TOKEN_STORAGE_KEY) || window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredTokens(tokens, remember = true) {
  try {
    if (!tokens) {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    } else if (remember) {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      window.localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
    }
  } catch {
    // ignore storage errors
  }
}

async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;
  const tokens = getStoredTokens();
  if (!tokens?.refreshToken) return null;

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Platform': 'web',
        },
        body: JSON.stringify({ refreshToken: tokens.refreshToken }),
      });
      if (!res.ok) {
        setStoredTokens(null);
        if (onAuthFailureCallback) onAuthFailureCallback();
        return null;
      }
      const data = await res.json();
      setStoredTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, idempotent = false, skipAuth = false, timeoutMs = 20000 } = options;
  const headers = {
    'X-Client-Platform': 'web',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (idempotent) {
    headers['Idempotency-Key'] =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
  if (!skipAuth) {
    const tokens = getStoredTokens();
    if (tokens?.accessToken) {
      headers.Authorization = `Bearer ${tokens.accessToken}`;
    }
  }

  const doFetch = async (reqHeaders) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(`${API_BASE}${path}`, {
        method,
        headers: reqHeaders,
        signal: controller.signal,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } catch (err) {
      if (err?.name === 'AbortError') {
        throw new Error('Request timed out. Please check your connection and try again.');
      }
      throw err;
    } finally {
      window.clearTimeout(timer);
    }
  };

  let res = await doFetch(headers);

  if (res.status === 401 && !skipAuth) {
    const newAccessToken = await refreshAccessToken();
    if (newAccessToken) {
      headers.Authorization = `Bearer ${newAccessToken}`;
      res = await doFetch(headers);
    }
  }

  const text = await res.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: res.ok ? 'Unexpected server response' : `Server error (${res.status})` };
    }
  }

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const marketingApi = {
  submitDemoRequest: (payload) =>
    apiRequest('/api/v1/public/demo-requests', { method: 'POST', body: payload, skipAuth: true }),
  getCrmOverview: () => apiRequest('/api/v1/crm/overview', { skipAuth: true }),
  createLead: (payload) => apiRequest('/api/v1/crm/leads', { method: 'POST', body: payload, skipAuth: true }),
  updateLead: (id, payload) =>
    apiRequest(`/api/v1/crm/leads/${id}`, { method: 'PATCH', body: payload, skipAuth: true }),
  createSubscription: (payload) =>
    apiRequest('/api/v1/crm/subscriptions', { method: 'POST', body: payload, skipAuth: true }),
};
