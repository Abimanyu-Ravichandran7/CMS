import { get } from './api.js';

export const businessSolutionApi = {
  list: (params) => get('/business-solutions', params),
  getBySlug: (slug) => get(`/business-solutions/by-slug/${encodeURIComponent(slug)}`),
};
