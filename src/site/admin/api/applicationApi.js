import { get, post, del } from './client.js';

export const applicationApi = {
  list: (params) => get('/cms/applications', params),
  get: (id) => get(`/cms/applications/${id}`),
  setStatus: (id, data) => post(`/cms/applications/${id}/status`, data),
  remove: (id) => del(`/cms/applications/${id}`),
  /** Opened by the browser itself (preview frame / download link). */
  resumeHref: (id, inline) => `/api/v1/cms/applications/${id}/resume${inline ? '?inline=1' : ''}`,
};
