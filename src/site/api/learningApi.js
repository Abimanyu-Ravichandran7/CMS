import { get } from './api.js';

export const learningApi = {
  list: (params) => get('/learning', params),
  getBySlug: (slug) => get(`/learning/by-slug/${encodeURIComponent(slug)}`),
};
