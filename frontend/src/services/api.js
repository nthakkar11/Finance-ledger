import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' }
})

// Attach JWT token to every request
api.interceptors.request.use(cfg => {
  const token = localStorage.getItem('token')
  if (token) cfg.headers.Authorization = `Bearer ${token}`
  return cfg
})

// Redirect to login on 401
api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

// ── Auth ──────────────────────────────────────────────────────────────────────
export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  changePassword: (data) => api.post('/auth/change-password', data),
}

// ── Transactions ──────────────────────────────────────────────────────────────
export const transactionAPI = {
  list: (params) => api.get('/transactions', { params }),
  get: (id) => api.get(`/transactions/${id}`),
  create: (data) => api.post('/transactions', data),
  update: (id, data) => api.put(`/transactions/${id}`, data),
  reverse: (id) => api.delete(`/transactions/${id}`),
}

// ── Dashboard ─────────────────────────────────────────────────────────────────
export const dashboardAPI = {
  // Role-specific endpoints (new)
  viewer:  () => api.get('/dashboard/viewer'),
  analyst: () => api.get('/dashboard/analyst'),
  admin:   () => api.get('/dashboard/admin'),
  // Legacy (kept — GlobalInsightsPage uses these)
  personal: () => api.get('/dashboard/personal'),
  global:   () => api.get('/dashboard/global-insights'),
}

// ── Users (Admin) ─────────────────────────────────────────────────────────────
export const userAPI = {
  list: () => api.get('/users'),
  listActive: () => api.get('/users/active'),
  get: (id) => api.get(`/users/${id}`),
  updateRole: (id, role) => api.put(`/users/${id}/role`, { role }),
  updateStatus: (id, status) => api.put(`/users/${id}/status`, { status }),
  generateTempPassword: (id) => api.post(`/users/${id}/temp-password`),
}

export default api
