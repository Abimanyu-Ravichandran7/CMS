// The public website's API client: /api/v1/public on this same site.
//
// Visitors have no session here, so no cookies are sent and nothing is
// refreshed. Content reads return published records only; the forms are
// rate limited by the server. (The website admin has its own client, with
// the back office's session: src/site/admin/api/client.js.)

export const API_BASE = '/api/v1/public';

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function parse(res) {
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    // The server explains a refusal in error.message; a validation failure
    // names the field, which reads better than a generic "invalid".
    const field = data?.error?.fields?.[0]?.message;
    throw new ApiError(field || data?.error?.message || `Request failed (${res.status})`, res.status, data);
  }
  return data;
}

export async function api(method, url, { body, params } = {}) {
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
  let payload;
  if (body instanceof FormData) {
    payload = body; // multipart: the browser sets the boundary
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${API_BASE}${url}${query}`, { method, headers, body: payload, credentials: 'omit' });
  return parse(res);
}

// The trailing options argument is accepted for the callers written against
// the old client ({ credentials: 'omit' }); public requests never send cookies.
export const get = (url, params) => api('GET', url, { params });
export const post = (url, body) => api('POST', url, { body });
