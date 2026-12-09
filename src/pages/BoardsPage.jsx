import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { BoardList } from './BoardList'
import { BoardDetail } from './BoardDetail'

export function BoardsPage({ user, boardId }) {
  const fallbackName = user.user_metadata?.name || user.email || 'there'
  const [name, setName] = useState(fallbackName)
  const [error, setError] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)

  useEffect(() => {
    let active = true
    supabase.from('profiles').select('name').eq('id', user.id).single()
      .then(({ data }) => {
        if (active && data?.name) setName(data.name)
      })
    return () => { active = false }
  }, [user.id])

  async function handleLogout() {
    setError('')
    setLoggingOut(true)
    const { error: authError } = await supabase.auth.signOut()
    if (authError) {
      setError(`Could not log out: ${authError.message}`)
      setLoggingOut(false)
    } else {
      window.location.replace('/login')
    }
  }

  return (
    <main className="boards-page">
      <header className="board-header">
        <span className="brand">Kanban Board</span>
        <button className="button secondary" type="button" onClick={handleLogout} disabled={loggingOut}>
          {loggingOut ? 'Logging out…' : 'Log out'}
        </button>
      </header>
      {error && <p className="message error" role="alert">{error}</p>}
      <section className="board-content">
        {boardId ? <BoardDetail boardId={boardId} user={user} /> : <BoardList user={user} name={name} />}
      </section>
    </main>
  )
}
