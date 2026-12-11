import { apiRequest } from './client.js'

export function registerUser({ name, email, password }) {
  return apiRequest('/api/auth/register', {
    method: 'POST',
    auth: false,
    body: { name, email, password },
  })
}

export function loginUser({ email, password }) {
  return apiRequest('/api/auth/login', {
    method: 'POST',
    auth: false,
    body: { email, password },
  })
}

export function getCurrentUser() {
  return apiRequest('/api/auth/me')
}
