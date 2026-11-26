import { get, put } from './client.js';

export const contentApi = {
  listPages: () => get('/cms/content/pages'),
  get: (page) => get(`/cms/content/${page}`),
  update: (page, data) => put(`/cms/content/${page}`, { data }),
};
