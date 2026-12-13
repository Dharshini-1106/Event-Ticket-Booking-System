import { apiRequest } from './client.js'

export function getUpcomingEvents({ limit, skip }) {
  const query = new URLSearchParams({ limit: String(limit), skip: String(skip) })
  return apiRequest('/api/events?' + query.toString())
}

export function searchUpcomingEvents({ limit, skip, ...filters }) {
  const query = new URLSearchParams({ limit: String(limit), skip: String(skip) })
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== '' && value !== undefined && value !== null) query.set(key, String(value))
  })
  return apiRequest('/api/events/search?' + query.toString())
}

export function getAdminDashboard() {
  return apiRequest('/api/admin/dashboard')
}

export function getAdminEvents({ page = 1, limit = 100 } = {}) {
  const query = new URLSearchParams({ page: String(page), limit: String(limit) })
  return apiRequest('/api/admin/events?' + query.toString())
}

export async function getAllAdminEvents() {
  const allEvents = []
  const limit = 100
  let page = 1
  while (true) {
    const events = await getAdminEvents({ page, limit })
    allEvents.push(...events)
    if (events.length < limit) return allEvents
    page += 1
  }
}

export async function getAdminEventById(eventId) {
  const events = await getAllAdminEvents()
  return events.find((event) => event.id === eventId) || null
}

export function bookEvent(eventId, ticketQuantity) {
  return apiRequest('/api/events/' + encodeURIComponent(eventId) + '/book', {
    method: 'POST',
    body: { tickets: ticketQuantity },
  })
}

export function createEvent(event) {
  return apiRequest('/api/events', { method: 'POST', body: event })
}

export function updateEvent(eventId, event) {
  return apiRequest('/api/events/' + encodeURIComponent(eventId), { method: 'PUT', body: event })
}

export function addEventSeats(eventId, additionalSeats) {
  return apiRequest('/api/events/' + encodeURIComponent(eventId) + '/add-seats', {
    method: 'POST',
    body: { additional_seats: additionalSeats },
  })
}

export function deleteEvent(eventId) {
  return apiRequest('/api/events/' + encodeURIComponent(eventId), { method: 'DELETE' })
}
