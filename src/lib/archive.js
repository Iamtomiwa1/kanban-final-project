const sevenDaysMs = 7 * 24 * 60 * 60 * 1000

export function isFinished(card, items, lastColumnId) {
  return Boolean(lastColumnId && card.column_id === lastColumnId
    && items.length > 0 && items.every((item) => item.done))
}

export function nextDoneAt(card, wasFinished, willBeFinished, nowIso) {
  if (!willBeFinished) return null
  return wasFinished && card.done_at ? card.done_at : nowIso
}

export function isArchived(card, nowMs) {
  return Boolean(card.done_at && new Date(card.done_at).getTime() + sevenDaysMs <= nowMs)
}

export function daysUntilArchive(doneAt, nowMs) {
  return Math.max(1, Math.ceil((new Date(doneAt).getTime() + sevenDaysMs - nowMs) / (24 * 60 * 60 * 1000)))
}
