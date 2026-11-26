import { get, post, put, del } from './client.js';

export const learningApi = {
  list: (params) => get('/cms/learning', params),
  get: (id) => get(`/cms/learning/${id}`),
  create: (data) => post('/cms/learning', data),
  update: (id, data) => put(`/cms/learning/${id}`, data),
  remove: (id) => del(`/cms/learning/${id}`),
  togglePublish: (id) => post(`/cms/learning/${id}/publish`),
};
