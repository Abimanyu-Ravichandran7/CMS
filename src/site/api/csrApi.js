import { get } from './api.js';

export const csrApi = {
  list: (params) => get('/csr', params),
  categories: () => get('/csr/categories'),
};
