import { useEffect, useState } from 'react'
import { addEventSeats, createEvent, deleteEvent, getUpcomingEvents, updateEvent } from '../api/events.js'
import { useAuth } from '../auth/AuthContext.jsx'
import AppLayout from '../components/AppLayout.jsx'
import { navigate } from '../utils/navigation.js'

const EMPTY_FORM = {
  event_code: '',
  name: '',
  venue: '',
  category: 'concert',
  event_date_time: '',
  ticket_price: '',
  total_seats: '',
}
const CATEGORIES = ['concert', 'conference', 'sports', 'theatre']
const inputClass = 'mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100'

function formatDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date unavailable'
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function formatPrice(value) {
  return new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value)
}

function toLocalDateTime(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function apiErrorMessage(error) {
  if (error.status === 401) return 'Your session has expired. Please sign in again.'
  if (error.status === 403) return 'Administrator access is required for this action.'
  if (error.status === 409) return error.message || 'This change conflicts with existing event data.'
  if (error.status === 404) return 'This event could not be found. Refresh the event list and try again.'
  if (error.status === 503) return 'The event service is temporarily unavailable. Please try again shortly.'
  return error.message || 'The request could not be completed. Please try again.'
}

function LoadingEvents() {
  return (
    <div className="grid gap-4 lg:grid-cols-2" role="status" aria-label="Loading events">
      {[1, 2].map((item) => <div className="animate-pulse rounded-2xl border border-blue-100 bg-white p-6" key={item}><div className="h-5 w-40 rounded bg-blue-100" /><div className="mt-4 h-4 w-2/3 rounded bg-slate-100" /></div>)}
      <span className="sr-only">Loading events…</span>
    </div>
  )
}

export default function AdminEventsPage() {
  const { signOut, user } = useAuth()
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [formError, setFormError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState(EMPTY_FORM)
  const [editingEvent, setEditingEvent] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [addingSeatsId, setAddingSeatsId] = useState(null)
  const [seatAmounts, setSeatAmounts] = useState({})
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    if (user && user.role !== 'admin') navigate('/events')
  }, [user])

  useEffect(() => {
    if (user?.role !== 'admin') return undefined
    let active = true
    setLoading(true)
    setLoadError('')

    getUpcomingEvents({ limit: 100, skip: 0 })
      .then((result) => {
        if (active) setEvents(result)
      })
      .catch((error) => {
        if (!active) return
        if (error.status === 401) {
          signOut()
          navigate('/login')
          return
        }
        setLoadError(apiErrorMessage(error))
      })
      .finally(() => { if (active) setLoading(false) })

    return () => { active = false }
  }, [user, refreshKey])

  if (user?.role !== 'admin') {
    return <p className="p-8 text-center text-slate-600" role="status">Checking administrator access...</p>
  }

  function updateField(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
  }

  function resetForm() {
    setForm({ ...EMPTY_FORM })
    setEditingEvent(null)
    setFormError('')
  }

  function startEditing(event) {
    setEditingEvent(event)
    setForm({
      event_code: event.event_code,
      name: event.name,
      venue: event.venue,
      category: event.category,
      event_date_time: toLocalDateTime(event.event_date_time),
      ticket_price: String(event.ticket_price),
      total_seats: String(event.total_seats),
    })
    setFormError('')
    setNotice('')
    document.getElementById('event-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  async function submitForm(submitEvent) {
    submitEvent.preventDefault()
    setFormError('')
    setNotice('')

    const ticketPrice = Number(form.ticket_price)
    const totalSeats = Number(form.total_seats)
    const eventDate = new Date(form.event_date_time)
    if (!form.event_code.trim() || !form.name.trim() || !form.venue.trim() || !form.event_date_time) {
      setFormError('Complete all required fields before saving.')
      return
    }
    if (!Number.isFinite(ticketPrice) || ticketPrice < 0) {
      setFormError('Ticket price must be a valid amount of zero or more.')
      return
    }
    if (!Number.isSafeInteger(totalSeats) || totalSeats < 1) {
      setFormError('Total seats must be a positive whole number.')
      return
    }
    if (Number.isNaN(eventDate.getTime())) {
      setFormError('Enter a valid event date and time.')
      return
    }

    const payload = {
      event_code: form.event_code.trim(),
      name: form.name.trim(),
      venue: form.venue.trim(),
      category: form.category,
      event_date_time: eventDate.toISOString(),
      ticket_price: ticketPrice,
      total_seats: totalSeats,
    }

    setSubmitting(true)
    try {
      if (editingEvent) {
        await updateEvent(editingEvent.id, payload)
        setNotice('Event updated successfully.')
      } else {
        await createEvent(payload)
        setNotice('Event created successfully.')
      }
      resetForm()
      setRefreshKey((current) => current + 1)
    } catch (error) {
      if (error.status === 401) {
        signOut()
        navigate('/login')
        return
      }
      setFormError(apiErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  function updateSeatAmount(eventId, value) {
    setSeatAmounts((current) => ({ ...current, [eventId]: value }))
  }

  async function handleAddSeats(submitEvent, event) {
    submitEvent.preventDefault()
    const additionalSeats = Number(seatAmounts[event.id] ?? 1)
    if (!Number.isSafeInteger(additionalSeats) || additionalSeats < 1) {
      setActionError('Enter a positive whole number of additional seats.')
      return
    }

    setAddingSeatsId(event.id)
    setActionError('')
    setNotice('')
    try {
      const updated = await addEventSeats(event.id, additionalSeats)
      setNotice(`Added ${additionalSeats} seats to “${updated.name}”. ${updated.available_seats} seats are now available.`)
      setRefreshKey((current) => current + 1)
    } catch (error) {
      if (error.status === 401) {
        signOut()
        navigate('/login')
        return
      }
      setActionError(apiErrorMessage(error))
    } finally {
      setAddingSeatsId(null)
    }
  }
  async function removeEvent(event) {
    if (deletingId || !window.confirm(`Delete “${event.name}”? This action cannot be undone.`)) return
    setDeletingId(event.id)
    setNotice('')
    setActionError('')
    try {
      await deleteEvent(event.id)
      setNotice(`“${event.name}” was deleted.`)
      if (editingEvent?.id === event.id) resetForm()
      setRefreshKey((current) => current + 1)
    } catch (error) {
      if (error.status === 401) {
        signOut()
        navigate('/login')
        return
      }
      setActionError(apiErrorMessage(error))
    } finally {
      setDeletingId(null)
    }
  }

  if (user?.role !== 'admin') return null

  return (
    <AppLayout activePath="/admin">
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <section className="rounded-3xl bg-gradient-to-r from-blue-800 to-blue-600 px-6 py-7 text-white shadow-sm sm:px-9 sm:py-9">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-blue-100">Administrator tools</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Admin Events</h1>
          <p className="mt-3 text-sm leading-6 text-blue-50 sm:text-base">Create and manage upcoming events.</p>
        </section>

        {notice && <p className="mt-6 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-900" role="status">{notice}</p>}
        {actionError && <p className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800" role="alert">{actionError}</p>}
        {loadError && <p className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800" role="alert">{loadError}</p>}

        <section aria-labelledby="event-form-title" className="mt-7 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-6" id="event-form">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-xl font-bold text-slate-900" id="event-form-title">{editingEvent ? 'Edit event' : 'Create an event'}</h2>
              <p className="mt-1 text-sm text-slate-600">Enter the event details. Available seats are managed by the booking system.</p>
            </div>
            {editingEvent && <button className="self-start rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600" onClick={resetForm} type="button">Cancel edit</button>}
          </div>
          <form className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={submitForm}>
            <div><label className="text-sm font-semibold text-slate-700" htmlFor="event-code">Event code</label><input className={inputClass} id="event-code" maxLength="64" name="event_code" onChange={updateField} required value={form.event_code} /></div>
            <div><label className="text-sm font-semibold text-slate-700" htmlFor="event-name">Event name</label><input className={inputClass} id="event-name" maxLength="200" name="name" onChange={updateField} required value={form.name} /></div>
            <div><label className="text-sm font-semibold text-slate-700" htmlFor="event-venue">Venue</label><input className={inputClass} id="event-venue" maxLength="200" name="venue" onChange={updateField} required value={form.venue} /></div>
            <div><label className="text-sm font-semibold text-slate-700" htmlFor="event-category">Category</label><select className={inputClass} id="event-category" name="category" onChange={updateField} required value={form.category}>{CATEGORIES.map((category) => <option key={category} value={category}>{category[0].toUpperCase() + category.slice(1)}</option>)}</select></div>
            <div><label className="text-sm font-semibold text-slate-700" htmlFor="event-date-time">Event date and time</label><input className={inputClass} id="event-date-time" name="event_date_time" onChange={updateField} required type="datetime-local" value={form.event_date_time} /></div>
            <div><label className="text-sm font-semibold text-slate-700" htmlFor="ticket-price">Ticket price</label><input className={inputClass} id="ticket-price" min="0" name="ticket_price" onChange={updateField} required step="any" type="number" value={form.ticket_price} /></div>
            <div><label className="text-sm font-semibold text-slate-700" htmlFor="total-seats">Total seats</label><input className={inputClass} id="total-seats" min="1" name="total_seats" onChange={updateField} required step="1" type="number" value={form.total_seats} /><p className="mt-1 text-xs text-slate-500">When editing, the backend adjusts availability and prevents reducing below booked tickets.</p></div>
            <div className="flex items-end"><button className="min-h-11 w-full rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:cursor-wait disabled:opacity-60" disabled={submitting || Boolean(addingSeatsId) || Boolean(deletingId)} type="submit">{submitting ? 'Saving…' : editingEvent ? 'Save changes' : 'Create event'}</button></div>
            {formError && <p className="sm:col-span-2 lg:col-span-4" role="alert"><span className="text-sm font-medium text-red-700">{formError}</span></p>}
          </form>
        </section>

        <section aria-busy={loading} aria-labelledby="events-list-title" className="mt-9">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div><h2 className="text-xl font-bold text-slate-900" id="events-list-title">Upcoming events</h2><p className="mt-1 text-sm text-slate-600">The current event API returns upcoming events only.</p></div>
            <button className="self-start rounded-lg border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-600" disabled={loading} onClick={() => setRefreshKey((current) => current + 1)} type="button">{loading ? 'Loading…' : 'Refresh events'}</button>
          </div>
          {loading && <LoadingEvents />}
          {!loading && loadError && <div className="rounded-2xl border border-red-200 bg-white px-6 py-8 text-center" role="alert"><p className="text-sm text-red-700">{loadError}</p><button className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white" onClick={() => setRefreshKey((current) => current + 1)} type="button">Try again</button></div>}
          {!loading && !loadError && events.length === 0 && <div className="rounded-2xl border border-blue-100 bg-white px-6 py-12 text-center"><h3 className="text-lg font-bold text-slate-900">No upcoming events</h3><p className="mt-2 text-sm text-slate-600">Create an event above to get started.</p></div>}
          {!loading && !loadError && events.length > 0 && (
            <div className="grid gap-4 lg:grid-cols-2">
              {events.map((event) => (
                <article className="rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-6" key={event.id}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div><p className="text-xs font-semibold uppercase tracking-wide text-blue-800">{event.category} · {event.event_code}</p><h3 className="mt-2 text-lg font-bold text-slate-900">{event.name}</h3><p className="mt-1 text-sm text-slate-600">{event.venue}</p></div>
                    <p className="text-sm font-semibold text-slate-700">{formatDate(event.event_date_time)}</p>
                  </div>
                  <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
                    <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ticket price</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{formatPrice(event.ticket_price)}</dd></div>
                    <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total seats</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{event.total_seats}</dd></div>
                    <div><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Available seats</dt><dd className="mt-1 text-sm font-semibold text-slate-900">{event.available_seats}</dd></div>
                  </dl>
                  <form className="mt-5 border-t border-slate-100 pt-4" onSubmit={(submitEvent) => handleAddSeats(submitEvent, event)}>
                    <label className="text-sm font-semibold text-slate-700" htmlFor={`add-seats-${event.id}`}>Add seats</label>
                    <p className="mt-1 text-xs text-slate-500">Current available seats: {event.available_seats}</p>
                    <div className="mt-2 flex flex-col gap-3 sm:flex-row">
                      <input
                        className="min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:max-w-40"
                        id={`add-seats-${event.id}`}
                        min="1"
                        onChange={(inputEvent) => updateSeatAmount(event.id, inputEvent.target.value)}
                        required
                        step="1"
                        type="number"
                        value={seatAmounts[event.id] ?? '1'}
                      />
                      <button className="min-h-10 rounded-lg border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:cursor-wait disabled:opacity-60" disabled={Boolean(addingSeatsId) || submitting || Boolean(deletingId)} type="submit">
                        {addingSeatsId === event.id ? 'Adding seats…' : 'Add seats'}
                      </button>
                    </div>
                  </form>
                  <div className="mt-5 flex flex-wrap gap-3 border-t border-slate-100 pt-4">
                    <button className="min-h-10 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:opacity-50" disabled={submitting || Boolean(deletingId) || Boolean(addingSeatsId)} onClick={() => startEditing(event)} type="button">Edit</button>
                    <button className="min-h-10 rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-600 focus:ring-offset-2 disabled:opacity-50" disabled={Boolean(deletingId) || submitting || Boolean(addingSeatsId)} onClick={() => removeEvent(event)} type="button">{deletingId === event.id ? 'Deleting…' : 'Delete'}</button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </AppLayout>
  )
}
