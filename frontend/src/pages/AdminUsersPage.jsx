import { useEffect, useState } from 'react'
import { getAdminUsers } from '../api/admin.js'
import { useAuth } from '../auth/AuthContext.jsx'
import AdminLayout from '../components/AdminLayout.jsx'
import { navigate } from '../utils/navigation.js'

const PAGE_SIZE = 20
const tableHead = 'px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-500'
const tableCell = 'px-4 py-3 text-sm text-slate-700'

function Pagination({ page, hasNext, onPage }) {
  return <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3"><button className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40" disabled={page === 1} onClick={() => onPage(page - 1)} type="button">Previous</button><span className="text-sm text-slate-500">Page {page}</span><button className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40" disabled={!hasNext} onClick={() => onPage(page + 1)} type="button">Next</button></div>
}

export default function AdminUsersPage() {
  const { signOut } = useAuth()
  const [users, setUsers] = useState([])
  const [page, setPage] = useState(1)
  const [refresh, setRefresh] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    getAdminUsers({ page, limit: PAGE_SIZE }).then((result) => {
      if (active) setUsers(result)
    }).catch((requestError) => {
      if (!active) return
      if (requestError.status === 401) { signOut(); navigate('/login'); return }
      setError(requestError.message || 'Registered users could not be loaded.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [page, refresh])

  return <AdminLayout activePath="/admin/users"><div className="mx-auto max-w-7xl space-y-5">
    <section><p className="text-sm text-slate-500">Review customer accounts registered in Event Ticket Booking.</p></section>
    {error && <div className="rounded-xl border border-rose-200 bg-white p-5" role="alert"><p className="font-semibold text-rose-800">Users could not be loaded</p><p className="mt-1 text-sm text-rose-700">{error}</p><button className="mt-3 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white" onClick={() => setRefresh((value) => value + 1)} type="button">Try again</button></div>}
    <section aria-busy={loading} className="overflow-hidden rounded-2xl border border-indigo-100 bg-white shadow-sm">
      {loading ? <div className="space-y-3 p-5" role="status"><span className="sr-only">Loading registered users</span>{[1, 2, 3].map((item) => <div aria-hidden="true" className="h-10 animate-pulse rounded-lg bg-slate-100" key={item}/>)}</div> : !error && users.length === 0 ? <p className="px-5 py-12 text-center text-sm text-slate-500">No registered users found.</p> : !error && <><div className="overflow-x-auto"><table className="w-full min-w-[640px] border-collapse"><thead className="bg-slate-50"><tr><th className={tableHead}>User name</th><th className={tableHead}>Email address</th><th className={tableHead}>Registered</th></tr></thead><tbody className="divide-y divide-slate-100">{users.map((user) => <tr key={user.id}><td className={`${tableCell} font-semibold text-slate-900`}>{user.name}</td><td className={tableCell}>{user.email}</td><td className={tableCell}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(user.created_at))}</td></tr>)}</tbody></table></div><Pagination hasNext={users.length === PAGE_SIZE} onPage={setPage} page={page}/></>}
    </section>
  </div></AdminLayout>
}
