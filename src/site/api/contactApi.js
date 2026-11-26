import { post } from './api.js';

/** Contact and brochure forms: they reach the institute's enquiry team. */
export const contactApi = {
  submit: (data) => post('/contact', data),
};
