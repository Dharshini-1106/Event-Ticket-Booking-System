import { useAuth } from '../auth/AuthContext.jsx'
import { navigate } from '../utils/navigation.js'

const links = [
  { href: '/admin', label: 'Dashboard', icon: 'D' },
  { href: '/admin/events', label: 'View All Events', icon: 'E' },
  { href: '/admin/events/add', label: 'Add New Event', icon: '+' },
  { href: '/admin/users', label: 'Registered Users', icon: 'U' },
  { href: '/admin/bookings', label: 'Manage Bookings', icon: 'B' },
]

function AdminLink({ href, active, children, icon }) {
  return (
    <a
      aria-current={active ? 'page' : undefined}
      className={'group flex min-h-12 items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-semibold transition ' + (active ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/30' : 'text-indigo-100/80 hover:bg-white/10 hover:text-white')}
      href={href}
      onClick={(event) => { event.preventDefault(); navigate(href) }}
    >
      <span aria-hidden="true" className={'flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold transition ' + (active ? 'bg-white/15 text-white' : 'bg-white/5 text-indigo-200 group-hover:bg-white/10')}>{icon}</span>
      {children}
    </a>
  )
}

export default function AdminLayout({ activePath, children }) {
  const { user, signOut } = useAuth()
  const title = activePath === '/admin'
    ? 'Admin Dashboard'
    : activePath === '/admin/events/add'
      ? 'Add New Event'
      : activePath.startsWith('/admin/events/edit/')
        ? 'Edit Event'
        : activePath === '/admin/users'
          ? 'Registered Users'
          : activePath === '/admin/bookings'
            ? 'Manage Bookings'
            : 'View All Events'

  function logout() {
    signOut()
    navigate('/login')
  }

  function Brand() {
    return (
      <a className="flex items-center gap-3" href="/admin" onClick={(event) => { event.preventDefault(); navigate('/admin') }}>
        <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-400 to-violet-500 text-lg font-black text-white shadow-lg shadow-indigo-950/30">ET</span>
        <span className="min-w-0"><span className="block text-sm font-bold leading-tight text-white">Event Ticket</span><span className="block text-sm font-bold leading-tight text-white">Booking System</span></span>
      </a>
    )
  }

  return (
    <div className="min-h-screen bg-[#f4f5fb] text-slate-900">
      <div className="mx-auto min-h-screen max-w-[1800px] md:grid md:grid-cols-[248px_minmax(0,1fr)]">
        <aside aria-label="Admin navigation" className="flex flex-col bg-gradient-to-b from-[#17194e] via-[#1d226c] to-[#30278e] px-4 py-5 text-white md:min-h-screen md:px-4 md:py-6">
          <div className="px-2"><Brand /><span className="mt-4 inline-flex rounded-full bg-indigo-500/30 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-indigo-100">Admin workspace</span></div>
          <nav className="mt-7 flex gap-2 overflow-x-auto pb-1 md:flex-col md:overflow-visible">
            {links.map((link) => <AdminLink active={activePath === link.href || (link.href === '/admin/events' && activePath.startsWith('/admin/events/edit/'))} href={link.href} icon={link.icon} key={link.href}>{link.label}</AdminLink>)}
          </nav>
          <div className="mt-4 border-t border-white/10 pt-4 md:mt-auto md:pt-6">
            <button className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-sm font-semibold text-indigo-100/80 transition hover:bg-rose-500/15 hover:text-white" onClick={logout} type="button"><span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5">↗</span>Log out</button>
          </div>
        </aside>

        <div className="min-w-0">
          <header className="sticky top-0 z-20 flex min-h-[76px] items-center justify-between gap-4 border-b border-indigo-100 bg-white/90 px-4 shadow-sm backdrop-blur-md sm:px-7 lg:px-9">
            <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-500">Event Ticket Booking</p><h1 className="truncate text-lg font-bold tracking-tight text-slate-950 sm:text-xl">{title}</h1></div>
            <div className="flex items-center gap-3">
              <span aria-hidden="true" className="hidden h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-800 sm:flex">{(user?.name || 'A').trim().charAt(0).toUpperCase()}</span>
              <div className="max-w-36"><p className="truncate text-sm font-semibold text-slate-900">{user?.name || 'Administrator'}</p><p className="text-xs text-slate-500">Administrator</p></div>
              <button aria-label="Log out" className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-800 sm:hidden" onClick={logout} type="button"><span aria-hidden="true">↪</span> Exit</button>
            </div>
          </header>
          <main className="min-w-0 px-4 py-6 sm:px-6 sm:py-7 lg:px-9 lg:py-8">{children}</main>
        </div>
      </div>
    </div>
  )
}
