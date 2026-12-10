import { useEffect, useRef, useState } from 'react'
import { DndContext, KeyboardSensor, MouseSensor, TouchSensor, closestCorners, useSensor, useSensors } from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { supabase } from '../lib/supabase'
import { moveCards } from '../lib/moveCards'
import { isArchived, isFinished, nextDoneAt } from '../lib/archive'
import { BoardColumn } from './BoardColumn'

export function BoardDetail({ boardId, user }) {
  const [board, setBoard] = useState(null)
  const [columns, setColumns] = useState([])
  const [cards, setCards] = useState([])
  const [checklistItems, setChecklistItems] = useState([])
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
  const [moveError, setMoveError] = useState('')
  const [moveBusy, setMoveBusy] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [showArchived, setShowArchived] = useState(false)
  const [archiveError, setArchiveError] = useState('')
  const [unarchivingId, setUnarchivingId] = useState(null)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteError, setInviteError] = useState('')
  const [inviteSuccess, setInviteSuccess] = useState('')
  const [inviting, setInviting] = useState(false)
  const moveInFlight = useRef(false)
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    async function loadBoard() {
      try {
        const [boardResult, columnsResult, membersResult] = await Promise.all([
          supabase.from('boards').select('id, name, owner_id').eq('id', boardId).maybeSingle(),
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
            ? supabase.from('cards').select('id, column_id, title, description, assignee_id, due_date, position, done_at')
              .in('column_id', loadedColumns.map((column) => column.id)).order('position')
            : Promise.resolve({ data: [], error: null }),
          memberRows.length
            ? supabase.from('profiles').select('id, name, email')
              .in('id', memberRows.map((member) => member.user_id))
            : Promise.resolve({ data: [], error: null }),
        ])
        if (cardsResult.error) throw new Error(`Could not load cards: ${cardsResult.error.message}`)
        if (profilesResult.error) throw new Error(`Could not load assignees: ${profilesResult.error.message}`)
        const loadedCards = cardsResult.data ?? []
        const checklistResult = loadedCards.length
          ? await supabase.from('card_checklist_items')
            .select('id, card_id, text, done, position')
            .in('card_id', loadedCards.map((card) => card.id)).order('position')
          : { data: [], error: null }
        if (checklistResult.error) throw new Error(`Could not load checklists: ${checklistResult.error.message}`)
        if (!active) return

        const profilesById = new Map((profilesResult.data ?? []).map((profile) => [profile.id, profile]))
        setBoard(boardResult.data)
        setNewName(boardResult.data.name)
        setColumns(loadedColumns)
        setCards(loadedCards)
        setChecklistItems(checklistResult.data ?? [])
        setMembers(memberRows.map((member) => {
          const profile = profilesById.get(member.user_id)
          return {
            id: member.user_id,
            name: profile?.name?.trim() || profile?.email || 'Unnamed member',
            email: profile?.email || 'Email unavailable',
            role: member.role,
          }
        }).sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === 'owner' ? -1 : 1)))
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

  async function handleInvite(event) {
    event.preventDefault()
    setInviteError('')
    setInviteSuccess('')
    const email = inviteEmail.trim()
    if (!email) {
      setInviteError('Enter your teammate’s email.')
      return
    }
    setInviting(true)
    try {
      const { error } = await supabase.rpc('invite_to_board', {
        p_board_id: boardId,
        p_email: email,
      })
      if (error) throw error
      setInviteSuccess(`Added ${email}`)
      setInviteEmail('')
      setReloadKey((key) => key + 1)
    } catch (error) {
      const message = error.message || 'Please try again.'
      if (/has not signed up yet/i.test(message)) setInviteError('That email has not signed up yet')
      else if (/only the board owner can invite teammates/i.test(message)) setInviteError('Only the board owner can invite teammates')
      else setInviteError(`Could not invite teammate: ${message}`)
    } finally {
      setInviting(false)
    }
  }

  async function handleMove(cardId, targetColumnId, overCardId = null) {
    if (moveInFlight.current) return
    const move = moveCards(cards, cardId, targetColumnId, overCardId)
    if (!move) return

    const previousCards = cards
    const movingCard = cards.find((card) => card.id === cardId)
    const cardItems = checklistItems.filter((item) => item.card_id === cardId)
    const lastColumnId = columns[columns.length - 1]?.id
    const movedCard = move.nextCards.find((card) => card.id === cardId)
    const nextAt = nextDoneAt(
      movingCard,
      isFinished(movingCard, cardItems, lastColumnId),
      isFinished(movedCard, cardItems, lastColumnId),
      new Date().toISOString(),
    )
    const doneAtChanged = nextAt !== movingCard.done_at
    const nextCards = move.nextCards.map((card) => card.id === cardId ? { ...card, done_at: nextAt } : card)
    moveInFlight.current = true
    setMoveBusy(true)
    setMoveError('')
    setCards(nextCards)
    let reorderSaved = false
    try {
      const { error } = await supabase.rpc('reorder_board_cards', {
        p_board_id: boardId,
        p_affected_column_ids: move.affectedColumnIds,
        p_card_ids: move.ordered.map((card) => card.id),
        p_target_column_ids: move.ordered.map((card) => card.column_id),
      })
      if (error) throw error
      reorderSaved = true
      if (doneAtChanged) {
        const { data, error: doneAtError } = await supabase.from('cards')
          .update({ done_at: nextAt }).eq('id', cardId).select('id').single()
        if (doneAtError || !data) throw doneAtError || new Error('Completion time could not be saved')
      }
    } catch (error) {
      setCards(previousCards)
      let restoreFailed = false
      if (reorderSaved) {
        try {
          const previousOrder = move.affectedColumnIds.flatMap((columnId) => previousCards
            .filter((card) => card.column_id === columnId).sort((a, b) => a.position - b.position))
          const { error: restoreError } = await supabase.rpc('reorder_board_cards', {
            p_board_id: boardId,
            p_affected_column_ids: move.affectedColumnIds,
            p_card_ids: previousOrder.map((card) => card.id),
            p_target_column_ids: previousOrder.map((card) => card.column_id),
          })
          if (restoreError) restoreFailed = true
          if (doneAtChanged) {
            const { error: restoreDoneAtError } = await supabase.from('cards')
              .update({ done_at: movingCard.done_at }).eq('id', cardId)
            if (restoreDoneAtError) restoreFailed = true
          }
        } catch { restoreFailed = true }
      }
      setMoveError(restoreFailed
        ? `Could not save the move: ${error.message || 'Please try again.'} Server cleanup could not be confirmed. Refresh the board before continuing.`
        : `Could not save the move: ${error.message || 'Please try again.'} The card was returned to its previous position.`)
    } finally {
      moveInFlight.current = false
      setMoveBusy(false)
    }
  }

  function handleDragEnd(event) {
    const { active, over } = event
    if (!over || active.data.current?.type !== 'card') return
    const targetColumnId = over.data.current?.columnId
    const overCardId = over.data.current?.type === 'card' ? over.id : null
    handleMove(active.id, targetColumnId, overCardId)
  }

  function updateChecklistForCard(cardId, nextItems) {
    setChecklistItems((current) => [
      ...current.filter((item) => item.card_id !== cardId),
      ...nextItems,
    ])
  }

  function updateDoneAtForCard(cardId, doneAt) {
    setCards((current) => current.map((card) => card.id === cardId ? { ...card, done_at: doneAt } : card))
  }

  async function handleUnarchive(card) {
    setArchiveError('')
    setUnarchivingId(card.id)
    const restoredAt = new Date().toISOString()
    updateDoneAtForCard(card.id, restoredAt)
    try {
      const { data, error } = await supabase.from('cards')
        .update({ done_at: restoredAt }).eq('id', card.id).select('id').single()
      if (error || !data) throw error || new Error('Unarchive could not be confirmed')
    } catch (error) {
      updateDoneAtForCard(card.id, card.done_at)
      setArchiveError(`Could not unarchive card: ${error.message || 'Please try again.'} The card was returned to the archive.`)
    } finally {
      setUnarchivingId(null)
    }
  }

  const archivedCards = cards.filter((card) => isArchived(card, nowMs))
  const visibleCards = cards.filter((card) => !isArchived(card, nowMs))
  const lastColumnId = columns[columns.length - 1]?.id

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

          <section className="members-section" aria-labelledby="members-title">
            <h2 id="members-title">Members</h2>
            {members.length === 0 ? <p>No members found for this board.</p> : (
              <ul className="members-list">
                {members.map((member) => (
                  <li key={member.id} className="member-row">
                    <strong>{member.name}</strong>
                    <span>{member.email}</span>
                    <span className="member-role">{member.role === 'owner' ? 'Owner' : 'Member'}</span>
                  </li>
                ))}
              </ul>
            )}
            {board.owner_id === user.id && (
              <form className="invite-form" onSubmit={handleInvite}>
                <div className="field">
                  <label htmlFor="teammate-email">Teammate&apos;s email</label>
                  <input id="teammate-email" type="email" autoComplete="email" inputMode="email" required
                    value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} />
                </div>
                <button className="button primary" type="submit" disabled={inviting}>
                  {inviting ? 'Inviting…' : 'Invite'}
                </button>
              </form>
            )}
            {inviteError && <p className="message error" role="alert">{inviteError}</p>}
            {inviteSuccess && <p className="message success" role="status">{inviteSuccess}</p>}
          </section>

          <form className="add-column-form" onSubmit={handleAddColumn}>
            <div className="field">
              <label htmlFor="new-column-title">New column title</label>
              <input id="new-column-title" type="text" required value={columnTitle} onChange={(event) => setColumnTitle(event.target.value)} placeholder="e.g. Review" />
            </div>
            <button className="button primary" type="submit" disabled={addingColumn}>{addingColumn ? 'Adding…' : 'Add column'}</button>
          </form>
          {columnError && <p className="message error" role="alert">{columnError}</p>}
          {moveError && <p className="message error" role="alert">{moveError}</p>}
          <section className="archive-section" aria-labelledby="archive-title">
            <h2 id="archive-title">Archived cards</h2>
            <button className="button secondary" type="button" aria-expanded={showArchived}
              onClick={() => setShowArchived((shown) => !shown)}>
              {showArchived ? 'Hide archived' : `Show archived (${archivedCards.length})`}
            </button>
            {archiveError && <p className="message error" role="alert">{archiveError}</p>}
            {showArchived && (archivedCards.length === 0 ? <p>No archived cards.</p> : (
              <ul className="archived-list">
                {archivedCards.map((card) => (
                  <li key={card.id}>
                    <span><strong>{card.title}</strong> — {columns.find((column) => column.id === card.column_id)?.title || 'Unknown column'}</span>
                    <button className="button secondary" type="button" disabled={unarchivingId === card.id}
                      onClick={() => handleUnarchive(card)}>
                      {unarchivingId === card.id ? 'Unarchiving…' : 'Unarchive'}
                    </button>
                  </li>
                ))}
              </ul>
            ))}
          </section>
          <p className="drag-help">Drag a card by its handle. On a phone, press and hold the handle. With a keyboard, focus the handle, press Space, use arrow keys, then press Space again.</p>

          {columns.length === 0 ? (
            <div className="empty-state">
              <h2>No columns yet</h2>
              <p>This board does not have any columns.</p>
            </div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleDragEnd}>
              <div className="column-grid">
                {columns.map((column) => (
                  <BoardColumn
                    key={column.id}
                    column={column}
                    columns={columns}
                    cards={visibleCards.filter((card) => card.column_id === column.id)}
                    checklistItems={checklistItems}
                    lastColumnId={lastColumnId}
                    nowMs={nowMs}
                    members={members}
                    onChanged={() => setReloadKey((key) => key + 1)}
                    onChecklistChange={updateChecklistForCard}
                    onDoneAtChange={updateDoneAtForCard}
                    onMove={handleMove}
                    moveBusy={moveBusy}
                  />
                ))}
              </div>
            </DndContext>
          )}
        </>
      )}
    </>
  )
}
