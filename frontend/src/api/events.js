import { apiRequest } from './client.js'

export function getUpcomingEvents({ limit, skip }) {
  const query = new URLSearchParams({ limit: String(limit), skip: String(skip) })
  return apiRequest(`/api/events?${query.toString()}`)
}
