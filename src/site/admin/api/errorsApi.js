import { get } from './client.js';

/** Errors visitors' browsers reported from the public website. */
export const errorsApi = {
  list: () => get('/cms/client-errors'),
};
