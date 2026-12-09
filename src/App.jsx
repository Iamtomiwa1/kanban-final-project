import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import { AuthPage } from './pages/AuthPage'
import { BoardsPage } from './pages/BoardsPage'

function LoadingScreen() {
  return <main className="centered-page"><p role="status">Loading your session…</p></main>
}

export default function App() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const path = window.location.pathname

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) console.error('Could not restore the session:', error.message)
      setSession(data.session)
      setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setSession(nextSession)
        setLoading(false)
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (loading) return
    if (!session && path !== '/login' && path !== '/signup') {
      window.location.replace('/login')
    } else if (session && (path === '/login' || path === '/signup' || path === '/')) {
      window.location.replace('/boards')
    }
  }, [loading, path, session])

  if (loading) return <LoadingScreen />
  if (!session) {
    if (path === '/signup') return <AuthPage mode="signup" />
    if (path === '/login') return <AuthPage mode="login" />
    return <LoadingScreen />
  }
  if (path === '/login' || path === '/signup' || path === '/') return <LoadingScreen />
  return <BoardsPage user={session.user} />
}
