import { useEffect, useState } from 'react'
import { cancelBooking, getMyBookings } from '../api/bookings.js'
import { useAuth } from '../auth/AuthContext.jsx'
import AppLayout from '../components/AppLayout.jsx'
import CategoryImage from '../components/CategoryImage.jsx'
import { navigate } from '../utils/navigation.js'

const PAGE_SIZE = 10

function formatDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date unavailable'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function formatPrice(value) {
  return new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

function canCancel(booking) {
  if (booking.status !== 'confirmed' || !booking.event?.event_date_time) return false
  const eventTime = new Date(booking.event.event_date_time).getTime()
  return Number.isFinite(eventTime) && eventTime > Date.now()
}

function cancellationError(error) {
  if (error.status === 403) return 'You are not allowed to cancel this booking.'
  if (error.status === 404) return 'This booking could not be found. Refresh your booking history.'
  if (error.status === 409) return error.message || 'This booking can no longer be cancelled.'
  if (error.status === 503) return 'The cancellation service is temporarily unavailable. Please try again shortly.'
  return error.message || 'The booking could not be cancelled. Please try again.'
}

function LoadingBookings() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading bookings">
      {[1, 2].map((item) => (
        <div className="grid animate-pulse grid-cols-1 gap-5 rounded-2xl border border-slate-200 bg-white p-5 lg:grid-cols-[220px_minmax(0,1fr)_160px_220px]" key={item}>
          <div className="aspect-video rounded-lg bg-blue-100" />
          <div><div className="h-5 w-2/3 rounded bg-blue-100" /><div className="mt-4 h-4 w-1/2 rounded bg-slate-100" /><div className="mt-5 h-4 w-3/4 rounded bg-slate-100" /></div>
          <div className="h-16 rounded bg-slate-50" />
          <div className="h-20 rounded bg-slate-50" />
        </div>
      ))}
      <span className="sr-only">Loading your bookings…</span>
    </div>
  )
}

