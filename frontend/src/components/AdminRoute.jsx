import { useEffect } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import { navigate } from '../utils/navigation.js'

export default function AdminRoute({ children }) {
  const { user, loading } = useAuth()

  useEffect(() => {
    if (loading) return
    if (!user) navigate('/login')
    else if (user.role !== 'admin') navigate('/events')
  }, [loading, user])

  if (loading) return <p className="p-8 text-center text-slate-600" role="status">Checking your administrator session…</p>
  if (!user || user.role !== 'admin') return null
  return children
}
