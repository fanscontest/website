import {
  EVENT_FIELDS,
  USER_EVENT_CATEGORIES,
} from './userEventFields'
export const templateFields = Object.fromEntries(
  Object.entries(EVENT_FIELDS).map(([type, fields]) => [
    type,
    fields.map((f) => f.key),
  ])
)
export const requiredFields = new Set(
  Object.values(EVENT_FIELDS)
    .flat()
    .filter((f) => f.required)
    .map((f) => f.key)
)
export const categories = USER_EVENT_CATEGORIES.map((c) => c.value)

// The content service also serializes UTC NaiveDateTime values without an offset.
export function eventStart(value) {
  if (typeof value !== 'string') return null
  const iso = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?$/.test(value)
    ? value + 'Z'
    : value
  return Number.isFinite(Date.parse(iso)) ? new Date(iso).toISOString() : null
}