export default function BookingsPage() {
  const { signOut, user } = useAuth()
  const [bookings, setBookings] = useState([])
  const [page, setPage] = useState(1)
  const [hasNextPage, setHasNextPage] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [success, setSuccess] = useState('')
  const [cancellingId, setCancellingId] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')

    getMyBookings({ limit: PAGE_SIZE + 1, skip: (page - 1) * PAGE_SIZE })
      .then((result) => {
        if (!active) return
        setBookings(result.slice(0, PAGE_SIZE))
        setHasNextPage(result.length > PAGE_SIZE)
      })
      .catch((requestError) => {
        if (!active) return
        if (requestError.status === 401) {
          signOut()
          navigate('/login')
          return
        }
        setError(requestError.message || 'Your bookings could not be loaded. Please try again.')
        setHasNextPage(false)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => { active = false }
  }, [page, refreshKey])

  async function handleCancel(booking) {
    if (cancellingId) return
    const eventName = booking.event?.name || 'this event'
    if (!window.confirm(`Cancel your booking for ${eventName}?`)) return

    setCancellingId(booking.id)
    setActionError('')
    setSuccess('')
    try {
      const result = await cancelBooking(booking.id)
      setBookings((current) => current.map((item) => (
        item.id === result.id ? { ...item, status: result.status } : item
      )))
      setSuccess(`Booking ${result.id} has been cancelled.`)
      setRefreshKey((current) => current + 1)
    } catch (requestError) {
      if (requestError.status === 401) {
        signOut()
        navigate('/login')
        return
      }
      setActionError(cancellationError(requestError))
    } finally {
      setCancellingId(null)
    }
  }

  function retry() {
    setRefreshKey((current) => current + 1)
  }

  const confirmedCount = bookings.filter((booking) => booking.status === 'confirmed').length
  const pageTotal = bookings.reduce((total, booking) => total + Number(booking.total_price || 0), 0)

  return (
    <AppLayout activePath="/bookings">
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <section className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-r from-slate-950 via-blue-950 to-violet-900 px-6 py-8 text-white shadow-sm sm:px-9 sm:py-10">
          <img alt="" aria-hidden="true" className="absolute inset-y-0 right-0 -z-10 h-full w-2/3 object-cover object-center opacity-30" src="/images/event-categories/concert.svg" />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950 via-blue-950/85 to-violet-900/20" />
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-violet-200">Your account</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">My Bookings</h1>
          <p className="mt-3 text-sm leading-6 text-blue-50 sm:text-base">View and manage your event bookings, {user?.name}.</p>
        </section>

        {success && <p className="mt-6 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-900" role="status">{success}</p>}
        {actionError && <p className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800" role="alert">{actionError}</p>}

        {!loading && !error && bookings.length > 0 && (
          <section aria-label="Booking summary" className="mt-5 grid gap-4 sm:grid-cols-3">
            <article className="flex items-center gap-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
              <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xl font-bold text-violet-800">▦</span>
              <div><p className="text-2xl font-bold text-slate-900">{bookings.length}</p><p className="text-sm text-slate-600">Bookings on this page</p></div>
            </article>
            <article className="flex items-center gap-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
              <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-green-100 text-xl font-bold text-green-700">✓</span>
              <div><p className="text-2xl font-bold text-slate-900">{confirmedCount}</p><p className="text-sm text-slate-600">Confirmed on this page</p></div>
            </article>
            <article className="flex items-center gap-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
              <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-violet-100 text-xl font-bold text-violet-800">₹</span>
              <div><p className="text-2xl font-bold text-slate-900">{formatPrice(pageTotal)}</p><p className="text-sm text-slate-600">Booked total on this page</p></div>
            </article>
          </section>
        )}

        <section aria-busy={loading} aria-label="Your booking history" className="mt-8">
          {loading && <LoadingBookings />}
          {!loading && error && (
            <div className="rounded-2xl border border-red-200 bg-white px-6 py-8 text-center" role="alert">
              <h2 className="text-lg font-bold text-slate-900">Bookings could not be loaded</h2>
              <p className="mt-2 text-sm text-red-700">{error}</p>
              <div className="mt-5 flex justify-center gap-3">
                {page > 1 && <button className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" onClick={() => setPage((current) => Math.max(1, current - 1))} type="button">Previous page</button>}
                <button className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2" onClick={retry} type="button">Try again</button>
              </div>
            </div>
          )}
          {!loading && !error && bookings.length === 0 && (
            <div className="rounded-2xl border border-blue-100 bg-white px-6 py-12 text-center">
              <h2 className="text-lg font-bold text-slate-900">No bookings yet</h2>
              <p className="mt-2 text-sm text-slate-600">Your bookings will appear here.</p>
              <a className="mt-5 inline-flex rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2" href="/events">Browse events</a>
            </div>
          )}

          {!loading && !error && bookings.length > 0 && (
            <>
              <div className="overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
                <div className="flex flex-col gap-2 border-b border-blue-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <h2 className="text-lg font-bold text-slate-900">Your Bookings</h2>
                  <p aria-live="polite" className="text-sm text-slate-500">Showing {bookings.length} booking{bookings.length === 1 ? '' : 's'} · Page {page}</p>
                </div>
                <div className="divide-y divide-slate-100 px-4 sm:px-5">
                {bookings.map((booking) => {
                  const cancellable = canCancel(booking)
                  return (
                    <article className="grid min-w-0 grid-cols-1 gap-4 py-5 md:grid-cols-[minmax(160px,0.8fr)_minmax(0,1.3fr)] md:gap-5 lg:grid-cols-[220px_minmax(0,1.2fr)_150px_minmax(190px,0.9fr)] lg:items-center" key={booking.id}>
                      <CategoryImage category={booking.event?.category} className="aspect-[16/10] w-full rounded-xl" />
                      <div className="min-w-0">
                        <h3 className="break-words text-lg font-bold leading-snug text-slate-900">{booking.event?.name || 'Event details unavailable'}</h3>
                        <p className="mt-2 break-words text-sm text-slate-600">{booking.event?.venue || 'Venue unavailable'}</p>
                        <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-blue-700">{booking.event?.category || 'Event category unavailable'}</p>
                        <p className="mt-2 text-sm text-slate-700">Event: {booking.event?.event_date_time ? formatDate(booking.event.event_date_time) : 'Date unavailable'}</p>
                        <p className="mt-3 break-all text-xs text-slate-500">Booking ID: <span className="font-medium text-slate-700">{booking.id}</span></p>
                      </div>
                      <dl className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 md:col-span-2 md:grid-cols-4 lg:col-span-1 lg:grid-cols-1 lg:border-l lg:border-t-0 lg:py-2 lg:pl-5">
                        <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tickets</dt><dd className="mt-1 text-base font-semibold text-slate-900">{booking.ticket_quantity}</dd></div>
                        <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ticket price</dt><dd className="mt-1 break-words text-sm font-medium text-slate-800">{formatPrice(booking.ticket_price)}</dd></div>
                        <div className="col-span-2 md:col-span-1"><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total amount</dt><dd className="mt-1 break-words text-lg font-bold text-violet-800">{formatPrice(booking.total_price)}</dd></div>
                      </dl>
                      <div className="flex min-w-0 flex-col items-start gap-3 border-t border-slate-100 pt-4 md:col-span-2 md:flex-row md:items-center md:justify-between lg:col-span-1 lg:h-full lg:flex-col lg:items-stretch lg:justify-center lg:border-l lg:border-t-0 lg:py-2 lg:pl-5">
                        <div>
                          <span className={`inline-flex rounded-full px-3 py-1.5 text-sm font-bold ${booking.status === 'confirmed' ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-700'}`}>
                            {booking.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}
                          </span>
                          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Booked on</p>
                          <p className="mt-1 text-sm text-slate-800">{formatDate(booking.booking_date)}</p>
                        </div>
                        {cancellable && (
                          <button
                            className="min-h-11 w-full rounded-lg border border-violet-300 px-4 py-2 text-sm font-semibold text-violet-800 transition hover:bg-violet-50 focus:outline-none focus:ring-2 focus:ring-violet-600 focus:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
                            disabled={Boolean(cancellingId)}
                            onClick={() => handleCancel(booking)}
                            type="button"
                          >
                            {cancellingId === booking.id ? 'Cancelling…' : 'Cancel Booking'}
                          </button>
                        )}
                      </div>
                    </article>
                  )
                })}
                </div>
              </div>
              <aside className="mt-5 rounded-2xl border border-violet-100 bg-violet-50 px-5 py-4 text-sm text-violet-950">
                <p className="font-bold text-violet-800">Important information</p>
                <p className="mt-1">You can cancel a booking only before its event starts.</p>
              </aside>
              <nav aria-label="Booking history pages" className="mt-8 flex items-center justify-between border-t border-slate-200 pt-5">
                <button className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50" disabled={page === 1 || Boolean(cancellingId)} onClick={() => setPage((current) => Math.max(1, current - 1))} type="button">Previous</button>
                <span aria-live="polite" className="text-sm text-slate-600">Page {page}</span>
                <button className="min-h-11 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50" disabled={!hasNextPage || Boolean(cancellingId)} onClick={() => setPage((current) => current + 1)} type="button">Next</button>
              </nav>
            </>
          )}
        </section>
      </main>
    </AppLayout>
  )
}
