import { useEffect, useMemo, useState } from 'react'
import { useAuth } from './AuthProvider'
import { supabase } from '../lib/supabaseClient'

type Mode = 'signin' | 'signup' | 'reset'

export function AuthPanel() {
  const { user, loading, signIn, signOut, signUp, resetPassword } = useAuth()
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [needsPasswordReset, setNeedsPasswordReset] = useState(false)
  const [newPassword, setNewPassword] = useState('')

  const title = useMemo(() => {
    if (mode === 'signup') return 'Create an account'
    if (mode === 'reset') return 'Reset password'
    return 'Sign in to your tree'
  }, [mode])

  useEffect(() => {
    const hash = window.location.hash
    if (hash && hash.includes('type=recovery')) {
      setNeedsPasswordReset(true)
      setMode('reset')
    }
  }, [])

  const switchMode = (next: Mode) => {
    setMode(next)
    setStatus('')
    setError('')
  }

  const handleSubmit = async (evt: React.FormEvent) => {
    evt.preventDefault()
    setStatus('')
    setError('')
    if (!email) {
      setError('Email is required.')
      return
    }
    if (mode !== 'reset' && !password) {
      setError('Password is required.')
      return
    }
    setBusy(true)
    if (mode === 'signin') {
      const { error: err } = await signIn(email, password)
      err ? setError(err) : setStatus('Signed in.')
    } else if (mode === 'signup') {
      const { error: err } = await signUp(email, password)
      err ? setError(err) : setStatus('Check your email to confirm your account.')
    } else {
      const { error: err, message } = await resetPassword(email)
      err ? setError(err) : setStatus(message ?? 'Check your email for reset link.')
    }
    setBusy(false)
  }

  if (loading) {
    return (
      <div className="auth-card">
        <p className="eyebrow">Auth</p>
        <p className="lede">Loading session...</p>
      </div>
    )
  }

  if (user) {
    if (needsPasswordReset) {
      return (
        <div className="auth-card">
          <p className="eyebrow">Reset</p>
          <h3 className="auth-title">Set a new password</h3>
          <form
            className="auth-form"
            onSubmit={async (evt) => {
              evt.preventDefault()
              setStatus('')
              setError('')
              if (!newPassword) {
                setError('Password is required.')
                return
              }
              setBusy(true)
              const { error: err } = await supabase.auth.updateUser({ password: newPassword })
              if (err) {
                setError(err.message)
              } else {
                setStatus('Password updated. You can continue.')
                setNeedsPasswordReset(false)
                window.location.hash = ''
              }
              setBusy(false)
            }}
          >
            <label>
              <span>New password</span>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                minLength={6}
                required
              />
            </label>
            {error && <p className="auth-error">{error}</p>}
            {status && !error && <p className="auth-status">{status}</p>}
            <button className="btn primary full" type="submit" disabled={busy}>
              {busy ? 'Updating...' : 'Update password'}
            </button>
          </form>
        </div>
      )
    }

    return (
      <div className="auth-card">
        <p className="eyebrow">Authenticated</p>
        <h3 className="auth-title">Welcome back</h3>
        <p className="lede">Signed in as {user.email}</p>
        <button className="btn outline" onClick={() => signOut()}>
          Sign out
        </button>
      </div>
    )
  }

  return (
    <div className="auth-card">
      <p className="eyebrow">Access</p>
      <h3 className="auth-title">{title}</h3>
      <form className="auth-form" onSubmit={handleSubmit}>
        <label>
          <span>Email</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
        </label>
        {mode !== 'reset' && (
          <label>
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              minLength={6}
            />
          </label>
        )}
        {error && <p className="auth-error">{error}</p>}
        {status && !error && <p className="auth-status">{status}</p>}
        <button className="btn primary full" type="submit" disabled={busy}>
          {busy ? 'Working...' : mode === 'signup' ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Sign in'}
        </button>
      </form>
      <div className="auth-switch">
        {mode !== 'signin' && (
          <button className="link-btn" onClick={() => switchMode('signin')} disabled={busy}>
            Sign in
          </button>
        )}
        {mode !== 'signup' && (
          <button className="link-btn" onClick={() => switchMode('signup')} disabled={busy}>
            Create account
          </button>
        )}
        {mode !== 'reset' && (
          <button className="link-btn" onClick={() => switchMode('reset')} disabled={busy}>
            Forgot password
          </button>
        )}
      </div>
    </div>
  )
}
