import { useState } from 'react'

export function ChecklistDraft({ idPrefix, items, onChange, onPendingChange, disabled }) {
  const [newText, setNewText] = useState('')
  const [error, setError] = useState('')

  function addItem() {
    const cleanText = newText.trim()
    if (!cleanText) {
      setError('Enter checklist item text.')
      return
    }
    onChange([...items, { id: crypto.randomUUID(), text: cleanText, done: false }])
    setNewText('')
    onPendingChange('')
    setError('')
  }

  return (
    <section className="checklist-draft" aria-labelledby={`${idPrefix}-checklist-title`}>
      <h4 id={`${idPrefix}-checklist-title`}>Checklist</h4>
      {items.length === 0 && <p>No items yet. You can save the card without a checklist.</p>}
      {items.length > 0 && (
        <ul className="checklist-draft-list">
          {items.map((item, index) => (
            <li className="checklist-draft-item" key={item.id}>
              <label className="checklist-draft-done">
                <input type="checkbox" checked={item.done} disabled={disabled}
                  onChange={(event) => onChange(items.map((entry) => entry.id === item.id ? { ...entry, done: event.target.checked } : entry))} />
                <span>Done</span>
              </label>
              <div className="field">
                <label htmlFor={`${idPrefix}-item-${item.id}`}>Checklist item {index + 1}</label>
                <input id={`${idPrefix}-item-${item.id}`} type="text" value={item.text} disabled={disabled}
                  onChange={(event) => onChange(items.map((entry) => entry.id === item.id ? { ...entry, text: event.target.value } : entry))} />
              </div>
              <button className="button secondary draft-remove" type="button" disabled={disabled}
                onClick={() => onChange(items.filter((entry) => entry.id !== item.id))}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <div className="checklist-add-row">
        <div className="field">
          <label htmlFor={`${idPrefix}-new-item`}>Checklist item</label>
          <input id={`${idPrefix}-new-item`} type="text" value={newText} disabled={disabled}
            onChange={(event) => { setNewText(event.target.value); onPendingChange(event.target.value) }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                addItem()
              }
            }} />
        </div>
        <button className="button secondary" type="button" onClick={addItem} disabled={disabled}>Add item</button>
      </div>
      {error && <p className="message error" role="alert">{error}</p>}
    </section>
  )
}
