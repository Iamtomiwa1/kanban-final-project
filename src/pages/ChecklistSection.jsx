import { useState } from 'react'
import { supabase } from '../lib/supabase'

export function ChecklistSection({ cardId, items, onItemsChange, onBusyChange }) {
  const [error, setError] = useState('')
  const [savingId, setSavingId] = useState(null)

  async function handleToggle(item) {
    if (savingId) return
    setError('')
    const previous = items
    const nextDone = !item.done
    onItemsChange(items.map((entry) => entry.id === item.id ? { ...entry, done: nextDone } : entry))
    setSavingId(item.id)
    onBusyChange(true)
    try {
      const { data, error: saveError } = await supabase.from('card_checklist_items')
        .update({ done: nextDone }).eq('id', item.id).select('id').single()
      if (saveError || !data) throw saveError || new Error('Checklist update could not be confirmed')
    } catch (saveError) {
      onItemsChange(previous)
      setError(`Could not update checklist item: ${saveError.message || 'Please try again.'} The checkbox was restored.`)
    } finally {
      setSavingId(null)
      onBusyChange(false)
    }
  }

  return (
    <section className="checklist-section" aria-labelledby={`checklist-title-${cardId}`}>
      <h4 id={`checklist-title-${cardId}`}>Checklist</h4>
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
