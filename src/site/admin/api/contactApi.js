import { get, post, del } from './client.js';

/** Messages from the website's contact and brochure forms. */
export const contactApi = {
  list: (params) => get('/cms/messages', params),
  get: (id) => get(`/cms/messages/${id}`),
  toggleRead: (id) => post(`/cms/messages/${id}/read`),
  resolve: (id) => post(`/cms/messages/${id}/resolve`),
  saveRemarks: (id, remarks) => post(`/cms/messages/${id}/remarks`, { remarks }),
  remove: (id) => del(`/cms/messages/${id}`),
};
