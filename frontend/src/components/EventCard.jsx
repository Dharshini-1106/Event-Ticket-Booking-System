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

export default function EventCard({ event }) {
  const eventTime = new Date(event.event_date_time)

  return (
    <article aria-labelledby={`event-${event.id}`} className="flex h-full flex-col rounded-2xl border border-blue-100 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-blue-800">
          {event.category}
        </span>
        <span className="text-right text-xs font-medium text-slate-500">{event.event_code}</span>
      </div>

      <h2 id={`event-${event.id}`} className="mt-4 text-xl font-bold leading-snug text-slate-900">
        {event.name}
      </h2>
      <p className="mt-2 text-sm text-slate-600">{event.venue}</p>

      <dl className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-slate-100 pt-5">
        <div className="col-span-2">
          <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Date and time</dt>
          <dd className="mt-1 text-sm font-medium text-slate-800">
            <time dateTime={event.event_date_time}>{formatEventDate(event.event_date_time)}</time>
          </dd>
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
    </article>
  )
}

