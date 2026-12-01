/**
 * The website admin's API client. It uses the application's own session:
 *
 *   - cookies are sent with every request (same site, so nothing to configure);
 *   - every state change carries the X-CSRF-Token header the server's
 *     double-submit check expects, read from the ims_csrf cookie;
 *   - on a 401 the session is refreshed once and the request retried; if that
 *     fails the person is sent to the application's sign-in page and brought
 *     back here afterwards.
 *
 * Responses use the application's envelope, { success, data, meta? }. For the
 * admin pages written against the old website API, a list's `meta.total` is
 * also exposed as `total` and `count`.
 */

const BASE = '/api/v1';

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

function csrfToken() {
  const match = document.cookie.match(/(?:^|;\s*)ims_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

/** Where to sign in so that this page is shown again afterwards. */
export function signInUrl() {
  const here = `${window.location.pathname}${window.location.search}`;
  return `/app/login?next=${encodeURIComponent(here.startsWith('/admin') ? here : '/admin')}`;
}

let refreshing = null;

function refreshSession() {
  refreshing ??= fetch(`${BASE}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json', 'X-CSRF-Token': csrfToken() },
  })
    .then((res) => res.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function request(method, path, { body, params } = {}, retried = false) {
  let query = '';
  if (params) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') q.set(k, v);
    });
    const s = q.toString();
    if (s) query = `?${s}`;
  }

  const headers = { Accept: 'application/json' };
  if (method !== 'GET') headers['X-CSRF-Token'] = csrfToken();
  let payload;
  if (body instanceof FormData) {
    payload = body;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const res = await fetch(`${BASE}${path}${query}`, { method, headers, body: payload, credentials: 'include' });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (res.status === 401 && !retried && !path.startsWith('/auth/')) {
    if (await refreshSession()) return request(method, path, { body, params }, true);
    // The session is gone (expired, or signed out elsewhere): sign in again
    // and come straight back to this page.
    window.location.assign(signInUrl());
  }
  // A temporary password must be replaced first; the application asks for it.
  if (res.status === 403 && data?.error?.code === 'PASSWORD_CHANGE_REQUIRED') window.location.assign('/app/');

  if (!res.ok) {
    const message = data?.error?.message || data?.message || `Request failed (${res.status})`;
    throw new ApiError(message, res.status, data);
  }

  if (data && data.meta && typeof data.meta.total === 'number') {
    data.total = data.meta.total;
    data.count = data.meta.total;
  }
  return data ?? { success: true };
}

export const get = (path, params) => request('GET', path, { params });
export const post = (path, body, params) => request('POST', path, { body, params });
export const put = (path, body, params) => request('PUT', path, { body, params });
export const del = (path, params) => request('DELETE', path, { params });
export const uploadForm = (path, formData, params) => request('POST', path, { body: formData, params });

export async function downloadFile(path, fallbackName = 'download.xlsx') {
  let res = await fetch(`${BASE}${path}`, { credentials: 'include' });
  if (res.status === 401 && (await refreshSession())) {
    res = await fetch(`${BASE}${path}`, { credentials: 'include' });
  }
  if (!res.ok) throw new ApiError(`Download failed (${res.status})`, res.status, null);
  const blob = await res.blob();
  const cd = res.headers.get('content-disposition') || '';
  const match = cd.match(/filename\*?=(?:UTF-8''|")?([^";\n]+)/i);
  const fileName = match ? decodeURIComponent(match[1].replace(/"$/g, '')) : fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
