import { apiRequest } from './client.js'

export function getMyBookings({ limit, skip }) {
  const query = new URLSearchParams({ limit: String(limit), skip: String(skip) })
  return apiRequest(`/api/bookings/me?${query.toString()}`)
}

export function cancelBooking(bookingId) {
  return apiRequest(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, {
    method: 'POST',
  })
}
