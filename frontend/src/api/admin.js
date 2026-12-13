import { apiRequest } from './client.js'

function paged(path, { page = 1, limit = 20 } = {}) {
  const query = new URLSearchParams({ page: String(page), limit: String(limit) })
  return apiRequest(`${path}?${query.toString()}`)
}

export function getAdminUsers(options) {
  return paged('/api/admin/users', options)
}

export function getAdminBookings(options) {
  return paged('/api/admin/bookings', options)
}
