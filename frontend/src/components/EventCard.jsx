import { useState } from 'react'
import { useRef } from 'react'
import { bookEvent } from '../api/events.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { navigate } from '../utils/navigation.js'
import { calculateTotalAmount, getTicketQuantityError } from '../utils/booking.js'
import CategoryImage from './CategoryImage.jsx'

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
  if (error.status === 400) return error.message || 'This event has already started or the ticket quantity is invalid.'
  if (error.status === 503) return 'The booking service is temporarily unavailable. Please try again shortly.'
  return error.message || 'Your booking could not be completed. Please try again.'
}

export default function EventCard({ event, booking, onBookingSuccess }) {
  const { signOut } = useAuth()
  const [quantity, setQuantity] = useState('1')
  const [choosingTickets, setChoosingTickets] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const submissionInProgress = useRef(false)
  const eventHasStarted = new Date(event.event_date_time).getTime() <= Date.now()
  const seatsUnavailable = event.available_seats < 1
  const numericQuantity = Number(quantity)
  const quantityError = quantity === '' ? '' : getTicketQuantityError(quantity, event.available_seats)
  const invalidQuantity = quantity === '' || quantityError.startsWith('Enter')
  const exceedsAvailability = quantityError.startsWith('Only')

  async function submitBooking(submitEvent) {
    submitEvent.preventDefault()
    setError('')

    if (invalidQuantity || quantityError) {
      setError(quantityError || 'Enter a whole number of tickets greater than zero.')
      return
    }
    if (eventHasStarted) {
      setError('Booking is closed because this event has already started.')
      return
    }

    if (submissionInProgress.current) return
    submissionInProgress.current = true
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
      submissionInProgress.current = false
      setSubmitting(false)
    }
  }

  return (
    <article aria-labelledby={`event-${event.id}`} className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-lg sm:p-6">
      <CategoryImage category={event.category} imageFit="cover" className="mb-5 h-40 -mx-5 -mt-5 w-[calc(100%+2.5rem)] rounded-t-2xl sm:h-52 sm:-mx-6 sm:-mt-6 sm:w-[calc(100%+3rem)] lg:h-[260px]" />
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
          <h3 className="font-bold text-green-900">Booking Confirmed</h3>
          <dl className="mt-3 space-y-1 text-sm text-green-900">
            <div className="flex justify-between gap-3"><dt>Tickets booked</dt><dd className="font-medium">{booking.ticket_quantity}</dd></div>
            <div className="flex justify-between gap-3"><dt>Total Amount</dt><dd className="font-medium">{formatPrice(booking.total_price)}</dd></div>
          </dl>
          <button className="mt-4 rounded-lg border border-green-300 bg-white px-4 py-2 text-sm font-semibold text-green-900 transition hover:bg-green-100 focus:outline-none focus:ring-2 focus:ring-green-600 focus:ring-offset-2" onClick={() => navigate('/bookings')} type="button">View My Bookings</button>
        </section>
      ) : (
        <div className="mt-auto">
          {choosingTickets ? (
            <form className="mt-6 border-t border-slate-100 pt-5" onSubmit={submitBooking}>
              <label className="text-sm font-semibold text-slate-700" htmlFor={`ticket-quantity-${event.id}`}>Number of tickets</label>
              <input className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" id={`ticket-quantity-${event.id}`} max={event.available_seats} min="1" onChange={(inputEvent) => { setQuantity(inputEvent.target.value); setError('') }} required step="1" type="number" value={quantity} />
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <div><dt className="text-slate-500">Ticket quantity</dt><dd className="font-semibold text-slate-900">{invalidQuantity ? '—' : numericQuantity}</dd></div>
                <div><dt className="text-slate-500">Ticket price</dt><dd className="font-semibold text-slate-900">{formatPrice(event.ticket_price)}</dd></div>
                <div className="col-span-2"><dt className="text-slate-500">Total Amount</dt><dd className="font-semibold text-slate-900">{invalidQuantity ? '—' : formatPrice(calculateTotalAmount(event.ticket_price, numericQuantity))}</dd></div>
              </dl>
              {quantityError && <p className="mt-2 text-sm text-amber-700" role="alert">{quantityError}</p>}
              {error && <p className="mt-2 text-sm font-medium text-red-700" role="alert">{error}</p>}
              <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                <button className="min-h-11 flex-1 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:cursor-wait disabled:opacity-60" disabled={submitting || invalidQuantity || exceedsAvailability} type="submit">{submitting ? 'Confirming…' : 'Confirm Booking'}</button>
                <button className="min-h-11 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:opacity-60" disabled={submitting} onClick={() => { setChoosingTickets(false); setError('') }} type="button">Cancel</button>
              </div>
            </form>
          ) : (
            <div className="mt-6 border-t border-slate-100 pt-5">
              <button className="min-h-11 w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60" disabled={eventHasStarted || seatsUnavailable} onClick={() => setChoosingTickets(true)} type="button">Book Tickets</button>
              {(eventHasStarted || seatsUnavailable) && <p className="mt-2 text-sm text-slate-600">{eventHasStarted ? 'Booking closed: this event has started.' : 'Tickets currently unavailable.'}</p>}
              {error && <p className="mt-2 text-sm font-medium text-red-700" role="alert">{error}</p>}
            </div>
          )}
        </div>
      )}
    </article>
  )
}
