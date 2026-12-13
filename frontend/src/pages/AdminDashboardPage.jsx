import { useCallback, useEffect, useState } from 'react'
import { getAdminDashboard, getAllAdminEvents } from '../api/events.js'
import { useAuth } from '../auth/AuthContext.jsx'
import AdminLayout from '../components/AdminLayout.jsx'
import CategoryImage from '../components/CategoryImage.jsx'
import { navigate } from '../utils/navigation.js'

function formatDate(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}
function formatPrice(value) {
  return new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

function StatCard({ label, value, tone, icon, loading }) {
  return (
    <article className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm shadow-indigo-950/[0.03] sm:p-5">
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className={'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-lg font-black ' + tone}>{icon}</span>
        <div className="min-w-0"><p className="text-xs font-semibold text-slate-500 sm:text-sm">{label}</p>{loading ? <div className="mt-2 h-7 w-16 animate-pulse rounded bg-slate-100" /> : <p className="mt-1 text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">{Number(value || 0).toLocaleString()}</p>}</div>
      </div>
    </article>
  )
}

function ActionLink({ href, children, secondary = false }) {
  return <a className={'inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2.5 text-sm font-bold transition focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 ' + (secondary ? 'border border-white/40 bg-white/10 text-white hover:bg-white/20' : 'bg-white text-indigo-800 shadow-sm hover:bg-indigo-50')}
    href={href} onClick={(event) => { event.preventDefault(); navigate(href) }}>{children}</a>
}

export default function AdminDashboardPage() {
  const { user, signOut } = useAuth()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const load = useCallback(async (active) => {
    setLoading(true)
    setError('')
    try {
      const [statistics, events] = await Promise.all([getAdminDashboard(), getAllAdminEvents()])
      if (!active()) return
      const now = Date.now()
      const upcoming = events.filter((event) => new Date(event.event_date_time).getTime() > now)
        .sort((first, second) => new Date(first.event_date_time) - new Date(second.event_date_time))
      setData({
        totalUsers: statistics.total_users,
        totalEvents: statistics.total_events,
        upcomingEvents: statistics.upcoming_events,
        totalBookings: statistics.total_bookings,
        availableSeats: events.reduce((sum, event) => sum + event.available_seats, 0),
        upcoming: upcoming.slice(0, 4),
      })
    } catch (requestError) {
      if (!active()) return
      if (requestError.status === 401) { signOut(); navigate('/login'); return }
      setError(requestError.message || 'Dashboard data could not be loaded.')
    } finally {
      if (active()) setLoading(false)
    }
  }, [signOut])

  useEffect(() => {
    let active = true
    load(() => active)
    return () => { active = false }
  }, [load, refreshKey])

  return (
    <AdminLayout activePath="/admin">
      <div className="mx-auto max-w-7xl space-y-6">
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-700 via-violet-700 to-blue-700 px-6 py-7 text-white shadow-lg shadow-indigo-900/15 sm:px-8 sm:py-8">
          <div aria-hidden="true" className="absolute -right-12 -top-20 h-64 w-64 rounded-full border-[34px] border-white/10" />
          <div aria-hidden="true" className="absolute right-24 top-8 hidden rotate-[-12deg] rounded-2xl border border-white/30 bg-white/15 px-5 py-4 text-4xl font-black text-white/80 shadow-xl backdrop-blur sm:block">TICKET</div>
          <div className="relative max-w-2xl"><p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-100">Your event workspace</p><h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Welcome back, {user?.name || 'Administrator'}</h2><p className="mt-2 max-w-xl text-sm leading-6 text-indigo-50 sm:text-base">Manage your events, seat capacity, and schedules from one place.</p><div className="mt-5 flex flex-wrap gap-3"><ActionLink href="/admin/events/add">+ Add New Event</ActionLink><ActionLink href="/admin/events" secondary>View All Events</ActionLink></div></div>
        </section>

        <section aria-label="Administration statistics" aria-busy={loading} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 sm:gap-4">
          <StatCard icon="US" label="Total Registered Users" loading={loading} tone="bg-fuchsia-50 text-fuchsia-700" value={data?.totalUsers} />
          <StatCard icon="EV" label="Total Events" loading={loading} tone="bg-violet-50 text-violet-700" value={data?.totalEvents} />
          <StatCard icon="UP" label="Upcoming Events" loading={loading} tone="bg-blue-50 text-blue-700" value={data?.upcomingEvents} />
          <StatCard icon="SE" label="Total Available Seats" loading={loading} tone="bg-teal-50 text-teal-700" value={data?.availableSeats} />
          <StatCard icon="BK" label="Total Bookings" loading={loading} tone="bg-amber-50 text-amber-700" value={data?.totalBookings} />
        </section>

        {error && <div className="rounded-2xl border border-rose-200 bg-white p-5" role="alert"><p className="font-semibold text-rose-800">Dashboard unavailable</p><p className="mt-1 text-sm text-rose-700">{error}</p><button className="mt-4 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800" onClick={() => setRefreshKey((key) => key + 1)} type="button">Try again</button></div>}

        <section className="overflow-hidden rounded-2xl border border-indigo-100 bg-white shadow-sm shadow-indigo-950/[0.03]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6"><div><p className="text-xs font-bold uppercase tracking-[0.13em] text-indigo-600">Event management</p><h2 className="mt-1 text-lg font-bold text-slate-950">Upcoming Events</h2></div><a className="text-sm font-bold text-indigo-700 hover:text-indigo-900" href="/admin/events" onClick={(event) => { event.preventDefault(); navigate('/admin/events') }}>View all events <span aria-hidden="true">-&gt;</span></a></div>
          {loading && <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4">{[1, 2, 3, 4].map((item) => <div aria-hidden="true" className="h-56 animate-pulse rounded-2xl bg-slate-100" key={item} />)}</div>}
          {!loading && !error && data?.upcoming.length > 0 && <div className="grid gap-4 p-5 sm:grid-cols-2 xl:grid-cols-4 sm:p-6">{data.upcoming.map((event) => <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:shadow-md" key={event.id}><CategoryImage category={event.category} className="h-32 w-full" /><div className="p-4"><p className="text-xs font-bold uppercase tracking-wide text-indigo-600">{event.category}</p><h3 className="mt-1 line-clamp-1 font-bold text-slate-950">{event.name}</h3><p className="mt-1 truncate text-xs text-slate-500">{event.venue}</p><p className="mt-3 text-xs font-semibold text-slate-700">{formatDate(event.event_date_time)}</p><p className="mt-2 text-xs text-slate-500">{event.available_seats.toLocaleString()} seats available <span className="float-right font-semibold text-slate-800">{formatPrice(event.ticket_price)}</span></p></div></article>)}</div>}
          {!loading && !error && data?.upcoming.length === 0 && <div className="px-6 py-10 text-center"><h3 className="font-semibold text-slate-900">No upcoming events</h3><p className="mt-1 text-sm text-slate-600">Add an event to start building your schedule.</p><button className="mt-4 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white" onClick={() => navigate('/admin/events/add')} type="button">Add New Event</button></div>}
        </section>
      </div>
    </AdminLayout>
  )
}
