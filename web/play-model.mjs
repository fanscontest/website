import { webEntryType } from './contest-availability.mjs'

export function playStatus(contest, now) {
  if (['completed', 'closed'].includes(contest.state)) return 'Finished'
  if (contest.state === 'created') return 'Upcoming'
  if (contest.state === 'started') {
    if (Date.parse(contest.starts) > now) return 'Upcoming'
    if (Date.parse(contest.ends) <= now) return 'Finished'
    // Incomplete or malformed timing cannot establish an open window.
    if (
      [contest.starts, contest.ends].some(
        (v) => v && !Number.isFinite(Date.parse(v))
      )
    )
      return 'Contest'
    return 'Open'
  }
  return (
    { judging: 'Judging', cancelled: 'Cancelled' }[contest.state] || 'Contest'
  )
}

export function openOnWeb(contest, now) {
  return (
    Boolean(webEntryType(contest.sourceType)) &&
    playStatus(contest, now) === 'Open'
  )
}

// Only public event labels and selected-question counts belong on discovery.
export function fixturePreview(sheet) {
  return (Array.isArray(sheet?.events) ? sheet.events : [])
    .flatMap((event) => {
      const picks = Array.isArray(event?.items)
        ? event.items.filter(
            (item) => item?.configuration?.is_selected && item.options?.length
          ).length
        : 0
      return typeof event?.name === 'string' && picks
        ? [{ name: event.name, start: event.start_time, picks }]
        : []
    })
    .sort(
      (a, b) =>
        (Date.parse(a.start) || Infinity) - (Date.parse(b.start) || Infinity)
    )
}
