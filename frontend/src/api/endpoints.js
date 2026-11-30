import api from './axios';

export const authApi = {
  signup: (data) => api.post('/auth/signup', data),
  login:  (data) => api.post('/auth/login', data),
  me:     () => api.get('/auth/me'),
};

/** Self-service profile & account settings (always scoped to the current user). */
export const profileApi = {
  get: () => api.get('/profile'),
  update: (data) => api.patch('/profile', data),
  updatePreferences: (data) => api.patch('/profile/preferences', data),
  changePassword: (data) => api.patch('/profile/password', data),
  uploadPhoto: (file) => {
    const form = new FormData();
    form.append('photo', file);
    return api.put('/profile/photo', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  removePhoto: () => api.delete('/profile/photo'),
  // Fetched as a blob so the bearer token is sent in a header rather than a URL.
  getPhoto: () => api.get('/profile/photo', { responseType: 'blob' }),
  revokeOtherSessions: () => api.post('/profile/sessions/revoke-others'),
};

export const ticketsApi = {
  list: (params) => api.get('/tickets', { params }),
  summary: () => api.get('/tickets/summary'),
  get:  (id) => api.get(`/tickets/${id}`),
  downloadAttachment: (ticketId, attachmentId) => api.get(
    `/tickets/${ticketId}/attachments/${attachmentId}`,
    { responseType: 'blob' }
  ),
  create: (formData) => api.post('/tickets', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  assignSelf: (id) => api.post(`/tickets/${id}/assign-self`),
  changeStatus: (id, status) => api.patch(`/tickets/${id}/status`, { status }),
};

export const messagesApi = {
  list:   (ticketId) => api.get(`/messages/${ticketId}`),
  create: (ticketId, body) => api.post(`/messages/${ticketId}`, { body }),
};

export const notesApi = {
  list:   (ticketId) => api.get(`/notes/${ticketId}`),
  create: (ticketId, body) => api.post(`/notes/${ticketId}`, { body }),
};

export const categoriesApi = {
  list:   (params) => api.get('/categories', { params }),
  create: (data) => api.post('/categories', data),
  update: (id, data) => api.patch(`/categories/${id}`, data),
  remove: (id) => api.delete(`/categories/${id}`),
};

export const slaApi = {
  list:   () => api.get('/sla'),
  upsert: (data) => api.put('/sla', data),
};

export const webhooksApi = {
  list:   (params) => api.get('/webhooks', { params }),
  resend: (id) => api.post(`/webhooks/${id}/resend`),
};

export const auditApi = {
  list: (params) => api.get('/audit', { params }),
  byTicket: (ticketId) => api.get(`/audit/ticket/${ticketId}`),
};

export const adminApi = {
  metrics: () => api.get('/admin/metrics'),
  listApiKeys: () => api.get('/admin/api-keys'),
  createApiKey: (name) => api.post('/admin/api-keys', { name }),
  revokeApiKey: (id) => api.post(`/admin/api-keys/${id}/revoke`),
  listAgents: () => api.get('/admin/agents'),
  createAgent: (data) => api.post('/admin/agents', data),
  setAgentActive: (id, is_active) => api.patch(`/admin/agents/${id}/active`, { is_active }),

  // Agent ↔ category assignments (drive round-robin ticket routing)
  listAgentCategories: (agentId) => api.get('/admin/agent-categories', {
    params: agentId ? { agent_id: agentId } : {},
  }),
  assignAgentCategory: (agent_id, category_id) =>
    api.post('/admin/agent-categories', { agent_id, category_id }),
  removeAgentCategory: (agent_id, category_id) =>
    api.delete(`/admin/agent-categories/${agent_id}/${category_id}`),
};

/** Public, token-gated CSAT survey page (no login, no bearer token). */
export const surveyApi = {
  get: (token) => api.get(`/surveys/${encodeURIComponent(token)}`, { public: true }),
  submit: (token, data) => api.post(`/surveys/${encodeURIComponent(token)}/submit`, data, { public: true }),
};

/** Admin CSAT reporting. Bearer token is added by the shared axios client. */
export const adminSurveyApi = {
  analytics: () => api.get('/admin/surveys/analytics'),
  list: (params) => api.get('/admin/surveys', { params }),
  get: (id) => api.get(`/admin/surveys/${id}`),
};

export const usersApi = {
  agents: () => api.get('/users/agents'),
};