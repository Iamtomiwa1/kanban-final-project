import { useState } from 'react'
import { supabase } from '../lib/supabase'

function messageForAuthError(error, mode) {
  const message = error.message || 'Please try again.'
  if (mode === 'signup' && /already registered|already exists|already been registered/i.test(message)) {
    return 'This email is already in use. Log in instead.'
  }
  if (mode === 'login' && /invalid login credentials|invalid credentials/i.test(message)) {
    return 'Email or password is incorrect. Check your password and try again.'
  }
  return message
}

export function AuthPage({ mode }) {
  const isSignup = mode === 'signup'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSubmitting(true)

    try {
      if (isSignup) {
        if (!name.trim()) {
          setError('Enter your name to sign up.')
          return
        }
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { name: name.trim() } },
        })
        if (authError) throw authError

        // With email confirmation enabled, Supabase can return an obfuscated
        // existing user with no identities rather than an explicit error.
        if (data.user?.identities?.length === 0) {
          setError('This email is already in use. Log in instead.')
        } else if (data.session) {
          window.location.replace('/boards')
        } else {
          setNotice('Check your email to confirm your account, then log in.')
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (authError) throw authError
        window.location.replace('/boards')
      }
    } catch (authError) {
      setError(messageForAuthError(authError, mode))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="centered-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="brand">Kanban Board</div>
        <h1 id="auth-title">{isSignup ? 'Create your account' : 'Welcome back'}</h1>
        <p className="intro">{isSignup ? 'Set up your workspace in a minute.' : 'Log in to see your boards.'}</p>

        <form onSubmit={handleSubmit}>
          {isSignup && (
            <div className="field">
              <label htmlFor="name">Name</label>
              <input id="name" name="name" type="text" autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} />
            </div>
          )}
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} minLength={isSignup ? 6 : undefined} required value={password} onChange={(event) => setPassword(event.target.value)} />
            {isSignup && <p className="field-hint">Use at least 6 characters.</p>}
          </div>
          {error && <p className="message error" role="alert">{error}</p>}
          {notice && <p className="message success" role="status">{notice}</p>}
          <button className="button primary" type="submit" disabled={submitting}>
            {submitting ? 'Please wait…' : isSignup ? 'Sign up' : 'Log in'}
          </button>
        </form>

        <p className="switch-auth">
          {isSignup ? 'Already have an account?' : 'New here?'}{' '}
          <a href={isSignup ? '/login' : '/signup'}>{isSignup ? 'Log in' : 'Sign up'}</a>
        </p>
      </section>
    </main>
  )
}
