import { useState } from 'react'
import CategoryImage from './CategoryImage.jsx'
import { EVENT_CATEGORIES } from '../constants/eventCategories.js'

const categories = ['concert', 'conference', 'sports', 'theatre']
const inputClass = 'mt-1.5 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'

function localDateParts(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return { date: '', time: '' }
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString()
  return { date: local.slice(0, 10), time: local.slice(11, 16) }
}

function initialForm(event) {
  const dateParts = event ? localDateParts(event.event_date_time) : { date: '', time: '' }
  return { event_code: event?.event_code || '', name: event?.name || '', venue: event?.venue || '',
    category: event?.category || 'concert', event_date: dateParts.date, event_time: dateParts.time,
    ticket_price: event ? String(event.ticket_price) : '', total_seats: event ? String(event.total_seats) : '' }
}

function EventArtwork({ event }) {
  if (event) return <CategoryImage category={event.category} className="h-48 w-full rounded-2xl" />
  return <div aria-hidden="true" className="relative flex h-48 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-700 via-violet-700 to-blue-600"><div className="absolute -right-8 -top-12 h-40 w-40 rounded-full border-[20px] border-white/10" /><div className="rotate-[-8deg] rounded-xl border border-white/40 bg-white/15 px-7 py-5 text-center text-white shadow-xl backdrop-blur"><span className="block text-xs font-bold tracking-[0.2em] text-indigo-100">EVENT</span><span className="mt-1 block text-3xl font-black">TICKET</span></div></div>
}

export default function AdminEventForm({ initialEvent = null, submitting = false, error = '', onSubmit, onCancel }) {
  const [form] = useState(() => initialForm(initialEvent))
  const originalDateTime = initialEvent ? localDateParts(initialEvent.event_date_time) : null

  function submit(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget).entries())
    const price = Number(values.ticket_price)
    const seats = Number(values.total_seats)
    const eventDate = new Date(values.event_date + 'T' + values.event_time)
    const dateChanged = !originalDateTime || values.event_date !== originalDateTime.date || values.event_time !== originalDateTime.time

    if (!values.event_code.trim() || !values.name.trim() || !values.venue.trim() || !values.event_date || !values.event_time) return onSubmit(null, 'Complete all required fields.')
    if (!Number.isFinite(price) || price <= 0) return onSubmit(null, 'Ticket price must be greater than zero.')
    if (!Number.isSafeInteger(seats) || seats < 1) return onSubmit(null, 'Total seats must be a positive whole number.')
    if (Number.isNaN(eventDate.getTime())) return onSubmit(null, 'Enter a valid event date and time.')
    if (dateChanged && eventDate.getTime() <= Date.now()) return onSubmit(null, 'Choose a future event date and time.')

    onSubmit({
      event_code: values.event_code.trim(), name: values.name.trim(), venue: values.venue.trim(),
      category: values.category, event_date_time: eventDate.toISOString(), ticket_price: price, total_seats: seats,
    })
  }

  return (
    <form className="grid gap-6 xl:grid-cols-[230px_minmax(0,1fr)]" noValidate onSubmit={submit}>
      <aside className="space-y-4">
        <EventArtwork event={initialEvent} />
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4"><p className="text-sm font-bold text-indigo-950">{initialEvent ? 'Update event details' : 'Create a great experience'}</p><p className="mt-1.5 text-xs leading-5 text-indigo-900/75">{initialEvent ? 'Keep the event information current for attendees.' : 'Add clear event details, pricing, and ticket capacity.'}</p></div>
        {initialEvent && <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Current availability</p><p className="mt-1 text-2xl font-extrabold text-indigo-800">{initialEvent.available_seats.toLocaleString()}</p><p className="text-xs text-slate-500">Seats currently available</p></div>}
      </aside>

      <div className="min-w-0">
        <div className="mb-5"><p className="text-xs font-bold uppercase tracking-[0.14em] text-indigo-600">Event details</p><p className="mt-1 text-sm text-slate-500">Fields marked with <span className="font-bold text-rose-600">*</span> are required.</p></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="text-sm font-semibold text-slate-700" htmlFor="event-code">Event Code <span className="text-rose-600">*</span></label><input className={inputClass} defaultValue={form.event_code} id="event-code" maxLength="64" name="event_code" placeholder="e.g. EVT005" required /></div>
          <div><label className="text-sm font-semibold text-slate-700" htmlFor="event-name">Event Name <span className="text-rose-600">*</span></label><input className={inputClass} defaultValue={form.name} id="event-name" maxLength="200" name="name" placeholder="e.g. Summer Concert" required /></div>
          <div><label className="text-sm font-semibold text-slate-700" htmlFor="event-venue">Venue <span className="text-rose-600">*</span></label><input className={inputClass} defaultValue={form.venue} id="event-venue" maxLength="200" name="venue" placeholder="Event venue" required /></div>
          <div><label className="text-sm font-semibold text-slate-700" htmlFor="event-category">Category <span className="text-rose-600">*</span></label><select className={inputClass} defaultValue={form.category} id="event-category" name="category">{EVENT_CATEGORIES.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}</select></div>
          <div><label className="text-sm font-semibold text-slate-700" htmlFor="event-date">Event Date <span className="text-rose-600">*</span></label><input className={inputClass} defaultValue={form.event_date} id="event-date" name="event_date" required type="date" /></div>
          <div><label className="text-sm font-semibold text-slate-700" htmlFor="event-time">Event Time <span className="text-rose-600">*</span></label><input className={inputClass} defaultValue={form.event_time} id="event-time" name="event_time" required type="time" /></div>
          <div><label className="text-sm font-semibold text-slate-700" htmlFor="ticket-price">Ticket Price <span className="text-rose-600">*</span></label><input className={inputClass} defaultValue={form.ticket_price} id="ticket-price" min="0.01" name="ticket_price" placeholder="0.00" required step="any" type="number" /><p className="mt-1 text-xs text-slate-500">Enter a positive ticket price.</p></div>
          <div><label className="text-sm font-semibold text-slate-700" htmlFor="total-seats">Total Seats <span className="text-rose-600">*</span></label><input className={inputClass} defaultValue={form.total_seats} id="total-seats" min="1" name="total_seats" placeholder="e.g. 300" required step="1" type="number" /><p className="mt-1 text-xs text-slate-500">Seat capacity changes preserve booked tickets.</p></div>
        </div>
        {error && <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}
        <div className="mt-6 flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end"><button className="min-h-11 rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" disabled={submitting} onClick={onCancel} type="button">Cancel</button><button className="min-h-11 rounded-xl bg-indigo-700 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-800 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-wait disabled:opacity-60" disabled={submitting} type="submit">{submitting ? 'Saving...' : initialEvent ? 'Save Changes' : 'Save Event'}</button></div>
      </div>
    </form>
  )
}