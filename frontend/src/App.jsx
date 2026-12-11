import { useEffect, useState } from 'react'
import { AuthProvider } from './auth/AuthContext.jsx'
import AppLayout from './components/AppLayout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import LoginPage from './pages/LoginPage.jsx'
import RegistrationPage from './pages/RegistrationPage.jsx'
import EventsPage from './pages/EventsPage.jsx'
import { useAuth } from './auth/AuthContext.jsx'
import { navigate } from './utils/navigation.js'

function PlaceholderPage({ activePath, title, message }) {
  return (
    <ProtectedRoute>
      <AppLayout activePath={activePath}>
        <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <section className="rounded-2xl border border-blue-100 bg-white px-6 py-12 text-center shadow-sm">
            <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
            <p className="mt-3 text-slate-600">{message}</p>
            <a className="mt-6 inline-flex rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800" href="/events">
              Browse events
            </a>
          </section>
        </main>
      </AppLayout>
    </ProtectedRoute>
  )
}

function AdminPlaceholder() {
  const { user } = useAuth()

  useEffect(() => {
    if (user && user.role !== 'admin') navigate('/events')
  }, [user])

  if (user?.role !== 'admin') return null
  return (
    <AppLayout activePath="/admin">
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <section className="rounded-2xl border border-blue-100 bg-white px-6 py-12 text-center shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">Admin</h1>
          <p className="mt-3 text-slate-600">Event management tools will be added in a later phase.</p>
        </section>
      </main>
    </AppLayout>
  )
}

function AppRoutes() {
  const [path, setPath] = useState(window.location.pathname)

  useEffect(() => {
    const updatePath = () => setPath(window.location.pathname)
    window.addEventListener('popstate', updatePath)
    return () => window.removeEventListener('popstate', updatePath)
  }, [])

  if (path === '/register') return <RegistrationPage />
  if (path === '/events' || path === '/') return <ProtectedRoute><EventsPage /></ProtectedRoute>
  if (path === '/bookings') {
    return <PlaceholderPage activePath="/bookings" title="My Bookings" message="Your booking history will be available here in a later phase." />
  }
  if (path === '/admin') return <ProtectedRoute><AdminPlaceholder /></ProtectedRoute>
  if (path === '/account') {
    navigate('/events')
    return <p className="p-8 text-center text-slate-600">Opening events…</p>
  }
  return <LoginPage />
}

function App() {
  return <AuthProvider><AppRoutes /></AuthProvider>
}

export default App

