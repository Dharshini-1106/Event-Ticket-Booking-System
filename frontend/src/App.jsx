import { useEffect, useState } from 'react'
import { AuthProvider } from './auth/AuthContext.jsx'
import AppLayout from './components/AppLayout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import LoginPage from './pages/LoginPage.jsx'
import RegistrationPage from './pages/RegistrationPage.jsx'
import EventsPage from './pages/EventsPage.jsx'
import BookingsPage from './pages/BookingsPage.jsx'
import AdminEventsPage from './pages/AdminEventsPage.jsx'
import { useAuth } from './auth/AuthContext.jsx'
import { navigate } from './utils/navigation.js'

function AppRoutes() {
  const [path, setPath] = useState(window.location.pathname)

  useEffect(() => {
    const updatePath = () => setPath(window.location.pathname)
    window.addEventListener('popstate', updatePath)
    return () => window.removeEventListener('popstate', updatePath)
  }, [])

  if (path === '/register') return <RegistrationPage />
  if (path === '/events' || path === '/') return <ProtectedRoute><EventsPage /></ProtectedRoute>
  if (path === '/bookings') return <ProtectedRoute><BookingsPage /></ProtectedRoute>
  if (path === '/admin') return <ProtectedRoute><AdminEventsPage /></ProtectedRoute>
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
