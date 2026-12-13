import { useState } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import AuthLayout from '../components/AuthLayout.jsx'
import { navigate } from '../utils/navigation.js'

export default function LoginPage() {
  const { signIn } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      const currentUser = await signIn({ email, password })
      navigate(currentUser.role === 'admin' ? '/admin' : '/events')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout mode="login">
      <header className="text-center">
        <div aria-hidden="true" className="auth-icon">●</div>
        <h2>Welcome Back!</h2>
        <p className="auth-subtitle">Sign in to continue your journey 💜</p>
      </header>
      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="auth-input">
          <span aria-hidden="true">✉</span>
          <input autoComplete="email" aria-label="Email Address" onChange={(event) => setEmail(event.target.value)} placeholder="Email Address" required type="email" value={email} />
        </label>
        <div className="auth-input">
          <span aria-hidden="true">▣</span>
          <input autoComplete="current-password" aria-label="Password" onChange={(event) => setPassword(event.target.value)} placeholder="Password" required type={showPassword ? 'text' : 'password'} value={password} />
          <button aria-label={showPassword ? 'Hide password' : 'Show password'} className="auth-password-toggle" onClick={() => setShowPassword((visible) => !visible)} type="button">{showPassword ? '◉' : '◉̸'}</button>
        </div>
        <div className="auth-options"><label><input type="checkbox" /> Remember me</label></div>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button className="auth-submit" disabled={loading} type="submit">{loading ? 'Signing in…' : 'Login　→'}</button>
      </form>
      <p className="auth-bottom">Don’t have an account?　<a className="auth-link" href="/register">Create Account →</a></p>
    </AuthLayout>
  )
}
