import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { BoardColumn } from './BoardColumn'

export function BoardDetail({ boardId }) {
  const [board, setBoard] = useState(null)
  const [columns, setColumns] = useState([])
  const [cards, setCards] = useState([])
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [newName, setNewName] = useState('')
  const [renameError, setRenameError] = useState('')
  const [renaming, setRenaming] = useState(false)
  const [columnTitle, setColumnTitle] = useState('')
  const [columnError, setColumnError] = useState('')
  const [addingColumn, setAddingColumn] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    async function loadBoard() {
      try {
        const [boardResult, columnsResult, membersResult] = await Promise.all([
          supabase.from('boards').select('id, name').eq('id', boardId).maybeSingle(),
          supabase.from('columns').select('id, title, position').eq('board_id', boardId).order('position'),
          supabase.from('board_members').select('user_id, role').eq('board_id', boardId),
        ])
        if (boardResult.error) throw new Error(`Could not load board: ${boardResult.error.message}`)
        if (!boardResult.data) throw new Error('Board not found, or you do not have access to it.')
        if (columnsResult.error) throw new Error(`Could not load columns: ${columnsResult.error.message}`)
        if (membersResult.error) throw new Error(`Could not load board members: ${membersResult.error.message}`)

        const loadedColumns = columnsResult.data ?? []
        const memberRows = membersResult.data ?? []
        const [cardsResult, profilesResult] = await Promise.all([
          loadedColumns.length
            ? supabase.from('cards').select('id, column_id, title, description, assignee_id, due_date, position')
              .in('column_id', loadedColumns.map((column) => column.id)).order('position')
            : Promise.resolve({ data: [], error: null }),
          memberRows.length
            ? supabase.from('profiles').select('id, name, email')
              .in('id', memberRows.map((member) => member.user_id))
            : Promise.resolve({ data: [], error: null }),
        ])
        if (cardsResult.error) throw new Error(`Could not load cards: ${cardsResult.error.message}`)
        if (profilesResult.error) throw new Error(`Could not load assignees: ${profilesResult.error.message}`)
        if (!active) return

        const profilesById = new Map((profilesResult.data ?? []).map((profile) => [profile.id, profile]))
        setBoard(boardResult.data)
        setNewName(boardResult.data.name)
        setColumns(loadedColumns)
        setCards(cardsResult.data ?? [])
        setMembers(memberRows.map((member) => {
          const profile = profilesById.get(member.user_id)
          return { id: member.user_id, name: profile?.name?.trim() || profile?.email || 'Unnamed member' }
        }))
      } catch (error) {
        if (active) setLoadError(error.message || 'Could not load board. Please try again.')
      } finally {
        if (active) setLoading(false)
      }
    }
    loadBoard()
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

  async function handleAddColumn(event) {
    event.preventDefault()
    setColumnError('')
    const cleanTitle = columnTitle.trim()
    if (!cleanTitle) {
      setColumnError('Enter a column title.')
      return
    }
    setAddingColumn(true)
    try {
      const { data: lastColumn, error: positionError } = await supabase.from('columns')
        .select('position').eq('board_id', boardId)
        .order('position', { ascending: false }).limit(1).maybeSingle()
      if (positionError) throw positionError
      const position = (lastColumn?.position ?? -1) + 1
      const { error } = await supabase.from('columns').insert({ board_id: boardId, title: cleanTitle, position })
      if (error) throw error
      setColumnTitle('')
      setReloadKey((key) => key + 1)
    } catch (error) {
      setColumnError(`Could not add column: ${error.message || 'Please try again.'}`)
    } finally {
      setAddingColumn(false)
    }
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

          <form className="add-column-form" onSubmit={handleAddColumn}>
            <div className="field">
              <label htmlFor="new-column-title">New column title</label>
              <input id="new-column-title" type="text" required value={columnTitle} onChange={(event) => setColumnTitle(event.target.value)} placeholder="e.g. Review" />
            </div>
            <button className="button primary" type="submit" disabled={addingColumn}>{addingColumn ? 'Adding…' : 'Add column'}</button>
          </form>
          {columnError && <p className="message error" role="alert">{columnError}</p>}

          {columns.length === 0 ? (
            <div className="empty-state">
              <h2>No columns yet</h2>
              <p>This board does not have any columns.</p>
            </div>
          ) : (
            <div className="column-grid">
              {columns.map((column) => (
                <BoardColumn
                  key={column.id}
                  column={column}
                  cards={cards.filter((card) => card.column_id === column.id)}
                  members={members}
                  onChanged={() => setReloadKey((key) => key + 1)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </>
  )
}
