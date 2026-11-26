import { get, post } from './client.js';

/** The application's session: the website admin has no sign-in of its own. */
export const sessionApi = {
  me: () => get('/auth/me'),
  logout: () => post('/auth/logout'),
  /** Unread counts for the sidebar badges, limited to what the person may see. */
  summary: () => get('/cms/summary'),
};
