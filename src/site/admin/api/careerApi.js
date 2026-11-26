import { get, post, put, del } from './client.js';

export const careerApi = {
  list: (params) => get('/cms/careers', params),
  get: (id) => get(`/cms/careers/${id}`),
  create: (data) => post('/cms/careers', data),
  update: (id, data) => put(`/cms/careers/${id}`, data),
  remove: (id) => del(`/cms/careers/${id}`),
  togglePublish: (id) => post(`/cms/careers/${id}/publish`),
};
