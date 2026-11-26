import { post } from './client.js';

/** Images for website pages: stored on upload, answered with their public address. */
export const mediaApi = {
  upload: (dataUrl) => post('/cms/media', { dataUrl }),
};
