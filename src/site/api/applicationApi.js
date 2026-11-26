import { post } from './api.js';

/**
 * Careers applications. Sent as multipart form data: the resume is a file
 * upload, checked again by the server, which also resolves the vacancy.
 */
export const applicationApi = {
  submit: (fields, resume) => {
    const form = new FormData();
    Object.entries(fields).forEach(([k, v]) => {
      if (v !== undefined && v !== null) form.append(k, String(v));
    });
    if (resume) form.append('resume', resume, resume.name);
    return post('/applications', form);
  },
};
