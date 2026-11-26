import { get, post, put, del } from './client.js';

export const csrApi = {
  list: (params) => get('/cms/csr', params),
  get: (id) => get(`/cms/csr/${id}`),
  create: (data) => post('/cms/csr', data),
  update: (id, data) => put(`/cms/csr/${id}`, data),
  remove: (id) => del(`/cms/csr/${id}`),
  togglePublish: (id) => post(`/cms/csr/${id}/publish`),
  categories: () => get('/cms/csr/categories'),
};
