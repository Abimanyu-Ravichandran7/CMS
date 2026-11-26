import { post } from './api.js';

/**
 * A candidate's online assessment. The private link's token travels in the
 * request body (never the URL of an API call), and the server keeps the
 * correct answers and the clock.
 */
export const assessmentApi = {
  open: (token) => post('/assessment/open', { token }),
  start: (token) => post('/assessment/start', { token }),
  answer: (token, questionId, optionId) => post('/assessment/answer', { token, questionId, optionId }),
  submit: (token) => post('/assessment/submit', { token }),
};
