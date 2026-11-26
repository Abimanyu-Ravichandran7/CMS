import { get } from './api.js';

export const contentApi = {
  get: (page) => get(`/content/${page}`),
};
