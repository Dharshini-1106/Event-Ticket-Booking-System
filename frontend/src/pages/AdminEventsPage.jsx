import { useEffect, useMemo, useState } from 'react'
import { addEventSeats, deleteEvent, getAllAdminEvents } from '../api/events.js'
import { useAuth } from '../auth/AuthContext.jsx'
import AdminLayout from '../components/AdminLayout.jsx'
import CategoryImage from '../components/CategoryImage.jsx'
import { EVENT_CATEGORIES } from '../constants/eventCategories.js'
import { navigate } from '../utils/navigation.js'

const PAGE_SIZE = 10
const inputClass = 'min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'

function formatDate(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}
function formatTime(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Time unavailable' : new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).format(date)
}
function formatPrice(value) {
  return new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

function matchesFilters(event, filters) {
  const search = filters.name.trim().toLowerCase()
  if (search && !`${event.name} ${event.event_code}`.toLowerCase().includes(search)) return false
  if (filters.venue.trim() && !event.venue.toLowerCase().includes(filters.venue.trim().toLowerCase())) return false
  if (filters.category && event.category !== filters.category) return false
  const eventTime = new Date(event.event_date_time).getTime()
  if (filters.date_from && eventTime < new Date(`${filters.date_from}T00:00:00`).getTime()) return false
  if (filters.date_to && eventTime > new Date(`${filters.date_to}T23:59:59.999`).getTime()) return false
  if (filters.min_price !== '' && event.ticket_price < Number(filters.min_price)) return false
  if (filters.max_price !== '' && event.ticket_price > Number(filters.max_price)) return false
  return true
}

function SeatBadge({ seats }) {
  return <span className="inline-flex min-w-16 justify-center rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">{seats.toLocaleString()}</span>
}

export default function AdminEventsPage() {
  const { signOut } = useAuth()
  const [events, setEvents] = useState([])
  const [filters, setFilters] = useState({ name: '', venue: '', category: '', date_from: '', date_to: '', min_price: '', max_price: '' })
  const [activeFilters, setActiveFilters] = useState({ name: '', venue: '', category: '', date_from: '', date_to: '', min_price: '', max_price: '' })
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [seatEvent, setSeatEvent] = useState(null)
  const [seatValue, setSeatValue] = useState('1')
  const [savingSeats, setSavingSeats] = useState(false)
  const [deletingId, setDeletingId] = useState(null)

  useEffect(() => {
    const savedNotice = sessionStorage.getItem('admin_event_notice')
    if (savedNotice) { setNotice(savedNotice); sessionStorage.removeItem('admin_event_notice') }
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    getAllAdminEvents().then((results) => {
      if (active) setEvents(results)
    }).catch((requestError) => {
      if (!active) return
      if (requestError.status === 401) { signOut(); navigate('/login'); return }
      setLoadError(requestError.message || 'Events could not be loaded.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refreshKey, signOut])

  const filteredEvents = useMemo(() => events.filter((event) => matchesFilters(event, activeFilters)), [events, activeFilters])
  const pageCount = Math.max(1, Math.ceil(filteredEvents.length / PAGE_SIZE))
  const visibleEvents = filteredEvents.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  useEffect(() => {
    if (page > pageCount) setPage(pageCount)
  }, [page, pageCount])

  function updateFilter(event) {
    setFilters((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  function applyFilters(event) {
    event.preventDefault()
    setActionError('')
    if (filters.date_from && filters.date_to && filters.date_from > filters.date_to) {
      setActionError('The start date must be on or before the end date.')
      return
    }
    if (filters.min_price !== '' && filters.max_price !== '' && Number(filters.min_price) > Number(filters.max_price)) {
      setActionError('The minimum price cannot exceed the maximum price.')
      return
    }
    setActiveFilters({ ...filters })
    setPage(1)
  }

  function clearFilters() {
    const empty = { name: '', venue: '', category: '', date_from: '', date_to: '', min_price: '', max_price: '' }
    setFilters(empty)
    setActiveFilters(empty)
    setActionError('')
    setPage(1)
  }

  async function removeEvent(event) {
    if (deletingId || !window.confirm(`Delete "${event.name}"? This action cannot be undone.`)) return
    setDeletingId(event.id)
    setActionError('')
    setNotice('')
    try {
      await deleteEvent(event.id)
      setNotice(`"${event.name}" was deleted.`)
      setRefreshKey((key) => key + 1)
    } catch (requestError) {
      if (requestError.status === 401) { signOut(); navigate('/login'); return }
      setActionError(requestError.message || 'The event could not be deleted.')
    } finally {
      setDeletingId(null)
    }
  }

  async function submitSeats(event) {
    event.preventDefault()
    const amount = Number(seatValue)
    if (!Number.isSafeInteger(amount) || amount < 1) {
      setActionError('Additional seats must be a positive whole number.')
      return
    }
    setSavingSeats(true)
    setActionError('')
    setNotice('')
    try {
      const updated = await addEventSeats(seatEvent.id, amount)
      setNotice(`Added ${amount} seats to "${updated.name}".`)
      setSeatEvent(null)
      setSeatValue('1')
      setRefreshKey((key) => key + 1)
    } catch (requestError) {
      if (requestError.status === 401) { signOut(); navigate('/login'); return }
      setActionError(requestError.message || 'Seats could not be added.')
    } finally {
      setSavingSeats(false)
    }
  }

  return (
    <AdminLayout activePath="/admin/events">
      <div className="mx-auto max-w-7xl space-y-5">
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:p-6">
          <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-indigo-600">Event management</p><h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-950">Manage Events</h2><p className="mt-1 text-sm text-slate-500">Browse, update, and manage all events.</p></div>
          <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2" onClick={() => navigate('/admin/events/add')} type="button"><span aria-hidden="true" className="text-lg">+</span> Add New Event</button>
        </section>

        {notice && <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900" role="status">{notice}</p>}
        {actionError && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800" role="alert">{actionError}</p>}

        <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm sm:p-5">
          <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-7" onSubmit={applyFilters}>
            <label className="text-xs font-semibold text-slate-600 xl:col-span-2">Search name or code<input className={inputClass + ' mt-1.5'} name="name" onChange={updateFilter} placeholder="Search events..." value={filters.name} /></label>
            <label className="text-xs font-semibold text-slate-600">Venue<input className={inputClass + ' mt-1.5'} name="venue" onChange={updateFilter} placeholder="Any venue" value={filters.venue} /></label>
            <label className="text-xs font-semibold text-slate-600">Category<select className={inputClass + ' mt-1.5'} name="category" onChange={updateFilter} value={filters.category}><option value="">All categories</option>{EVENT_CATEGORIES.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}</select></label>
            <label className="text-xs font-semibold text-slate-600">From<input className={inputClass + ' mt-1.5'} name="date_from" onChange={updateFilter} type="date" value={filters.date_from} /></label>
            <label className="text-xs font-semibold text-slate-600">To<input className={inputClass + ' mt-1.5'} name="date_to" onChange={updateFilter} type="date" value={filters.date_to} /></label>
            <div className="grid grid-cols-2 gap-2 sm:col-span-2 xl:col-span-1"><label className="text-xs font-semibold text-slate-600">Min price<input className={inputClass + ' mt-1.5'} min="0" name="min_price" onChange={updateFilter} placeholder="Any" step="any" type="number" value={filters.min_price} /></label><label className="text-xs font-semibold text-slate-600">Max price<input className={inputClass + ' mt-1.5'} min="0" name="max_price" onChange={updateFilter} placeholder="Any" step="any" type="number" value={filters.max_price} /></label></div>
            <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-7 xl:justify-end"><button className="min-h-10 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800" type="submit">Search events</button><button className="min-h-10 rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-50" onClick={clearFilters} type="button">Clear filters</button></div>
          </form>
        </section>

        {loadError && <div className="rounded-2xl border border-rose-200 bg-white p-5" role="alert"><p className="text-sm text-rose-800">{loadError}</p><button className="mt-3 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white" onClick={() => setRefreshKey((key) => key + 1)} type="button">Try again</button></div>}

        <section aria-busy={loading} className="overflow-hidden rounded-2xl border border-indigo-100 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5"><div><h3 className="font-bold text-slate-950">All Events</h3><p className="mt-1 text-xs text-slate-500">{loading ? 'Loading event records...' : `Showing ${visibleEvents.length ? (page - 1) * PAGE_SIZE + 1 : 0}-${Math.min(page * PAGE_SIZE, filteredEvents.length)} of ${filteredEvents.length} events`}</p></div><span className="rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700">{events.length.toLocaleString()} total</span></div>
          {loading && <div className="p-10 text-center text-sm text-slate-500" role="status">Loading event records...</div>}
          {!loading && !loadError && filteredEvents.length === 0 && <div className="p-10 text-center"><span aria-hidden="true" className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 font-bold text-indigo-700">EV</span><h3 className="mt-3 font-semibold text-slate-900">No matching events</h3><p className="mt-1 text-sm text-slate-600">Try adjusting your filters or add a new event.</p></div>}
          {!loading && !loadError && visibleEvents.length > 0 && <div className="overflow-x-auto"><table className="w-full min-w-[870px] border-collapse text-left text-sm">
            <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Event</th><th className="px-3 py-3">Category</th><th className="px-3 py-3">Date &amp; Time</th><th className="px-3 py-3">Price</th><th className="px-3 py-3">Available Seats</th><th className="px-4 py-3 text-right">Actions</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{visibleEvents.map((event) => <tr className="transition hover:bg-indigo-50/40" key={event.id}>
              <td className="px-4 py-3"><div className="flex min-w-64 items-center gap-3"><CategoryImage category={event.category} className="h-14 w-20 shrink-0 rounded-lg" /><div className="min-w-0"><p className="truncate text-xs font-bold text-indigo-700">{event.event_code}</p><p className="mt-0.5 max-w-56 truncate font-bold text-slate-950">{event.name}</p><p className="mt-0.5 max-w-56 truncate text-xs text-slate-500">{event.venue}</p></div></div></td>
              <td className="px-3 py-3"><span className="inline-flex rounded-full bg-violet-50 px-2.5 py-1 text-xs font-bold capitalize text-violet-800">{event.category}</span></td>
              <td className="whitespace-nowrap px-3 py-3"><p className="font-semibold text-slate-800">{formatDate(event.event_date_time)}</p><p className="mt-0.5 text-xs text-slate-500">{formatTime(event.event_date_time)}</p></td>
              <td className="whitespace-nowrap px-3 py-3 font-semibold text-slate-800">{formatPrice(event.ticket_price)}</td><td className="px-3 py-3"><SeatBadge seats={event.available_seats} /></td>
              <td className="px-4 py-3"><div className="flex justify-end gap-2"><button aria-label={`Edit ${event.name}`} className="rounded-lg bg-blue-50 px-2.5 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100" onClick={() => navigate('/admin/events/edit/' + encodeURIComponent(event.id))} type="button">Edit</button><button aria-label={`Add seats to ${event.name}`} className="rounded-lg bg-violet-50 px-2.5 py-2 text-xs font-bold text-violet-800 hover:bg-violet-100" onClick={() => { setSeatEvent(event); setSeatValue('1'); setActionError('') }} type="button">+ Seats</button><button aria-label={`Delete ${event.name}`} className="rounded-lg bg-rose-50 px-2.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50" disabled={Boolean(deletingId)} onClick={() => removeEvent(event)} type="button">{deletingId === event.id ? '...' : 'Delete'}</button></div></td>
            </tr>)}</tbody>
          </table></div>}
          {!loading && !loadError && filteredEvents.length > 0 && <nav aria-label="Event pages" className="flex items-center justify-between border-t border-slate-100 px-4 py-4 sm:px-5"><p className="text-xs text-slate-500">Page {page} of {pageCount}</p><div className="flex gap-2"><button className="min-h-9 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} type="button">Previous</button><button className="min-h-9 rounded-lg bg-indigo-700 px-3 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-40" disabled={page >= pageCount} onClick={() => setPage((current) => current + 1)} type="button">Next</button></div></nav>}
        </section>
      </div>

      {seatEvent && <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingSeats) setSeatEvent(null) }}>
        <section aria-labelledby="add-seats-title" aria-modal="true" className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl" role="dialog">
          <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5"><div><span aria-hidden="true" className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 font-black text-violet-700">+</span><h2 className="mt-3 text-xl font-extrabold text-slate-950" id="add-seats-title">Add Seats</h2><p className="mt-1 text-sm text-slate-500">Increase the capacity for this event.</p></div><button aria-label="Close" className="rounded-lg px-2 py-1 text-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700" disabled={savingSeats} onClick={() => setSeatEvent(null)} type="button">×</button></div>
          <div className="mx-6 mt-5 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3"><CategoryImage category={seatEvent.category} className="h-14 w-20 shrink-0 rounded-lg" /><div className="min-w-0"><p className="truncate text-xs font-bold text-indigo-700">{seatEvent.event_code}</p><p className="truncate text-sm font-bold text-slate-950">{seatEvent.name}</p><p className="mt-0.5 text-xs text-slate-500">Available now: {seatEvent.available_seats}</p></div></div>
          <form className="space-y-5 p-6" onSubmit={submitSeats}><label className="block text-sm font-semibold text-slate-700" htmlFor="additional-seats">Additional seats<input autoFocus className={inputClass + ' mt-1.5'} id="additional-seats" min="1" onChange={(event) => setSeatValue(event.target.value)} required step="1" type="number" value={seatValue} /></label><div className="flex justify-end gap-3"><button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" disabled={savingSeats} onClick={() => setSeatEvent(null)} type="button">Cancel</button><button className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-800 disabled:opacity-50" disabled={savingSeats} type="submit">{savingSeats ? 'Adding...' : '+ Add Seats'}</button></div></form>
        </section>
      </div>}
    </AdminLayout>
  )
}