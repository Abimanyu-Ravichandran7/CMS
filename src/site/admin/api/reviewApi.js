import { del, get, post, put } from './client.js';

export const reviewAdminApi = {
  list: (params) => get('/cms/reviews', params),
  get: (id) => get(`/cms/reviews/${id}`),
  create: (data) => post('/cms/reviews', data),
  update: (id, data) => put(`/cms/reviews/${id}`, data),
  remove: (id) => del(`/cms/reviews/${id}`),
  togglePublish: (id) => post(`/cms/reviews/${id}/publish`),
};
