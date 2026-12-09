import { arrayMove } from '@dnd-kit/sortable'

// Return the complete, gap-free order of the affected columns for one RPC.
export function moveCards(cards, cardId, targetColumnId, overCardId = null) {
  const movingCard = cards.find((card) => card.id === cardId)
  if (!movingCard || !targetColumnId) return null

  const sourceColumnId = movingCard.column_id
  const affectedColumnIds = [...new Set([sourceColumnId, targetColumnId])]
  const cardsIn = (columnId) => cards
    .filter((card) => card.column_id === columnId)
    .sort((a, b) => a.position - b.position)

  const sourceBefore = cardsIn(sourceColumnId)
  const targetBefore = sourceColumnId === targetColumnId ? sourceBefore : cardsIn(targetColumnId)
  let sourceAfter
  let targetAfter

  if (sourceColumnId === targetColumnId) {
    const fromIndex = sourceBefore.findIndex((card) => card.id === cardId)
    const toIndex = overCardId
      ? sourceBefore.findIndex((card) => card.id === overCardId)
      : sourceBefore.length - 1
    if (toIndex < 0) return null
    sourceAfter = arrayMove(sourceBefore, fromIndex, toIndex)
  } else {
    sourceAfter = sourceBefore.filter((card) => card.id !== cardId)
    const targetIndex = overCardId
      ? targetBefore.findIndex((card) => card.id === overCardId)
      : targetBefore.length
    if (targetIndex < 0) return null
    targetAfter = [...targetBefore]
    targetAfter.splice(targetIndex, 0, movingCard)
  }

  const normalize = (list, columnId) => list.map((card, position) => ({
    ...card, column_id: columnId, position,
  }))
  const ordered = [
    ...normalize(sourceAfter, sourceColumnId),
    ...(targetAfter ? normalize(targetAfter, targetColumnId) : []),
  ]
  const beforeOrder = sourceColumnId === targetColumnId
    ? sourceBefore.map((card) => card.id)
    : [...sourceBefore, ...targetBefore].map((card) => card.id)
  if (ordered.every((card, index) => card.id === beforeOrder[index]
      && card.column_id === cards.find((oldCard) => oldCard.id === card.id)?.column_id
      && card.position === cards.find((oldCard) => oldCard.id === card.id)?.position)) return null

  return {
    affectedColumnIds,
    ordered,
    nextCards: [
      ...cards.filter((card) => !affectedColumnIds.includes(card.column_id)),
      ...ordered,
    ],
  }
}
