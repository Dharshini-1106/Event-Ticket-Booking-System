import { useEffect, useState } from 'react'
import { getUpcomingEvents, searchUpcomingEvents } from '../api/events.js'
import { getMyBookings } from '../api/bookings.js'
import { useAuth } from '../auth/AuthContext.jsx'
import AppLayout from '../components/AppLayout.jsx'
import EventCard from '../components/EventCard.jsx'
import CategoryImage from '../components/CategoryImage.jsx'
import { EVENT_CATEGORIES } from '../constants/eventCategories.js'
import { navigate } from '../utils/navigation.js'

const PAGE_SIZE = 9
const EMPTY_FILTERS = {
  name: '', venue: '', category: '', date_from: '', date_to: '', min_price: '', max_price: '',
}
const fieldClass = 'mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100'

function LoadingCards() {
  return (
    <div aria-label="Loading events" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" role="status">
      {[1, 2, 3].map((item) => (
        <div className="animate-pulse rounded-2xl border border-blue-100 bg-white p-6" key={item}>
          <div className="h-5 w-24 rounded bg-blue-100" />
          <div className="mt-5 h-6 w-3/4 rounded bg-slate-100" />
          <div className="mt-3 h-4 w-1/2 rounded bg-slate-100" />
          <div className="mt-8 h-16 rounded bg-slate-50" />
        </div>
      ))}
      <span className="sr-only">Loading events…</span>
    </div>
  )
}

function toDateTimeBoundary(date, endOfDay = false) {
  if (!date) return ''
  return `${date}T${endOfDay ? '23:59:59.999' : '00:00:00'}Z`
}

