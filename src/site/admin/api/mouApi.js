import { get, post, put, del } from './client.js';

export const mouApi = {
  list: (params) => get('/cms/mous', params),
  get: (id) => get(`/cms/mous/${id}`),
  create: (data) => post('/cms/mous', data),
  update: (id, data) => put(`/cms/mous/${id}`, data),
  remove: (id) => del(`/cms/mous/${id}`),
  togglePublish: (id) => post(`/cms/mous/${id}/publish`),
  categories: () => get('/cms/mous/categories'),
};
