import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export function BoardDetail({ boardId }) {
  const [board, setBoard] = useState(null)
  const [columns, setColumns] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [newName, setNewName] = useState('')
  const [renameError, setRenameError] = useState('')
  const [renaming, setRenaming] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    Promise.all([
      supabase.from('boards').select('id, name').eq('id', boardId).maybeSingle(),
      supabase.from('columns').select('id, title, position').eq('board_id', boardId).order('position'),
    ]).then(([boardResult, columnsResult]) => {
      if (!active) return
      if (boardResult.error) setLoadError(`Could not load board: ${boardResult.error.message}`)
      else if (!boardResult.data) setLoadError('Board not found, or you do not have access to it.')
      else if (columnsResult.error) setLoadError(`Could not load columns: ${columnsResult.error.message}`)
      else {
        setBoard(boardResult.data)
        setNewName(boardResult.data.name)
        setColumns(columnsResult.data ?? [])
      }
      setLoading(false)
    }).catch((error) => {
      if (!active) return
      setLoadError(`Could not load board: ${error.message || 'Please try again.'}`)
      setLoading(false)
    })
    return () => { active = false }
  }, [boardId, reloadKey])

  async function handleRename(event) {
    event.preventDefault()
    setRenameError('')
    const trimmedName = newName.trim()
    if (!trimmedName) {
      setRenameError('Enter a board name.')
      return
    }
    if (trimmedName === board.name) return

    setRenaming(true)
    const { data, error } = await supabase.from('boards')
      .update({ name: trimmedName }).eq('id', boardId).select('id, name').single()
    if (error) setRenameError(`Could not rename board: ${error.message}`)
    else setBoard(data)
    setRenaming(false)
  }

  return (
    <>
      <a className="back-link" href="/boards">← All boards</a>
      {loading && <p role="status">Loading board…</p>}
      {!loading && loadError && (
        <div>
          <p className="message error" role="alert">{loadError}</p>
          <button className="button secondary" type="button" onClick={() => setReloadKey((key) => key + 1)}>Try again</button>
        </div>
      )}
      {!loading && !loadError && board && (
        <>
          <p className="eyebrow">Board</p>
          <h1>{board.name}</h1>
          <form className="rename-form" onSubmit={handleRename}>
            <div className="field">
              <label htmlFor="rename-board">Board name</label>
              <input id="rename-board" name="rename-board" type="text" required value={newName} onChange={(event) => setNewName(event.target.value)} />
            </div>
            <button className="button secondary" type="submit" disabled={renaming}>{renaming ? 'Saving…' : 'Save name'}</button>
          </form>
          {renameError && <p className="message error" role="alert">{renameError}</p>}

          {columns.length === 0 ? (
            <div className="empty-state">
              <h2>No columns yet</h2>
              <p>This board does not have any columns.</p>
            </div>
          ) : (
            <div className="column-grid">
              {columns.map((column) => (
                <section className="column-card" key={column.id} aria-labelledby={`column-${column.id}`}>
                  <h2 id={`column-${column.id}`}>{column.title}</h2>
                  <p>No cards yet</p>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </>
  )
}
