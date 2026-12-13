import { useState } from 'react'
import { createEvent } from '../api/events.js'
import { useAuth } from '../auth/AuthContext.jsx'
import AdminEventForm from '../components/AdminEventForm.jsx'
import AdminLayout from '../components/AdminLayout.jsx'
import { navigate } from '../utils/navigation.js'

export default function AdminAddEventPage() {
  const { signOut } = useAuth()
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(payload, validationError) {
    if (!payload) { setError(validationError); return }
    setError('')
    setSubmitting(true)
    try {
      await createEvent(payload)
      sessionStorage.setItem('admin_event_notice', 'Event created successfully.')
      navigate('/admin/events')
    } catch (requestError) {
      if (requestError.status === 401) { signOut(); navigate('/login'); return }
      if (requestError.status === 409) setError(requestError.message || 'An event with this code already exists.')
      else setError(requestError.message || 'The event could not be saved. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AdminLayout activePath="/admin/events/add">
      <div className="mx-auto max-w-6xl">
        <div className="mb-5"><p className="text-xs font-bold uppercase tracking-[0.14em] text-indigo-600">Event management</p><p className="mt-1 text-sm text-slate-500">Create an event with the details, pricing, and seat capacity your attendees need.</p></div>
        <section className="rounded-2xl border border-indigo-100 bg-white p-5 shadow-sm sm:p-7">
          <AdminEventForm error={error} onCancel={() => navigate('/admin/events')} onSubmit={handleSubmit} submitting={submitting} />
        </section>
      </div>
    </AdminLayout>
  )
}
