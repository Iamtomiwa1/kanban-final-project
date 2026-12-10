import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { isFinished, nextDoneAt } from '../lib/archive'

export function ChecklistSection({ card, lastColumnId, items, onItemsChange, onDoneAtChange, onBusyChange }) {
  const [error, setError] = useState('')
  const [savingId, setSavingId] = useState(null)

  async function handleToggle(item) {
    if (savingId) return
    setError('')
    const previous = items
    const nextDone = !item.done
    const nextItems = items.map((entry) => entry.id === item.id ? { ...entry, done: nextDone } : entry)
    const nextAt = nextDoneAt(card, isFinished(card, items, lastColumnId),
      isFinished(card, nextItems, lastColumnId), new Date().toISOString())
    const timestampChanged = nextAt !== card.done_at
    onItemsChange(nextItems)
    if (timestampChanged) onDoneAtChange(nextAt)
    setSavingId(item.id)
    onBusyChange(true)
    let checklistSaved = false
    try {
      const { data, error: saveError } = await supabase.from('card_checklist_items')
        .update({ done: nextDone }).eq('id', item.id).select('id').single()
      if (saveError || !data) throw saveError || new Error('Checklist update could not be confirmed')
      checklistSaved = true
      if (timestampChanged) {
        const { data: cardData, error: cardError } = await supabase.from('cards')
          .update({ done_at: nextAt }).eq('id', card.id).select('id').single()
        if (cardError || !cardData) throw cardError || new Error('Completion time could not be confirmed')
      }
    } catch (saveError) {
      onItemsChange(previous)
      if (timestampChanged) onDoneAtChange(card.done_at)
      let restored = true
      if (checklistSaved) {
        try {
          const { error: restoreError } = await supabase.from('card_checklist_items')
            .update({ done: item.done }).eq('id', item.id)
          if (restoreError) restored = false
        } catch { restored = false }
      }
      setError(restored
        ? `Could not update checklist item: ${saveError.message || 'Please try again.'} The checkbox was restored.`
        : `Could not update checklist item: ${saveError.message || 'Please try again.'} Server cleanup could not be confirmed. Refresh the board before continuing.`)
    } finally {
      setSavingId(null)
      onBusyChange(false)
    }
  }

  return (
    <section className="checklist-section" aria-labelledby={`checklist-title-${card.id}`}>
      <h4 id={`checklist-title-${card.id}`}>Checklist</h4>
      {items.length === 0 ? <p>No checklist items. Use Edit card to add them.</p> : (
        <ul className="checklist-list">
          {items.map((item) => (
            <li className="checklist-item" key={item.id}>
              <label className="checklist-check">
                <input type="checkbox" checked={item.done} disabled={Boolean(savingId)}
                  onChange={() => handleToggle(item)} />
                <span>{item.text}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="message error" role="alert">{error}</p>}
    </section>
  )
}
