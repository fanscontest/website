function shuffle(rows) {
  const result = rows.slice()
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
export function eligibleHighlights(rows) {
  return [
    ...new Map(
      rows
        .filter(
          (e) =>
            e.status === 'scheduled' &&
            Date.parse(e.start) > Date.now() &&
            e.items.some((i) => i.selectable)
        )
        .map((e) => [e.id, e])
    ).values(),
  ]
}
export function highlightedPair(rows) {
  const fixtures = eligibleHighlights(rows)
  if (fixtures.length < 2) return []
  return shuffle(fixtures)
    .slice(0, 2)
    .map((event) => {
      const items = shuffle(event.items.filter((i) => i.selectable))
      const min = Math.ceil(items.length * 0.6),
        max = Math.max(min, Math.floor(items.length * 0.7))
      return {
        ...event,
        items: items
          .slice(0, min + Math.floor(Math.random() * (max - min + 1)))
          .map((i) => ({ ...i, double: Math.random() < 0.5 })),
      }
    })
}
