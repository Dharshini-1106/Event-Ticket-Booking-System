import { useState } from 'react'
import { bookEvent } from '../api/events.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { navigate } from '../utils/navigation.js'

function formatEventDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date to be announced'

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function formatPrice(value) {
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

function getBookingError(error) {
  if (error.status === 404) return 'This event is no longer available. Refresh the event list and try again.'
  if (error.status === 409) return error.message || 'The requested tickets are no longer available.'
  if (error.status === 422) return 'Enter a whole number of tickets greater than zero.'
  if (error.status === 503) return 'The booking service is temporarily unavailable. Please try again shortly.'
  return error.message || 'Your booking could not be completed. Please try again.'
}

export default function EventCard({ event, booking, onBookingSuccess }) {
  const { signOut } = useAuth()
  const [quantity, setQuantity] = useState('1')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const eventHasStarted = new Date(event.event_date_time).getTime() <= Date.now()
  const seatsUnavailable = event.available_seats < 1
  const numericQuantity = Number(quantity)
  const invalidQuantity = !Number.isInteger(numericQuantity) || numericQuantity < 1
  const exceedsAvailability = !invalidQuantity && numericQuantity > event.available_seats

  async function submitBooking(submitEvent) {
    submitEvent.preventDefault()
    setError('')

    if (invalidQuantity) {
      setError('Enter a whole number of tickets greater than zero.')
      return
    }
    if (exceedsAvailability) {
      setError(`Only ${event.available_seats} ticket${event.available_seats === 1 ? '' : 's'} currently available.`)
      return
    }
    if (eventHasStarted) {
      setError('Booking is closed because this event has already started.')
      return
    }

    setSubmitting(true)
    try {
      const result = await bookEvent(event.id, numericQuantity)
      onBookingSuccess(result)
    } catch (requestError) {
      if (requestError.status === 401) {
        signOut()
        navigate('/login')
        return
      }
      setError(getBookingError(requestError))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <article aria-labelledby={`event-${event.id}`} className="flex h-full flex-col rounded-2xl border border-blue-100 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-blue-800">{event.category}</span>
        <span className="text-right text-xs font-medium text-slate-500">{event.event_code}</span>
      </div>

      <h2 id={`event-${event.id}`} className="mt-4 text-xl font-bold leading-snug text-slate-900">{event.name}</h2>
      <p className="mt-2 text-sm text-slate-600">{event.venue}</p>

      <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-slate-100 pt-5">
        <div className="col-span-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Date and time</dt>
          <dd className="mt-1 text-sm font-medium text-slate-800"><time dateTime={event.event_date_time}>{formatEventDate(event.event_date_time)}</time></dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ticket price</dt>
          <dd className="mt-1 text-sm font-semibold text-slate-900">{formatPrice(event.ticket_price)}</dd>
        </div>
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Available seats</dt>
          <dd className="mt-1 text-sm font-semibold text-slate-900">{event.available_seats}</dd>
        </div>
      </dl>

      {booking ? (
        <section aria-live="polite" className="mt-6 rounded-xl border border-green-200 bg-green-50 p-4" role="status">
          <h3 className="font-bold text-green-900">Booking confirmed</h3>
          <p className="mt-1 text-sm text-green-800">{event.name} at {event.venue}</p>
          <dl className="mt-3 space-y-1 text-sm text-green-900">
            <div className="flex justify-between gap-3"><dt>Booking ID</dt><dd className="break-all text-right font-medium">{booking.id}</dd></div>
            <div className="flex justify-between gap-3"><dt>Event ID</dt><dd className="break-all text-right font-medium">{booking.event_id}</dd></div>
            <div className="flex justify-between gap-3"><dt>Tickets</dt><dd className="font-medium">{booking.ticket_quantity}</dd></div>
            <div className="flex justify-between gap-3"><dt>Total paid</dt><dd className="font-medium">{formatPrice(booking.total_price)}</dd></div>
          </dl>
        </section>
      ) : eventHasStarted || seatsUnavailable ? (
        <p className="mt-6 rounded-xl bg-slate-50 px-4 py-3 text-sm font-medium text-slate-600">
          {eventHasStarted ? 'Booking closed: this event has started.' : 'Tickets currently unavailable.'}
        </p>
      ) : (
        <form className="mt-6 border-t border-slate-100 pt-5" onSubmit={submitBooking}>
          <label className="text-sm font-semibold text-slate-700" htmlFor={`ticket-quantity-${event.id}`}>Number of tickets</label>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <input
              className="min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100 sm:max-w-32"
              id={`ticket-quantity-${event.id}`}
              max={event.available_seats}
              min="1"
              onChange={(inputEvent) => { setQuantity(inputEvent.target.value); setError('') }}
              required
              step="1"
              type="number"
              value={quantity}
            />
            <button
              className="min-h-11 flex-1 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
              disabled={submitting || invalidQuantity || exceedsAvailability}
              type="submit"
            >
              {submitting ? 'Booking…' : 'Book tickets'}
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-600">Estimated total: <strong className="font-semibold text-slate-900">{invalidQuantity ? '—' : formatPrice(event.ticket_price * numericQuantity)}</strong></p>
          {exceedsAvailability && <p className="mt-1 text-sm text-amber-700">Only {event.available_seats} ticket{event.available_seats === 1 ? '' : 's'} currently available.</p>}
          {error && <p className="mt-2 text-sm font-medium text-red-700" role="alert">{error}</p>}
        </form>
      )}
    </article>
  )
}
