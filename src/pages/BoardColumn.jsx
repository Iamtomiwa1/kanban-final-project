import { useEffect, useRef, useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { supabase } from '../lib/supabase'
import { ChecklistSection } from './ChecklistSection'
import { ChecklistDraft } from './ChecklistDraft'
import { daysUntilArchive, isFinished, nextDoneAt } from '../lib/archive'

function localToday() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function displayDate(value) {
  return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    .format(new Date(`${value}T00:00:00`))
}

function CardForm({ card, columnId, lastColumnId, members, checklistItems = [], onChecklistDraftChange, onDoneAtChange, onSaved, onCancel }) {
  const [title, setTitle] = useState(card?.title ?? '')
  const [description, setDescription] = useState(card?.description ?? '')
  const [assigneeId, setAssigneeId] = useState(
    members.some((member) => member.id === card?.assignee_id) ? card.assignee_id : '',
  )
  const [dueDate, setDueDate] = useState(card?.due_date ?? '')
  const [draftItems, setDraftItems] = useState(checklistItems.map((item) => ({ ...item })))
  const [pendingChecklistText, setPendingChecklistText] = useState('')
  const [createdCardId, setCreatedCardId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const idPrefix = card ? `edit-${card.id}` : `new-${columnId}`

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    const cleanTitle = title.trim()
    if (!cleanTitle) {
      setError('Enter a card title.')
      return
    }
    if (draftItems.some((item) => !item.text.trim())) {
      setError('Each checklist item needs text. Edit it or remove it before saving.')
      return
    }
    if (pendingChecklistText.trim()) {
      setError('Press Add item or Enter to include the checklist text before saving the card.')
      return
    }

    setSaving(true)
    const finishedBefore = card ? isFinished(card, checklistItems, lastColumnId) : false
    const formCard = card ?? { column_id: columnId, done_at: null }
    const nextAt = nextDoneAt(formCard, finishedBefore,
      isFinished(formCard, draftItems, lastColumnId), new Date().toISOString())
    if (card && nextAt !== card.done_at) onDoneAtChange?.(nextAt)
    try {
      const values = {
        title: cleanTitle,
        description: description.trim(),
        assignee_id: assigneeId || null,
        due_date: dueDate || null,
      }
      if (card) {
        const { data, error: saveError } = await supabase.from('cards')
          .update(values).eq('id', card.id).select('id').single()
        if (saveError || !data) throw new Error(`Could not save card: ${saveError?.message || 'Card update could not be confirmed'}`)

        const itemRows = draftItems.map((item, position) => ({
          id: item.id, card_id: card.id, text: item.text.trim(), done: item.done, position,
        }))
        if (itemRows.length) {
          const { data: savedItems, error: itemsError } = await supabase.from('card_checklist_items')
            .upsert(itemRows, { onConflict: 'id' }).select('id')
          if (itemsError || savedItems?.length !== itemRows.length) {
            throw new Error(`Card details saved, but checklist items were not fully saved: ${itemsError?.message || 'Save could not be confirmed'}. Keep this form open and try Save card again.`)
          }
        }
        const removedIds = checklistItems.filter((item) => !draftItems.some((draft) => draft.id === item.id))
          .map((item) => item.id)
        if (removedIds.length) {
          const { data: removed, error: removeError } = await supabase.from('card_checklist_items')
            .delete().in('id', removedIds).select('id')
          if (removeError || removed?.length !== removedIds.length) {
            throw new Error(`Card details saved, but checklist removals were not fully saved: ${removeError?.message || 'Deletion could not be confirmed'}. Keep this form open and try Save card again.`)
          }
        }
        if (nextAt !== card.done_at) {
          const { data: savedCard, error: doneAtError } = await supabase.from('cards')
            .update({ done_at: nextAt }).eq('id', card.id).select('id').single()
          if (doneAtError || !savedCard) throw new Error(`Could not save the card's completion time: ${doneAtError?.message || 'Update could not be confirmed'}. Keep this form open and try again.`)
        }
      } else {
        const { data: lastCard, error: positionError } = await supabase.from('cards')
          .select('position').eq('column_id', columnId)
          .order('position', { ascending: false }).limit(1).maybeSingle()
        if (positionError) throw positionError
        const { data: createdCard, error: saveError } = await supabase.from('cards')
          .insert({ ...values, column_id: columnId, position: (lastCard?.position ?? -1) + 1 })
          .select('id').single()
        if (saveError || !createdCard) throw new Error(`Could not add card: ${saveError?.message || 'Card creation could not be confirmed'}`)
        if (draftItems.length) {
          try {
            const itemRows = draftItems.map((item, position) => ({
              card_id: createdCard.id, text: item.text.trim(), done: item.done, position,
            }))
            const { data: savedItems, error: itemsError } = await supabase.from('card_checklist_items')
              .insert(itemRows).select('id')
            if (itemsError || savedItems?.length !== itemRows.length) {
              throw itemsError || new Error('Checklist save could not be confirmed')
            }
          } catch (itemsError) {
            setCreatedCardId(createdCard.id)
            setError(`The card was created, but its checklist items were not saved or could not be confirmed: ${itemsError.message || 'Please try again.'} The card remains on this board.`)
            return
          }
        }
        if (nextAt) {
          const { data: savedCard, error: doneAtError } = await supabase.from('cards')
            .update({ done_at: nextAt }).eq('id', createdCard.id).select('id').single()
          if (doneAtError || !savedCard) {
            setCreatedCardId(createdCard.id)
            setError(`The card and checklist were saved, but the completion time was not saved: ${doneAtError?.message || 'Update could not be confirmed'}. The card remains on this board.`)
            return
          }
        }
      }
      onSaved()
    } catch (saveError) {
      if (card && nextAt !== card.done_at) onDoneAtChange?.(card.done_at)
      setError(saveError.message || 'Could not save card. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="card-form" onSubmit={handleSubmit}>
      <div className="field">
        <label htmlFor={`${idPrefix}-title`}>Card title</label>
        <input id={`${idPrefix}-title`} type="text" required value={title} onChange={(event) => setTitle(event.target.value)} disabled={Boolean(createdCardId)} />
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-description`}>Description</label>
        <textarea id={`${idPrefix}-description`} rows="3" value={description} onChange={(event) => setDescription(event.target.value)} disabled={Boolean(createdCardId)} />
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-assignee`}>Assignee</label>
        <select id={`${idPrefix}-assignee`} value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} disabled={Boolean(createdCardId)}>
          <option value="">Unassigned</option>
          {members.map((member) => <option value={member.id} key={member.id}>{member.name}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-due`}>Due date</label>
        <input id={`${idPrefix}-due`} type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} disabled={Boolean(createdCardId)} />
      </div>
      <ChecklistDraft idPrefix={idPrefix} items={draftItems}
        onChange={(nextItems) => { setDraftItems(nextItems); onChecklistDraftChange?.(nextItems) }}
        onPendingChange={setPendingChecklistText} disabled={saving || Boolean(createdCardId)} />
      {error && <p className="message error" role="alert">{error}</p>}
      <div className="form-actions">
        {createdCardId ? (
          <button className="button primary" type="button" onClick={onSaved}>View saved card</button>
        ) : (
          <button className="button primary" type="submit" disabled={saving}>{saving ? 'Saving…' : card ? 'Save card' : 'Add card'}</button>
        )}
        <button className="button secondary" type="button" onClick={createdCardId ? onSaved : onCancel} disabled={saving}>{createdCardId ? 'Close' : 'Cancel'}</button>
      </div>
    </form>
  )
}

function CardItem({ card, members, columns, checklistItems, lastColumnId, nowMs, onChecklistChange, onDoneAtChange, onChanged, onMove, moveBusy }) {
  const [editing, setEditing] = useState(false)
  const [checklistDraft, setChecklistDraft] = useState(null)
  const [showChecklist, setShowChecklist] = useState(checklistItems.some((item) => item.card_id === card.id))
  const [checklistBusy, setChecklistBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef(null)
  const firstMenuItemRef = useRef(null)
  const assignee = members.find((member) => member.id === card.assignee_id)
  const overdue = card.due_date && card.due_date < localToday()
  const cardChecklist = checklistItems.filter((item) => item.card_id === card.id)
    .sort((a, b) => a.position - b.position)
  const doneCount = cardChecklist.filter((item) => item.done).length
  const allItemsDone = cardChecklist.length > 0 && doneCount === cardChecklist.length
    && (!editing || !checklistDraft || (checklistDraft.length > 0 && checklistDraft.every((item) => item.done)))
  const lastColumn = columns[columns.length - 1]
  const showCompleteMove = Boolean(allItemsDone && lastColumn && card.column_id !== lastColumn.id)
  const finished = isFinished(card, cardChecklist, lastColumnId)
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: { type: 'card', columnId: card.column_id },
    disabled: moveBusy,
  })
  const dragStyle = { transform: CSS.Transform.toString(transform), transition }

  useEffect(() => {
    if (menuOpen) firstMenuItemRef.current?.focus()
  }, [menuOpen])

  async function handleDelete() {
    setMenuOpen(false)
    if (!window.confirm(`Delete “${card.title}”? This card and its checklist will be permanently deleted.`)) {
      menuButtonRef.current?.focus()
      return
    }
    setError('')
    setDeleting(true)
    try {
      const { data, error: deleteError } = await supabase.from('cards')
        .delete().eq('id', card.id).select('id').single()
      if (deleteError || !data) throw deleteError || new Error('Deletion could not be confirmed')
      onChanged()
    } catch (deleteError) {
      setError(`Could not delete card: ${deleteError.message || 'Please try again.'}`)
      setDeleting(false)
      menuButtonRef.current?.focus()
    }
  }

  return (
    <li className={`task-card${isDragging ? ' dragging' : ''}`} ref={setNodeRef} style={dragStyle}>
      <div className="card-top-row">
        <button
          className="button drag-handle" type="button" ref={setActivatorNodeRef}
          {...attributes} {...listeners} disabled={moveBusy}
          aria-label={`Drag ${card.title}. Press Space, then use arrow keys to move, and Space to drop.`}
        >☰ <span>Drag</span></button>
        <div className="card-menu-wrap">
          <button className="button menu-trigger card-menu-trigger" type="button" ref={menuButtonRef}
            aria-label="Card actions" aria-haspopup="menu" aria-expanded={menuOpen}
            aria-controls={`card-menu-${card.id}`} disabled={moveBusy || deleting}
            onClick={() => setMenuOpen((open) => !open)}>
            <span aria-hidden="true">⋯</span>
          </button>
          {menuOpen && (
            <div className="column-menu card-menu" id={`card-menu-${card.id}`} role="menu" aria-label={`Actions for ${card.title}`}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault()
                  setMenuOpen(false)
                  menuButtonRef.current?.focus()
                } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault()
                  const items = [...event.currentTarget.querySelectorAll('[role="menuitem"]:not(:disabled)')]
                  const index = items.indexOf(document.activeElement)
                  const offset = event.key === 'ArrowDown' ? 1 : -1
                  items[(index + offset + items.length) % items.length]?.focus()
                }
              }}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false)
              }}>
              <button className="menu-item" type="button" role="menuitem" ref={firstMenuItemRef}
                onClick={() => { setMenuOpen(false); setEditing(true) }}>Edit card</button>
              {columns.filter((column) => column.id !== card.column_id
                && (!showCompleteMove || column.id !== lastColumn.id)).map((column) => (
                <button className="menu-item" type="button" role="menuitem" key={column.id}
                  onClick={() => { setMenuOpen(false); onMove(card.id, column.id) }}>
                  Move to {column.title}
                </button>
              ))}
              <button className="menu-item" type="button" role="menuitem" onClick={handleDelete}>Delete card</button>
            </div>
          )}
        </div>
      </div>
      <h3>{card.title}</h3>
      {card.description && <p className="task-description">{card.description}</p>}
      <p className="task-meta">Assignee: {assignee?.name ?? (card.assignee_id ? 'Former member' : 'Unassigned')}</p>
      {card.due_date && <p className="task-meta">Due: {displayDate(card.due_date)} {overdue && <strong className="overdue">Overdue</strong>}</p>}
      {finished && card.done_at && <p className="task-meta archive-countdown">Archives in {daysUntilArchive(card.done_at, nowMs)} days</p>}
      <p className="task-meta">Checklist: {doneCount} of {cardChecklist.length} done</p>
      {allItemsDone && (
        <div className="checklist-complete-action">
          <p><strong>All items done</strong></p>
          {showCompleteMove && (
            <button className="button secondary" type="button" disabled={moveBusy}
              onClick={() => onMove(card.id, lastColumn.id)}>
              Move to {lastColumn.title}
            </button>
          )}
        </div>
      )}
      <button className="button secondary checklist-toggle" type="button"
        aria-expanded={showChecklist} aria-controls={`checklist-${card.id}`}
        onClick={() => setShowChecklist((shown) => !shown)} disabled={checklistBusy}>
        {showChecklist ? 'Hide checklist' : 'Show checklist'}
      </button>
      {showChecklist && (
        <div id={`checklist-${card.id}`}>
          <ChecklistSection card={card} lastColumnId={lastColumnId} items={cardChecklist}
            onItemsChange={(nextItems) => onChecklistChange(card.id, nextItems)}
            onDoneAtChange={(doneAt) => onDoneAtChange(card.id, doneAt)}
            onBusyChange={setChecklistBusy} />
        </div>
      )}
      {deleting && <p role="status">Deleting card…</p>}
      {error && <p className="message error" role="alert">{error}</p>}
      {editing ? (
        <div className="card-edit-view">
          <CardForm card={card} columnId={card.column_id} lastColumnId={lastColumnId} members={members} checklistItems={cardChecklist}
            onChecklistDraftChange={setChecklistDraft} onSaved={onChanged}
            onDoneAtChange={(doneAt) => onDoneAtChange(card.id, doneAt)}
            onCancel={() => { setEditing(false); setChecklistDraft(null) }} />
        </div>
      ) : null}
    </li>
  )
}

export function BoardColumn({ column, cards, columns, checklistItems, lastColumnId, nowMs, members, onChanged, onChecklistChange, onDoneAtChange, onMove, moveBusy }) {
  const [renaming, setRenaming] = useState(false)
  const [renameTitle, setRenameTitle] = useState(column.title)
  const [renameBusy, setRenameBusy] = useState(false)
  const [renameError, setRenameError] = useState('')
  const [addingCard, setAddingCard] = useState(false)
  const [deletingColumn, setDeletingColumn] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [checkingCount, setCheckingCount] = useState(false)
  const [deleteCount, setDeleteCount] = useState(0)
  const [deletePanelOpen, setDeletePanelOpen] = useState(false)
  const [deleteAcknowledged, setDeleteAcknowledged] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef(null)
  const firstMenuItemRef = useRef(null)
  const deleteCheckboxRef = useRef(null)
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `column:${column.id}`,
    data: { type: 'column', columnId: column.id },
  })

  useEffect(() => {
    if (menuOpen) firstMenuItemRef.current?.focus()
  }, [menuOpen])

  useEffect(() => {
    if (deletePanelOpen) deleteCheckboxRef.current?.focus()
  }, [deletePanelOpen])

  function openRename() {
    setRenameTitle(column.title)
    setRenaming(true)
    setMenuOpen(false)
  }

  function closeDeletePanel() {
    setDeletePanelOpen(false)
    setDeleteAcknowledged(false)
    setDeleteError('')
    menuButtonRef.current?.focus()
  }

  async function handleRename(event) {
    event.preventDefault()
    setRenameError('')
    const cleanTitle = renameTitle.trim()
    if (!cleanTitle) {
      setRenameError('Enter a column title.')
      return
    }
    if (cleanTitle === column.title) {
      setRenaming(false)
      return
    }
    setRenameBusy(true)
    try {
      const { data, error } = await supabase.from('columns')
        .update({ title: cleanTitle }).eq('id', column.id).select('id').single()
      if (error || !data) throw error || new Error('Column update could not be confirmed')
      onChanged()
    } catch (error) {
      setRenameError(`Could not rename column: ${error.message || 'Please try again.'}`)
      setRenameBusy(false)
    }
  }

  async function openDeletePanel() {
    setMenuOpen(false)
    setDeleteError('')
    setCheckingCount(true)
    try {
      const { count, error: countError } = await supabase.from('cards')
        .select('id', { count: 'exact', head: true }).eq('column_id', column.id)
      if (countError) throw countError
      if (count === null) throw new Error('Card count could not be confirmed')
      setDeleteCount(count)
      setDeleteAcknowledged(false)
      setDeletePanelOpen(true)
    } catch (error) {
      setDeleteError(`Could not check this column: ${error.message || 'Please try again.'}`)
    } finally {
      setCheckingCount(false)
    }
  }

  async function handleDeleteColumn() {
    if (!deleteAcknowledged || deletingColumn) return
    setDeleteError('')
    setDeletingColumn(true)
    try {
      const { data, error } = await supabase.from('columns')
        .delete().eq('id', column.id).select('id').single()
      if (error || !data) throw error || new Error('Column deletion could not be confirmed')
      onChanged()
    } catch (error) {
      setDeleteError(`Could not delete column: ${error.message || 'Please try again.'}`)
    } finally {
      setDeletingColumn(false)
    }
  }

  return (
    <section className="column-card" aria-labelledby={`column-${column.id}`}>
      <div className="column-heading">
        <h2 id={`column-${column.id}`} title={column.title}>{column.title}</h2>
        <div className="column-actions">
          <div className="column-menu-wrap">
            <button className="button menu-trigger" type="button" ref={menuButtonRef}
              aria-label={`Actions for ${column.title}`}
              aria-haspopup="menu" aria-expanded={menuOpen} aria-controls={`column-menu-${column.id}`}
              onClick={() => setMenuOpen((open) => !open)}>
              <span aria-hidden="true">⋯</span>
            </button>
            {menuOpen && (
              <div className="column-menu" id={`column-menu-${column.id}`} role="menu" aria-label={`Actions for ${column.title}`}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.preventDefault()
                    setMenuOpen(false)
                    menuButtonRef.current?.focus()
                  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                    event.preventDefault()
                    const items = [...event.currentTarget.querySelectorAll('[role="menuitem"]:not(:disabled)')]
                    const index = items.indexOf(document.activeElement)
                    const offset = event.key === 'ArrowDown' ? 1 : -1
                    items[(index + offset + items.length) % items.length]?.focus()
                  }
                }}
                onBlur={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false)
                }}>
                <button className="menu-item" type="button" role="menuitem" ref={firstMenuItemRef} onClick={openRename}>Rename column</button>
                <button className="menu-item" type="button" role="menuitem" onClick={openDeletePanel} disabled={checkingCount}>
                  {checkingCount ? 'Checking cards…' : 'Delete column'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      {deleteError && !deletePanelOpen && <p className="message error" role="alert">{deleteError}</p>}
      {deletePanelOpen && (
        <div className="delete-confirm-panel" role="group" aria-labelledby={`delete-title-${column.id}`}>
          <h3 id={`delete-title-${column.id}`}>Delete “{column.title}”?</h3>
          <p>This will permanently delete {deleteCount} card{deleteCount === 1 ? '' : 's'}. This cannot be undone.</p>
          <label className="delete-acknowledgment">
            <input type="checkbox" ref={deleteCheckboxRef} checked={deleteAcknowledged} onChange={(event) => setDeleteAcknowledged(event.target.checked)} />
            <span>I understand {deleteCount === 1 ? 'this' : 'these'} {deleteCount} card{deleteCount === 1 ? '' : 's'} will be deleted.</span>
          </label>
          {deleteError && <p className="message error" role="alert">{deleteError}</p>}
          <div className="form-actions">
            <button className="button danger" type="button" onClick={handleDeleteColumn} disabled={!deleteAcknowledged || deletingColumn}>
              {deletingColumn ? 'Deleting…' : 'Delete column'}
            </button>
            <button className="button secondary" type="button" onClick={closeDeletePanel} disabled={deletingColumn}>Cancel</button>
          </div>
        </div>
      )}
      {renaming && (
        <form className="inline-form" onSubmit={handleRename}>
          <div className="field">
            <label htmlFor={`rename-${column.id}`}>Column title</label>
            <input id={`rename-${column.id}`} type="text" required value={renameTitle} onChange={(event) => setRenameTitle(event.target.value)} />
          </div>
          {renameError && <p className="message error" role="alert">{renameError}</p>}
          <button className="button secondary" type="submit" disabled={renameBusy}>{renameBusy ? 'Saving…' : 'Save column name'}</button>
        </form>
      )}
      <div className={`column-drop-zone${isOver ? ' drop-over' : ''}`} ref={setDropRef}>
        <SortableContext items={cards.map((card) => card.id)} strategy={verticalListSortingStrategy}>
          {cards.length === 0 ? <p className="column-empty">No cards yet. Drop a card here.</p> : (
            <ul className="task-list">{cards.map((card) => (
              <CardItem card={card} members={members} columns={columns} checklistItems={checklistItems}
                lastColumnId={lastColumnId} nowMs={nowMs} onDoneAtChange={onDoneAtChange}
                onChecklistChange={onChecklistChange} onChanged={onChanged}
                onMove={onMove} moveBusy={moveBusy} key={card.id} />
            ))}</ul>
          )}
        </SortableContext>
        {addingCard ? (
          <CardForm columnId={column.id} lastColumnId={lastColumnId} members={members} onSaved={onChanged} onCancel={() => setAddingCard(false)} />
        ) : (
          <button className="button secondary add-card-button" type="button" onClick={() => setAddingCard(true)}>Add card</button>
        )}
      </div>
    </section>
  )
}
