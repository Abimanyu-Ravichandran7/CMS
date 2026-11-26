import { get, post, put, del } from './client.js';

export const businessSolutionApi = {
  list: (params) => get('/cms/business-solutions', params),
  get: (id) => get(`/cms/business-solutions/${id}`),
  create: (data) => post('/cms/business-solutions', data),
  update: (id, data) => put(`/cms/business-solutions/${id}`, data),
  remove: (id) => del(`/cms/business-solutions/${id}`),
  togglePublish: (id) => post(`/cms/business-solutions/${id}/publish`),
};
