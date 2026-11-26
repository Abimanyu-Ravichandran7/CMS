import { get, post, put, request } from './client.js';

/** Interview rounds, assessments and invitations (HR). */
export const recruitmentApi = {
  forApplication: (id) => get(`/recruitment/applications/${id}`),
  interviewers: () => get('/recruitment/interviewers'),
  addInterview: (applicationId, data) => post(`/recruitment/applications/${applicationId}/interviews`, data),
  updateInterview: (id, data) => request('PATCH', `/recruitment/interviews/${id}`, { body: data }),
  invite: (applicationId, data) => post(`/recruitment/applications/${applicationId}/assessments`, data),

  listAssessments: () => get('/recruitment/assessments'),
  getAssessment: (id) => get(`/recruitment/assessments/${id}`),
  createAssessment: (data) => post('/recruitment/assessments', data),
  updateAssessment: (id, data) => put(`/recruitment/assessments/${id}`, data),
  setAssessmentStatus: (id, status) => post(`/recruitment/assessments/${id}/status`, { status }),
  copyAssessment: (id) => post(`/recruitment/assessments/${id}/copy`),
};
