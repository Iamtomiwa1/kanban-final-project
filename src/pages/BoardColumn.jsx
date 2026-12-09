import { useState } from 'react'
import { supabase } from '../lib/supabase'

function localToday() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function displayDate(value) {
  return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    .format(new Date(`${value}T00:00:00`))
}

function CardForm({ card, columnId, members, onSaved, onCancel }) {
  const [title, setTitle] = useState(card?.title ?? '')
  const [description, setDescription] = useState(card?.description ?? '')
  const [assigneeId, setAssigneeId] = useState(
    members.some((member) => member.id === card?.assignee_id) ? card.assignee_id : '',
  )
  const [dueDate, setDueDate] = useState(card?.due_date ?? '')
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

    setSaving(true)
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
        if (saveError || !data) throw saveError || new Error('Card update could not be confirmed')
      } else {
        const { data: lastCard, error: positionError } = await supabase.from('cards')
          .select('position').eq('column_id', columnId)
          .order('position', { ascending: false }).limit(1).maybeSingle()
        if (positionError) throw positionError
        const { error: saveError } = await supabase.from('cards')
          .insert({ ...values, column_id: columnId, position: (lastCard?.position ?? -1) + 1 })
        if (saveError) throw saveError
      }
      onSaved()
    } catch (saveError) {
      setError(`Could not ${card ? 'save' : 'add'} card: ${saveError.message || 'Please try again.'}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="card-form" onSubmit={handleSubmit}>
      <div className="field">
        <label htmlFor={`${idPrefix}-title`}>Card title</label>
        <input id={`${idPrefix}-title`} type="text" required value={title} onChange={(event) => setTitle(event.target.value)} />
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-description`}>Description</label>
        <textarea id={`${idPrefix}-description`} rows="3" value={description} onChange={(event) => setDescription(event.target.value)} />
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-assignee`}>Assignee</label>
        <select id={`${idPrefix}-assignee`} value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)}>
          <option value="">Unassigned</option>
          {members.map((member) => <option value={member.id} key={member.id}>{member.name}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-due`}>Due date</label>
        <input id={`${idPrefix}-due`} type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
      </div>
      {error && <p className="message error" role="alert">{error}</p>}
      <div className="form-actions">
        <button className="button primary" type="submit" disabled={saving}>{saving ? 'Saving…' : card ? 'Save card' : 'Add card'}</button>
        <button className="button secondary" type="button" onClick={onCancel} disabled={saving}>Cancel</button>
      </div>
    </form>
  )
}

function CardItem({ card, members, onChanged }) {
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const assignee = members.find((member) => member.id === card.assignee_id)
  const overdue = card.due_date && card.due_date < localToday()

  async function handleDelete() {
    if (!window.confirm(`Delete “${card.title}”?`)) return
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
    }
  }

  return (
    <li className="task-card">
      <h3>{card.title}</h3>
      {card.description && <p className="task-description">{card.description}</p>}
      <p className="task-meta">Assignee: {assignee?.name ?? (card.assignee_id ? 'Former member' : 'Unassigned')}</p>
      {card.due_date && <p className="task-meta">Due: {displayDate(card.due_date)} {overdue && <strong className="overdue">Overdue</strong>}</p>}
      {error && <p className="message error" role="alert">{error}</p>}
      {editing ? (
        <CardForm card={card} columnId={card.column_id} members={members} onSaved={onChanged} onCancel={() => setEditing(false)} />
      ) : (
        <div className="card-actions">
          <button className="button secondary" type="button" onClick={() => setEditing(true)}>Edit card</button>
          <button className="button danger" type="button" onClick={handleDelete} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete card'}</button>
        </div>
      )}
    </li>
  )
}

export function BoardColumn({ column, cards, members, onChanged }) {
  const [renaming, setRenaming] = useState(false)
  const [renameTitle, setRenameTitle] = useState(column.title)
  const [renameBusy, setRenameBusy] = useState(false)
  const [renameError, setRenameError] = useState('')
  const [addingCard, setAddingCard] = useState(false)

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

  return (
    <section className="column-card" aria-labelledby={`column-${column.id}`}>
      <div className="column-heading">
        <h2 id={`column-${column.id}`}>{column.title}</h2>
        <button className="button text-button" type="button" onClick={() => { setRenameTitle(column.title); setRenaming(!renaming) }}>Rename</button>
      </div>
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
      {cards.length === 0 ? <p className="column-empty">No cards yet</p> : (
        <ul className="task-list">{cards.map((card) => <CardItem card={card} members={members} onChanged={onChanged} key={card.id} />)}</ul>
      )}
      {addingCard ? (
        <CardForm columnId={column.id} members={members} onSaved={onChanged} onCancel={() => setAddingCard(false)} />
      ) : (
        <button className="button secondary add-card-button" type="button" onClick={() => setAddingCard(true)}>Add card</button>
      )}
    </section>
  )
}
