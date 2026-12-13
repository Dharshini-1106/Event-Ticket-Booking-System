import { useState } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import AuthLayout from '../components/AuthLayout.jsx'

export default function RegistrationPage() {
  const { signUp } = useAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSuccess(false)
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setLoading(true)
    try {
      await signUp({ name, email, password })
      setPassword('')
      setConfirm('')
      setSuccess(true)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthLayout mode="signup">
      <header className="text-center">
        <div aria-hidden="true" className="auth-icon">♟</div>
        <h2>Create Account</h2>
        <p className="auth-subtitle">Sign up to start booking your favourite events!</p>
      </header>
      <form className="auth-form" onSubmit={handleSubmit}>
        <label className="auth-input"><span aria-hidden="true">●</span><input autoComplete="name" aria-label="Full Name" onChange={(event) => setName(event.target.value)} placeholder="Full Name" required type="text" value={name} /></label>
        <label className="auth-input"><span aria-hidden="true">✉</span><input autoComplete="email" aria-label="Email Address" onChange={(event) => setEmail(event.target.value)} placeholder="Email Address" required type="email" value={email} /></label>
        <div className="auth-input"><span aria-hidden="true">▣</span><input autoComplete="new-password" aria-label="Password" minLength={8} onChange={(event) => setPassword(event.target.value)} placeholder="Password" required type={showPassword ? 'text' : 'password'} value={password} /><button aria-label={showPassword ? 'Hide password' : 'Show password'} className="auth-password-toggle" onClick={() => setShowPassword((visible) => !visible)} type="button">{showPassword ? '◉' : '◉̸'}</button></div>
        <div className="auth-input"><span aria-hidden="true">▣</span><input autoComplete="new-password" aria-label="Confirm Password" minLength={8} onChange={(event) => setConfirm(event.target.value)} placeholder="Confirm Password" required type={showConfirm ? 'text' : 'password'} value={confirm} /><button aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'} className="auth-password-toggle" onClick={() => setShowConfirm((visible) => !visible)} type="button">{showConfirm ? '◉' : '◉̸'}</button></div>
        <label className="auth-options"><span><input required type="checkbox" /> I agree to the Terms &amp; Conditions and Privacy Policy</span></label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        {success && <p className="auth-success" role="status">Account created. You can now <a className="auth-link" href="/login">sign in</a>.</p>}
        <button className="auth-submit" disabled={loading} type="submit">{loading ? 'Creating account…' : 'Create Account　→'}</button>
      </form>
      <p className="auth-bottom">Already have an account?　<a className="auth-link" href="/login">Login</a></p>
    </AuthLayout>
  )
}
