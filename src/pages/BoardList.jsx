import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const defaultColumns = ['To Do', 'In Progress', 'Done']

export function BoardList({ user, name }) {
  const [boards, setBoards] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [newName, setNewName] = useState('')
  const [formError, setFormError] = useState('')
  const [incompleteBoardId, setIncompleteBoardId] = useState(null)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    supabase.from('boards').select('id, name, created_at')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!active) return
        if (error) setLoadError(`Could not load your boards: ${error.message}`)
        else setBoards(data ?? [])
        setLoading(false)
      }).catch((error) => {
        if (!active) return
        setLoadError(`Could not load your boards: ${error.message || 'Please try again.'}`)
        setLoading(false)
      })
    return () => { active = false }
  }, [reloadKey])

  async function handleCreate(event) {
    event.preventDefault()
    setFormError('')
    setIncompleteBoardId(null)
    const trimmedName = newName.trim()
    if (!trimmedName) {
      setFormError('Enter a board name.')
      return
    }

    setCreating(true)
    let createdBoardId = null
    try {
      const { data: board, error: boardError } = await supabase.from('boards')
        .insert({ name: trimmedName, owner_id: user.id })
        .select('id')
        .single()
      if (boardError) {
        setFormError(`Could not create board: ${boardError.message}`)
        return
      }
      createdBoardId = board.id

      const { error: columnsError } = await supabase.from('columns').insert(
        defaultColumns.map((title, position) => ({ board_id: board.id, title, position })),
      )
      if (columnsError) {
        throw new Error(`Could not add the default columns: ${columnsError.message}`)
      }

      createdBoardId = null
      window.location.assign(`/boards/${board.id}`)
    } catch (error) {
      const reason = error.message || 'Please try again.'
      if (!createdBoardId) {
        setFormError(`Could not create board: ${reason}`)
      } else {
        // The two inserts are separate requests. Confirm cleanup, or give the
        // user a direct link to the incomplete board if cleanup is uncertain.
        try {
          const { data: removed, error: cleanupError } = await supabase.from('boards')
            .delete().eq('id', createdBoardId).select('id')
          if (cleanupError || removed?.length !== 1) throw cleanupError || new Error('Board deletion could not be confirmed')
          setFormError(`${reason}. The incomplete board was removed. Please try again.`)
        } catch {
          setFormError(`${reason}. Cleanup could not be confirmed; open the incomplete board below.`)
          setIncompleteBoardId(createdBoardId)
        }
      }
    } finally {
      setCreating(false)
    }
  }

  return (
    <>
      <p className="eyebrow">Your workspace</p>
      <h1>Your boards</h1>
      <p className="greeting">Hi, {name}.</p>

      <section className="create-panel" aria-labelledby="create-title">
        <h2 id="create-title">Create a board</h2>
        <form className="create-form" onSubmit={handleCreate}>
          <div className="field">
            <label htmlFor="board-name">Board name</label>
            <input id="board-name" name="board-name" type="text" required value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="e.g. Final project" />
          </div>
          <button className="button primary" type="submit" disabled={creating}>
            {creating ? 'Creating…' : 'Create board'}
          </button>
        </form>
        {formError && <p className="message error" role="alert">{formError}</p>}
        {incompleteBoardId && <p><a href={`/boards/${incompleteBoardId}`}>Open incomplete board</a></p>}
      </section>

      <section className="board-list-section" aria-labelledby="board-list-title">
        <h2 id="board-list-title">Boards you can access</h2>
        {loading && <p role="status">Loading boards…</p>}
        {!loading && loadError && (
          <div>
            <p className="message error" role="alert">{loadError}</p>
            <button className="button secondary" type="button" onClick={() => setReloadKey((key) => key + 1)}>Try again</button>
          </div>
        )}
        {!loading && !loadError && boards.length === 0 && (
          <div className="empty-state">
            <h3>No boards yet</h3>
            <p>Create your first board above. Boards teammates invite you to will appear here too.</p>
          </div>
        )}
        {!loading && !loadError && boards.length > 0 && (
          <ul className="board-list">
            {boards.map((board) => (
              <li key={board.id}>
                <a className="board-link" href={`/boards/${board.id}`}>
                  <span>{board.name}</span><span aria-hidden="true">→</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
