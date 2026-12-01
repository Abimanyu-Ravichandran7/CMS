import { del, get, post, put } from './client.js';

export const placementAdminApi = {
  list: (params) => get('/cms/placements', params),
  get: (id) => get(`/cms/placements/${id}`),
  create: (data) => post('/cms/placements', data),
  update: (id, data) => put(`/cms/placements/${id}`, data),
  remove: (id) => del(`/cms/placements/${id}`),
  togglePublish: (id) => post(`/cms/placements/${id}/publish`),
};
