import { useEffect, useState } from 'react'
import { getUpcomingEvents } from '../api/events.js'
import { useAuth } from '../auth/AuthContext.jsx'
import AppLayout from '../components/AppLayout.jsx'
import EventCard from '../components/EventCard.jsx'

const PAGE_SIZE = 9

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
      <span className="sr-only">Loading upcoming events…</span>
    </div>
  )
}

export default function EventsPage() {
  const { user } = useAuth()
  const [events, setEvents] = useState([])
  const [page, setPage] = useState(1)
  const [hasNextPage, setHasNextPage] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setEvents([])

    getUpcomingEvents({ limit: PAGE_SIZE + 1, skip: (page - 1) * PAGE_SIZE })
      .then((result) => {
        if (!active) return
        setEvents(result.slice(0, PAGE_SIZE))
        setHasNextPage(result.length > PAGE_SIZE)
      })
      .catch((requestError) => {
        if (!active) return
        setError(requestError.message)
        setHasNextPage(false)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [page, refreshKey])

  function refreshEvents() {
    setRefreshKey((current) => current + 1)
  }

  return (
    <AppLayout activePath="/events">
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <section className="flex flex-col gap-5 rounded-3xl bg-gradient-to-r from-blue-800 to-blue-600 px-6 py-7 text-white shadow-sm sm:flex-row sm:items-end sm:justify-between sm:px-9 sm:py-9">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-blue-100">Your next great memory</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Upcoming events</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-50 sm:text-base">
              Welcome, {user?.name}. Explore what’s coming up.
            </p>
          </div>
          <button
            className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl border border-white/40 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-blue-700 disabled:cursor-wait disabled:opacity-60 sm:self-auto"
            disabled={loading}
            onClick={refreshEvents}
            type="button"
          >
            <span aria-hidden="true">↻</span>
            {loading ? 'Refreshing…' : 'Refresh events'}
          </button>
        </section>

        <section aria-busy={loading} aria-label="Upcoming events list" className="mt-8">
          {!loading && !error && events.length > 0 && (
            <p className="mb-4 text-sm text-slate-600" aria-live="polite">
              Showing {events.length} event{events.length === 1 ? '' : 's'} · Page {page}
            </p>
          )}

          {loading && <LoadingCards />}

          {!loading && error && (
            <div className="rounded-2xl border border-red-200 bg-white px-6 py-8 text-center" role="alert">
              <h2 className="text-lg font-bold text-slate-900">Events could not be loaded</h2>
              <p className="mx-auto mt-2 max-w-xl text-sm text-red-700">{error}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                {page > 1 && (
                  <button
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    type="button"
                  >
                    Previous page
                  </button>
                )}
                <button
                  className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
                  onClick={refreshEvents}
                  type="button"
                >
                  Try again
                </button>
              </div>
            </div>
          )}

          {!loading && !error && events.length === 0 && (
            <div className="rounded-2xl border border-blue-100 bg-white px-6 py-12 text-center">
              <span aria-hidden="true" className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-xl text-blue-700">✦</span>
              <h2 className="mt-4 text-lg font-bold text-slate-900">No upcoming events yet</h2>
              <p className="mt-2 text-sm text-slate-600">Please check back later for new events.</p>
            </div>
          )}

          {!loading && !error && events.length > 0 && (
            <>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {events.map((event) => <EventCard event={event} key={event.id} />)}
              </div>
              <nav aria-label="Event pages" className="mt-8 flex items-center justify-between border-t border-slate-200 pt-5">
                <button
                  className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={loading || page === 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  type="button"
                >
                  Previous
                </button>
                <span aria-live="polite" className="text-sm text-slate-600">Page {page}</span>
                <button
                  className="min-h-11 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={!hasNextPage || loading}
                  onClick={() => setPage((current) => current + 1)}
                  type="button"
                >
                  Next
                </button>
              </nav>
            </>
          )}
        </section>
      </main>
    </AppLayout>
  )
}