function formatPrice(value) {
  return new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

export default function EventsPage() {
  const { signOut, user } = useAuth()
  const [events, setEvents] = useState([])
  const [page, setPage] = useState(1)
  const [hasNextPage, setHasNextPage] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filterError, setFilterError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [appliedSearch, setAppliedSearch] = useState(null)
  const [bookingConfirmation, setBookingConfirmation] = useState(null)
  const [recentBookings, setRecentBookings] = useState([])

  useEffect(() => {
    let active = true
    getMyBookings({ limit: 3, skip: 0 })
      .then((result) => { if (active) setRecentBookings(result) })
      .catch((requestError) => {
        if (active && requestError.status === 401) {
          signOut()
          navigate('/login')
        }
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setEvents([])

    const pagination = { limit: PAGE_SIZE + 1, skip: (page - 1) * PAGE_SIZE }
    const request = appliedSearch
      ? searchUpcomingEvents({
          ...pagination,
          ...appliedSearch,
          date_from: toDateTimeBoundary(appliedSearch.date_from),
          date_to: toDateTimeBoundary(appliedSearch.date_to, true),
        })
      : getUpcomingEvents(pagination)

    request
      .then((result) => {
        if (!active) return
        setEvents(result.slice(0, PAGE_SIZE))
        setHasNextPage(result.length > PAGE_SIZE)
      })
      .catch((requestError) => {
        if (!active) return
        if (requestError.status === 401) {
          signOut()
          navigate('/login')
          return
        }
        setError(requestError.message)
        setHasNextPage(false)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [page, refreshKey, appliedSearch])

  function updateFilter(event) {
    const { name, value } = event.target
    setFilters((current) => ({ ...current, [name]: value }))
  }

  function applyFilters(event) {
    event.preventDefault()
    setFilterError('')

    if (filters.date_from && filters.date_to && filters.date_from > filters.date_to) {
      setFilterError('The start date must be on or before the end date.')
      return
    }
    if (filters.min_price && filters.max_price && Number(filters.min_price) > Number(filters.max_price)) {
      setFilterError('The minimum price must not be greater than the maximum price.')
      return
    }

    setPage(1)
    setAppliedSearch({ ...filters })
  }

  function clearFilters() {
    setFilters({ ...EMPTY_FILTERS })
    setAppliedSearch(null)
    setFilterError('')
    setPage(1)
  }

  function refreshEvents() {
    setRefreshKey((current) => current + 1)
  }

  function handleBookingSuccess(eventId, booking) {
    setBookingConfirmation({ eventId, booking })
    getMyBookings({ limit: 3, skip: 0 }).then(setRecentBookings).catch(() => {})
    refreshEvents()
  }

  const isFiltering = appliedSearch !== null

  return (
    <AppLayout activePath="/events">
      <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6 lg:px-8">
        <section className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-blue-950 to-violet-900 px-6 py-8 text-white shadow-sm sm:px-9 sm:py-9">
          <img alt="" aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 h-full w-2/3 object-cover opacity-40" src="/images/event-categories/concert.svg" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950 via-blue-950/80 to-violet-900/20" />
          <div className="relative max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-violet-300">Welcome to Event Ticket Booking</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Your next big event awaits!</h1>
            <p className="mt-3 text-sm leading-6 text-blue-50 sm:text-base">Discover and book the best events in town, {user?.name}.</p>
            <button className="mt-5 min-h-11 rounded-full bg-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow transition hover:bg-violet-500 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-violet-800" onClick={() => document.getElementById('events-list')?.scrollIntoView({ behavior: 'smooth' })} type="button">Explore events <span aria-hidden="true">→</span></button>
          </div>
        </section>

        <form aria-labelledby="event-filters-title" className="mt-5 rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-5" onSubmit={applyFilters}>
          <h2 className="sr-only" id="event-filters-title">Find an event</h2>
          <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(180px,1fr)_minmax(160px,0.8fr)_minmax(170px,0.8fr)_auto_auto]">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wide text-slate-500" htmlFor="event-name">Search events</label>
              <input autoComplete="off" className={fieldClass} id="event-name" name="name" onChange={updateFilter} placeholder="Search event names…" type="search" value={filters.name} />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wide text-slate-500" htmlFor="event-category">Category</label>
              <select className={fieldClass} id="event-category" name="category" onChange={updateFilter} value={filters.category}>
                <option value="">All events</option>
                {EVENT_CATEGORIES.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wide text-slate-500" htmlFor="date-from">Select date</label>
              <input className={fieldClass} id="date-from" name="date_from" onChange={updateFilter} type="date" value={filters.date_from} />
            </div>
            <button className="min-h-11 rounded-lg bg-violet-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-800 focus:outline-none focus:ring-2 focus:ring-violet-600 focus:ring-offset-2" type="submit">Search</button>
            <button className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-violet-600 focus:ring-offset-2" onClick={clearFilters} type="button">Clear</button>
          </div>
          <details className="mt-3 border-t border-slate-100 pt-3">
            <summary className="w-fit cursor-pointer text-sm font-semibold text-violet-800">More filters</summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div><label className="text-sm font-semibold text-slate-700" htmlFor="event-venue">Venue</label><input autoComplete="off" className={fieldClass} id="event-venue" name="venue" onChange={updateFilter} placeholder="Search venues" type="search" value={filters.venue} /></div>
              <div><label className="text-sm font-semibold text-slate-700" htmlFor="date-to">To date</label><input className={fieldClass} id="date-to" name="date_to" onChange={updateFilter} type="date" value={filters.date_to} /></div>
              <div><label className="text-sm font-semibold text-slate-700" htmlFor="min-price">Minimum price</label><input className={fieldClass} id="min-price" min="0" name="min_price" onChange={updateFilter} placeholder="0" step="any" type="number" value={filters.min_price} /></div>
              <div><label className="text-sm font-semibold text-slate-700" htmlFor="max-price">Maximum price</label><input className={fieldClass} id="max-price" min="0" name="max_price" onChange={updateFilter} placeholder="Any" step="any" type="number" value={filters.max_price} /></div>
            </div>
          </details>
          {filterError && <p className="mt-3 text-sm font-medium text-red-700" role="alert">{filterError}</p>}
        </form>

        <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section aria-busy={loading} aria-label="Upcoming events list" className="min-w-0" id="events-list">
          {!loading && !error && events.length > 0 && (
            <p className="mb-4 text-sm text-slate-600" aria-live="polite">Showing {events.length} event{events.length === 1 ? '' : 's'} · Page {page}{isFiltering ? ' · Search results' : ''}</p>
          )}
          {loading && <LoadingCards />}
          {!loading && error && (
            <div className="rounded-2xl border border-red-200 bg-white px-6 py-8 text-center" role="alert">
              <h2 className="text-lg font-bold text-slate-900">Events could not be loaded</h2>
              <p className="mx-auto mt-2 max-w-xl text-sm text-red-700">{error}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                {page > 1 && <button className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2" onClick={() => setPage((current) => Math.max(1, current - 1))} type="button">Previous page</button>}
                <button className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2" onClick={refreshEvents} type="button">Try again</button>
              </div>
            </div>
          )}
          {!loading && !error && events.length === 0 && (
            <div className="rounded-2xl border border-blue-100 bg-white px-6 py-12 text-center">
              <span aria-hidden="true" className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-xl text-blue-700">✦</span>
              <h2 className="mt-4 text-lg font-bold text-slate-900">{isFiltering ? 'No events match these filters' : 'No upcoming events yet'}</h2>
              <p className="mt-2 text-sm text-slate-600">{isFiltering ? 'Try changing your search or clear the filters to see all events.' : 'Please check back later for new events.'}</p>
              {isFiltering && <button className="mt-5 rounded-lg border border-blue-200 px-4 py-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2" onClick={clearFilters} type="button">Clear filters</button>}
            </div>
          )}
          {!loading && !error && events.length > 0 && (
            <>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {events.map((event) => (
                  <EventCard
                    booking={bookingConfirmation?.eventId === event.id ? bookingConfirmation.booking : null}
                    event={event}
                    key={event.id}
                    onBookingSuccess={(booking) => handleBookingSuccess(event.id, booking)}
                  />
                ))}
              </div>
              <nav aria-label="Event pages" className="mt-8 flex items-center justify-between border-t border-slate-200 pt-5">
                <button className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50" disabled={loading || page === 1} onClick={() => setPage((current) => Math.max(1, current - 1))} type="button">Previous</button>
                <span aria-live="polite" className="text-sm text-slate-600">Page {page}</span>
                <button className="min-h-11 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50" disabled={!hasNextPage || loading} onClick={() => setPage((current) => current + 1)} type="button">Next</button>
              </nav>
            </>
          )}
        </section>
        <aside aria-label="My bookings" className="space-y-5">
          <section className="overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4">
              <h2 className="text-base font-bold text-slate-900">Recent Bookings</h2>
              <a className="text-sm font-semibold text-violet-800 hover:text-violet-600" href="/bookings">View all <span aria-hidden="true">→</span></a>
            </div>
            {recentBookings.length > 0 ? (
              <ul className="divide-y divide-slate-100 px-4">
                {recentBookings.map((booking) => (
                  <li className="flex gap-3 py-4" key={booking.id}>
                    <CategoryImage category={booking.event?.category} className="h-20 w-20 shrink-0 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-bold text-slate-900">{booking.event?.name || 'Event details unavailable'}</h3>
                      <p className="mt-1 truncate text-xs text-slate-600">{booking.event?.venue || 'Venue unavailable'}</p>
                      <p className="mt-2 text-xs font-medium text-slate-700">{booking.ticket_quantity} ticket{booking.ticket_quantity === 1 ? '' : 's'} · {formatPrice(booking.total_price)}</p>
                      <span className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${booking.status === 'confirmed' ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-600'}`}>{booking.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-4 py-6 text-sm text-slate-600">No bookings yet. Book an event and it will appear here.</div>
            )}
          </section>
        </aside>
        </div>
      </main>
    </AppLayout>
  )
}
