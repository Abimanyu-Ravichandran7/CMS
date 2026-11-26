import { get } from './api.js';

export const careerApi = {
  list: (params) => get('/careers', params),
  getBySlug: (slug) => get(`/careers/by-slug/${encodeURIComponent(slug)}`),
};
