import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
});

// Interceptor to inject JWT token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('sukan_jwt_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

// Interceptor to handle 401 unauthenticated
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      if (window.location.hash.startsWith('#/admin') && !window.location.hash.includes('/admin/login')) {
        localStorage.removeItem('sukan_jwt_token');
        localStorage.removeItem('sukan_admin_user');
        window.location.hash = '#/admin/login';
      }
    }
    return Promise.reject(error);
  }
);

export const PublicService = {
  getSchedules: (params) => api.get('/schedules', { params: typeof params === 'string' ? { date: params } : params }),
  getCalendarSummary: (month) => api.get('/schedules/calendar-summary', { params: { month } }),
  getSettings: () => api.get('/settings'),
  getPublicSummary: () => api.get('/public-summary'),
  getMidtransConfig: () => api.get('/payments/midtrans/config'),
  chargeMidtrans: (data) => api.post('/payments/midtrans/charge', data),
  createReservation: (data) => api.post('/reservations', data),
  verifyPayment: (code) => api.post(`/reservations/${encodeURIComponent(code)}/verify-payment`),
  checkReservation: (query) => api.get('/reservations/check', { params: { query } }),
  submitChangeRequest: (data) => api.post('/change-requests', data),
  getRealtimeEvents: (since = 0) => api.get('/realtime/events', { params: { since } }),
  getTicketUrl: (code) => `/api/reservations/${encodeURIComponent(code)}/ticket`,
};

export const AdminService = {
  login: (credentials) => api.post('/admin/login', credentials),
  logout: () => api.post('/admin/logout'),
  getMe: () => api.get('/admin/me'),
  getStats: () => api.get('/admin/stats'),
  
  // Reservations
  getReservations: (params) => api.get('/admin/reservations', { params }),
  updateReservationStatus: (id, status, actualParticipants) => 
    api.patch(`/admin/reservations/${id}/status`, { 
      reservation_status: status, 
      actual_participant_count: actualParticipants 
    }),
  updateGroupingStatus: (id, groupingStatus) =>
    api.patch(`/admin/reservations/${id}/grouping`, { grouping_status: groupingStatus }),

  // Schedules
  getSchedules: (params) => api.get('/admin/schedules', { params }),
  createSchedule: (data) => api.post('/admin/schedules', data),
  updateSchedule: (id, data) => api.put(`/admin/schedules/${id}`, data),
  deleteSchedule: (id) => api.delete(`/admin/schedules/${id}`),

  // Groups
  getGroups: (scheduleId) => api.get('/admin/groups', { params: scheduleId ? { schedule_id: scheduleId } : undefined }),
  getGroupRecommendations: () => api.get('/admin/groups/recommendations'),
  applyGroupRecommendation: (data) => api.post('/admin/groups/apply-recommendation', data),
  createGroup: (scheduleId, reservationIds = []) => api.post('/admin/groups', { schedule_id: scheduleId, reservation_ids: reservationIds }),
  addGroupMember: (groupId, reservationId) => api.post('/admin/groups/member', { group_id: groupId, reservation_id: reservationId }),
  removeGroupMember: (groupId, reservationId) => api.delete(`/admin/groups/${groupId}/member/${reservationId}`),
  updateGroupStatus: (groupId, data) => api.patch(`/admin/groups/${groupId}/status`, data),
  confirmGroup: (groupId) => api.post(`/admin/groups/${groupId}/confirm`),
  dissolveGroup: (groupId) => api.delete(`/admin/groups/${groupId}`),

  // Guides
  getGuides: (scheduleId) => api.get('/admin/guides', { params: scheduleId ? { schedule_id: scheduleId } : undefined }),
  createGuide: (data) => api.post('/admin/guides', data),
  updateGuide: (id, data) => api.put(`/admin/guides/${id}`, data),
  deleteGuide: (id) => api.delete(`/admin/guides/${id}`),
  assignGuide: (data) => api.post('/admin/assignments', data),
  getGuideHonors: () => api.get('/admin/assignments/honors'),
  updateHonorPayment: (id, paymentStatus) => api.patch(`/admin/assignments/${id}/honor-payment`, { payment_status: paymentStatus }),

  // Payments & Transactions
  getPayments: (params) => api.get('/admin/payments', { params }),
  getTransactions: (params) => api.get('/admin/transactions', { params }),
  recordPayment: (id, data) => api.post(`/admin/payments/${id}/record`, data),
  verifyCodPayment: (id, note) => api.post(`/admin/payments/${id}/verify-cod`, { note }),
  retryNotification: (id) => api.post(`/admin/notifications/${id}/retry`),

  // Change requests
  getChangeRequests: () => api.get('/admin/change-requests'),
  updateChangeRequest: (id, status, adminNote, extra = {}) =>
    api.patch(`/admin/change-requests/${id}`, { status, admin_note: adminNote, ...extra }),

  // Settings
  getSettings: () => api.get('/admin/settings'),
  updateSettings: (settings) => api.post('/admin/settings', { settings }),
};

export default api;
