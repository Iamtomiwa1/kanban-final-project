import { useState } from 'react'
import { supabase } from '../lib/supabase'

export function ChecklistSection({ cardId, items, onItemsChange, onBusyChange }) {
  const [newText, setNewText] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [editText, setEditText] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleAdd(event) {
    event.preventDefault()
    setError('')
    const cleanText = newText.trim()
    if (!cleanText) {
      setError('Enter checklist item text.')
      return
    }

    const previous = items
    const position = items.reduce((last, item) => Math.max(last, item.position), -1) + 1
    const temporaryId = `pending-${Date.now()}-${Math.random()}`
    onItemsChange([...items, { id: temporaryId, card_id: cardId, text: cleanText, done: false, position }])
    setNewText('')
    setSaving(true)
    onBusyChange(true)
    try {
      const { data, error: saveError } = await supabase.from('card_checklist_items')
        .insert({ card_id: cardId, text: cleanText, done: false, position })
        .select('id, card_id, text, done, position').single()
      if (saveError || !data) throw saveError || new Error('Checklist item creation could not be confirmed')
      onItemsChange([...previous, data])
    } catch (saveError) {
      onItemsChange(previous)
      setNewText(cleanText)
      setError(`Could not add item: ${saveError.message || 'Please try again.'}`)
    } finally {
      setSaving(false)
      onBusyChange(false)
    }
  }

  async function handleToggle(item) {
    if (saving) return
    setError('')
    const previous = items
    const nextDone = !item.done
    onItemsChange(items.map((entry) => entry.id === item.id ? { ...entry, done: nextDone } : entry))
    setSaving(true)
    onBusyChange(true)
    try {
      const { data, error: saveError } = await supabase.from('card_checklist_items')
        .update({ done: nextDone }).eq('id', item.id).select('id').single()
      if (saveError || !data) throw saveError || new Error('Checklist update could not be confirmed')
    } catch (saveError) {
      onItemsChange(previous)
      setError(`Could not update item: ${saveError.message || 'Please try again.'}`)
    } finally {
      setSaving(false)
      onBusyChange(false)
    }
  }

  async function handleEdit(event) {
    event.preventDefault()
    if (saving) return
    setError('')
    const cleanText = editText.trim()
    if (!cleanText) {
      setError('Enter checklist item text.')
      return
    }
    const previous = items
    onItemsChange(items.map((item) => item.id === editingId ? { ...item, text: cleanText } : item))
    setSaving(true)
    onBusyChange(true)
    try {
      const { data, error: saveError } = await supabase.from('card_checklist_items')
        .update({ text: cleanText }).eq('id', editingId).select('id').single()
      if (saveError || !data) throw saveError || new Error('Checklist edit could not be confirmed')
      setEditingId(null)
    } catch (saveError) {
      onItemsChange(previous)
      setError(`Could not edit item: ${saveError.message || 'Please try again.'}`)
    } finally {
      setSaving(false)
      onBusyChange(false)
    }
  }

  async function handleDelete(item) {
    if (saving) return
    setError('')
    const previous = items
    onItemsChange(items.filter((entry) => entry.id !== item.id))
    setSaving(true)
    onBusyChange(true)
    try {
      const { data, error: deleteError } = await supabase.from('card_checklist_items')
        .delete().eq('id', item.id).select('id').single()
      if (deleteError || !data) throw deleteError || new Error('Checklist deletion could not be confirmed')
    } catch (deleteError) {
      onItemsChange(previous)
      setError(`Could not delete item: ${deleteError.message || 'Please try again.'}`)
    } finally {
      setSaving(false)
      onBusyChange(false)
    }
  }

  return (
    <section className="checklist-section" aria-labelledby={`checklist-title-${cardId}`}>
      <h4 id={`checklist-title-${cardId}`}>Checklist</h4>
      {items.length === 0 && <p>No checklist items yet.</p>}
      {items.length > 0 && (
        <ul className="checklist-list">
          {items.map((item) => (
            <li className="checklist-item" key={item.id}>
              <label className="checklist-check">
                <input type="checkbox" checked={item.done} disabled={saving}
                  onChange={() => handleToggle(item)} />
                <span>{item.text}</span>
              </label>
              {editingId === item.id ? (
                <form className="checklist-edit-form" onSubmit={handleEdit}>
                  <div className="field">
                    <label htmlFor={`checklist-edit-${item.id}`}>Checklist item text</label>
                    <input id={`checklist-edit-${item.id}`} type="text" required value={editText}
                      onChange={(event) => setEditText(event.target.value)} disabled={saving} />
                  </div>
                  <div className="form-actions">
                    <button className="button secondary" type="submit" disabled={saving}>Save text</button>
                    <button className="button secondary" type="button" disabled={saving}
                      onClick={() => setEditingId(null)}>Cancel</button>
                  </div>
                </form>
              ) : (
                <div className="checklist-item-actions">
                  <button className="button secondary compact-action" type="button" disabled={saving}
                    onClick={() => { setEditingId(item.id); setEditText(item.text); setError('') }}>Edit</button>
                  <button className="button danger compact-action" type="button" disabled={saving}
                    onClick={() => handleDelete(item)} aria-label={`Delete item: ${item.text}`}>
                    <span aria-hidden="true">×</span><span className="sr-only">Delete item</span>
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <form className="checklist-add-form" onSubmit={handleAdd}>
        <div className="field">
          <label htmlFor={`checklist-new-${cardId}`}>Add checklist item</label>
          <input id={`checklist-new-${cardId}`} type="text" required value={newText}
            onChange={(event) => setNewText(event.target.value)} disabled={saving} />
        </div>
        <button className="button primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Add'}</button>
      </form>
      {error && <p className="message error" role="alert">{error}</p>}
    </section>
  )
}
