import { useAuth } from '../auth/AuthContext.jsx'
import { navigate } from '../utils/navigation.js'

function NavigationLink({ href, active, children }) {
  return (
    <a
      aria-current={active ? 'page' : undefined}
      className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${active ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-50 hover:text-blue-800'}`}
      href={href}
    >
      {children}
    </a>
  )
}

export default function AppLayout({ activePath, children }) {
  const { user, signOut } = useAuth()

  function handleLogout() {
    signOut()
    navigate('/login')
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-blue-100 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <a className="flex items-center gap-3 self-start" href="/events">
            <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-lg font-bold text-white">E</span>
            <span>
              <span className="block text-sm font-bold text-slate-900">Event Ticket Booking</span>
              <span className="block text-xs text-slate-500">Find your next experience</span>
            </span>
          </a>

          <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-1">
            <NavigationLink href="/events" active={activePath === '/events'}>Events</NavigationLink>
            <NavigationLink href="/bookings" active={activePath === '/bookings'}>My Bookings</NavigationLink>
            {user?.role === 'admin' && (
              <NavigationLink href="/admin" active={activePath === '/admin'}>Admin Events</NavigationLink>
            )}
          </nav>

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 lg:border-0 lg:pt-0">
            <span className="text-sm text-slate-600">Hello, <strong className="font-semibold text-slate-900">{user?.name}</strong></span>
            <button
              className="rounded-lg border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-800 transition hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2"
              onClick={handleLogout}
              type="button"
            >
              Logout
            </button>
          </div>
        </div>
      </header>
      {children}
    </div>
  )
}
