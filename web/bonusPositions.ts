export function parseBonusPositions(text: string): number[] | null {
  const parts = text.trim().split(/[\s,]+/)
  if (parts.some((part) => !/^\d+$/.test(part))) return null
  const positions = parts.map(Number)
  if (
    positions.some(
      (position) => !Number.isSafeInteger(position) || position < 1
    ) ||
    new Set(positions).size !== positions.length
  )
    return null
  return positions
}
