import { useEffect } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import { navigate } from '../utils/navigation.js'

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()

  useEffect(() => {
    if (!loading && !user) navigate('/login')
  }, [loading, user])

  if (loading) {
    return <p className="p-8 text-center text-slate-600" role="status">Checking your session…</p>
  }

  if (!user) {
    return <p className="p-8 text-center text-slate-600">Redirecting to sign in…</p>
  }

  return children
}
