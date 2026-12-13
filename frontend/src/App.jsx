import { useEffect, useState } from 'react'
import { AuthProvider, useAuth } from './auth/AuthContext.jsx'
import AdminRoute from './components/AdminRoute.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import LoginPage from './pages/LoginPage.jsx'
import RegistrationPage from './pages/RegistrationPage.jsx'
import EventsPage from './pages/EventsPage.jsx'
import BookingsPage from './pages/BookingsPage.jsx'
import AdminDashboardPage from './pages/AdminDashboardPage.jsx'
import AdminEventsPage from './pages/AdminEventsPage.jsx'
import AdminAddEventPage from './pages/AdminAddEventPage.jsx'
import AdminEditEventPage from './pages/AdminEditEventPage.jsx'
import AdminUsersPage from './pages/AdminUsersPage.jsx'
import AdminBookingsPage from './pages/AdminBookingsPage.jsx'
import LandingPage from './pages/LandingPage.jsx'
import { navigate } from './utils/navigation.js'

function HomeRedirect() {
  const { user, loading } = useAuth()
  useEffect(() => {
    if (loading || !user) return
    navigate(user.role === 'admin' ? '/admin' : '/events')
  }, [loading, user])

  if (loading) return <p className="p-8 text-center text-slate-600" role="status">Checking your sessionâ€¦</p>
  return user ? <p className="p-8 text-center text-slate-600" role="status">Opening your dashboard…</p> : <LandingPage />
}

function EventsRoute() {
  const { user, loading } = useAuth()
  useEffect(() => {
    if (!loading && user?.role === 'admin') navigate('/admin')
  }, [loading, user])
  if (loading) return <p className="p-8 text-center text-slate-600" role="status">Checking your sessionâ€¦</p>
  if (user?.role === 'admin') return <p className="p-8 text-center text-slate-600" role="status">Opening the Admin Dashboardâ€¦</p>
  return <ProtectedRoute><EventsPage /></ProtectedRoute>
}

function AppRoutes() {
  const [path, setPath] = useState(window.location.pathname)

  useEffect(() => {
    const updatePath = () => setPath(window.location.pathname)
    window.addEventListener('popstate', updatePath)
    return () => window.removeEventListener('popstate', updatePath)
  }, [])

  if (path === '/') return <HomeRedirect />
  if (path === '/register') return <RegistrationPage />
  if (path === '/events') return <EventsRoute />
  if (path === '/bookings') return <ProtectedRoute><BookingsPage /></ProtectedRoute>
  if (path === '/admin' || path === '/admin/dashboard') return <AdminRoute><AdminDashboardPage /></AdminRoute>
  if (path === '/admin/events') return <AdminRoute><AdminEventsPage /></AdminRoute>
  if (path === '/admin/events/add') return <AdminRoute><AdminAddEventPage /></AdminRoute>
  if (path === '/admin/users') return <AdminRoute><AdminUsersPage /></AdminRoute>
  if (path === '/admin/bookings') return <AdminRoute><AdminBookingsPage /></AdminRoute>
  const editMatch = path.match(/^\/admin\/events\/edit\/([^/]+)$/)
  if (editMatch) return <AdminRoute><AdminEditEventPage eventId={decodeURIComponent(editMatch[1])} /></AdminRoute>
  if (path === '/account') {
    navigate('/events')
    return <p className="p-8 text-center text-slate-600">Opening eventsâ€¦</p>
  }
  return <LoginPage />
}

function App() {
  return <AuthProvider><AppRoutes /></AuthProvider>
}

export default App
