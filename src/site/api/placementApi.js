import { get } from './api.js';

export const placementApi = {
  list: (params) => get('/placements', params),
};
