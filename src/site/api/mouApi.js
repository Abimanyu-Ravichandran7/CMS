import { get } from './api.js';

export const mouApi = {
  list: (params) => get('/mous', params),
  categories: () => get('/mous/categories'),
};
