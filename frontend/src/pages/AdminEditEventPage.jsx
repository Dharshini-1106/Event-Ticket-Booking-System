import { useEffect, useState } from 'react'
import { getAdminEventById, updateEvent } from '../api/events.js'
import { useAuth } from '../auth/AuthContext.jsx'
import AdminEventForm from '../components/AdminEventForm.jsx'
import AdminLayout from '../components/AdminLayout.jsx'
import { navigate } from '../utils/navigation.js'

export default function AdminEditEventPage({ eventId }) {
  const { signOut } = useAuth()
  const [event, setEvent] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    getAdminEventById(eventId).then((result) => {
      if (!active) return
      if (!result) setLoadError('This event could not be found.')
      else setEvent(result)
    }).catch((requestError) => {
      if (!active) return
      if (requestError.status === 401) { signOut(); navigate('/login'); return }
      setLoadError(requestError.message || 'Event details could not be loaded.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [eventId])

  async function handleSubmit(payload, validationError) {
    if (!payload) { setError(validationError); return }
    setError('')
    setSubmitting(true)
    try {
      await updateEvent(eventId, payload)
      sessionStorage.setItem('admin_event_notice', 'Event updated successfully.')
      navigate('/admin/events')
    } catch (requestError) {
      if (requestError.status === 401) { signOut(); navigate('/login'); return }
      if (requestError.status === 409) setError(requestError.message || 'The event code conflicts with an existing event, or the seat total is below booked tickets.')
      else setError(requestError.message || 'The event could not be updated. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AdminLayout activePath="/admin/events">
      <div className="mx-auto max-w-6xl">
        <div className="mb-5"><p className="text-xs font-bold uppercase tracking-[0.14em] text-indigo-600">Event management</p><p className="mt-1 text-sm text-slate-500">Update event information while preserving tickets assigned to existing bookings.</p></div>
        {loading && <p className="rounded-xl border border-indigo-100 bg-white p-5 text-sm text-slate-600" role="status">Loading event details…</p>}
        {!loading && loadError && <div className="rounded-xl border border-red-200 bg-white p-5" role="alert"><p className="text-sm text-red-800">{loadError}</p><button className="mt-4 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700" onClick={() => navigate('/admin/events')} type="button">Back to events</button></div>}
        {!loading && event && <section className="rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm sm:p-7"><AdminEventForm error={error} initialEvent={event} onCancel={() => navigate('/admin/events')} onSubmit={handleSubmit} submitting={submitting} /></section>}
      </div>
    </AdminLayout>
  )
}
